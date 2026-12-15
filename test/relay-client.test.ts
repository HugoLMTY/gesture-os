// The relay client against fakes (an EventSource we drive by hand, a recording fetch, a manual clock): the resume rules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { relayTransport } from '../src/transport/relay.ts'
import type { BridgeClientEvent, EventSourceLike, RelayTransport } from '../src/transport/relay.ts'
import type { Peer } from '../src/transport/types.ts'

class FakeSource implements EventSourceLike {
  static all: FakeSource[] = []
  onerror: ((ev: unknown) => void) | null = null
  closed = false
  private fns = new Map<string, ((ev: { data?: string }) => void)[]>()
  url: string
  constructor(url: string) { this.url = url; FakeSource.all.push(this) }
  addEventListener(type: string, fn: (ev: { data?: string }) => void): void { this.fns.set(type, [...(this.fns.get(type) ?? []), fn]) }
  close(): void { this.closed = true }
  emit(type: string, data: unknown): void { for (const fn of this.fns.get(type) ?? []) fn({ data: JSON.stringify(data) }) }
  fail(): void { this.onerror?.({}) }
}
const last = () => FakeSource.all[FakeSource.all.length - 1]

function rig(opts: { leaveOnPageHide?: boolean } = {}) {
  FakeSource.all = []
  let now = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  let seq = 0
  const calls: { url: string; init: RequestInit & { keepalive?: boolean } }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response
  }) as unknown as typeof fetch
  const t: RelayTransport = relayTransport('/api/gos?token=k', {
    device: 'dev', name: 'Me', EventSource: FakeSource, fetch: fetcher, retryMs: 100,
    now: () => now, setTimer: (fn, ms) => { timers.set(++seq, { at: now + ms, fn }); return seq }, clearTimer: (h) => { timers.delete(h as number) },
    ...opts,
  })
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  const pending = () => [...timers.values()].map((v) => v.at - now).sort((a, b) => a - b)
  const events: string[] = []
  const bridge = (type: BridgeClientEvent['type']) => t.bridge.on(type, (e) => events.push(`${e.type}${'reason' in e ? ':' + e.reason : ''}${'id' in e ? ':' + e.id : ''}`))
  for (const ty of ['request', 'opened', 'closed', 'declined', 'expired'] as const) bridge(ty)
  const posts = (suffix: string) => calls.filter((c) => c.url.includes(suffix))
  return { t, calls, advance, pending, events, posts }
}
const peer = (id: string, kind: 'own' | 'bridge' = 'own', name = id): Peer => ({ id, name, kind })
const hello = (es: FakeSource, extra: Record<string, unknown> = {}) =>
  es.emit('hello', { self: { id: 'S1', name: 'Me', kind: 'own' }, peers: [peer('P1'), peer('B1', 'bridge')], resumed: false, resume: 5000, ...extra })
/** A screen that is open with a peer, a bridge and a request waiting. */
function open(r = rig()) {
  const es = last()
  hello(es)
  es.emit('bridge', { type: 'request', id: 'R1', from: { name: 'Stranger' } })
  r.events.length = 0
  return { ...r, es }
}

test('relay client: a lost stream with a grace period keeps peers, bridges and requests, and retries at once', () => {
  const r = open()
  const peerCalls: number[] = []
  r.t.onPeers(() => peerCalls.push(1))
  const statuses: string[] = []
  r.t.onStatus((s) => statuses.push(s))
  r.es.fail()
  assert.equal(r.t.status, 'connecting')
  assert.deepEqual(r.t.peers().map((p) => p.id), ['B1', 'P1'])
  assert.deepEqual(r.t.bridge.open().map((p) => p.id), ['B1'])
  assert.deepEqual(r.t.bridge.requests().map((x) => x.id), ['R1'])
  assert.deepEqual(r.events, [])
  assert.deepEqual(r.pending(), [0, 5000])                    // the first attempt now, the grace timer
  assert.equal(FakeSource.all.length, 1)
  r.advance(0)
  assert.equal(FakeSource.all.length, 2)
  assert.match(last().url, /device=dev/)
  assert.deepEqual(statuses, ['connecting'])
  assert.deepEqual(peerCalls, [])
})

const settle = () => new Promise((r) => setImmediate(r))

test('relay client: a resumed hello puts the status back with only the real changes, and flushes the queue', async () => {
  const r = open()
  const peerCalls: string[][] = []
  r.t.onPeers((p) => peerCalls.push(p.map((x) => x.id)))
  const statuses: string[] = []
  r.t.onStatus((s) => statuses.push(s))
  r.es.fail()
  r.advance(0)
  assert.equal(r.t.send({ channel: 'x', type: 'y', body: 1 }), true)       // waits
  assert.equal(r.posts('/send').length, 0)
  hello(last(), { resumed: true, peers: [peer('B1', 'bridge'), peer('P1'), peer('P2')] })
  assert.equal(r.t.status, 'open')
  assert.equal(r.t.self.id, 'S1')
  assert.deepEqual(statuses, ['connecting', 'open'])
  assert.deepEqual(peerCalls, [['B1', 'P1', 'P2']])                          // one join, no leave
  assert.deepEqual(r.events, [])
  assert.deepEqual(r.t.bridge.requests().map((x) => x.id), ['R1'])
  await settle()
  assert.equal(r.posts('/send').length, 1)
  assert.equal(r.posts('/update').length, 0)                                // nothing re-announced
  assert.deepEqual(r.pending(), [])                                         // the grace timer is cancelled
})

