import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRelayCore } from '../src/relay/core.ts'
import type { BridgeEvent, Connection, RelayCore, RelayCoreOptions, RelaySink } from '../src/relay/core.ts'
import type { Envelope, Peer } from '../src/transport/types.ts'

interface Rec { sink: RelaySink; peers: Peer[][]; messages: Envelope[]; bridge: BridgeEvent[]; closed: string[] }
const rec = (): Rec => {
  const r: Rec = { peers: [], messages: [], bridge: [], closed: [], sink: undefined as unknown as RelaySink }
  r.sink = { peers: (l) => r.peers.push(l), message: (e) => r.messages.push(e), bridge: (e) => r.bridge.push(e), closed: (why) => r.closed.push(why) }
  return r
}
const join = (core: RelayCore, account: string, device: string, name = device, meta?: Record<string, unknown>) => {
  const r = rec()
  const conn = core.connect({ account, device, name, meta }, r.sink)
  return { r, conn }
}
const closedOf = (r: Rec) => r.bridge.flatMap((e) => (e.type === 'closed' ? [e.reason] : []))
const clock = (opts: RelayCoreOptions = {}) => {
  const c = { t: 0 }
  const core = createRelayCore({ now: () => c.t, resumeMs: 1000, ...opts })
  return { c, core }
}
const msg = (n: number, extra: Record<string, unknown> = {}) => ({ channel: 'x', type: 'n', body: n, ...extra })
const bridged = (core: RelayCore, a: Connection, b: Connection) => {
  const o = a.bridge.offer()
  assert.ok(o.ok)
  const r = b.bridge.join(o.ok ? o.code : '')
  assert.ok(r.ok)
  assert.equal(a.bridge.accept(r.ok ? r.id : ''), true)
}

test('relay resume: a detached screen stays listed, keeps its id, and gets what was queued, in order, after ready()', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const id = b.conn.self.id
  const peersOfA = a.r.peers.length
  b.conn.detach()
  assert.equal(a.r.peers.length, peersOfA)                                    // nothing visible changed
  assert.deepEqual(a.conn.peers().map((p) => p.id), [id])
  assert.equal(core.stats().detached, 1)
  a.conn.send(msg(1))
  a.conn.send(msg(2, { to: id }))
  a.conn.send(msg(3))
  assert.equal(b.r.messages.length, 0)                                        // the old sink is not called
  const again = rec()
  const c = core.connect({ account: 'u1', device: 'b', name: 'b' }, again.sink)
  assert.equal(c.resumed, true)
  assert.equal(c.self.id, id)
  assert.equal(core.stats().detached, 0)
  assert.deepEqual(c.peers().map((p) => p.id), [a.conn.self.id])
  a.conn.send(msg(4))                                                         // after resume, before ready: still behind the queue
  assert.equal(again.messages.length, 0)
  c.ready()
  assert.deepEqual(again.messages.map((m) => m.body), [1, 2, 3, 4])
  a.conn.send(msg(5))
  assert.deepEqual(again.messages.map((m) => m.body), [1, 2, 3, 4, 5])
  assert.equal(a.r.peers.length, peersOfA)                                    // the others noticed nothing, at any point
  assert.deepEqual(a.r.closed, [])
  c.ready()                                                                   // idempotent
  assert.equal(again.messages.length, 5)
})

test('relay resume: the earlier handle of a resumed screen is inert, and a detached handle cannot act', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  b.conn.detach()
  assert.deepEqual(b.conn.send(msg(1)), { ok: false, reason: 'closed' })
  assert.deepEqual(b.conn.peers(), [])
  assert.deepEqual(b.conn.bridge.offer(), { ok: false, reason: 'closed' })
  const c = core.connect({ account: 'u1', device: 'b', name: 'b' }, rec().sink)
  b.conn.close()                                                              // a late close of the old handle: nothing
  assert.equal(core.stats().devices, 2)
  assert.equal(c.send(msg(1)).ok, true)
  assert.deepEqual(a.r.closed, [])
})

test('relay resume: bridges, requests, codes and the nearby flag survive; events of the gap come after ready()', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a', 'A')
  const x = join(core, 'u2', 'x', 'X')
  const y = join(core, 'u3', 'y', 'Y')
  bridged(core, a.conn, x.conn)
  x.conn.update({ nearby: true })
  const code = x.conn.bridge.offer()
  assert.ok(code.ok)
  const xid = x.conn.self.id
  x.conn.detach()
  // While x is away: y asks it with its code (a request is queued), a closes the bridge to x? no: a keeps it.
  assert.equal(y.conn.bridge.join(code.ok ? code.code : '').ok, true)
  assert.deepEqual(core.bridges().length, 1)
  assert.deepEqual(a.conn.peers().map((p) => [p.name, p.kind]), [['X', 'bridge']])
  const back = rec()
  const x2 = core.connect({ account: 'u2', device: 'x', name: 'X' }, back.sink)
  assert.equal(x2.self.id, xid)
  assert.deepEqual(x2.peers().map((p) => p.name), ['A'])
  assert.equal(back.bridge.length, 0)
  x2.ready()
  assert.deepEqual(back.bridge.map((e) => e.type), ['request'])
  const req = back.bridge[0] as Extract<BridgeEvent, { type: 'request' }>
  assert.equal(req.from.name, 'Y')
  assert.equal(x2.bridge.accept(req.id), true)
  assert.equal(core.bridges().length, 2)
})

