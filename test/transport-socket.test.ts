// The socket transport against a real `createSocketHub`, with fake sockets in memory and an injected clock: no network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { socketTransport, SOCKET_CLOSE } from '../src/transport/index.ts'
import type { Envelope, Peer } from '../src/transport/index.ts'
import { createWorld, settle, FakeSocket } from './socket-fixtures.ts'

const collect = (t: { on(c: string, f: (m: Envelope) => void): unknown }, channel = '*') => { const got: Envelope[] = []; t.on(channel, (m) => got.push(m)); return got }

test('socket: two clients see each other, with names and meta, and get ids from the hub', async () => {
  const w = createWorld()
  const a = w.client({ self: { name: 'Pad', meta: { w: 800 } } })
  assert.equal(a.status, 'connecting')
  const b = w.client({ self: { name: 'TV' } })
  await settle()
  assert.equal(a.status, 'open'); assert.equal(b.status, 'open')
  assert.deepEqual(a.peers(), [{ id: b.self.id, name: 'TV', kind: 'own' }])
  assert.deepEqual(b.peers(), [{ id: a.self.id, name: 'Pad', kind: 'own', meta: { w: 800 } }])
  assert.notEqual(a.self.id, b.self.id)
  const seen: string[][] = []
  a.onPeers((p) => seen.push(p.map((x) => x.name).sort()))       // peers come sorted by id, and ids are random
  const c = w.client({ self: { name: 'Phone' } })
  await settle()
  assert.deepEqual(seen, [['Phone', 'TV']])
  c.close()
  assert.deepEqual(seen[1], ['TV'])
  a.close(); b.close()
})

test('socket: a targeted send reaches only its target, an array reaches the listed, a broadcast skips the sender', async () => {
  const w = createWorld({}, true)
  const [a, b, c] = [w.client({ self: { name: 'a' } }), w.client({ self: { name: 'b' } }), w.client({ self: { name: 'c' } })]
  await settle()
  const [ga, gb, gc] = [collect(a), collect(b), collect(c)]
  assert.equal(a.send({ channel: 'app:x', type: 'ping', to: b.self.id, body: { n: 1 } }), true)
  assert.deepEqual([ga.length, gb.length, gc.length], [0, 1, 0])
  assert.deepEqual({ ...gb[0], t: 0 }, { v: 1, channel: 'app:x', type: 'ping', from: a.self.id, to: b.self.id, body: { n: 1 }, t: 0 })
  assert.equal(a.send({ channel: 'app:x', type: 'all' }), true)
  assert.deepEqual([ga.length, gb.length, gc.length], [0, 2, 1])
  assert.equal(gc[0].to, undefined)
  assert.equal(c.send({ channel: 'app:x', type: 'two', to: [a.self.id, b.self.id, c.self.id] }), true)
  assert.deepEqual([ga.length, gb.length, gc.length], [1, 3, 1])
  assert.equal(ga[0].to, a.self.id); assert.equal(gb[2].to, b.self.id)
  // channel filter
  const onlyX = collect(b, 'handoff')
  a.send({ channel: 'app:x', type: 'nope' })
  assert.equal(onlyX.length, 0)
  for (const t of [a, b, c]) t.close()
})

test('socket: send is false for an unknown target, an empty list, a closed transport, an oversize or unserializable body; never throws', async () => {
  const w = createWorld()
  const a = w.client({ maxBytes: 300 }), b = w.client()
  await settle()
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'nobody' }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: ['nobody'] }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: [] }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: a.self.id }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', body: 'z'.repeat(400) }), false)
  const loop: Record<string, unknown> = {}; loop.me = loop
  assert.equal(a.send({ channel: 'x', type: 'y', body: loop }), false)
  assert.equal(a.send({ channel: '', type: 'y' }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: [b.self.id, 'nobody'] }), true)
  assert.equal(a.maxBytes, 300)                       // the smaller of the cap and the hub's 256 KiB
  assert.equal(b.maxBytes, 256 * 1024)
  a.close()
  assert.equal(a.send({ channel: 'x', type: 'y' }), false)
})

