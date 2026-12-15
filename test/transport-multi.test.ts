// A message to several chosen peers (`Outgoing.to` as an array): memory hub, same-origin channel, relay core, the real
// HTTP relay (with a bridged screen and the rate limiter) and the direct transport split by route.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryHub } from '../src/transport/memory.ts'
import { broadcastTransport } from '../src/transport/broadcast.ts'
import type { BroadcastChannelLike } from '../src/transport/broadcast.ts'
import { createTransportBase } from '../src/transport/base.ts'
import { directTransport } from '../src/transport/direct.ts'
import type { DirectTransportOptions } from '../src/transport/direct.ts'
import { cleanRecipients, MAX_RECIPIENTS } from '../src/transport/types.ts'
import type { Envelope, Transport, WireEnvelope } from '../src/transport/types.ts'
import { createRelayCore } from '../src/relay/core.ts'
import type { RelayCore, RelaySink } from '../src/relay/core.ts'
import { createFakeClock, createFakeRtc } from './direct-fixtures.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const collect = (t: Transport, channel = '*') => { const got: Envelope[] = []; t.on(channel, (m) => got.push(m)); return got }
const tick = () => new Promise<void>((r) => setImmediate(r))

test('multi: MAX_RECIPIENTS is 64 and cleanRecipients drops duplicates and self, refuses the unusable', () => {
  assert.equal(MAX_RECIPIENTS, 64)
  assert.deepEqual(cleanRecipients(['a', 'b', 'a', 'me'], 'me'), ['a', 'b'])
  assert.equal(cleanRecipients([], 'me'), null)
  assert.equal(cleanRecipients(['me'], 'me'), null)
  assert.equal(cleanRecipients(['a', ''], 'me'), null)
  assert.equal(cleanRecipients(['a', 3 as unknown as string], 'me'), null)
  assert.equal(cleanRecipients(Array.from({ length: 65 }, (_, i) => `p${i}`), 'me'), null)
  assert.equal(cleanRecipients(Array.from({ length: 64 }, (_, i) => `p${i}`), 'me')?.length, 64)
})

test('multi (base): what is handed to post is the clean list; one id is the string form; unusable lists post nothing', () => {
  const posted: WireEnvelope[] = []
  const base = createTransportBase({ self: { id: 'me', name: 'me', kind: 'own' }, post: (e) => { posted.push(e); return true } })
  const t = base.transport
  assert.equal(t.send({ channel: 'x', type: 'y', to: ['a', 'b', 'a', 'me'] }), true)
  assert.deepEqual(posted[0].to, ['a', 'b'])
  assert.equal(t.send({ channel: 'x', type: 'y', to: ['a', 'me', 'a'] }), true)
  assert.equal(posted[1].to, 'a')
  const n = posted.length
  assert.equal(t.send({ channel: 'x', type: 'y', to: [] }), false)
  assert.equal(t.send({ channel: 'x', type: 'y', to: ['me'] }), false)
  assert.equal(t.send({ channel: 'x', type: 'y', to: ['a', ''] }), false)
  assert.equal(t.send({ channel: 'x', type: 'y', to: Array.from({ length: 65 }, (_, i) => `p${i}`) }), false)
  assert.equal(t.send({ channel: 'x', type: 'y', to: Array.from({ length: 64 }, (_, i) => `p${i}`) }), true)
  assert.equal(posted.length, n + 1)                                 // nothing posted by the refused ones, never a broadcast
  assert.ok(posted.every((e) => e.to !== undefined))
})

test('multi (memory hub): exactly the listed peers get it, each with its own id as `to`', () => {
  const hub = createMemoryHub()
  const a = hub.join({ name: 'a', id: 'a' }), b = hub.join({ name: 'b', id: 'b' }), c = hub.join({ name: 'c', id: 'c' }), d = hub.join({ name: 'd', id: 'd' })
  const gb = collect(b), gc = collect(c), gd = collect(d), ga = collect(a)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'c'], body: 1 }), true)
  assert.deepEqual([gb.length, gc.length, gd.length, ga.length], [1, 1, 0, 0])
  assert.equal(gb[0].to, 'b'); assert.equal(gc[0].to, 'c')
  assert.equal(gb[0].from, 'a')
  // duplicates and self dropped; one element is the string form
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'b', 'a'] }), true)
  assert.equal(gb.length, 2); assert.equal(gb[1].to, 'b'); assert.equal(gc.length, 1)
  // unknown ids skipped, none reachable is false like an unknown `to`
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['c', 'nobody'] }), true)
  assert.equal(gc.length, 2)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['nobody', 'ghost'] }), false)
  // empty, self only, too many: false and nothing at all delivered (no broadcast)
  const total = () => ga.length + gb.length + gc.length + gd.length
  const before = total()
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: [] }), false)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['a'] }), false)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: Array.from({ length: 65 }, (_, i) => `p${i}`) }), false)
  assert.equal(total(), before)
})

