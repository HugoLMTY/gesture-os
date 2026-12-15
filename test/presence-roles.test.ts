import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canOp } from '../src/presence/core.ts'
import { rig, screen, of, raw } from './presence-fixtures.ts'

/** A host and a guest of another account over a bridge: the guest trusts the host only. */
function hostGuest(extra: Partial<Parameters<typeof screen>[2]> = {}) {
  const r = rig()
  const host = screen(r, 'host', { account: 'h', audience: (p) => p.kind === 'own' || ['guest', 'late', 'guest2'].includes(p.id) })
  const guest = screen(r, 'guest', { account: 'g', owner: false, trust: (p) => p.kind === 'own' || p.id === 'host', audience: (p) => p.kind === 'own' || p.id === 'host', ...extra })
  r.hub.bridge('host', 'guest'); r.flush()
  return { r, host, guest }
}
test('the rule per role', () => {
  assert.equal(canOp('full', 'anything'), true)
  assert.equal(canOp('comment', 'comment:add'), true)
  assert.equal(canOp('comment', 'shape:add'), false)
  assert.equal(canOp('observer', 'comment:add'), false)
})

test('one account: everybody is owner and full by default', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  for (const s of [a, b]) for (const p of s.p.participants()) { assert.equal(p.role, 'full'); assert.equal(p.owner, true) }
  assert.equal(a.p.op('x'), true)
})

test('a claimed role counts for an owner', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b', { role: 'comment' }); r.flush()
  assert.equal(a.p.get('b')?.role, 'comment')
  assert.equal(b.p.self.role, 'comment')
  assert.equal(b.p.op('shape:add'), false)
  assert.equal(b.p.op('comment:add'), true)
  r.flush()
  assert.deepEqual(of(a, 'op'), [{ from: 'b', type: 'comment:add', body: null, role: 'comment' }])
})

test('host and guest: the guest is observer on both sides until the host says otherwise', () => {
  const { r, host, guest } = hostGuest()
  assert.equal(host.p.self.owner, true)
  assert.equal(guest.p.self.owner, false)
  assert.equal(guest.p.get('host')?.owner, true)               // trusted
  assert.equal(guest.p.get('host')?.role, 'full')
  assert.equal(guest.p.get('host')?.kind, 'bridge')
  assert.equal(host.p.get('guest')?.role, 'observer')
  assert.equal(guest.p.self.role, 'observer')
  assert.equal(guest.p.op('comment:add'), false)
  guest.p.cursor({ x: 1, y: 1 })                              // cursor, view and follow stay open to an observer
  guest.p.view({ a: 1 }); assert.equal(guest.p.follow('host'), true)
  r.flush()
  assert.deepEqual(host.p.get('guest')?.cursor, { x: 1, y: 1 })
  assert.deepEqual(host.p.viewOf('guest'), { a: 1 })

  assert.equal(host.p.setRole('guest', 'comment'), true)
  r.flush()
  assert.equal(host.p.get('guest')?.role, 'comment')
  assert.equal(guest.p.self.role, 'comment')
  assert.deepEqual(of(guest, 'role'), [{ role: 'comment' }])
  assert.equal(guest.p.op('shape:add'), false)
  assert.equal(guest.p.op('comment:add', 'hi'), true)
  r.flush()
  assert.deepEqual(of(host, 'op'), [{ from: 'guest', type: 'comment:add', body: 'hi', role: 'comment' }])

  host.p.setRole('guest', 'full'); r.flush()
  assert.equal(guest.p.self.role, 'full'); assert.equal(host.p.get('guest')?.role, 'full')
  assert.equal(guest.p.op('shape:add'), true)
  host.p.setRole('guest', 'observer'); r.flush()
  assert.deepEqual(of(guest, 'role'), [{ role: 'comment' }, { role: 'full' }, { role: 'observer' }])
})

test('a guest that sends what it may not is refused on the host', () => {
  const { r, host, guest } = hostGuest()
  raw(guest, 'op', { type: 'comment:add', body: 1 })
  raw(guest, 'op', { type: 'shape:add', body: 1 })
  raw(guest, 'setting', { name: 'zoom', value: 3 })
  r.flush()
  assert.equal(of(host, 'op').length, 0)
  assert.deepEqual(of(host, 'refused'), [
    { from: 'guest', what: 'op', type: 'comment:add' }, { from: 'guest', what: 'op', type: 'shape:add' }, { from: 'guest', what: 'setting', type: 'zoom' },
  ])
  host.p.setRole('guest', 'comment'); r.flush()
  raw(guest, 'op', { type: 'comment:add', body: 1 }); raw(guest, 'op', { type: 'shape:add' }); raw(guest, 'setting', { name: 'zoom', value: 3 })
  r.flush()
  assert.deepEqual(of(host, 'op').map((e) => (e as { type: string }).type), ['comment:add'])
  assert.deepEqual(of(host, 'refused').slice(3), [{ from: 'guest', what: 'op', type: 'shape:add' }, { from: 'guest', what: 'setting', type: 'zoom' }])
})

