import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryHub } from '../src/transport/memory.ts'
import { CHANNEL_SIGNAL, directTransport } from '../src/transport/direct.ts'
import type { DirectTransport, DirectTransportOptions, RTCPeerConnectionCtor } from '../src/transport/direct.ts'
import type { Envelope, Transport } from '../src/transport/types.ts'
import { createFakeClock, createFakeRtc } from './direct-fixtures.ts'

const tick = () => new Promise<void>((r) => setImmediate(r))

function world(hubOpts: { account?: boolean } = {}) {
  const traffic: Envelope[] = []
  const hub = createMemoryHub({ manual: true, drop: (env) => { traffic.push(env); return false } })
  const rtc = createFakeRtc()
  const clock = createFakeClock()
  const made: DirectTransport[] = []
  const mk = (id: string, over: DirectTransportOptions = {}, join: { account?: string } = {}): DirectTransport => {
    const t = directTransport(hub.join({ name: id, id, ...join }), { RTCPeerConnection: rtc.Ctor, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, ...over })
    made.push(t)
    return t
  }
  /** Runs the relay and the fake network until nothing moves. */
  const pump = async () => {
    for (let i = 0; i < 60; i++) {
      await tick()
      if (hub.flush() === 0) { await tick(); if (hub.pending === 0) return }
    }
    assert.fail('pump: never settled')
  }
  const app = () => traffic.filter((e) => e.channel !== CHANNEL_SIGNAL)
  void hubOpts
  return { hub, rtc, clock, mk, pump, traffic, app, made }
}
const collect = (t: Transport, channel = '*') => { const got: Envelope[] = []; t.on(channel, (m) => got.push(m)); return got }

test('direct: without RTCPeerConnection it is a pass-through of the base', async () => {
  const w = world()
  const saved = (globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection
  delete (globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection
  try {
    const a = directTransport(w.hub.join({ name: 'a', id: 'a' }))
    const b = directTransport(w.hub.join({ name: 'b', id: 'b' }))
    const got = collect(b)
    assert.equal(a.send({ channel: 'app:x', type: 'ping', to: 'b' }), true)
    await w.pump()
    assert.equal(got.length, 1)
    assert.equal(w.traffic.length, 1)
    assert.equal(a.route('b'), 'relay')
    assert.deepEqual(a.routes(), { b: 'relay' })
    assert.equal(w.rtc.instances.length, 0)
    a.close(); b.close()
  } finally { if (saved !== undefined) (globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection = saved }
})

test('direct: two screens end up direct, and addressed messages leave the base', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b')
  const routes: string[] = []
  a.onRoute((id, r) => routes.push(`${id}:${r}`))
  const gotB = collect(b, 'app:x'); const gotA = collect(a)
  assert.equal(a.route('b'), 'relay')
  await w.pump()
  assert.equal(a.route('b'), 'direct'); assert.equal(b.route('a'), 'direct')
  assert.deepEqual(a.routes(), { b: 'direct' })
  assert.deepEqual(routes, ['b:direct'])
  assert.equal(w.rtc.instances.length, 2)                // one connection per side
  const before = w.traffic.length
  assert.equal(a.send({ channel: 'app:x', type: 'move', to: 'b', body: { x: 1 } }), true)
  assert.equal(b.send({ channel: 'app:x', type: 'back', to: 'a' }), true)
  await w.pump()
  assert.equal(w.traffic.length, before)                 // nothing went through the hub
  assert.equal(gotB.length, 1)
  assert.deepEqual(gotB[0], { v: 1, channel: 'app:x', type: 'move', from: 'a', to: 'b', body: { x: 1 }, t: gotB[0].t })
  assert.equal(gotA.length, 1)                           // delivered once to '*' as well
  assert.equal(gotA[0].type, 'back')
  assert.equal(gotA.some((m) => m.channel === CHANNEL_SIGNAL), false)
})

test('direct: the contract still holds through the wrapper', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b')
  await w.pump()
  assert.equal(a.self.id, 'a')
  assert.equal(a.status, 'open')
  const p = a.peers()
  assert.equal(a.peers(), p)                             // same array until it changes
  assert.deepEqual(p.map((x) => x.id), ['b'])
  const seen: string[] = []
  a.onPeers((l) => seen.push(l.map((x) => x.name).join()))
  b.update({ name: 'B2' })
  assert.deepEqual(seen, ['B2'])
  assert.notEqual(a.peers(), p)
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'a' }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'nobody' }), false)
  assert.equal(a.send({ channel: '', type: 'y' }), false)
  const loop: Record<string, unknown> = {}; loop.self = loop
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'b', body: loop }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'b' }), true)
  const got = collect(b, 'x'); const off = b.on('x', () => { throw new Error('x') })
  off()
  await w.pump()
  assert.equal(got.length, 1)
  assert.equal(a.send({ channel: CHANNEL_SIGNAL, type: 'offer', to: 'b' }), false)   // reserved
  const statuses: string[] = []
  a.onStatus((s) => statuses.push(s))
  a.close()
  assert.deepEqual(statuses, ['closed'])
  assert.equal(a.send({ channel: 'x', type: 'y' }), false)
  assert.equal(a.status, 'closed')
})