test('relay client: a hello that is not a resume ends what was kept, as a lost stream always did', () => {
  const r = open()
  r.es.fail()
  r.advance(0)
  hello(last(), { self: { id: 'S2', name: 'Me', kind: 'own' }, peers: [peer('P1')], resumed: false })
  assert.equal(r.t.status, 'open')
  assert.equal(r.t.self.id, 'S2')
  assert.deepEqual(r.events.sort(), ['closed:left', 'expired:R1'])
  assert.deepEqual(r.t.bridge.open(), [])
  assert.deepEqual(r.t.bridge.requests(), [])
  assert.deepEqual(r.t.peers().map((p) => p.id), ['P1'])
  // Same for a resumed flag with another id: not the same screen.
  const r2 = open()
  r2.es.fail(); r2.advance(0)
  hello(last(), { self: { id: 'S9', name: 'Me', kind: 'own' }, resumed: true })
  assert.equal(r2.t.self.id, 'S9')
  assert.deepEqual(r2.events.length, 2)
})

test('relay client: the end of the grace period does what a lost stream did, and the attempts go on with a backoff', () => {
  const r = open()
  r.es.fail()
  r.advance(0)
  last().fail()                                                              // the first attempt fails
  assert.deepEqual(r.pending().includes(100), true)                          // existing backoff: retryMs
  r.advance(4999)
  assert.equal(r.t.peers().length, 2)
  assert.deepEqual(r.events, [])
  r.advance(1)
  assert.deepEqual(r.t.peers(), [])
  assert.deepEqual(r.events.sort(), ['closed:left', 'expired:R1'].sort())
  assert.equal(r.t.status, 'connecting')
  last().fail()
  const attempts = FakeSource.all.length
  r.advance(15000)
  assert.ok(FakeSource.all.length > attempts)                               // still trying
  hello(last(), { self: { id: 'S2', name: 'Me', kind: 'own' }, peers: [] })
  assert.equal(r.t.status, 'open')
})

test('relay client: without a grace period (resume 0, or none announced) a lost stream empties everything at once', () => {
  for (const extra of [{ resume: 0 }, { resume: undefined }]) {
    const r = rig()
    const es = last()
    hello(es, extra)
    es.emit('bridge', { type: 'request', id: 'R1', from: { name: 'Stranger' } })
    r.events.length = 0
    es.fail()
    assert.deepEqual(r.t.peers(), [])
    assert.deepEqual(r.events.sort(), ['closed:left', 'expired:R1'].sort())
    assert.deepEqual(r.pending(), [100])
  }
})

test('relay client: a stream the relay ended itself (not replaced) is not resumable: state goes at once', () => {
  const r = open()
  r.es.emit('closed', { reason: 'shutdown' })
  assert.deepEqual(r.t.peers(), [])
  assert.deepEqual(r.events.sort(), ['closed:left', 'expired:R1'].sort())
  assert.deepEqual(r.pending().includes(5000), false)
})

test('relay client: a failed attempt during the grace period only schedules the next one', () => {
  const r = open()
  r.es.fail()
  r.advance(0)
  last().fail()
  r.advance(100)
  last().fail()
  assert.equal(r.t.peers().length, 2)
  assert.deepEqual(r.events, [])
  assert.equal(r.pending().includes(200), true)                             // the backoff doubles
})

test('relay client: close() tells the relay first (POST /leave, keepalive, with the id), then closes the stream', () => {
  const r = open()
  r.t.close()
  const leaves = r.posts('/leave')
  assert.equal(leaves.length, 1)
  assert.equal(leaves[0].url, '/api/gos/leave?token=k')
  assert.equal(leaves[0].init.method, 'POST')
  assert.equal(leaves[0].init.keepalive, true)
  assert.deepEqual(JSON.parse(String(leaves[0].init.body)), { device: 'dev', id: 'S1' })
  assert.equal(r.es.closed, true)
  assert.equal(r.t.status, 'closed')
  r.t.close()
  assert.equal(r.posts('/leave').length, 1)                                  // once
})

test('relay client: close() during a pause also leaves, and nothing reconnects afterwards', () => {
  const r = open()
  r.es.fail()
  r.t.close()
  assert.equal(r.posts('/leave').length, 1)
  const n = FakeSource.all.length
  r.advance(60000)
  assert.equal(FakeSource.all.length, n)
  assert.deepEqual(r.events, [])
})

