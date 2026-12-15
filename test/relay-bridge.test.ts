import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRelayCore } from '../src/relay/core.ts'
import type { BridgeEvent, BridgeOptions, RelayCore, RelaySink } from '../src/relay/core.ts'
import { BRIDGE_CODE_ALPHABET } from '../src/transport/bridge.ts'
import type { Envelope, Peer } from '../src/transport/types.ts'

interface Rec { sink: RelaySink; peers: Peer[][]; messages: Envelope[]; bridge: BridgeEvent[] }
const clock = { t: 1000 }
const mk = (bridge?: BridgeOptions) => createRelayCore({ now: () => clock.t, bridge })
const join = (core: RelayCore, account: string, device: string, extra: { address?: string; meta?: Record<string, unknown>; name?: string } = {}) => {
  const r: Rec = { peers: [], messages: [], bridge: [], sink: undefined as unknown as RelaySink }
  r.sink = { peers: (l) => r.peers.push(l), message: (e) => r.messages.push(e), bridge: (e) => r.bridge.push(e) }
  const conn = core.connect({ account, device, name: extra.name ?? device, meta: extra.meta, address: extra.address }, r.sink)
  return { r, conn }
}
type Screen = ReturnType<typeof join>
const code = (s: Screen) => { const o = s.conn.bridge.offer(); assert.ok(o.ok); return o.ok ? o.code : '' }
const pair2 = (core: RelayCore) => {
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const j = b.conn.bridge.join(code(a))
  assert.ok(j.ok)
  assert.equal(a.conn.bridge.accept(j.ok ? j.id : ''), true)
  return { a, b }
}
const names = (s: Screen) => s.conn.peers().map((p) => `${p.name}:${p.kind}`).sort()

test('bridge code: six characters of an unambiguous alphabet, one live code per connection, a new call replaces it', () => {
  clock.t = 1000
  const core = mk()
  const a = join(core, 'u1', 'a')
  const first = a.conn.bridge.offer()
  assert.ok(first.ok && first.code.length === 6 && [...first.code].every((c) => BRIDGE_CODE_ALPHABET.includes(c)))
  assert.ok(first.ok && first.expires === 1000 + 5 * 60_000)
  for (const bad of ['0', 'O', '1', 'I', 'L']) assert.ok(!BRIDGE_CODE_ALPHABET.includes(bad))
  const second = a.conn.bridge.offer()
  assert.ok(second.ok && first.ok && second.code !== first.code)
  assert.equal(core.stats().codes, 1)
  const b = join(core, 'u2', 'b')
  assert.deepEqual(b.conn.bridge.join(first.ok ? first.code : ''), { ok: false, reason: 'unknown' })      // replaced: dead
  assert.equal(b.conn.bridge.join(second.ok ? second.code : '').ok, true)
})

test('bridge code: expires, is single use, and is compared without case, spaces or dashes', () => {
  clock.t = 1000
  const core = mk({ codeMs: 1000 })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const c = code(a)
  clock.t += 1000
  assert.deepEqual(b.conn.bridge.join(c), { ok: false, reason: 'unknown' })
  assert.equal(core.stats().codes, 0)
  const d = code(a)
  const messy = ` ${d.slice(0, 3).toLowerCase()}-${d.slice(3).toLowerCase()} `
  const r = b.conn.bridge.join(messy)
  assert.equal(r.ok, true)
  const x = join(core, 'u3', 'x')
  assert.deepEqual(x.conn.bridge.join(d), { ok: false, reason: 'unknown' })        // used
  assert.equal(core.stats().codes, 0)
  // Swept without anyone using it.
  code(a)
  assert.equal(core.stats().codes, 1)
  core.sweep(clock.t + 1000)
  assert.equal(core.stats().codes, 0)
})

test('bridge code: dies with its connection', () => {
  const core = mk()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const c = code(a)
  a.conn.close()
  assert.equal(core.stats().codes, 0)
  assert.deepEqual(b.conn.bridge.join(c), { ok: false, reason: 'unknown' })
  assert.deepEqual(a.conn.bridge.offer(), { ok: false, reason: 'closed' })
})

