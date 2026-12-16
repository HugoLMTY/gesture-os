import { test } from 'node:test'
import assert from 'node:assert/strict'
import { broadcastTransport } from '../src/transport/broadcast.ts'
import type { BroadcastChannelLike } from '../src/transport/broadcast.ts'
import type { Envelope } from '../src/transport/types.ts'

// Instances of the same name get each other's messages (cloned), never their own.
function fakeChannels() {
  const all: FakeChannel[] = []
  class FakeChannel implements BroadcastChannelLike {
    onmessage: ((ev: { data: unknown }) => void) | null = null
    closed = false
    name: string
    constructor(name: string) { this.name = name; all.push(this) }
    postMessage(data: unknown) {
      if (this.closed) throw new Error('closed')
      const copy = JSON.parse(JSON.stringify(data))
      for (const c of all) if (c !== this && c.name === this.name && !c.closed) c.onmessage?.({ data: copy })
    }
    close() { this.closed = true }
  }
  return { Ctor: FakeChannel, all }
}
function clock() {
  let t = 0
  const ticks: (() => void)[] = []
  return {
    now: () => t, advance: (ms: number) => { t += ms },
    setInterval: (fn: () => void) => { ticks.push(fn); return ticks.length - 1 },
    clearInterval: (h: unknown) => { ticks[h as number] = () => {} },
    tick: () => { for (const f of [...ticks]) f() },
  }
}

test('broadcast: tabs find each other with hello and see names and meta', () => {
  const { Ctor } = fakeChannels()
  const c = clock()
  const mk = (id: string, name: string, meta?: Record<string, unknown>) =>
    broadcastTransport({ id, name, meta, BroadcastChannel: Ctor, now: c.now, setInterval: c.setInterval, clearInterval: c.clearInterval })
  const a = mk('a', 'Tab A')
  const b = mk('b', 'Tab B', { width: 900 })
  assert.deepEqual(a.peers(), [{ id: 'b', name: 'Tab B', kind: 'own', meta: { width: 900 } }])
  assert.deepEqual(b.peers(), [{ id: 'a', name: 'Tab A', kind: 'own' }])
  const d = mk('d', 'Tab D')
  assert.deepEqual(a.peers().map((p) => p.id), ['b', 'd'])
  assert.deepEqual(d.peers().map((p) => p.id), ['a', 'b'])
  a.update({ name: 'Renamed' })
  assert.equal(b.peers().find((p) => p.id === 'a')?.name, 'Renamed')
})

test('broadcast: messages reach the others, addressed ones only their peer, control never reaches on()', () => {
  const { Ctor } = fakeChannels()
  const mk = (id: string) => broadcastTransport({ id, name: id, BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  const a = mk('a'); const b = mk('b'); const c = mk('c')
  const got: Record<string, Envelope[]> = { a: [], b: [], c: [] }
  a.on('*', (m) => got.a.push(m)); b.on('*', (m) => got.b.push(m)); c.on('*', (m) => got.c.push(m))
  assert.equal(a.send({ channel: 'handoff', type: 'offer', body: { n: 1 } }), true)
  assert.equal(a.send({ channel: 'handoff', type: 'ack', to: 'c' }), true)
  b.update({ name: 'B2' })
  assert.equal(got.a.length, 0)
  assert.deepEqual(got.b.map((m) => m.type), ['offer'])
  assert.deepEqual(got.c.map((m) => m.type), ['offer', 'ack'])
  assert.equal(got.b[0].from, 'a')
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'a' }), false)
})