test('a guest cannot set roles: its own setRole is false, a forged role message is refused and changes nothing', () => {
  const { r, host, guest } = hostGuest()
  assert.equal(guest.p.setRole('guest', 'full'), false)
  assert.equal(guest.p.setRole('host', 'observer'), false)
  raw(guest, 'role', { id: 'guest', role: 'full' })
  r.flush()
  assert.deepEqual(of(host, 'refused'), [{ from: 'guest', what: 'role', type: 'role' }])
  assert.equal(host.p.get('guest')?.role, 'observer')
  assert.equal(host.p.setRole('nobody', 'full'), false)
  assert.equal(host.p.setRole('guest', 'god' as never), false)
})

test('the guest does not believe an owner claim of an untrusted peer, nor does the host believe the guest', () => {
  const r = rig()
  const everyone = (p: { kind: string }) => p.kind === 'own' || p.kind === 'bridge'     // the audience is not what is tested here
  const host = screen(r, 'host', { account: 'h', audience: everyone })
  const guest = screen(r, 'guest', { account: 'g', owner: true, audience: everyone })      // claims to be an owner
  const other = screen(r, 'other', { account: 'o', owner: true, audience: everyone })
  r.hub.bridge('host', 'guest'); r.hub.bridge('guest', 'other'); r.flush()
  assert.equal(host.p.get('guest')?.owner, false)                      // bridge, not trusted by default
  assert.equal(host.p.get('guest')?.role, 'observer')
  assert.equal(guest.p.get('host')?.owner, false)                      // the guest's default trust is 'own' only
  assert.equal(guest.p.get('host')?.role, 'observer')
  assert.equal(guest.p.self.owner, true)                               // it is its own owner...
  raw(guest, 'role', { id: 'other', role: 'observer' }, 'other'); r.flush()
  assert.deepEqual(of(other, 'refused'), [{ from: 'guest', what: 'role', type: 'role' }])   // ...but nobody believes it
  const guestRole = screen(r, 'g2', { account: 'g2', guestRole: 'comment', audience: everyone })
  r.hub.bridge('host', 'g2'); r.flush()
  assert.equal(host.p.get('g2')?.role, 'observer')
  assert.equal(guestRole.p.get('host')?.role, 'comment')               // its own guestRole applies to what it does not trust
})

test('a newcomer learns the assignments from the hello of an owner', () => {
  const { r, host, guest } = hostGuest()
  host.p.setRole('guest', 'comment'); r.flush()
  const late = screen(r, 'late', { account: 'g', owner: false, trust: (p) => p.id === 'host', audience: (p) => p.kind === 'own' || p.id === 'host' })   // the guest's account: sees the guest as own
  r.hub.bridge('host', 'late'); r.flush()
  assert.equal(late.p.get('guest')?.role, 'comment')                   // from the hello of the host
  assert.equal(late.p.get('host')?.role, 'full')
  assert.equal(late.p.self.role, 'observer')
  assert.equal(host.p.get('late')?.role, 'observer')
  assert.equal(guest.p.self.role, 'comment')
})

test('owners on one account can demote each other; a demoted owner is limited everywhere', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  assert.equal(a.p.setRole('b', 'observer'), true)
  r.flush()
  assert.equal(b.p.self.role, 'observer'); assert.equal(a.p.get('b')?.role, 'observer')
  assert.equal(b.p.op('x'), false)
  assert.equal(b.p.get('a')?.role, 'full')
  assert.equal(b.p.setRole('a', 'observer'), true)                     // still an owner: roles and ownership are two things
  r.flush()
  assert.equal(a.p.self.role, 'observer')
  const c = screen(r, 'c', { owner: false }); r.flush()
  assert.equal(a.p.get('c')?.role, 'observer')                         // owner: false on a trusted peer: a guest all the same
  raw(c, 'role', { id: 'a', role: 'full' }); r.flush()
  assert.equal(of(a, 'refused').length, 1)
})

test('a participant that leaves loses its assignment', () => {
  const { r, host, guest } = hostGuest()
  host.p.setRole('guest', 'full'); r.flush()
  guest.p.destroy(); guest.t.close(); r.flush()
  assert.equal(host.p.get('guest'), undefined)
  const again = screen(r, 'guest2', { account: 'g', audience: (p) => p.kind === 'own' || p.id === 'host' }); r.hub.bridge('host', 'guest2'); r.flush()
  assert.equal(host.p.get('guest2')?.role, 'observer')
  void again
})
