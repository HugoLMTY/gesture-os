import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRelayCore } from '../src/relay/core.ts'
import type { RelayCore, RelaySink } from '../src/relay/core.ts'
import type { Envelope, Peer } from '../src/transport/types.ts'

interface Rec { sink: RelaySink; peers: Peer[][]; messages: Envelope[]; closed: string[] }
const rec = (): Rec => {
  const r: Rec = { peers: [], messages: [], closed: [], sink: undefined as unknown as RelaySink }
  r.sink = { peers: (l) => r.peers.push(l), message: (e) => r.messages.push(e), closed: (why) => r.closed.push(why) }
  return r
}
const join = (core: RelayCore, account: string, device: string, name = device, meta?: Record<string, unknown>) => {
  const r = rec()
  const conn = core.connect({ account, device, name, meta }, r.sink)
  return { r, conn }
}

test('relay core: the screens of one account see each other, never themselves, and ids are opaque and unique', () => {
  const core = createRelayCore({ now: () => 7 })
  const a = join(core, 'u1', 'mac', 'Mac')
  const b = join(core, 'u1', 'tab', 'Tablet', { w: 800 })
  assert.deepEqual(a.conn.peers(), [{ id: b.conn.self.id, name: 'Tablet', kind: 'own', meta: { w: 800 } }])
  assert.deepEqual(b.conn.peers().map((p) => p.name), ['Mac'])
  assert.deepEqual(a.r.peers.at(-1)?.map((p) => p.name), ['Tablet'])   // told when b came
  assert.equal(b.r.peers.length, 0)                                    // the first list is read with peers()
  assert.notEqual(a.conn.self.id, b.conn.self.id)
  assert.notEqual(a.conn.self.id, 'mac')
  assert.equal(a.conn.self.kind, 'own')
  for (const c of [a, b]) assert.ok(!c.conn.peers().some((p) => p.id === c.conn.self.id))
})

test('relay core: send stamps from and t itself, routes to one or to all, and counts', () => {
  const core = createRelayCore({ now: () => 7 })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const c = join(core, 'u1', 'c')
  const x = join(core, 'u2', 'x')
  const forged = { channel: 'handoff', type: 'offer', body: { n: 1 }, from: 'someone-else', t: 1, v: 9 }
  assert.deepEqual(a.conn.send(forged), { ok: true, delivered: 2 })
  assert.deepEqual(b.r.messages, [{ v: 1, channel: 'handoff', type: 'offer', body: { n: 1 }, from: a.conn.self.id, t: 7 }])
  assert.equal(c.r.messages.length, 1)
  assert.equal(x.r.messages.length, 0)
  assert.equal(a.r.messages.length, 0)
  assert.notEqual(b.r.messages[0], c.r.messages[0])
  assert.deepEqual(a.conn.send({ channel: 'presence', type: 'ping', to: b.conn.self.id }), { ok: true, delivered: 1 })
  assert.equal(c.r.messages.length, 1)
  assert.deepEqual(b.r.messages[1], { v: 1, channel: 'presence', type: 'ping', to: b.conn.self.id, body: null, from: a.conn.self.id, t: 7 })
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', to: x.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', to: a.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', to: 'guess' }), { ok: false, reason: 'unreachable' })
  assert.deepEqual(join(core, 'u3', 'alone').conn.send({ channel: 'x', type: 'y' }), { ok: true, delivered: 0 })
})

test('relay core: invalid and oversized messages are refused', () => {
  const core = createRelayCore({ maxBytes: 300 })
  const a = join(core, 'u1', 'a')
  join(core, 'u1', 'b')
  const loop: Record<string, unknown> = {}
  loop.me = loop
  const bad = (m: unknown) => a.conn.send(m)
  for (const m of [null, 'text', 3, [], {}, { channel: 'x' }, { type: 'y' }, { channel: '', type: 'y' }, { channel: 'x', type: 'y', to: '' }, { channel: 'x', type: 'y', to: 4 }, { channel: 'x', type: 'y', body: loop }, { channel: 'x'.repeat(101), type: 'y' }]) {
    assert.deepEqual(bad(m), { ok: false, reason: 'invalid' })
  }
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', body: 'z'.repeat(400) }), { ok: false, reason: 'too-big' })
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', body: 'é'.repeat(140) }), { ok: false, reason: 'too-big' })   // bytes, not characters
  assert.deepEqual(a.conn.send({ channel: 'x', type: 'y', body: 'z'.repeat(100) }), { ok: true, delivered: 1 })
})