test('direct: a broadcast reaches each peer exactly once, with one that cannot go direct', async () => {
  assert.equal((globalThis as { RTCPeerConnection?: unknown }).RTCPeerConnection, undefined)
  const w = world()
  const a = w.mk('a'); const b = w.mk('b'); const c = w.mk('c', { RTCPeerConnection: undefined })   // c has no WebRTC
  const ga = collect(a), gb = collect(b), gc = collect(c)
  await w.pump()
  assert.equal(a.route('b'), 'direct'); assert.equal(a.route('c'), 'relay')
  const before = w.traffic.length
  assert.equal(a.send({ channel: 'app:x', type: 'hi', body: 1 }), true)
  await w.pump()
  assert.equal(gb.length, 1); assert.equal(gc.length, 1); assert.equal(ga.length, 0)
  assert.equal(w.traffic.length - before, 1)             // only c's copy used the hub
  assert.equal(w.traffic[w.traffic.length - 1].to, 'c')
  assert.equal(gb[0].to, undefined)                      // direct: a broadcast stays a broadcast
  // a peer without a path to anyone gets a plain base broadcast: one envelope per receiver, no more
  const w3 = world()
  w3.rtc.mode = 'stall'
  const p = w3.mk('a'); const q = w3.mk('b'); const r = w3.mk('c')
  const gq = collect(q), gr = collect(r)
  await w3.pump()
  const n = w3.traffic.length
  assert.equal(p.send({ channel: 'app:x', type: 'one' }), true)
  await w3.pump()
  assert.equal(w3.traffic.length - n, 2)
  assert.equal(gq.length, 1); assert.equal(gr.length, 1)
  assert.equal(w3.traffic[n].to, undefined)
})

test('direct: a broadcast with every peer direct uses no hub traffic', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b'); const c = w.mk('c')
  const gb = collect(b), gc = collect(c)
  await w.pump()
  assert.deepEqual(a.routes(), { b: 'direct', c: 'direct' })
  const before = w.traffic.length
  assert.equal(a.send({ channel: 'app:x', type: 'all' }), true)
  await w.pump()
  assert.equal(w.traffic.length, before)
  assert.equal(gb.length, 1); assert.equal(gc.length, 1)
})

