import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRelayCore } from '../src/relay/core.ts'
import type { BridgeEvent, Connection, RelayCore, RelayCoreOptions, RelaySink } from '../src/relay/core.ts'
import type { Envelope, Peer } from '../src/transport/types.ts'

// The screen noticed the loss first: the relay still holds the old stream as attached, the screen shows its peer id.

interface Rec { sink: RelaySink; peers: Peer[][]; messages: Envelope[]; bridge: BridgeEvent[]; closed: string[] }
const rec = (): Rec => {
  const r: Rec = { peers: [], messages: [], bridge: [], closed: [], sink: undefined as unknown as RelaySink }
  r.sink = { peers: (l) => r.peers.push(l), message: (e) => r.messages.push(e), bridge: (e) => r.bridge.push(e), closed: (why) => r.closed.push(why) }
  return r
}
const join = (core: RelayCore, account: string, device: string, resume?: string) => {
  const r = rec()
  const conn = core.connect({ account, device, name: device, ...(resume !== undefined ? { resume } : {}) }, r.sink)
  return { r, conn }
}
const clock = (opts: RelayCoreOptions = {}) => {
  const c = { t: 0 }
  return { c, core: createRelayCore({ now: () => c.t, resumeMs: 1000, ...opts }) }
}
const msg = (n: number) => ({ channel: 'x', type: 'n', body: n })
const bridged = (a: Connection, b: Connection) => {
  const o = a.bridge.offer()
  assert.ok(o.ok)
  const r = b.bridge.join(o.ok ? o.code : '')
  assert.ok(r.ok)
  assert.equal(a.bridge.accept(r.ok ? r.id : ''), true)
}

test('relay resume (attached): the matching peer id resumes in place, the old sink hears `resumed` once and is silent after', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const x = join(core, 'u2', 'x')
  bridged(b.conn, x.conn)
  const id = b.conn.self.id
  const listsOfA = a.r.peers.length
  const listsOfX = x.r.peers.length
  const bridgeOfX = x.r.bridge.length
  b.conn.update({ nearby: true })
  const again = join(core, 'u1', 'b', id)
  assert.equal(again.conn.resumed, true)
  assert.equal(again.conn.self.id, id)
  assert.deepEqual(b.r.closed, ['resumed'])
  assert.deepEqual(again.conn.peers().map((p) => p.id).sort(), [a.conn.self.id, x.conn.self.id].sort())
  assert.equal(core.stats().devices, 3)
  assert.equal(core.bridges().length, 1)
  // The others notice nothing, and are not re-pushed.
  assert.equal(a.r.peers.length, listsOfA)
  assert.equal(x.r.peers.length, listsOfX)
  assert.equal(x.r.bridge.length, bridgeOfX)
  assert.deepEqual(a.r.closed, [])
  // The old sink is never called again, whatever happens; the old handle is inert.
  const before = [b.r.peers.length, b.r.messages.length, b.r.bridge.length]
  a.conn.send(msg(1))
  x.conn.send(msg(2))
  again.conn.ready()
  again.conn.update({ name: 'renamed' })
  assert.deepEqual([b.r.peers.length, b.r.messages.length, b.r.bridge.length], before)
  assert.deepEqual(b.r.closed, ['resumed'])
  assert.deepEqual(b.conn.send(msg(3)), { ok: false, reason: 'closed' })
  assert.deepEqual(b.conn.peers(), [])
  b.conn.close()                                                              // a late close of the old handle: nothing
  assert.equal(core.stats().devices, 3)
  // The new one works, with its bridge and its flag.
  assert.equal(again.conn.send(msg(4)).ok, true)
  assert.deepEqual(x.r.messages.map((m) => m.body), [4])
  assert.deepEqual(again.r.messages.map((m) => m.body), [1, 2])               // only what came after the resume, once ready(): nothing was replayed
})