test('relay core: the rate limit refuses the excess, then a new window opens', () => {
  let t = 0
  const core = createRelayCore({ now: () => t, rate: { messages: 3, perMs: 1000 } })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const m = { channel: 'x', type: 'y' }
  assert.deepEqual([1, 2, 3].map(() => a.conn.send(m).ok), [true, true, true])
  assert.deepEqual(a.conn.send(m), { ok: false, reason: 'rate' })
  assert.equal(b.conn.send(m).ok, true)                       // per device
  t = 1000
  assert.equal(a.conn.send(m).ok, true)
  // Reconnecting does not give a new budget.
  t = 1100; a.conn.send(m); a.conn.send(m)
  const again = join(core, 'u1', 'a')
  assert.deepEqual(again.conn.send(m), { ok: false, reason: 'rate' })
})

test('relay core: the same device connecting again replaces the old connection', () => {
  const core = createRelayCore()
  const first = join(core, 'u1', 'phone', 'Phone')
  const other = join(core, 'u1', 'mac')
  const second = join(core, 'u1', 'phone', 'Phone')
  assert.deepEqual(first.r.closed, ['replaced'])
  assert.notEqual(first.conn.self.id, second.conn.self.id)
  assert.deepEqual(first.conn.send({ channel: 'x', type: 'y' }), { ok: false, reason: 'closed' })
  assert.deepEqual(first.conn.peers(), [])
  assert.deepEqual(core.stats(), { accounts: 1, devices: 2, detached: 0, bridges: 0, codes: 0, requests: 0 })
  assert.deepEqual(other.conn.peers().map((p) => p.id), [second.conn.self.id])
  first.conn.close()                                          // the dead one cannot take the live one down
  assert.equal(core.stats().devices, 2)
})

test('relay core: device ids are scoped by account', () => {
  const core = createRelayCore()
  const a = join(core, 'u1', 'same')
  const b = join(core, 'u2', 'same')
  assert.deepEqual(a.r.closed, [])
  assert.deepEqual(a.conn.peers(), [])
  assert.deepEqual(b.conn.peers(), [])
  assert.deepEqual(core.stats(), { accounts: 2, devices: 2, detached: 0, bridges: 0, codes: 0, requests: 0 })
})

test('relay core: peers are told of renames and meta changes, once, and of departures', () => {
  const core = createRelayCore()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b', 'B')
  const n = a.r.peers.length
  b.conn.update({ name: 'B2' })
  assert.equal(a.r.peers.length, n + 1)
  assert.equal(a.r.peers.at(-1)?.[0].name, 'B2')
  b.conn.update({ name: 'B2' })
  b.conn.update({ meta: { w: 1 } })
  assert.deepEqual(a.r.peers.at(-1)?.[0].meta, { w: 1 })
  assert.equal(a.r.peers.length, n + 2)
  b.conn.update({ name: 5 as unknown as string, meta: [] as unknown as Record<string, unknown> })   // ignored
  b.conn.update({ meta: { big: 'x'.repeat(5000) } })
  assert.equal(a.r.peers.length, n + 2)
  assert.deepEqual(b.conn.self, { id: b.conn.self.id, name: 'B2', kind: 'own', meta: { w: 1 } })
  b.conn.close()
  assert.deepEqual(a.r.peers.at(-1), [])
  assert.deepEqual(b.r.closed, [])                            // a close the connection asked for is not reported back
  assert.equal(b.conn.send({ channel: 'x', type: 'y' }).ok, false)
})