test('multi (memory hub): a peer of another account is skipped unless bridged; the size limit is one message', () => {
  const hub = createMemoryHub({ maxBytes: 400 })
  const a = hub.join({ name: 'a', id: 'a', account: 'x' }), b = hub.join({ name: 'b', id: 'b', account: 'x' }), g = hub.join({ name: 'g', id: 'g', account: 'y' })
  const gb = collect(b), gg = collect(g)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'g'] }), true)
  assert.deepEqual([gb.length, gg.length], [1, 0])                   // g is not reachable: skipped
  hub.bridge('a', 'g')
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'g'] }), true)
  assert.deepEqual([gb.length, gg.length], [2, 1])
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['g'] }), true)
  assert.equal(gb.length, 2)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'g'], body: 'z'.repeat(400) }), false)   // too big, as a whole
})

test('multi (same-origin channel): a tab keeps only what lists it and gets `to` as itself', () => {
  const all: FakeChannel[] = []
  class FakeChannel implements BroadcastChannelLike {
    onmessage: ((ev: { data: unknown }) => void) | null = null
    name: string
    constructor(name: string) { this.name = name; all.push(this) }
    postMessage(data: unknown) { const copy = JSON.parse(JSON.stringify(data)); for (const c of all) if (c !== this) c.onmessage?.({ data: copy }) }
    close() {}
  }
  const mk = (id: string) => broadcastTransport({ id, name: id, BroadcastChannel: FakeChannel, setInterval: () => 0, clearInterval: () => {} })
  const a = mk('a'), b = mk('b'), c = mk('c'), d = mk('d')
  const gb = collect(b), gc = collect(c), gd = collect(d)
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'c'], body: 1 }), true)
  assert.deepEqual([gb.length, gc.length, gd.length], [1, 1, 0])
  assert.equal(gb[0].to, 'b'); assert.equal(gc[0].to, 'c')
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: [] }), false)
  assert.deepEqual([gb.length, gc.length, gd.length], [1, 1, 0])
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['d', 'a', 'd'] }), true)
  assert.equal(gd.length, 1); assert.equal(gd[0].to, 'd')
})

// ---- the relay core ----
interface Rec { sink: RelaySink; messages: Envelope[] }
const joinCore = (core: RelayCore, account: string, device: string) => {
  const r: Rec = { messages: [], sink: undefined as unknown as RelaySink }
  r.sink = { peers: () => {}, message: (e) => r.messages.push(e) }
  const conn = core.connect({ account, device, name: device }, r.sink)
  return { r, conn }
}

test('multi (relay core): delivered to each reachable listed peer with its own id, others skipped, counted once by the rate limiter', () => {
  let t = 0
  const core = createRelayCore({ now: () => t, rate: { messages: 3, perMs: 1000 } })
  const a = joinCore(core, 'u1', 'a'), b = joinCore(core, 'u1', 'b'), c = joinCore(core, 'u1', 'c'), x = joinCore(core, 'u2', 'x')
  const ids = [b, c, x].map((s) => s.conn.self.id)
  const res = a.conn.send({ channel: 'app:x', type: 'hi', to: ids, body: 1 })
  assert.deepEqual(res, { ok: true, delivered: 2 })                  // x is of another account, not bridged: skipped
  assert.deepEqual([b.r.messages.length, c.r.messages.length, x.r.messages.length], [1, 1, 0])
  assert.equal(b.r.messages[0].to, b.conn.self.id); assert.equal(c.r.messages[0].to, c.conn.self.id)
  // one message for the budget: three sends fit in a budget of 3
  assert.equal(a.conn.send({ channel: 'app:x', type: 'hi', to: ids }).ok, true)
  assert.equal(a.conn.send({ channel: 'app:x', type: 'hi', to: [b.conn.self.id, 'nobody'] }).ok, true)
  assert.deepEqual(a.conn.send({ channel: 'app:x', type: 'hi', to: ids }), { ok: false, reason: 'rate' })
  t = 2000
  // none reachable: as an unknown single `to`
  assert.deepEqual(a.conn.send({ channel: 'app:x', type: 'hi', to: ['nobody', x.conn.self.id] }), { ok: false, reason: 'unreachable' })
  assert.deepEqual(a.conn.send({ channel: 'app:x', type: 'hi', to: 'nobody' }), { ok: false, reason: 'unreachable' })
  // invalid lists: never a broadcast
  const n = b.r.messages.length + c.r.messages.length
  for (const to of [[], [a.conn.self.id], [''], [1], Array.from({ length: 65 }, (_, i) => `p${i}`), ['a'.repeat(201)]]) {
    t += 2000                                                       // a fresh rate window each time
    assert.deepEqual(a.conn.send({ channel: 'app:x', type: 'hi', to }), { ok: false, reason: 'invalid' }, JSON.stringify(to).slice(0, 30))
  }
  assert.equal(b.r.messages.length + c.r.messages.length, n)
  // duplicates deliver once
  t += 2000
  assert.deepEqual(a.conn.send({ channel: 'app:x', type: 'hi', to: [b.conn.self.id, b.conn.self.id] }), { ok: true, delivered: 1 })
})