test('direct: `from` cannot be forged over the channel, and junk is ignored', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b')
  const got = collect(b)
  const errors: unknown[] = []
  const saved = console.error; console.error = (e: unknown) => errors.push(e)
  try {
    await w.pump()
    const ch = w.rtc.instances.find((p) => p.channel?.readyState === 'open' && p.n === 0)?.channel
    assert.ok(ch)
    const raw = (o: unknown) => ch.send(typeof o === 'string' ? o : JSON.stringify(o))
    raw({ v: 1, channel: 'app:x', type: 'forged', from: 'c', to: 'zzz', body: 1, t: 5 })
    raw({ v: 1, channel: 'app:x', type: 'late', body: 2, t: 'soon' })
    raw({ v: 1, channel: 'app:x', type: 'nan', body: 3, t: null })
    raw({ v: 1, channel: CHANNEL_SIGNAL, type: 'offer', body: {}, t: 1 })
    raw({ v: 2, channel: 'app:x', type: 'v2', body: 1, t: 1 })
    raw({ v: 1, channel: 'app:x', type: 'nobody' , t: 1 })
    raw('not json'); raw('[1]'); raw('null'); raw('x'.repeat(300 * 1024))
    ch.twin?.onmessage?.({ data: 42 })
    ch.onmessage?.({ data: 42 })
    await tick()
    const mine = got.map((m) => [m.type, m.from, m.to, m.t])
    assert.deepEqual(mine.slice(0, 1), [['forged', 'a', 'b', 5]])
    assert.equal(got[1].type, 'late'); assert.equal(got[1].t, w.clock.now()); assert.equal(got[1].to, undefined)
    assert.equal(got[2].t, w.clock.now())
    assert.equal(got.length, 3)
    assert.equal(errors.length, 0)
    void a
  } finally { console.error = saved }
})

test('direct: big messages, disallowed channels and a buffer that is full use the base', async () => {
  const w = world()
  const a = w.mk('a', { channels: ['app:fast'], maxDirectBytes: 200 }); const b = w.mk('b')
  const got = collect(b)
  await w.pump()
  const before = w.traffic.length
  a.send({ channel: 'app:fast', type: 'ok', to: 'b' })
  await w.pump()
  assert.equal(w.traffic.length, before)
  a.send({ channel: 'app:slow', type: 'x', to: 'b' })
  a.send({ channel: 'app:fast', type: 'big', to: 'b', body: 'z'.repeat(500) })
  await w.pump()
  assert.equal(w.traffic.length, before + 2)
  assert.deepEqual(got.map((m) => m.type).sort(), ['big', 'ok', 'x'])
  const fn = w.mk('c', { channels: (ch) => ch.startsWith('app:f') }); void fn
  const ch = w.rtc.instances.find((p) => p.n === 0)?.channel
  assert.ok(ch)
  ch.bufferedAmount = 10 * 1024 * 1024
  a.send({ channel: 'app:fast', type: 'full', to: 'b' })
  await w.pump()
  assert.ok(got.some((m) => m.type === 'full'))
  assert.equal(w.traffic.filter((e) => e.type === 'full').length, 1)
})

test('direct: signalling never reaches on(*) or on(signal), on either side', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b')
  const all = collect(a), allB = collect(b), sig = collect(b, CHANNEL_SIGNAL)
  await w.pump()
  assert.ok(w.traffic.some((e) => e.channel === CHANNEL_SIGNAL))
  assert.deepEqual([all.length, allB.length, sig.length], [0, 0, 0])
})