test('bridge join: the same account is refused and keeps the code; a wrong code says nothing more and is rate limited', () => {
  clock.t = 1000
  const core = mk()
  const a = join(core, 'u1', 'a')
  const a2 = join(core, 'u1', 'a2')
  const b = join(core, 'u2', 'b')
  const c = code(a)
  assert.deepEqual(a2.conn.bridge.join(c), { ok: false, reason: 'own' })
  assert.equal(core.stats().codes, 1)
  assert.deepEqual(a.r.bridge, [])
  // Wrong, malformed, expired-looking: all the same answer.
  for (const bad of ['ZZZZZZ', '', 'AB', 'O0O0O0', 'x'.repeat(200)]) { clock.t += 1; assert.deepEqual(b.conn.bridge.join(bad), { ok: false, reason: 'unknown' }) }
  assert.deepEqual(b.conn.bridge.join('ZZZZZZ'), { ok: false, reason: 'rate' })    // 5 attempts a minute: the sixth is refused, even for a right code
  assert.deepEqual(b.conn.bridge.join(c), { ok: false, reason: 'rate' })
  clock.t += 60_000
  assert.equal(b.conn.bridge.join(c).ok, true)
})

test('bridge join: unknown says the same for a wrong code, an expired code and a used one', () => {
  const core = mk({ codeMs: 10 })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const old = code(a)
  clock.t += 10
  const results = [b.conn.bridge.join('ZZZZZZ'), b.conn.bridge.join(old)]
  assert.deepEqual(results, [{ ok: false, reason: 'unknown' }, { ok: false, reason: 'unknown' }])
})

test('bridge: the asker learns nothing before acceptance, the asked side sees the name and meta only', () => {
  clock.t = 1000
  const core = mk()
  const a = join(core, 'u1', 'mac-secret-device', { name: 'Owner Mac', meta: { w: 1 } })
  const a2 = join(core, 'u1', 'second')
  const b = join(core, 'u2', 'b', { name: 'Visitor', meta: { app: '1.0' } })
  const j = b.conn.bridge.join(code(a))
  assert.ok(j.ok)
  assert.deepEqual(j, { ok: true, id: j.ok ? j.id : '' })       // nothing about the owner
  assert.deepEqual(a.r.bridge, [{ type: 'request', id: j.ok ? j.id : '', from: { name: 'Visitor', meta: { app: '1.0' } } }])
  assert.deepEqual(a2.r.bridge, [])                              // only the connection that offered
  assert.deepEqual(b.conn.peers(), [])
  assert.deepEqual(a.conn.peers().map((p) => p.name), ['second'])
  assert.deepEqual(b.conn.send({ channel: 'x', type: 'y', to: a.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', to: b.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.equal(core.stats().requests, 1)
})

test('bridge request: accept opens it for the two connections only, both ways, and both are told', () => {
  clock.t = 1000
  const core = mk()
  const a = join(core, 'u1', 'a', { name: 'A' })
  const a2 = join(core, 'u1', 'a2', { name: 'A2' })
  const b = join(core, 'u2', 'b', { name: 'B' })
  const b2 = join(core, 'u2', 'b2', { name: 'B2' })
  const j = b.conn.bridge.join(code(a))
  const id = j.ok ? j.id : ''
  assert.equal(b.conn.bridge.accept(id), false)                  // not the asked side
  assert.equal(a2.conn.bridge.accept(id), false)                 // not another device of the account
  assert.equal(a.conn.bridge.accept('nope'), false)
  assert.equal(a.conn.bridge.accept(id), true)
  assert.equal(a.conn.bridge.accept(id), false)                  // answered once
  assert.deepEqual(names(a), ['A2:own', 'B:bridge'])
  assert.deepEqual(names(b), ['A:bridge', 'B2:own'])
  assert.deepEqual(names(a2), ['A:own'])                         // the other devices of the asked account see nothing of B
  assert.deepEqual(names(b2), ['B:own'])
  assert.deepEqual(a.r.bridge.at(-1), { type: 'opened', peer: { id: b.conn.self.id, name: 'B', kind: 'bridge' } })
  assert.deepEqual(b.r.bridge, [{ type: 'opened', peer: { id: a.conn.self.id, name: 'A', kind: 'bridge' } }])
  assert.deepEqual(a2.r.bridge, [])
  assert.deepEqual(a.r.peers.at(-1)?.map((p) => p.name).sort(), ['A2', 'B'])
  // Both ways, only between the two.
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'hi', to: b.conn.self.id }), { ok: true, delivered: 1 })
  assert.deepEqual(b.conn.send({ channel: 'x', type: 'hi', to: a.conn.self.id }), { ok: true, delivered: 1 })
  assert.deepEqual(b.conn.send({ channel: 'x', type: 'hi', to: a2.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'hi', to: b2.conn.self.id }), { ok: false, reason: 'unreachable' })   // B's other device is not on the bridge
  const all = a.conn.send({ channel: 'x', type: 'all' })
  assert.deepEqual(all, { ok: true, delivered: 2 })               // a2 (own) and b (bridge), never b2
  assert.equal(b2.r.messages.length, 0)
})

