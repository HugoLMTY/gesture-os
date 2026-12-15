// End to end over the real HTTP relay with a real bridge: the audience of a presence session. A bridged screen with the same
// session id is not let in by default (it receives nothing and cannot inject); both sides opt in and it is as it always was;
// opting in or out later with `refresh()`; the shared document follows the audience.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPresence } from '../src/presence/core.ts'
import type { Presence, PresenceEvents, PresenceOptions } from '../src/presence/core.ts'
import { createShared } from '../src/presence/shared.ts'
import type { Shared } from '../src/presence/shared.ts'
import type { Envelope } from '../src/transport/types.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

function screen(transport: RelayTransport, extra: Partial<PresenceOptions> = {}) {
  const presence: Presence = createPresence({ transport, cursorHz: 1000, ...extra })
  const shared: Shared = createShared({ presence, name: 'board:42', repairMs: 30, syncTimeoutMs: 400 })
  const log: { [K in keyof PresenceEvents]: PresenceEvents[K][] } = { participants: [], cursor: [], view: [], follow: [], role: [], op: [], setting: [], refused: [] }
  for (const k of Object.keys(log) as (keyof PresenceEvents)[]) presence.on(k, (e) => { (log[k] as unknown[]).push(e) })
  const received: Envelope[] = []                                   // every envelope of every channel that reached this transport
  transport.on('*', (e) => received.push(e))
  const ext: unknown[] = []
  presence.extend('x:probe', (m) => ext.push(m))
  return { transport, presence, shared, log, received, ext }
}
type Screen = ReturnType<typeof screen>
const idOf = (s: Screen) => s.transport.self.id

/** Host "Owner Mac" (alice) lets in `invited` (by name) besides its own screens; guest "Guest Phone" (bob) lets in `lets`. */
async function world(invited: Set<string>, guestLets: Set<string>, guestRole?: 'comment' | 'observer') {
  const env = await setup()
  const owner = screen(env.join('alice', 'Owner Mac'), { audience: (p) => p.kind === 'own' || invited.has(p.name), ...(guestRole ? { guestRole } : {}) })
  const guest = screen(env.join('bob', 'Guest Phone'), { owner: false, trust: (p) => p.name === 'Owner Mac', audience: (p) => p.kind === 'own' || guestLets.has(p.name) })
  await until(() => owner.transport.status === 'open' && guest.transport.status === 'open', 'open')
  return { ...env, owner, guest }
}
async function link(owner: Screen, guest: Screen) {
  const offer = await owner.transport.bridge.offer()
  assert.ok(offer.ok)
  assert.equal((await guest.transport.bridge.join(offer.ok ? offer.code : '')).ok, true)
  await until(() => owner.transport.bridge.requests().length === 1, 'request')
  assert.equal(await owner.transport.bridge.accept(owner.transport.bridge.requests()[0].id), true)
  await until(() => owner.transport.peers().length === 1 && guest.transport.peers().length === 1, 'bridged')
}
const presenceMsgs = (s: Screen) => s.received.filter((e) => e.channel === 'presence')

withCleanup('audience e2e: by default a bridged screen with the same session sees nothing, receives no presence message and cannot inject', async () => {
  const { owner, guest } = await world(new Set(), new Set())
  owner.shared.set('note/1', 'secret')
  await link(owner, guest)
  owner.presence.cursor({ x: 0.1, y: 0.2 }); owner.presence.view({ cam: 1 }); owner.presence.update({ name: 'Renamed' })
  owner.shared.set('note/2', 'live'); owner.shared.delete('note/1')
  // the guest, a modified client, throws everything at the owner (no `guestRole` or trust makes it count)
  const t = guest.transport
  t.send({ channel: 'presence', type: 'hello', body: { session: 'default', name: 'Intruder', role: 'full', owner: true } })
  t.send({ channel: 'presence', type: 'hello', to: idOf(owner), body: { session: 'default', name: 'Intruder', role: 'full', owner: true } })
  t.send({ channel: 'presence', type: 'cursor', body: { c: { x: 1, y: 1 } } })
  t.send({ channel: 'presence', type: 'op', body: { type: 'draw', body: 1 } })
  t.send({ channel: 'presence', type: 'role', to: idOf(owner), body: { id: idOf(owner), role: 'observer' } })
  t.send({ channel: 'presence', type: 'x:probe', body: { a: 1 } })
  t.send({ channel: 'presence', type: 'x:shared', body: { d: 'board:42', m: 'w', e: [['note/9', Date.now(), 0, 'rogue', 'mine']] } })
  t.send({ channel: 'presence', type: 'x:shared', to: idOf(owner), body: { d: 'board:42', m: 'q', id: 'zzz' } })
  await pause(400)                                                  // the repair rounds included
  assert.equal(presenceMsgs(guest).length, 0)
  assert.equal(guest.received.length, 0)
  assert.deepEqual(owner.presence.participants().map((p) => p.id), [idOf(owner)])
  assert.deepEqual(guest.presence.participants().map((p) => p.id), [idOf(guest)])
  assert.equal(owner.ext.length, 0)
  assert.equal(owner.shared.has('note/9'), false)
  assert.equal(owner.log.cursor.length + owner.log.op.length + owner.log.refused.length + owner.log.setting.length, 0)
  assert.ok(owner.log.participants.every((l) => l.length === 1))     // never anybody but itself
  assert.equal(owner.presence.self.role, 'full')
})