test('multi (relay core): a bridged peer gets it when listed; a detached one has its own copy queued', () => {
  const core = createRelayCore({ now: () => 0 })
  const a = joinCore(core, 'u1', 'a'), b = joinCore(core, 'u1', 'b'), x = joinCore(core, 'u2', 'x')
  assert.equal(core.bridge(a.conn.self.id, x.conn.self.id), true)
  b.conn.detach()
  const res = a.conn.send({ channel: 'app:x', type: 'hi', to: [b.conn.self.id, x.conn.self.id], body: 'z' })
  assert.deepEqual(res, { ok: true, delivered: 2 })
  assert.equal(x.r.messages.length, 1); assert.equal(x.r.messages[0].to, x.conn.self.id)
  assert.equal(b.r.messages.length, 0)                               // queued, not delivered
  const again = joinCore(core, 'u1', 'b')
  assert.equal(again.conn.resumed, true)
  again.conn.ready()
  assert.equal(again.r.messages.length, 1); assert.equal(again.r.messages[0].to, b.conn.self.id)
})

// ---- the real HTTP relay ----
test('multi (http relay): three screens of one account and a bridged one of another: only the listed get it, counted once', async () => {
  try {
    const { join, relay } = await setup({ rate: { messages: 50, perMs: 60000 } })
    const a = join('u1', 'A'), b = join('u1', 'B'), c = join('u1', 'C'), g = join('u2', 'G')
    await until(() => [a, b, c, g].every((x) => x.status === 'open') && a.peers().length === 2, 'open')
    const ga = collect(a), gb = collect(b), gc = collect(c), gg = collect(g)
    assert.equal(relay.core.bridge(a.self.id, g.self.id), true)
    await until(() => a.peers().length === 3, 'bridge listed')
    assert.equal(a.send({ channel: 'app:x', type: 'to-bc', to: [b.self.id, c.self.id], body: 1 }), true)
    await until(() => gb.length === 1 && gc.length === 1, 'delivered')
    await tick()
    assert.deepEqual([gb[0].to, gc[0].to, ga.length, gg.length], [b.self.id, c.self.id, 0, 0])
    assert.equal(a.send({ channel: 'app:x', type: 'to-bg', to: [b.self.id, g.self.id], body: 2 }), true)
    await until(() => gb.length === 2 && gg.length === 1, 'bridged one listed')
    assert.equal(gg[0].to, g.self.id); assert.equal(gg[0].type, 'to-bg')
    assert.equal(gc.length, 1)
    // an unusable list never reaches the wire
    assert.equal(a.send({ channel: 'app:x', type: 'bad', to: [] }), false)
    await tick(); await new Promise((r) => setTimeout(r, 30))
    assert.deepEqual([ga.length, gb.length, gc.length, gg.length], [0, 2, 1, 1])
  } finally { await teardown() }
})

test('multi (http relay): one POST is one message for the rate limit, whatever the number of recipients', async () => {
  try {
    const { join, origin } = await setup({ rate: { messages: 3, perMs: 60000 } })
    const a = join('u1', 'A', { device: 'dev' }), b = join('u1', 'B'), c = join('u1', 'C')
    await until(() => [a, b, c].every((x) => x.status === 'open') && a.peers().length === 2, 'open')
    const gb = collect(b), gc = collect(c)
    const post = (to: unknown) => fetch(`${origin}/api/gos/send?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: 'dev', channel: 'x', type: 'y', to }) })
    const codes: number[] = []
    for (let i = 0; i < 4; i++) codes.push((await post([b.self.id, c.self.id])).status)
    assert.deepEqual(codes, [200, 200, 200, 429])                    // 6 deliveries in 3 messages
    await until(() => gb.length === 3 && gc.length === 3, 'three each')
  } finally { await teardown() }
})

test('multi (http relay): invalid and unreachable lists get the answers of a single `to`', async () => {
  try {
    const { join, origin } = await setup()
    const a = join('u1', 'A', { device: 'dev' }), b = join('u1', 'B')
    await until(() => a.status === 'open' && b.status === 'open' && a.peers().length === 1, 'open')
    const gb = collect(b)
    const post = async (to: unknown) => { const r = await fetch(`${origin}/api/gos/send?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: 'dev', channel: 'x', type: 'y', to }) }); return [r.status, ((await r.json()) as { reason?: string }).reason] }
    assert.deepEqual(await post(['nobody']), await post('nobody'))
    assert.equal((await post([]))[0], 400)
    assert.equal((await post([5]))[0], 400)
    await tick()
    assert.equal(gb.length, 0)
  } finally { await teardown() }
})