test('bridge request: decline tells the asker, with no reason, and the code is spent', () => {
  clock.t = 1000
  const core = mk()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const j = b.conn.bridge.join(code(a))
  const id = j.ok ? j.id : ''
  assert.equal(a.conn.bridge.decline(id), true)
  assert.deepEqual(b.r.bridge, [{ type: 'declined', id }])
  assert.equal(a.conn.bridge.decline(id), false)
  assert.equal(a.conn.bridge.accept(id), false)
  assert.deepEqual(b.conn.peers(), [])
  assert.equal(core.stats().requests, 0)
})

test('bridge request: expires after its time (both told), by sweep and on use; bounded per connection', () => {
  clock.t = 1000
  const core = mk({ requestMs: 1000, maxRequests: 2, maxOutgoing: 1, attempts: { max: 100, perMs: 1000 } })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const c = join(core, 'u3', 'c')
  const d = join(core, 'u4', 'd')
  const j = b.conn.bridge.join(code(a))
  const id = j.ok ? j.id : ''
  clock.t += 1000
  core.sweep()
  assert.deepEqual(a.r.bridge.at(-1), { type: 'expired', id })
  assert.deepEqual(b.r.bridge, [{ type: 'expired', id }])
  assert.equal(a.conn.bridge.accept(id), false)
  // On use, without a sweep.
  const j2 = b.conn.bridge.join(code(a))
  clock.t += 1000
  assert.equal(a.conn.bridge.accept(j2.ok ? j2.id : ''), false)
  // Bounds: one waiting request per asker, two per asked.
  const ok1 = c.conn.bridge.join(code(a))
  assert.equal(ok1.ok, true)
  assert.deepEqual(c.conn.bridge.join(code(join(core, 'u9', 'z'))), { ok: false, reason: 'limit' })
  assert.equal(b.conn.bridge.join(code(a)).ok, true)
  assert.deepEqual(d.conn.bridge.join(code(a)), { ok: false, reason: 'busy' })
  assert.equal(core.stats().requests, 2)
})

test('bridge request: a request ends when either side leaves', () => {
  const core = mk()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const j = b.conn.bridge.join(code(a))
  const id = j.ok ? j.id : ''
  b.conn.close()
  assert.deepEqual(a.r.bridge.at(-1), { type: 'expired', id })
  assert.equal(core.stats().requests, 0)
  const c = join(core, 'u3', 'c')
  const j2 = c.conn.bridge.join(code(a))
  a.conn.close()
  assert.deepEqual(c.r.bridge, [{ type: 'expired', id: j2.ok ? j2.id : '' }])
})

test('bridge nearby: only screens of other accounts, with the flag on, on the same address; handles are opaque, single use and expire', () => {
  clock.t = 1000
  const core = mk({ handleMs: 1000 })
  const me = join(core, 'u1', 'me', { address: '1.2.3.4' })
  const mine = join(core, 'u1', 'mine', { address: '1.2.3.4' })
  const off = join(core, 'u2', 'off', { address: '1.2.3.4', name: 'Off' })
  const on = join(core, 'u3', 'on', { address: '1.2.3.4', name: 'On' })
  const far = join(core, 'u4', 'far', { address: '9.9.9.9', name: 'Far' })
  const none = join(core, 'u5', 'none', { name: 'None' })
  for (const s of [mine, off, on, far, none]) s.conn.update({ nearby: s !== off })
  const l = me.conn.bridge.nearby()
  assert.ok(l.ok)
  assert.deepEqual(l.ok && l.list.map((x) => x.name), ['On'])
  const handle = l.ok ? l.list[0].handle : ''
  assert.ok(![on.conn.self.id, 'on', 'u3'].includes(handle) && !handle.includes('u3'))
  assert.deepEqual(none.conn.bridge.nearby(), { ok: true, list: [] })              // no address: nothing is listed
  // Without a flag, nothing: and the flag can be turned off again.
  on.conn.update({ nearby: false })
  assert.deepEqual(me.conn.bridge.ask(handle), { ok: false, reason: 'unknown' })
  on.conn.update({ nearby: true })
  const again = me.conn.bridge.nearby()
  assert.equal(again.ok && again.list[0].handle, handle)                            // same handle while it lives
  // Someone else cannot use my handle.
  assert.deepEqual(far.conn.bridge.ask(handle), { ok: false, reason: 'unknown' })
  assert.deepEqual(mine.conn.bridge.ask(handle), { ok: false, reason: 'unknown' })
  const asked = me.conn.bridge.ask(handle)
  assert.equal(asked.ok, true)
  assert.deepEqual(on.r.bridge, [{ type: 'request', id: asked.ok ? asked.id : '', from: { name: 'me' } }])
  assert.deepEqual(me.conn.bridge.ask(handle), { ok: false, reason: 'unknown' })    // single use
  // After acceptance it is a normal bridge, and no longer listed.
  assert.equal(on.conn.bridge.accept(asked.ok ? asked.id : ''), true)
  assert.deepEqual(names(me), ['On:bridge', 'mine:own'])
  const after = me.conn.bridge.nearby()
  assert.deepEqual(after.ok && after.list, [])
  // Expiry.
  const x = join(core, 'u6', 'x', { address: '1.2.3.4' })
  x.conn.update({ nearby: true })
  const lx = me.conn.bridge.nearby()
  clock.t += 1000
  assert.deepEqual(me.conn.bridge.ask(lx.ok ? lx.list[0].handle : ''), { ok: false, reason: 'unknown' })
})