test('socket: 1000 messages keep their order, from two senders to one receiver', async () => {
  const w = createWorld()
  const a = w.client(), b = w.client(), c = w.client()
  await settle()
  const got = collect(c, 'app:order')
  for (let i = 0; i < 1000; i++) { a.send({ channel: 'app:order', type: 'a', body: i }); if (i % 2) b.send({ channel: 'app:order', type: 'b', body: i }) }
  const fromA = got.filter((m) => m.type === 'a').map((m) => m.body as number)
  const fromB = got.filter((m) => m.type === 'b').map((m) => m.body as number)
  assert.equal(fromA.length, 1000); assert.equal(fromB.length, 500)
  assert.deepEqual(fromA, Array.from({ length: 1000 }, (_, i) => i))
  assert.deepEqual(fromB, fromB.slice().sort((x, y) => x - y))
})

test('socket: a loss goes back to connecting, empties the peers, retries at 500, 1000, 2000, 5000, 5000, then comes back with a new id', async () => {
  const w = createWorld()
  const a = w.client(), b = w.client()
  await settle()
  const status: string[] = []
  a.onStatus((s) => status.push(s))
  const oldId = a.self.id
  const first = w.pairs[0]
  first.server.close(1006)                                  // the link drops
  assert.deepEqual(status, ['connecting'])
  assert.deepEqual(a.peers(), [])
  assert.equal(a.send({ channel: 'x', type: 'y' }), false)  // nothing queued while not open
  assert.equal(w.clock.pending, 1)
  const n = w.pairs.length
  // each new socket fails to open: the delays climb, the last repeats
  const delays: number[] = []
  for (const expected of [500, 1000, 2000, 5000, 5000]) {
    w.clock.advance(expected - 1)
    assert.equal(w.pairs.length, n + delays.length, `not before ${expected}`)
    w.clock.advance(1)
    delays.push(expected)
    assert.equal(w.pairs.length, n + delays.length)
    const p = w.last(); p.client.fire('error'); p.client.fire('close', { code: 1006 })
    assert.equal(a.status, 'connecting')
  }
  w.clock.advance(5000)
  w.openPair(w.last())
  assert.equal(a.status, 'open'); assert.notEqual(a.self.id, oldId)
  assert.deepEqual(status, ['connecting', 'open'])
  assert.deepEqual(a.peers().map((p) => p.id), [b.self.id])
  // retries start from the first delay again after a success
  w.last().server.close(1006)
  w.clock.advance(499); const m = w.pairs.length; w.clock.advance(1); assert.equal(w.pairs.length, m + 1)
  assert.equal(a.send({ channel: 'x', type: 'y' }), false)   // connecting
  a.close(); b.close()
  assert.equal(w.clock.pending, 0)
})

test('socket: close() leaves no timer and no socket, says bye, and ignores late events', async () => {
  const w = createWorld()
  const a = w.client(), b = w.client()
  await settle()
  const seen: number[] = []
  b.onPeers((p) => seen.push(p.length))
  w.pairs[0].server.close(1006)                             // a is waiting to retry: a timer is pending
  assert.equal(w.clock.pending, 1)
  a.close()
  assert.equal(w.clock.pending, 0)
  assert.equal(a.status, 'closed')
  w.clock.advance(60000)
  assert.equal(w.pairs.length, 2)                           // nothing reconnected
  b.close()
  assert.equal(w.clock.pending, 0)
  assert.equal(w.hub.rooms().length, 0)
  // closing while open: bye frame sent, socket closed with 1000
  const c = w.client(); await settle()
  const p = w.last()
  c.close()
  assert.equal(p.server.closedWith?.code, 1000)
  assert.ok(p.client.sent.some((s) => JSON.parse(s).k === 'bye'))
  p.client.fire('close', { code: 1006 }); p.client.fire('error')   // late events do nothing
  assert.equal(w.clock.pending, 0)
  assert.equal(c.status, 'closed')
})

test('socket: close() while connecting (the socket never opened) leaves no timer', () => {
  const w = createWorld({}, false)
  const a = w.client()
  assert.equal(a.status, 'connecting')
  a.close()
  assert.equal(w.clock.pending, 0)
  assert.equal(w.pairs[0].client.readyState, 3)
})