withCleanup('audience e2e: both sides opt in and the guest takes part as it always did', async () => {
  const { owner, guest } = await world(new Set(['Guest Phone']), new Set(['Owner Mac']), 'comment')
  await link(owner, guest)
  await until(() => owner.presence.get(idOf(guest)) !== undefined && guest.presence.get(idOf(owner)) !== undefined, 'both see each other')
  const g = owner.presence.get(idOf(guest))!
  assert.deepEqual([g.kind, g.role, g.owner], ['bridge', 'comment', false])
  guest.presence.cursor({ x: 0.25, y: 0.5, z: 0.75 })
  await until(() => owner.presence.get(idOf(guest))?.cursor !== null, 'cursor')
  assert.deepEqual(owner.presence.get(idOf(guest))?.cursor, { x: 0.25, y: 0.5, z: 0.75 })
  assert.equal(owner.presence.follow(idOf(guest)), true)
  assert.equal(owner.presence.setRole(idOf(guest), 'comment'), true)
  await until(() => guest.presence.self.role === 'comment', 'role given')
  assert.equal(guest.presence.op('comment:add', { t: 1 }), true)
  await until(() => owner.log.op.length === 1, 'op by role')
  assert.equal(guest.presence.op('draw'), false)
  guest.transport.send({ channel: 'presence', type: 'op', to: idOf(owner), body: { type: 'draw', body: null } })      // a modified client: the host refuses
  await until(() => owner.log.refused.length === 1, 'refused')
  owner.shared.set('comment:1', 'hi')
  await until(() => guest.shared.get('comment:1') === 'hi', 'document follows')
})

withCleanup('audience e2e: opting in later with refresh(): hello, the current view and the state of the shared document arrive', async () => {
  const invited = new Set<string>()
  const { owner, guest } = await world(invited, new Set(['Owner Mac']), 'observer')
  owner.shared.set('note/1', 'secret')
  owner.presence.view({ cam: 9 })
  await link(owner, guest)
  await pause(150)
  assert.equal(guest.received.filter((e) => e.channel === 'presence').length, 0)
  invited.add('Guest Phone')
  owner.presence.refresh()
  await until(() => guest.presence.get(idOf(owner)) !== undefined && owner.presence.get(idOf(guest)) !== undefined, 'greeted both ways')
  assert.deepEqual(guest.presence.viewOf(idOf(owner)), { cam: 9 })
  await until(() => guest.shared.synced && guest.shared.get('note/1') === 'secret', 'the state arrives')
  owner.shared.set('note/2', 'live')
  await until(() => guest.shared.get('note/2') === 'live', 'live edit')
})

withCleanup('audience e2e: opting out later with refresh(): the guest is told and forgotten, and gets nothing more (writes, repair digests)', async () => {
  const invited = new Set<string>(['Guest Phone'])
  const { owner, guest } = await world(invited, new Set(['Owner Mac']), 'observer')
  owner.shared.set('note/1', 'secret')
  await link(owner, guest)
  await until(() => guest.shared.synced && guest.shared.get('note/1') === 'secret' && owner.presence.get(idOf(guest)) !== undefined, 'in')
  guest.presence.cursor({ x: 0.5, y: 0.5 })
  await until(() => owner.presence.get(idOf(guest))?.cursor !== null, 'cursor')
  invited.delete('Guest Phone')
  owner.presence.refresh()
  await until(() => guest.received.some((e) => e.channel === 'presence' && e.type === 'bye'), 'told')
  await until(() => guest.presence.get(idOf(owner)) === undefined, 'forgotten there too')
  assert.equal(owner.presence.get(idOf(guest)), undefined)
  const count = guest.received.length
  owner.shared.set('note/2', 'after'); owner.shared.delete('note/1'); owner.presence.cursor({ x: 0.2, y: 0.2 }); owner.presence.op('x')
  await pause(500)                                                  // several repair looks
  assert.equal(guest.received.length, count)                        // zero envelopes after the bye
  assert.equal(guest.shared.get('note/2'), undefined)
  guest.presence.cursor({ x: 0.7, y: 0.7 })                         // and what it sends is ignored
  guest.shared.set('x', 1)
  await pause(150)
  assert.equal(owner.presence.get(idOf(guest)), undefined)
  assert.equal(owner.shared.has('x'), false)
})