test('bridge nearby: listing and asking are rate limited', () => {
  clock.t = 1000
  const core = mk({ listings: { max: 2, perMs: 1000 }, attempts: { max: 1, perMs: 1000 } })
  const me = join(core, 'u1', 'me', { address: 'h' })
  const o = join(core, 'u2', 'o', { address: 'h' })
  o.conn.update({ nearby: true })
  assert.equal(me.conn.bridge.nearby().ok, true)
  assert.equal(me.conn.bridge.nearby().ok, true)
  assert.deepEqual(me.conn.bridge.nearby(), { ok: false, reason: 'rate' })
  assert.deepEqual(me.conn.bridge.ask('x'), { ok: false, reason: 'unknown' })
  assert.deepEqual(me.conn.bridge.ask('x'), { ok: false, reason: 'rate' })
  clock.t += 1000
  assert.equal(me.conn.bridge.nearby().ok, true)
})

test('bridge nearby: the rate budget survives a reconnection of the same device', () => {
  clock.t = 1000
  const core = mk()
  let a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const c = code(b)
  for (let i = 0; i < 5; i++) a.conn.bridge.join('ZZZZZZ')
  a = join(core, 'u1', 'a')                                   // the same device again: a new connection
  assert.deepEqual(a.conn.bridge.join(c), { ok: false, reason: 'rate' })
})

test('bridge close: either side ends it, both are told, and the peers go', () => {
  for (const closer of ['a', 'b'] as const) {
    clock.t = 1000
    const core = mk()
    const { a, b } = pair2(core)
    const [x, y] = closer === 'a' ? [a, b] : [b, a]
    assert.equal(x.conn.bridge.close('nobody'), false)
    assert.equal(x.conn.bridge.close(y.conn.self.id), true)
    assert.equal(x.conn.bridge.close(y.conn.self.id), false)
    assert.deepEqual(a.conn.peers(), [])
    assert.deepEqual(b.conn.peers(), [])
    assert.deepEqual(a.r.bridge.at(-1), { type: 'closed', peer: { id: b.conn.self.id, name: 'b', kind: 'bridge' }, reason: 'closed' })
    assert.deepEqual(b.r.bridge.at(-1), { type: 'closed', peer: { id: a.conn.self.id, name: 'a', kind: 'bridge' }, reason: 'closed' })
    assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', to: b.conn.self.id }), { ok: false, reason: 'unreachable' })
    assert.equal(core.stats().bridges, 0)
  }
})

test('bridge close: a disconnect of either side ends it for the other, with the reason left', () => {
  for (const leaver of ['a', 'b'] as const) {
    const core = mk()
    const { a, b } = pair2(core)
    const [gone, stay] = leaver === 'a' ? [a, b] : [b, a]
    gone.conn.close()
    assert.deepEqual(stay.conn.peers(), [])
    assert.deepEqual(stay.r.bridge.at(-1), { type: 'closed', peer: { id: gone.conn.self.id, name: leaver, kind: 'bridge' }, reason: 'left' })
    assert.equal(core.stats().bridges, 0)
  }
  // A replaced connection (the device reconnects) is a departure too.
  const core = mk()
  const { a, b } = pair2(core)
  join(core, 'u1', 'a')
  assert.deepEqual(b.r.bridge.at(-1), { type: 'closed', peer: { id: a.conn.self.id, name: 'a', kind: 'bridge' }, reason: 'left' })
  assert.deepEqual(b.conn.peers(), [])
  assert.deepEqual(a.conn.peers(), [])
})

