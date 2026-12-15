// End to end: two accounts over a real relay on HTTP, linked by a bridge opened with a code. The guest of the other
// account takes part in presence with the session's `guestRole`; the owner can raise it; a handoff passes on the same
// transports; closing the bridge removes the guest.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { createHandoff } from '../src/handoff/core.ts'
import { createPresence } from '../src/presence/core.ts'
import type { Presence, PresenceEvents, PresenceOptions, Role } from '../src/presence/core.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

function screen(transport: RelayTransport, extra: Partial<PresenceOptions> = {}) {
  const settings = { zoom: 1, grid: false }
  const os = createCommands({ mac: false })
  os.value('zoom', { get: () => settings.zoom, set: (v) => { settings.zoom = v }, range: [0, 10] })
  os.toggle('grid', { get: () => settings.grid, set: (v) => { settings.grid = v } })
  const presence: Presence = createPresence({ transport, os, cursorHz: 1000, settingsHz: 1000, ...extra })
  const log: { [K in keyof PresenceEvents]: PresenceEvents[K][] } = { participants: [], cursor: [], view: [], follow: [], role: [], op: [], setting: [], refused: [] }
  for (const k of Object.keys(log) as (keyof PresenceEvents)[]) presence.on(k, (e) => { (log[k] as unknown[]).push(e) })
  // A view of the app that travels by value, on the same transport.
  const state = { doc: null as { title: string } | null }
  const handoff = createHandoff({ transport })
  handoff.register({}, {
    kind: 'doc',
    serialize: () => state.doc && { title: state.doc.title },
    hydrate: (c) => { state.doc = c as { title: string } },
  })
  return { transport, presence, os, settings, log, state, handoff }
}
type Screen = ReturnType<typeof screen>
const idOf = (s: Screen) => s.transport.self.id

/** The owner's screen "Owner Mac" of account "alice" and the guest's "Guest Phone" of account "bob", before any bridge. */
async function accounts(guestRole?: Role) {
  const env = await setup()
  // Neither side is let in by default: each names the other (the host: its own screens plus the invited guest; the guest: the host).
  const owner = screen(env.join('alice', 'Owner Mac'), { audience: (p) => p.kind === 'own' || p.name === 'Guest Phone', ...(guestRole ? { guestRole } : {}) })
  const guest = screen(env.join('bob', 'Guest Phone'), { audience: (p) => p.kind === 'own' || p.name === 'Owner Mac' })
  await until(() => owner.transport.status === 'open' && guest.transport.status === 'open', 'open')
  return { ...env, owner, guest }
}
/** The guest types the owner's code; the owner accepts. */
async function link(owner: Screen, guest: Screen) {
  const offer = await owner.transport.bridge.offer()
  assert.ok(offer.ok)
  assert.equal((await guest.transport.bridge.join(offer.ok ? offer.code : '')).ok, true)
  await until(() => owner.transport.bridge.requests().length === 1, 'request')
  assert.equal(await owner.transport.bridge.accept(owner.transport.bridge.requests()[0].id), true)
  await until(() => owner.presence.get(idOf(guest)) !== undefined && guest.presence.get(idOf(owner)) !== undefined, 'both see each other')
}

withCleanup('presence over a bridge: the guest appears with the session guest role, not what it claims', async () => {
  const { owner, guest } = await accounts('comment')
  assert.equal(owner.presence.participants().length, 1)                   // before the bridge: alone
  await link(owner, guest)
  const g = owner.presence.get(idOf(guest))!
  assert.deepEqual([g.name, g.kind, g.role, g.owner, g.self], ['Guest Phone', 'bridge', 'comment', false, false])
  // The guest claims 'full' and owner for itself; the owner's side does not believe it. The guest sees the owner as a guest too.
  const o = guest.presence.get(idOf(owner))!
  assert.deepEqual([o.name, o.kind, o.role, o.owner], ['Owner Mac', 'bridge', 'observer', false])
  assert.equal(guest.presence.self.role, 'full')
})

withCleanup('presence over a bridge: an observer guest is shown, but its operations and settings are refused', async () => {
  const { owner, guest } = await accounts('observer')
  await link(owner, guest)
  assert.equal(owner.presence.get(idOf(guest))?.role, 'observer')

  guest.presence.cursor({ x: 0.5, y: 0.25 })
  await until(() => owner.presence.get(idOf(guest))?.cursor !== null, 'cursor shown')
  assert.deepEqual(owner.presence.get(idOf(guest))?.cursor, { x: 0.5, y: 0.25 })

  assert.equal(guest.presence.op('draw', { x: 1 }), true)                // the guest believes it may; the owner's side decides
  assert.equal(guest.presence.op('comment:add', { text: 'hi' }), true)
  guest.os.run('zoom', { to: 5 })
  guest.os.run('grid', { to: true })
  await until(() => owner.log.refused.length === 4, 'all refused')
  assert.deepEqual(owner.log.refused.map((e) => [e.what, e.type]).sort(), [['op', 'comment:add'], ['op', 'draw'], ['setting', 'grid'], ['setting', 'zoom']])
  assert.equal(owner.log.op.length, 0)
  assert.deepEqual(owner.settings, { zoom: 1, grid: false })
  assert.equal(owner.log.setting.length, 0)

  // The other way round: the owner is just as much a stranger to the guest's presence.
  owner.os.run('zoom', { to: 2 })
  await until(() => guest.log.refused.some((e) => e.what === 'setting'), 'the guest refuses the owner too')
  assert.equal(guest.settings.zoom, 5)                                   // its own change stays; nothing was applied
})