test('direct: failure and timeout stay on the relay, then try again after retryMs', async () => {
  const w = world()
  w.rtc.mode = 'fail'
  const a = w.mk('a', { connectTimeoutMs: 1000, retryMs: 5000 }); const b = w.mk('b', { connectTimeoutMs: 1000, retryMs: 5000 })
  const got = collect(b)
  await w.pump()
  assert.equal(a.route('b'), 'relay')
  assert.equal(w.rtc.live.length, 0)                     // the failed attempt was closed
  a.send({ channel: 'app:x', type: 'still', to: 'b' }); await w.pump()
  assert.equal(got.length, 1)
  w.rtc.mode = 'ok'
  w.clock.advance(4999); await w.pump()
  assert.equal(w.rtc.instances.length, 2)                // not yet
  w.clock.advance(1); await w.pump()
  assert.equal(a.route('b'), 'direct')
  // a stalled attempt times out
  const w2 = world()
  w2.rtc.mode = 'stall'
  const c = w2.mk('a', { connectTimeoutMs: 1000, retryMs: 5000 }); w2.mk('b', { connectTimeoutMs: 1000, retryMs: 5000 })
  await w2.pump()
  assert.equal(w2.rtc.live.length, 2)
  w2.clock.advance(1000); await w2.pump()
  assert.equal(w2.rtc.live.length, 0)
  assert.equal(c.route('b'), 'relay')
  assert.equal(w2.clock.pending, 1)                      // only the retry waits
  w2.rtc.mode = 'ok'
  w2.clock.advance(5000); await w2.pump()
  assert.equal(c.route('b'), 'direct')
  assert.equal(w2.clock.pending, 0)
})

test('direct: a closed channel falls back at once, and a messages sent then use the base', async () => {
  const w = world()
  const a = w.mk('a', { retryMs: 100 }); const b = w.mk('b', { retryMs: 100 })
  const routes: string[] = []
  a.onRoute((id, r) => routes.push(r)); b.onRoute((id, r) => routes.push(r))
  const got = collect(b)
  await w.pump()
  w.rtc.instances[1].channel?.close()                    // the answerer's end dies
  await tick()
  assert.equal(a.route('b'), 'relay'); assert.equal(b.route('a'), 'relay')
  assert.deepEqual(routes, ['direct', 'direct', 'relay', 'relay'])
  const before = w.traffic.length
  a.send({ channel: 'app:x', type: 'now', to: 'b' }); await w.pump()
  assert.equal(w.traffic.length, before + 1); assert.equal(got.length, 1)
  w.clock.advance(100); await w.pump()
  assert.equal(a.route('b'), 'direct')
})

test('direct: a peer that leaves is cleaned up, and a base reconnection starts again', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b')
  const routes: string[] = []
  a.onRoute((id, r) => routes.push(`${id}:${r}`))
  await w.pump()
  b.close()
  assert.equal(a.route('b'), 'relay')
  assert.deepEqual(routes, ['b:direct', 'b:relay'])
  assert.equal(w.rtc.live.length, 0)
  assert.equal(w.clock.pending, 0)
  assert.deepEqual(a.routes(), {})
  // a rejoin with another id: a fresh attempt
  const b2 = w.mk('c')
  await w.pump()
  assert.equal(a.route('c'), 'direct'); void b2
  assert.equal(w.clock.pending, 0)
})