test('relay resume: a bridge that ends during the gap is told after ready(), with its reason', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const x = join(core, 'u2', 'x')
  bridged(core, a.conn, x.conn)
  x.conn.detach()
  assert.equal(a.conn.bridge.close(x.conn.self.id), true)
  const back = rec()
  const x2 = core.connect({ account: 'u2', device: 'x', name: 'x' }, back.sink)
  assert.deepEqual(x2.peers(), [])                                            // the list already says it
  x2.ready()
  assert.deepEqual(closedOf(back), ['closed'])
})

test('relay resume: the grace period ends as close() does: the others are told, bridges end with left, requests expire', () => {
  const { c, core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const x = join(core, 'u2', 'x')
  bridged(core, x.conn, b.conn)
  const o = a.conn.bridge.offer()
  assert.ok(o.ok)
  const asked = b.conn.bridge.join(o.ok ? o.code : '')           // b asks a? same account: own
  assert.equal(asked.ok, false)
  const y = join(core, 'u3', 'y')
  const yo = y.conn.bridge.offer()
  const pending = b.conn.bridge.join(yo.ok ? yo.code : '')       // b asks y: a request waiting for y
  assert.ok(pending.ok)
  b.conn.detach()
  c.t = 999
  core.sweep()
  assert.equal(core.stats().devices, 4)
  assert.deepEqual(a.r.peers.at(-1)?.map((p) => p.name) ?? ['b'], ['b'])
  c.t = 1000
  core.sweep()
  assert.equal(core.stats().devices, 3)
  assert.equal(core.stats().detached, 0)
  assert.deepEqual(a.r.peers.at(-1), [])
  assert.deepEqual(closedOf(x.r), ['left'])
  assert.deepEqual(y.r.bridge.map((e) => e.type), ['request', 'expired'])
  assert.equal(core.bridges().length, 0)
  // Too late to resume: a plain new connection.
  const late = core.connect({ account: 'u1', device: 'b', name: 'b' }, rec().sink)
  assert.equal(late.resumed, false)
})

test('relay resume: a connect after the deadline, with no sweep before, is a new screen (the expiry is applied on use)', () => {
  const { c, core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const id = b.conn.self.id
  b.conn.detach()
  c.t = 5000
  const again = core.connect({ account: 'u1', device: 'b', name: 'b' }, rec().sink)
  assert.equal(again.resumed, false)
  assert.notEqual(again.self.id, id)
  assert.ok(a.r.peers.length >= 2)                                            // told of the leave, then of the join
})

test('relay resume: an overflow of the queue drops the screen for real, at once', () => {
  const { core } = clock({ resumeQueue: { messages: 3 } })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const y = join(core, 'u3', 'y')
  bridged(core, y.conn, b.conn)
  b.conn.detach()
  for (let i = 0; i < 3; i++) assert.equal(a.conn.send(msg(i)).ok, true)
  assert.equal(core.stats().detached, 1)
  a.conn.send(msg(3))                                                         // one too many
  assert.equal(core.stats().detached, 0)
  assert.equal(core.stats().devices, 2)
  assert.deepEqual(a.r.peers.at(-1), [])
  assert.deepEqual(closedOf(y.r), ['left'])
  assert.equal(core.connect({ account: 'u1', device: 'b', name: 'b' }, rec().sink).resumed, false)
})

test('relay resume: the queue is bounded in bytes too', () => {
  const { core } = clock({ resumeQueue: { bytes: 600 } })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  b.conn.detach()
  assert.equal(a.conn.send({ channel: 'x', type: 'y', body: 'z'.repeat(300) }).ok, true)
  assert.equal(core.stats().detached, 1)
  a.conn.send({ channel: 'x', type: 'y', body: 'z'.repeat(300) })
  assert.equal(core.stats().detached, 0)
})

test('relay resume: an overflow while holding (resumed, before ready) ends the stream with overflow', () => {
  const { core } = clock({ resumeQueue: { messages: 1 } })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  b.conn.detach()
  const back = rec()
  core.connect({ account: 'u1', device: 'b', name: 'b' }, back.sink)
  a.conn.send(msg(1))
  a.conn.send(msg(2))
  assert.deepEqual(back.closed, ['overflow'])
  assert.equal(core.stats().devices, 1)
})

test('relay resume: close() is the deliberate leave and is immediate; so is close() of a detached screen', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const x = join(core, 'u2', 'x')
  bridged(core, x.conn, b.conn)
  b.conn.close()
  assert.deepEqual(a.r.peers.at(-1), [])
  assert.deepEqual(closedOf(x.r), ['left'])
  const c = join(core, 'u1', 'c')
  c.conn.detach()
  c.conn.close()
  assert.equal(core.stats().devices, 2)
  assert.equal(core.stats().detached, 0)
  assert.equal(join(core, 'u1', 'c').conn.resumed, false)
})

test('relay resume: resumeMs 0 reproduces the old behaviour: detach() is close(), and a reconnection is a new screen', () => {
  const core = createRelayCore({ resumeMs: 0 })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const x = join(core, 'u2', 'x')
  bridged(core, x.conn, b.conn)
  const id = b.conn.self.id
  b.conn.detach()
  assert.equal(core.stats().detached, 0)
  assert.deepEqual(a.r.peers.at(-1), [])
  assert.deepEqual(closedOf(x.r), ['left'])
  const again = join(core, 'u1', 'b')
  assert.equal(again.conn.resumed, false)
  assert.notEqual(again.conn.self.id, id)
  assert.equal(core.resumeMs, 0)
})

test('relay resume: an attached device is replaced as before, never resumed', () => {
  const { core } = clock()
  const first = join(core, 'u1', 'd')
  const second = join(core, 'u1', 'd')
  assert.deepEqual(first.r.closed, ['replaced'])
  assert.equal(second.conn.resumed, false)
  assert.notEqual(first.conn.self.id, second.conn.self.id)
})

test('relay resume: what the screen announces on its return replaces what it had; the others hear only visible changes', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b', 'B', { w: 1 })
  b.conn.detach()
  const n = a.r.peers.length
  const same = core.connect({ account: 'u1', device: 'b', name: 'B', meta: { w: 1 }, address: '1.2.3.4' }, rec().sink)
  assert.equal(a.r.peers.length, n)                                            // address is not visible
  same.detach()
  core.connect({ account: 'u1', device: 'b', name: 'Bee', meta: { w: 2 } }, rec().sink)
  assert.equal(a.r.peers.length, n + 1)
  assert.deepEqual(a.r.peers.at(-1)?.map((p) => [p.name, p.meta]), [['Bee', { w: 2 }]])
})