test('broadcast: other channel names and foreign messages are ignored', () => {
  const { Ctor, all } = fakeChannels()
  const mk = (id: string, channel?: string) => broadcastTransport({ id, name: id, channel, BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  const a = mk('a'); const b = mk('b', 'other')
  assert.deepEqual(a.peers(), [])
  assert.deepEqual(b.peers(), [])
  const got: Envelope[] = []
  a.on('*', (m) => got.push(m))
  for (const junk of [null, 'x', 42, {}, { gos: 1 }, { gos: 1, k: 'hello' }, { gos: 1, k: 'hello', peer: { id: '' } }, { gos: 2, k: 'env' }, { gos: 1, k: 'env', env: { nope: 1 } }, { gos: 1, k: 'zzz', peer: { id: 'q', name: 'q', kind: 'own' } }]) {
    all[0].onmessage?.({ data: junk })
  }
  assert.deepEqual(got, [])
  assert.deepEqual(a.peers(), [])
})

test('broadcast: a peer claiming to be a bridge is an own peer on a tab link', () => {
  const { Ctor, all } = fakeChannels()
  const a = broadcastTransport({ id: 'a', name: 'A', BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  all[0].onmessage?.({ data: { gos: 1, k: 'hello', peer: { id: 'x', name: 'X', kind: 'bridge' } } })
  assert.deepEqual(a.peers(), [{ id: 'x', name: 'X', kind: 'own' }])
})

test('broadcast: bye on close, and the other side forgets the tab', () => {
  const { Ctor, all } = fakeChannels()
  const mk = (id: string) => broadcastTransport({ id, name: id, BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  const a = mk('a'); const b = mk('b')
  const seen: string[][] = []
  a.onPeers((p) => seen.push(p.map((x) => x.id)))
  b.close()
  assert.deepEqual(a.peers(), [])
  assert.deepEqual(seen, [[]])
  assert.equal(b.status, 'closed')
  assert.equal(b.send({ channel: 'x', type: 'y' }), false)
  assert.equal(all[1].closed, true)
})

test('broadcast: a tab that crashed disappears after the timeout; heartbeats keep the living', () => {
  const { Ctor, all } = fakeChannels()
  const ca = clock(); const cb = clock()
  const a = broadcastTransport({ id: 'a', name: 'A', BroadcastChannel: Ctor, now: ca.now, heartbeatMs: 1000, setInterval: ca.setInterval, clearInterval: ca.clearInterval })
  const b = broadcastTransport({ id: 'b', name: 'B', BroadcastChannel: Ctor, now: cb.now, heartbeatMs: 1000, setInterval: cb.setInterval, clearInterval: cb.clearInterval })
  assert.equal(a.peers().length, 1)
  for (let i = 0; i < 5; i++) { ca.advance(1000); cb.advance(1000); ca.tick(); cb.tick() }
  assert.equal(a.peers().length, 1)         // 5 s later, still there: the beats refresh it
  all[1].closed = true                       // b crashes: no bye, no more beat
  for (let i = 0; i < 3; i++) { ca.advance(1000); ca.tick() }
  assert.equal(a.peers().length, 1)         // 3 s of silence is not over the timeout yet
  ca.advance(1000); ca.tick()
  assert.deepEqual(a.peers(), [])
  void b
})

test('broadcast: a beat from an unknown peer adds it (a tab that missed the hello)', () => {
  const { Ctor, all } = fakeChannels()
  const a = broadcastTransport({ id: 'a', name: 'A', BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  all[0].onmessage?.({ data: { gos: 1, k: 'beat', peer: { id: 'z', name: 'Z', kind: 'own' } } })
  assert.deepEqual(a.peers().map((p) => p.id), ['z'])
})

test('broadcast: pagehide says bye; the listener is removed on close', () => {
  const { Ctor } = fakeChannels()
  const listeners = new Set<() => void>()
  const win = { addEventListener: (t: string, f: () => void) => { if (t === 'pagehide') listeners.add(f) }, removeEventListener: (_t: string, f: () => void) => { listeners.delete(f) } }
  const a = broadcastTransport({ id: 'a', name: 'A', BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  const b = broadcastTransport({ id: 'b', name: 'B', BroadcastChannel: Ctor, window: win, setInterval: () => 0, clearInterval: () => {} })
  assert.equal(a.peers().length, 1)
  assert.equal(listeners.size, 1)
  for (const f of listeners) f()
  assert.deepEqual(a.peers(), [])
  assert.equal(b.status, 'closed')
  assert.equal(listeners.size, 0)
})

test('broadcast: the interval is cleared on close; a constructor that throws means a closed transport', () => {
  const { Ctor } = fakeChannels()
  const cleared: unknown[] = []
  const a = broadcastTransport({ name: 'A', BroadcastChannel: Ctor, setInterval: () => 'h', clearInterval: (h) => cleared.push(h) })
  assert.ok(a.self.id.length > 0)
  a.close()
  assert.deepEqual(cleared, ['h'])
  const broken = broadcastTransport({ name: 'N', BroadcastChannel: class { constructor() { throw new Error('nope') } } as never, setInterval: () => 0, clearInterval: () => {} })
  assert.equal(broken.status, 'closed')
  assert.equal(broken.send({ channel: 'x', type: 'y' }), false)
})

// A real BroadcastChannel delivers later, in the order each tab posted: a queue flushed by hand.
function queuedChannels() {
  const all: QueuedChannel[] = []
  const queue: (() => void)[] = []
  class QueuedChannel implements BroadcastChannelLike {
    onmessage: ((ev: { data: unknown }) => void) | null = null
    closed = false
    name: string
    constructor(name: string) { this.name = name; all.push(this) }
    postMessage(data: unknown) {
      if (this.closed) throw new Error('closed')
      const copy = JSON.parse(JSON.stringify(data))
      for (const c of all) if (c !== this && c.name === this.name) queue.push(() => { if (!c.closed) c.onmessage?.({ data: copy }) })
    }
    close() { this.closed = true }
  }
  const flush = () => { for (let n = 0; queue.length && n < 1000; n++) queue.shift()!() }
  return { Ctor: QueuedChannel, flush }
}

test('broadcast: a tab that opens later hears who is speaking before what the older tab sends it at once', () => {
  const { Ctor, flush } = queuedChannels()
  const mk = (id: string) => broadcastTransport({ id, name: id, BroadcastChannel: Ctor, setInterval: () => 0, clearInterval: () => {} })
  const a = mk('a')
  // What a presence does: greet a peer the moment it appears.
  a.onPeers((peers) => { for (const p of peers) a.send({ channel: 'presence', type: 'hello', to: p.id }) })
  flush()
  const b = mk('b')
  const heard: string[] = []
  b.on('*', (m) => heard.push(`${m.type} from ${m.from}, known: ${b.peers().some((p) => p.id === m.from)}`))
  flush()
  assert.deepEqual(heard, ['hello from a, known: true'])
})