test('socket: update() tells the others; a full room is retried; a hub on another protocol closes the transport', async () => {
  const w = createWorld({ maxPeers: 1 })
  const a = w.client({ self: { name: 'a' } })
  await settle()
  const b = w.client({ self: { name: 'b' } })
  await settle()
  assert.equal(b.status, 'connecting')                      // refused: room full
  assert.equal(w.pairs[1].client.closedWith?.code, undefined)   // closed by the server end
  assert.equal(w.clock.pending, 1)
  b.close()
  // update
  const w2 = createWorld()
  const x = w2.client({ self: { name: 'x' } }), y = w2.client({ self: { name: 'y' } })
  await settle()
  x.update({ name: 'x2', meta: { k: 1 } })
  assert.deepEqual(y.peers().find((p: Peer) => p.id === x.self.id), { id: x.self.id, name: 'x2', kind: 'own', meta: { k: 1 } })
  // a hub that refuses the version
  const w3 = createWorld({}, false)
  const z = w3.client()
  const p = w3.last(); p.open(); p.client.fire('open')
  p.server.close(SOCKET_CLOSE.unsupported)
  assert.equal(z.status, 'closed')
  assert.equal(w3.clock.pending, 0)
})

test('socket: options are checked, and the default WebSocket is used when none is given', () => {
  assert.throws(() => socketTransport('ws://x', { room: 'bad room', socket: () => new FakeSocket() }))
  const g = globalThis as { WebSocket?: unknown }
  const saved = g.WebSocket
  try {
    delete g.WebSocket
    assert.throws(() => socketTransport('ws://x'), /no WebSocket here/)
    const made: string[] = []
    g.WebSocket = class extends FakeSocket { constructor(u: string) { super(); made.push(u) } }
    const t = socketTransport('ws://default-ctor', { setTimer: () => 0, clearTimer: () => undefined })
    assert.deepEqual(made, ['ws://default-ctor'])
    t.close()
  } finally { g.WebSocket = saved }
})

test('socket: a factory that throws is a lost link', () => {
  const w = createWorld()
  let calls = 0
  const err = console.error; console.error = () => {}
  try {
    const t = socketTransport('ws://x', { socket: () => { calls++; throw new Error('refused') }, now: w.clock.now, setTimer: w.clock.setTimer, clearTimer: w.clock.clearTimer })
    assert.equal(t.status, 'connecting')
    w.clock.advance(500); assert.equal(calls, 2)
    w.clock.advance(1000); assert.equal(calls, 3)
    t.close()
    assert.equal(w.clock.pending, 0)
  } finally { console.error = err }
})

test('socket: garbage from the hub is ignored (not JSON, other protocol, env before welcome, malformed welcome)', async () => {
  const w = createWorld({}, false)
  const t = w.client()
  const p = w.last(); p.open(); p.client.fire('open')
  const got = collect(t)
  for (const data of ['nope', '{"gos":2,"k":"welcome"}', '{"gos":1,"k":"env","env":{"v":1,"channel":"x","type":"y","from":"z","body":1,"t":1}}', '{"gos":1,"k":"welcome","self":{},"peers":[]}', 5 as unknown as string]) p.client.fire('message', { data })
  assert.equal(t.status, 'connecting'); assert.equal(got.length, 0)
  t.close()
})

test('socket: an update() made between the hello and the welcome reaches the hub once welcomed', async () => {
  const w = createWorld({}, false)
  const seen = w.client({ self: { name: 'tv' } })
  w.openPair(w.last())
  const a = w.client({ self: { name: 'pad' } })
  const p = w.last()
  p.open(); p.client.fire('open')                       // the hello left, the hub has not seen the socket yet
  a.update({ name: 'pad 2', meta: { w: 1 } })           // not welcomed: nothing can be sent now
  assert.equal(p.client.sent.length, 1)
  w.hub.accept(p.server)
  p.server.fire('message', { data: p.client.sent[0] })  // the hub reads the hello: name 'pad'
  assert.equal(a.status, 'open')
  assert.deepEqual(seen.peers(), [{ id: a.self.id, name: 'pad 2', kind: 'own', meta: { w: 1 } }])
  assert.equal(p.client.sent.length, 2)                 // one update, sent at the welcome
  const b = w.client({ self: { name: 'same' } })        // nothing changed in between: no update
  w.openPair(w.last())
  assert.equal(w.last().client.sent.length, 1)
  for (const t of [seen, a, b]) t.close()
})