test('bridge idle: closes after idleMs without traffic, traffic in either direction refreshes it, sweep and use both apply it', () => {
  clock.t = 1000
  const core = mk({ idleMs: 1000 })
  const { a, b } = pair2(core)
  clock.t += 900
  a.conn.send({ channel: 'x', type: 'y', to: b.conn.self.id })       // refresh
  clock.t += 900
  core.sweep()
  assert.equal(core.stats().bridges, 1)
  b.conn.send({ channel: 'x', type: 'y' })                            // the other way, broadcast
  clock.t += 999
  core.sweep()
  assert.equal(core.stats().bridges, 1)
  clock.t += 1
  core.sweep()
  assert.equal(core.stats().bridges, 0)
  assert.deepEqual(a.r.bridge.at(-1), { type: 'closed', peer: { id: b.conn.self.id, name: 'b', kind: 'bridge' }, reason: 'idle' })
  assert.equal(b.r.bridge.at(-1)?.type, 'closed')
  assert.deepEqual(a.conn.peers(), [])
  // Lazily, with no sweep: a message after the delay finds it closed.
  const again = pair2(core)
  clock.t += 1000
  assert.deepEqual(again.a.conn.send({ channel: 'x', type: 'y', to: again.b.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.equal(core.stats().bridges, 0)
  // A message of an own device does not keep a bridge alive.
  const c = join(core, 'u1', 'c')
  const p = pair2(core)
  void c
  clock.t += 600
  p.a.conn.send({ channel: 'x', type: 'y' })
  clock.t += 600
  core.sweep()
  assert.equal(core.stats().bridges, 1)                                // the broadcast reached b: it counts
})

test('bridge: a bridge opened by the server (core.bridge) is told too and does not idle out', () => {
  clock.t = 1000
  const core = mk({ idleMs: 10 })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  assert.equal(core.bridge(a.conn.self.id, b.conn.self.id), true)
  assert.equal(core.bridge(a.conn.self.id, b.conn.self.id), true)    // again: no second event
  assert.deepEqual(a.r.bridge.map((e) => e.type), ['opened'])
  clock.t += 10_000
  core.sweep()
  assert.equal(core.stats().bridges, 1)
  assert.equal(b.conn.bridge.close(a.conn.self.id), true)            // a screen can still close it
  assert.equal(core.stats().bridges, 0)
})

test('bridge limits: open bridges per connection are bounded', () => {
  const core = mk({ maxBridges: 1 })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u2', 'b')
  const c = join(core, 'u3', 'c')
  const j1 = b.conn.bridge.join(code(a))
  assert.equal(a.conn.bridge.accept(j1.ok ? j1.id : ''), true)
  assert.deepEqual(c.conn.bridge.join(code(a)), { ok: false, reason: 'limit' })
  const d = join(core, 'u4', 'd')
  assert.deepEqual(d.conn.bridge.join(code(a)), { ok: false, reason: 'limit' })
  assert.deepEqual(b.conn.bridge.join(code(a)), { ok: false, reason: 'already' })
})

test('bridge: a request when already bridged says so, and a bridge never exposes the other account\'s other devices', () => {
  const core = mk()
  const { a, b } = pair2(core)
  const b2 = join(core, 'u2', 'b2')
  const a2 = join(core, 'u1', 'a2')
  assert.deepEqual(b.conn.bridge.join(code(a)), { ok: false, reason: 'already' })
  assert.deepEqual(names(a), ['a2:own', 'b:bridge'])
  assert.deepEqual(b2.conn.peers().map((p) => p.name), ['b'])
  assert.deepEqual(a2.conn.peers().map((p) => p.name), ['a'])
  assert.deepEqual(b.conn.send({ channel: 'x', type: 'y' }), { ok: true, delivered: 2 })     // a and b2, never a2
  assert.equal(a2.r.messages.length, 0)
})

test('bridge: close of the core ends everything quietly', () => {
  const core = mk()
  const { a, b } = pair2(core)
  const before = a.r.bridge.length
  core.close()
  assert.equal(a.r.bridge.length, before)
  assert.deepEqual(core.stats(), { accounts: 0, devices: 0, detached: 0, bridges: 0, codes: 0, requests: 0 })
  void b
})