withCleanup('presence over a bridge: the owner raises the role and then operations and settings pass', async () => {
  const { owner, guest } = await accounts('observer')
  await link(owner, guest)
  assert.equal(owner.presence.setRole(idOf(guest), 'comment'), true)
  assert.equal(owner.presence.get(idOf(guest))?.role, 'comment')
  guest.presence.op('draw', 1)
  guest.presence.op('comment:add', { text: 'ok' })
  await until(() => owner.log.refused.length === 1 && owner.log.op.length === 1, 'comment passes, draw does not')
  assert.deepEqual(owner.log.op[0], { from: idOf(guest), type: 'comment:add', body: { text: 'ok' }, role: 'comment' })
  assert.deepEqual(owner.log.refused[0], { from: idOf(guest), what: 'op', type: 'draw' })

  assert.equal(owner.presence.setRole(idOf(guest), 'full'), true)
  guest.presence.op('draw', { x: 2 })
  guest.os.run('zoom', { to: 6 })
  guest.os.run('grid', { to: true })
  await until(() => owner.log.op.length === 2 && owner.settings.zoom === 6 && owner.settings.grid, 'everything passes')
  assert.deepEqual(owner.log.op[1], { from: idOf(guest), type: 'draw', body: { x: 2 }, role: 'full' })
  assert.deepEqual(owner.log.setting.map((e) => [e.name, e.value]), [['zoom', 6], ['grid', true]])

  // Lowering it again takes the rights away at once.
  assert.equal(owner.presence.setRole(idOf(guest), 'observer'), true)
  guest.os.run('zoom', { to: 7 })
  await until(() => owner.log.refused.length === 2, 'refused again')
  assert.equal(owner.settings.zoom, 6)
})

withCleanup('presence over a bridge: a guest cannot raise its own role, and the owner cannot be given orders', async () => {
  const { owner, guest } = await accounts('observer')
  await link(owner, guest)
  assert.equal(guest.presence.setRole(idOf(guest), 'full'), true)         // only believed where it is an owner: here it is not
  await until(() => owner.log.refused.some((e) => e.what === 'role'), 'role assignment refused')
  assert.equal(owner.presence.get(idOf(guest))?.role, 'observer')
  guest.presence.op('draw', 1)
  await until(() => owner.log.refused.some((e) => e.what === 'op'), 'still refused')
  assert.equal(owner.log.op.length, 0)
})

withCleanup('presence over a bridge: a handoff copy passes while presence runs on the same transports', async () => {
  const { owner, guest } = await accounts('comment')
  await link(owner, guest)
  await until(() => owner.handoff.targets().length === 1 && guest.handoff.targets().length === 1, 'handoff targets')
  assert.deepEqual(owner.handoff.targets().map((t) => [t.name, t.kind]), [['Guest Phone', 'bridge']])

  owner.state.doc = { title: 'Bench' }
  guest.presence.cursor({ x: 0.1, y: 0.2 })
  const copy = owner.handoff.copy(owner.handoff.targets()[0].id)          // presence traffic goes on while the transfer runs
  owner.presence.cursor({ x: 0.9, y: 0.8 })
  guest.presence.op('comment:add', { text: 'during' })
  const r = await copy
  assert.equal(r.ok && r.mode, 'copy')
  assert.deepEqual(guest.state.doc, { title: 'Bench' })
  assert.deepEqual(owner.state.doc, { title: 'Bench' })
  await until(() => owner.log.op.length === 1 && guest.presence.get(idOf(owner))?.cursor !== null, 'presence still delivers')
  assert.deepEqual(owner.presence.get(idOf(guest))?.cursor, { x: 0.1, y: 0.2 })
  assert.deepEqual(guest.presence.get(idOf(owner))?.cursor, { x: 0.9, y: 0.8 })

  // And a handoff message is no presence message, and the other way round: the roles did not move.
  assert.equal(owner.presence.get(idOf(guest))?.role, 'comment')
  guest.state.doc = { title: 'Edited by the guest' }
  assert.equal((await guest.handoff.copy(guest.handoff.targets()[0].id)).ok, true)
  assert.equal(owner.state.doc?.title, 'Edited by the guest')
  assert.equal(owner.log.participants.length > 0, true)
})

withCleanup('presence over a bridge: closing the bridge removes the guest from the participant lists', async () => {
  const { owner, guest } = await accounts('observer')
  await link(owner, guest)
  guest.presence.cursor({ x: 0.5, y: 0.5 })
  await until(() => owner.presence.get(idOf(guest))?.cursor !== null, 'cursor')
  assert.equal(await guest.transport.bridge.close(idOf(owner)), true)
  await until(() => owner.presence.participants().length === 1 && guest.presence.participants().length === 1, 'alone again')
  assert.equal(owner.presence.get(idOf(guest)), undefined)
  assert.equal(guest.presence.get(idOf(owner)), undefined)
  assert.deepEqual(owner.handoff.targets(), [])

  // Nothing of the old role or cursor survives a new bridge with the same screens.
  await link(owner, guest)
  const g = owner.presence.get(idOf(guest))!
  assert.deepEqual([g.role, g.cursor], ['observer', null])
})

withCleanup('presence over a bridge: a second screen of the owner account is not reached by the bridge', async () => {
  const { owner, guest, join } = await accounts('observer')
  const other = screen(join('alice', 'Owner Phone'))
  await until(() => owner.presence.participants().length === 2, 'two screens of alice')
  await link(owner, guest)
  const names = (s: Screen) => s.presence.participants().map((p) => p.name).sort()
  assert.deepEqual(names(owner), ['Guest Phone', 'Owner Mac', 'Owner Phone'])
  assert.deepEqual(names(guest), ['Guest Phone', 'Owner Mac'])
  assert.deepEqual(names(other), ['Owner Mac', 'Owner Phone'])
})