test('relay resume (attached): nothing is queued, and the ready() ordering holds', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  a.conn.send(msg(1))                                                         // written to the (dead) old stream: lost
  const again = join(core, 'u1', 'b', b.conn.self.id)
  a.conn.send(msg(2))                                                         // after the resume, before ready(): waits
  assert.equal(again.r.messages.length, 0)
  again.conn.ready()
  assert.deepEqual(again.r.messages.map((m) => m.body), [2])
  a.conn.send(msg(3))
  assert.deepEqual(again.r.messages.map((m) => m.body), [2, 3])
  assert.deepEqual(b.r.messages.map((m) => m.body), [1])
})

test('relay resume (attached): a name announced on the return replaces the old one; the others hear it', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const n = a.r.peers.length
  const r = rec()
  const again = core.connect({ account: 'u1', device: 'b', name: 'B2', resume: b.conn.self.id }, r.sink)
  assert.equal(again.resumed, true)
  assert.equal(a.r.peers.length, n + 1)
  assert.equal(a.r.peers.at(-1)?.[0].name, 'B2')
})

test('relay resume (attached): no resume, or a wrong one, is `replaced` as before (a copied device id)', () => {
  const { core } = clock()
  const first = join(core, 'u1', 'd')
  const second = join(core, 'u1', 'd')
  assert.deepEqual(first.r.closed, ['replaced'])
  assert.equal(second.conn.resumed, false)
  assert.notEqual(first.conn.self.id, second.conn.self.id)
  const third = join(core, 'u1', 'd', 'not-the-id')
  assert.deepEqual(second.r.closed, ['replaced'])
  assert.equal(third.conn.resumed, false)
  const fourth = join(core, 'u1', 'd', first.conn.self.id)                    // an id that was once valid, no longer the entry's
  assert.deepEqual(third.r.closed, ['replaced'])
  assert.equal(fourth.conn.resumed, false)
  assert.notEqual(fourth.conn.self.id, first.conn.self.id)
})

test('relay resume (attached): the peer id grants nothing to another account or another device', () => {
  const { core } = clock()
  const a = join(core, 'u1', 'a')
  const b = join(core, 'u1', 'b')
  const x = join(core, 'u2', 'x')
  bridged(b.conn, x.conn)
  const id = b.conn.self.id
  const other = join(core, 'u2', 'b', id)                                     // another account, same device name
  const sibling = join(core, 'u1', 'a', id)                                   // same account, another device: it replaces its own entry, nothing else
  const stranger = join(core, 'u3', 'zz', id)
  assert.equal(other.conn.resumed, false)
  assert.equal(sibling.conn.resumed, false)
  assert.equal(stranger.conn.resumed, false)
  assert.notEqual(other.conn.self.id, id)
  assert.notEqual(sibling.conn.self.id, id)
  assert.deepEqual(b.r.closed, [])                                            // the owner of the id was not touched
  assert.deepEqual(a.r.closed, ['replaced'])                                  // only the entry of its own device id
  assert.equal(core.bridges().length, 1)
  assert.equal(b.conn.send(msg(1)).ok, true)
})

test('relay resume (attached): resumeMs 0 ignores the parameter entirely', () => {
  const { core } = clock({ resumeMs: 0 })
  const first = join(core, 'u1', 'd')
  const second = join(core, 'u1', 'd', first.conn.self.id)
  assert.deepEqual(first.r.closed, ['replaced'])
  assert.equal(second.conn.resumed, false)
  assert.notEqual(second.conn.self.id, first.conn.self.id)
})

test('relay resume (attached): a detached entry resumes as without the parameter, matching or not, with its queue', () => {
  for (const given of [undefined, 'whatever', 'match'] as const) {
    const { core } = clock()
    const a = join(core, 'u1', 'a')
    const b = join(core, 'u1', 'b')
    const id = b.conn.self.id
    b.conn.detach()
    a.conn.send(msg(1))
    const again = join(core, 'u1', 'b', given === 'match' ? id : given)
    assert.equal(again.conn.resumed, true, String(given))
    assert.equal(again.conn.self.id, id)
    assert.deepEqual(b.r.closed, [])                                          // a detached sink is not called
    again.conn.ready()
    assert.deepEqual(again.r.messages.map((m) => m.body), [1])
  }
})