test('relay resume: a detached screen counts for the device cap, keeps its rate budget, and bridges still idle out', () => {
  let t = 0
  const core = createRelayCore({ now: () => t, resumeMs: 100_000, maxDevicesPerAccount: 2, rate: { messages: 2, perMs: 1000 }, bridge: { idleMs: 500 } })
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  b.conn.detach()
  assert.throws(() => join(core, 'u1', 'c'), { code: 'limit' })
  assert.equal(b.conn.send(msg(1)).ok, false)
  a.conn.send(msg(1)); a.conn.send(msg(1))
  assert.equal(a.conn.send(msg(1)).ok, false)                                 // budget per device
  const back = rec()
  core.connect({ account: 'u1', device: 'b', name: 'b' }, back.sink)         // resuming is not a new device
  const x = join(core, 'u2', 'x')
  const b2 = core.connect({ account: 'u1', device: 'b', name: 'b' }, rec().sink)
  assert.equal(b2.resumed, false)                                              // attached now: replaced
  bridged(core, x.conn, b2)
  b2.detach()
  t = 600
  core.sweep()
  assert.deepEqual(core.bridges(), [])
  assert.deepEqual(closedOf(x.r), ['idle'])
})

test('relay resume: core.close() clears detached screens quietly, and resumeMs is validated', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  b.conn.detach()
  core.close()
  assert.deepEqual(a.r.closed, ['shutdown'])
  assert.deepEqual(b.r.closed, [])
  assert.equal(core.stats().devices, 0)
  assert.equal(core.stats().detached, 0)
  for (const bad of [-1, Number.NaN, Infinity, '5' as unknown as number]) assert.throws(() => createRelayCore({ resumeMs: bad }), TypeError)
  assert.equal(createRelayCore().resumeMs, 10_000)
})

test('relay resume: a sink that reacts while the queue is handed over does not jump the queue', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  b.conn.detach()
  a.conn.send(msg(1))
  a.conn.send(msg(2))
  const seen: number[] = []
  const c = core.connect({ account: 'u1', device: 'b', name: 'b' }, {
    peers: () => {},
    message: (e) => { seen.push(e.body as number); if (e.body === 1) a.conn.send(msg(3)) },
  })
  c.ready()
  assert.deepEqual(seen, [1, 2, 3])
})