test('relay client: a failing fetch for the leave is swallowed', async () => {
  FakeSource.all = []
  const t = relayTransport('/api/gos', { device: 'd', EventSource: FakeSource, fetch: (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch })
  t.close()
  await new Promise((r) => setImmediate(r))
})

test('relay client: pagehide leaves too, the listener goes with close(), and an option turns it off', () => {
  const g = globalThis as unknown as { addEventListener?: unknown; removeEventListener?: unknown }
  const had = { add: g.addEventListener, remove: g.removeEventListener }
  const listeners = new Map<string, Set<() => void>>()
  g.addEventListener = (type: string, fn: () => void) => { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(fn) }
  g.removeEventListener = (type: string, fn: () => void) => { listeners.get(type)?.delete(fn) }
  try {
    const r = open()
    assert.equal(listeners.get('pagehide')?.size, 1)
    for (const fn of [...listeners.get('pagehide')!]) fn()
    assert.equal(r.posts('/leave').length, 1)
    r.t.close()
    assert.equal(listeners.get('pagehide')?.size, 0)
    const off = rig({ leaveOnPageHide: false })
    assert.equal(listeners.get('pagehide')?.size, 0)
    off.t.close()
  } finally {
    g.addEventListener = had.add
    g.removeEventListener = had.remove
    if (had.add === undefined) delete g.addEventListener
    if (had.remove === undefined) delete g.removeEventListener
  }
})

test('relay client: a 409 on a post while open is a soft loss (the relay may still hold the screen); while connecting it is ignored', async () => {
  FakeSource.all = []
  let status = 409
  const calls: string[] = []
  const t = relayTransport('/api/gos', {
    device: 'd', EventSource: FakeSource, retryMs: 100, setTimer: () => 1, clearTimer: () => {},
    fetch: (async (url: string) => { calls.push(url); return { ok: false, status, json: async () => ({ ok: false, reason: 'no-stream' }) } as Response }) as unknown as typeof fetch,
  })
  hello(last())
  t.send({ channel: 'x', type: 'y' })
  await new Promise((r) => setImmediate(r))
  assert.equal(t.status, 'connecting')
  assert.equal(t.peers().length, 2)                                         // kept: it may resume
  t.send({ channel: 'x', type: 'y' })                                       // queued
  status = 200
  t.close()
})

const resumeOf = (es: FakeSource) => new URL(es.url, 'http://x').searchParams.get('resume')

test('relay client: `resume` carries the last peer id on a reconnection, never on the first connection', () => {
  const r = rig()
  assert.equal(resumeOf(last()), null)                       // first connection
  assert.ok(!last().url.includes('resume'))
  hello(last())
  last().fail()
  r.advance(0)                                               // the immediate attempt, during the grace period
  assert.equal(resumeOf(last()), 'S1')
  last().fail()                                              // a failed attempt: the next one still offers it
  r.advance(100)
  assert.equal(resumeOf(last()), 'S1')
  hello(last(), { resumed: true })
  last().fail()
  r.advance(0)
  assert.equal(resumeOf(last()), 'S1')
  assert.ok(last().url.includes('token=k') && last().url.includes('device=dev'))
})

test('relay client: `resume` is dropped once the state was forgotten, and follows the id the relay gave last', () => {
  const r = rig()
  hello(last())
  last().fail()
  r.advance(0)
  r.advance(5000)                                            // the grace period ends: forgotten
  assert.equal(r.t.peers().length, 0)
  last().fail()                                              // the attempt made during the grace period fails too
  r.advance(1000)
  assert.equal(resumeOf(last()), null)
  // A hello that is not a resume: the old id is forgotten, the new one is offered next time.
  hello(last())
  last().fail()
  r.advance(0)
  assert.equal(resumeOf(last()), 'S1')
  hello(last(), { self: { id: 'S2', name: 'Me', kind: 'own' }, resumed: false })
  last().fail()
  r.advance(0)
  assert.equal(resumeOf(last()), 'S2')
  // The relay announced no grace period: nothing to offer.
  hello(last(), { resume: 0 })
  last().fail()
  r.advance(100 * 2 ** 10)
  assert.equal(resumeOf(last()), null)
})

test('relay client: `closed` with reason `resumed` is ignored on the abandoned stream, and ends the state on the current one', () => {
  const r = open()
  const old = r.es
  old.fail()
  r.advance(0)
  const next = last()
  assert.notEqual(next, old)
  old.emit('closed', { reason: 'resumed' })                  // late, on the stream the client left
  assert.equal(r.t.status, 'connecting')
  assert.equal(r.t.peers().length, 2)                        // the state is still kept for the resume
  assert.deepEqual(r.events, [])
  hello(next, { resumed: true })
  assert.equal(r.t.status, 'open')
  // On the current stream it means another connection holds this id now: forget it, and do not claim it back.
  next.emit('closed', { reason: 'resumed' })
  assert.equal(r.t.status, 'connecting')
  assert.equal(r.t.peers().length, 0)
  r.advance(100)
  assert.equal(resumeOf(last()), null)
})