test('direct: when the base goes back to connecting everything is dropped, and it starts again at open', async () => {
  const w = world()
  const a = w.mk('a'); w.mk('b')
  await w.pump()
  // a fake base whose status we drive
  const hub2 = createMemoryHub({ manual: true })
  const inner = hub2.join({ name: 'a', id: 'a' }); hub2.join({ name: 'b', id: 'b' })
  let status: Transport['status'] = 'open'
  const fns = new Set<(s: Transport['status']) => void>()
  const flaky: Transport = { ...inner, get self() { return inner.self }, get status() { return status }, peers: () => (status === 'open' ? inner.peers() : []), onStatus: (f) => { fns.add(f); return () => { fns.delete(f) } },
    send: (m) => inner.send(m), on: (c, f) => inner.on(c, f), onPeers: (f) => inner.onPeers(f), update: (p) => inner.update(p), close: () => inner.close() }
  const rtc = createFakeRtc(); const clock = createFakeClock()
  const d = directTransport(flaky, { RTCPeerConnection: rtc.Ctor, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  assert.equal(rtc.live.length, 1)                       // peers already there at creation are tried
  status = 'connecting'; for (const f of fns) f(status)
  assert.equal(rtc.live.length, 0)
  status = 'open'; for (const f of fns) f(status)
  assert.equal(rtc.live.length, 1)                       // a new attempt (a < b)
  assert.equal(rtc.instances.length, 2)
  d.close()
  assert.equal(rtc.live.length, 0)
  void a
})

test('direct: a base that is connecting with its peers still listed (a resume attempt) keeps the channels, and open again changes nothing', async () => {
  const hub2 = createMemoryHub({ manual: true })
  const inner = hub2.join({ name: 'a', id: 'a' }); hub2.join({ name: 'b', id: 'b' })
  let status: Transport['status'] = 'open'
  let listed = true
  const fns = new Set<(s: Transport['status']) => void>()
  const resuming: Transport = { ...inner, get self() { return inner.self }, get status() { return status }, peers: () => (listed ? inner.peers() : []), onStatus: (f) => { fns.add(f); return () => { fns.delete(f) } },
    send: (m) => inner.send(m), on: (c, f) => inner.on(c, f), onPeers: (f) => inner.onPeers(f), update: (p) => inner.update(p), close: () => inner.close() }
  const rtc = createFakeRtc(); const clock = createFakeClock()
  const d = directTransport(resuming, { RTCPeerConnection: rtc.Ctor, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  assert.equal(rtc.live.length, 1)
  const states = () => { for (const f of fns) f(status) }
  status = 'connecting'; states()
  assert.equal(rtc.live.length, 1)                       // kept: the same peers may come back as they were
  status = 'open'; states()
  assert.equal(rtc.live.length, 1)
  assert.equal(rtc.instances.length, 1)                  // and no new attempt
  status = 'connecting'; listed = false; states()        // the resume failed: the peers are emptied
  assert.equal(rtc.live.length, 0)
  d.close()
})

test('direct: glare. An offer from the larger id loses against our own attempt; a new offer replaces an old one', async () => {
  const hub = createMemoryHub({ manual: true })
  const rtc = createFakeRtc(); rtc.mode = 'stall'
  const clock = createFakeClock()
  const opts = { RTCPeerConnection: rtc.Ctor, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer }
  const rawA = hub.join({ name: 'a', id: 'a' }); const rawB = hub.join({ name: 'b', id: 'b' })
  const da = directTransport(rawA, opts)
  await tick()
  assert.equal(rtc.live.length, 1)                       // a's own attempt
  rawB.send({ channel: CHANNEL_SIGNAL, type: 'offer', to: 'a', body: { sid: 'b.1', sdp: { type: 'offer', sdp: 'fake:0' } } })
  hub.flush(); await tick()
  assert.equal(rtc.instances.length, 1)                  // a keeps its own attempt: nothing answered
  da.close()
  // the larger side holds an attempt and the smaller one offers again: the newest offer wins
  const hub2 = createMemoryHub({ manual: true })
  const rtc2 = createFakeRtc(); rtc2.mode = 'stall'
  const clock2 = createFakeClock()
  const rawB2 = hub2.join({ name: 'b', id: 'b' }); const rawA2 = hub2.join({ name: 'a', id: 'a' })
  const db = directTransport(rawB2, { RTCPeerConnection: rtc2.Ctor, now: clock2.now, setTimer: clock2.setTimer, clearTimer: clock2.clearTimer })
  for (const sid of ['a.1', 'a.2']) {
    rawA2.send({ channel: CHANNEL_SIGNAL, type: 'offer', to: 'b', body: { sid, sdp: { type: 'offer', sdp: 'fake:0' } } })
    hub2.flush(); await tick()
  }
  assert.equal(rtc2.instances.length, 2)
  assert.equal(rtc2.live.length, 1)                      // the first attempt was replaced and closed
  db.close()
  assert.equal(rtc2.live.length, 0)
  assert.equal(clock2.pending, 0)
})

test('direct: stale or unexpected signals are ignored without throwing', async () => {
  const hub = createMemoryHub({ manual: true })
  const rtc = createFakeRtc()
  const clock = createFakeClock()
  const baseA = hub.join({ name: 'a', id: 'a' }); const baseB = hub.join({ name: 'b', id: 'b' })
  const da = directTransport(baseA, { RTCPeerConnection: rtc.Ctor, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  await tick()
  const send = (type: string, body: unknown) => { baseB.send({ channel: CHANNEL_SIGNAL, type, to: 'a', body }); hub.flush() }
  send('answer', { sid: 'wrong', sdp: { type: 'answer', sdp: 'fake:0' } })
  send('answer', 'junk'); send('candidate', { sid: 'a.1', candidate: 5 }); send('offer', { sid: 'b.1', sdp: 5 }); send('what', {})
  send('candidate', { sid: 'nope', candidate: { candidate: 'cand:1' } })
  await tick()
  assert.equal(da.route('b'), 'relay')
  assert.equal(rtc.live.length, 1)
  da.close()
})

test('direct: `kinds` decides who is tried; a bridge peer is not by default', async () => {
  const w = world()
  const a = w.mk('a', {}, { account: 'one' }); const b = w.mk('b', {}, { account: 'two' })
  w.hub.bridge('a', 'b')
  await w.pump()
  assert.equal(w.rtc.instances.length, 0)
  assert.equal(a.route('b'), 'relay')
  const w2 = world()
  const c = w2.mk('a', { kinds: ['own', 'bridge'] }, { account: 'one' }); w2.mk('b', { kinds: ['bridge'] }, { account: 'two' })
  w2.hub.bridge('a', 'b')
  await w2.pump()
  assert.equal(c.route('b'), 'direct')
  w2.hub.bridge('a', 'b', false)                         // the bridge closes: the path goes with it
  assert.equal(c.route('b'), 'relay')
  assert.equal(w2.rtc.live.length, 0)
  void b
})

test('direct: ice servers reach the connection; the default is none', async () => {
  const w = world()
  w.mk('a'); w.mk('b', { iceServers: [{ urls: 'stun:example.test' }] })
  assert.deepEqual(w.rtc.instances[0].config, { iceServers: [] })
})

test('direct: close() leaves nothing behind', async () => {
  const w = world()
  const a = w.mk('a'); const b = w.mk('b'); const c = w.mk('c')
  await w.pump()
  assert.equal(w.rtc.openChannels, 6)
  a.send({ channel: 'x', type: 'y' })
  const closedRoutes: string[] = []
  a.onRoute((id, r) => closedRoutes.push(`${id}:${r}`))
  a.close()
  assert.deepEqual(closedRoutes.sort(), ['b:relay', 'c:relay'])
  await w.pump()
  assert.equal(a.status, 'closed')
  assert.equal(w.clock.pending, 0)
  assert.equal(b.route('a'), 'relay')                    // the peer saw the channel close
  assert.equal(c.route('a'), 'relay')
  a.close()                                              // twice is fine
  b.close(); c.close()
  await w.pump()
  assert.equal(w.rtc.live.length, 0)
  assert.equal(w.clock.pending, 0)
})

test('direct: a failing RTCPeerConnection constructor never throws out', async () => {
  const hub = createMemoryHub({ manual: true })
  const saved = console.error; console.error = () => {}
  try {
    const a = directTransport(hub.join({ name: 'a', id: 'a' }), { RTCPeerConnection: (class { constructor() { throw new Error('no') } }) as unknown as RTCPeerConnectionCtor })
    hub.join({ name: 'b', id: 'b' })
    await tick()
    assert.equal(a.route('b'), 'relay')
    a.close()
  } finally { console.error = saved }
})

test('direct: the real DOM class fits the structural type', () => {
  const ctor: RTCPeerConnectionCtor | undefined = (globalThis as { RTCPeerConnection?: typeof RTCPeerConnection }).RTCPeerConnection
  assert.ok(ctor === undefined || typeof ctor === 'function')
})