test('relay core: a bridge links two accounts, dies with either side, and can be closed', () => {
  const core = createRelayCore()
  const a = join(core, 'u1', 'a')
  const x = join(core, 'u2', 'x')
  const a2 = join(core, 'u1', 'a2')
  assert.equal(core.bridge(a.conn.self.id, a2.conn.self.id), false)      // same account: nothing to bridge
  assert.equal(core.bridge(a.conn.self.id, 'nobody'), false)
  assert.equal(core.bridge(a.conn.self.id, x.conn.self.id), true)
  assert.deepEqual(core.bridges(), [{ a: [a.conn.self.id, x.conn.self.id].sort()[0], b: [a.conn.self.id, x.conn.self.id].sort()[1] }])
  assert.deepEqual(a.conn.peers().map((p) => `${p.name}:${p.kind}`).sort(), ['a2:own', 'x:bridge'])
  assert.deepEqual(x.conn.peers().map((p) => `${p.name}:${p.kind}`), ['a:bridge'])    // not a2: only a is bridged
  assert.deepEqual(x.conn.send({ channel: 'x', type: 'y' }), { ok: true, delivered: 1 })
  assert.equal(a.r.messages.length, 1)
  assert.equal(a2.r.messages.length, 0)
  assert.deepEqual(x.conn.send({ channel: 'x', type: 'y', to: a2.conn.self.id }), { ok: false, reason: 'unreachable' })
  assert.equal(core.stats().bridges, 1)
  core.bridge(a.conn.self.id, x.conn.self.id, false)
  assert.deepEqual(x.conn.peers(), [])
  assert.equal(x.r.peers.at(-1)?.length, 0)
  core.bridge(a.conn.self.id, x.conn.self.id)
  a.conn.close()
  assert.deepEqual(core.bridges(), [])
  assert.deepEqual(x.conn.peers(), [])
  assert.deepEqual(core.stats(), { accounts: 2, devices: 2, detached: 0, bridges: 0, codes: 0, requests: 0 })
})

test('relay core: the number of devices per account is capped, a replacement is not counted', () => {
  const core = createRelayCore({ maxDevicesPerAccount: 2 })
  join(core, 'u1', 'a')
  join(core, 'u1', 'b')
  assert.throws(() => join(core, 'u1', 'c'), (e: Error & { code?: string }) => e.code === 'limit')
  join(core, 'u1', 'b')                                       // replaces
  join(core, 'u2', 'c')                                       // another account
  assert.deepEqual(core.stats(), { accounts: 2, devices: 3, detached: 0, bridges: 0, codes: 0, requests: 0 })
})

test('relay core: a malformed connection is refused', () => {
  const core = createRelayCore()
  const sink = rec().sink
  for (const who of [null, {}, { account: '', device: 'd', name: 'n' }, { account: 'a', device: '', name: 'n' }, { account: 'a', device: 'd' }, { account: 'a', device: 'd', name: 'n', meta: [] }]) {
    assert.throws(() => core.connect(who as never, sink), TypeError)
  }
})

test('relay core: a sink that throws is logged and does not break the others', () => {
  const core = createRelayCore()
  const errors: unknown[] = []
  const original = console.error
  console.error = (e: unknown) => { errors.push(e) }
  try {
    const bad = core.connect({ account: 'u', device: 'bad', name: 'bad' }, { peers() { throw new Error('boom') }, message() { throw new Error('boom') } })
    const good = join(core, 'u', 'good')
    assert.equal(good.conn.send({ channel: 'x', type: 'y' }).ok, true)
    assert.equal(bad.send({ channel: 'x', type: 'y' }).ok, true)
    assert.equal(good.r.messages.length, 1)
    assert.ok(errors.length >= 2)
  } finally { console.error = original }
})

test('relay core: close ends every connection and refuses new ones', () => {
  const core = createRelayCore()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  core.close()
  assert.deepEqual([a.r.closed, b.r.closed], [['shutdown'], ['shutdown']])
  assert.deepEqual(core.stats(), { accounts: 0, devices: 0, detached: 0, bridges: 0, codes: 0, requests: 0 })
  assert.throws(() => join(core, 'u1', 'c'))
})