// ---- the direct transport ----
function world() {
  const traffic: Envelope[] = []
  const hub = createMemoryHub({ manual: true, drop: (env) => { traffic.push(env); return false } })
  const rtc = createFakeRtc(), clock = createFakeClock()
  const baseSends: { channel: string; to: unknown }[] = []         // what the direct transports hand to their base, as calls
  const mk = (id: string, over: DirectTransportOptions = {}) => {
    const base = hub.join({ name: id, id })
    const orig = base.send.bind(base)
    base.send = (m) => { if (m.channel !== 'signal') baseSends.push({ channel: m.channel, to: m.to }); return orig(m) }
    return directTransport(base, { RTCPeerConnection: rtc.Ctor, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, ...over })
  }
  const pump = async () => { for (let i = 0; i < 60; i++) { await tick(); if (hub.flush() === 0) { await tick(); if (hub.pending === 0) return } } assert.fail('never settled') }
  return { hub, rtc, mk, pump, traffic, baseSends }
}

test('multi (direct): split by route: direct to the listed peers with a channel, the rest in ONE message through the base', async () => {
  const w = world()
  const a = w.mk('a'), b = w.mk('b'), c = w.mk('c', { RTCPeerConnection: undefined }), d = w.mk('d', { RTCPeerConnection: undefined }), e = w.mk('e')
  const [gb, gc, gd, ge] = [b, c, d, e].map((t) => collect(t, 'app:x'))
  await w.pump()
  assert.equal(a.route('b'), 'direct'); assert.equal(a.route('e'), 'direct'); assert.equal(a.route('c'), 'relay')
  const n = w.traffic.length
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'c', 'd'], body: 1 }), true)
  await w.pump()
  assert.deepEqual([gb.length, gc.length, gd.length, ge.length], [1, 1, 1, 0])
  assert.equal(gb[0].to, 'b'); assert.equal(gc[0].to, 'c'); assert.equal(gd[0].to, 'd')
  const sent = w.traffic.slice(n)
  assert.deepEqual(sent.map((m) => m.to).sort(), ['c', 'd'])         // one copy each
  assert.deepEqual(w.baseSends, [{ channel: 'app:x', to: ['c', 'd'] }])   // ... from ONE call of the base
  // every listed peer direct: nothing on the base
  const m = w.traffic.length
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['b', 'e'] }), true)
  await w.pump()
  assert.equal(w.traffic.length, m); assert.equal(gb.length, 2); assert.equal(ge.length, 1)
  // none direct: the base alone, one message
  assert.equal(a.send({ channel: 'app:x', type: 'hi', to: ['c', 'd'] }), true)
  await w.pump()
  assert.equal(w.traffic.length, m + 2); assert.deepEqual([gc.length, gd.length, gb.length], [2, 2, 2])
})

test('multi (direct): unusable lists send nothing; the channel rules and the size limit are kept', async () => {
  const w = world()
  const a = w.mk('a', { channels: ['app:direct'] }), b = w.mk('b'), c = w.mk('c', { RTCPeerConnection: undefined })
  const gb = collect(b), gc = collect(c)
  await w.pump()
  assert.equal(a.route('b'), 'direct')
  const n = w.traffic.length
  assert.equal(a.send({ channel: 'app:direct', type: 'x', to: [] }), false)
  assert.equal(a.send({ channel: 'app:direct', type: 'x', to: ['a'] }), false)
  assert.equal(a.send({ channel: 'app:direct', type: 'x', to: Array.from({ length: 65 }, (_, i) => `p${i}`) }), false)
  assert.equal(a.send({ channel: 'signal', type: 'x', to: ['b', 'c'] }), false)
  await w.pump()
  assert.equal(w.traffic.length, n); assert.equal(gb.length + gc.length, 0)
  // a channel that may not go direct goes through the base, for every listed peer
  assert.equal(a.send({ channel: 'app:other', type: 'x', to: ['b', 'c'] }), true)
  await w.pump()
  assert.deepEqual(w.baseSends, [{ channel: 'app:other', to: ['b', 'c'] }])   // one base message, listing both
  assert.deepEqual([gb.length, gc.length, gb[0].to, gc[0].to], [1, 1, 'b', 'c'])
  // too big for the base: refused as a whole
  assert.equal(a.send({ channel: 'app:direct', type: 'x', to: ['b', 'c'], body: 'z'.repeat(300 * 1024) }), false)
  // a listed peer with no path and unknown ids: reported like the base does
  assert.equal(a.send({ channel: 'app:other', type: 'x', to: ['nobody'] }), false)
})
