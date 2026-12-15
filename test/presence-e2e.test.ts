// End to end: presence over a real relay on HTTP. Several screens of one account, each with its own presence and its
// own shared settings: who is there, pointers, following, roles enforced by the receivers, settings, leaving.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { createPresence } from '../src/presence/core.ts'
import type { Presence, PresenceOptions, PresenceEvents } from '../src/presence/core.ts'
import { CHANNEL_PRESENCE } from '../src/transport/types.ts'
import type { Transport } from '../src/transport/types.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

/** One screen: a transport, its settings (a value, a toggle, a choice), its presence, and a log of what it was told. */
function screen(transport: Transport, extra: Partial<PresenceOptions> = {}) {
  const settings = { zoom: 1, grid: false, mode: 'a' }
  const os = createCommands({ mac: false })
  os.value('zoom', { get: () => settings.zoom, set: (v) => { settings.zoom = v }, range: [0, 10] })
  os.toggle('grid', { get: () => settings.grid, set: (v) => { settings.grid = v } })
  os.choice('mode', { options: ['a', 'b', 'c'], get: () => settings.mode, set: (v) => { settings.mode = v } })
  // Fast throttles keep the test short; the throttle itself is covered by the unit tests.
  const presence = createPresence({ transport, os, cursorHz: 1000, viewHz: 1000, settingsHz: 1000, ...extra })
  const log: { [K in keyof PresenceEvents]: PresenceEvents[K][] } = { participants: [], cursor: [], view: [], follow: [], role: [], op: [], setting: [], refused: [] }
  for (const k of Object.keys(log) as (keyof PresenceEvents)[]) presence.on(k, (e) => { (log[k] as unknown[]).push(e) })
  return { transport, presence, os, settings, log }
}
type Screen = ReturnType<typeof screen>

const names = (s: Screen) => s.presence.participants().map((p) => p.name)
const everyoneSees = (list: Screen[], n: number) => list.every((s) => s.presence.participants().length === n)

/** Screens named after their letter: "Screen A", "Screen B"... all of account "alice". */
async function room(n: number, extra: (i: number) => Partial<PresenceOptions> = () => ({})) {
  const env = await setup()
  const screens = Array.from({ length: n }, (_, i) => screen(env.join('alice', `Screen ${String.fromCharCode(65 + i)}`), extra(i)))
  await until(() => everyoneSees(screens, n), 'participants converge')
  return { ...env, screens }
}
const idOf = (s: Screen) => s.transport.self.id

withCleanup('presence over the relay: the participant lists converge on every screen, and a screen that closes disappears', async () => {
  const { screens: [a, b, c] } = await room(3)
  for (const s of [a, b, c]) {
    assert.deepEqual(names(s).slice(1), ['Screen A', 'Screen B', 'Screen C'].filter((n) => n !== s.transport.self.name))
    assert.equal(s.presence.participants()[0].self, true)
    assert.equal(s.presence.participants().every((p) => p.role === 'full' && p.owner), true)
  }
  assert.equal(b.presence.get(idOf(a))?.kind, 'own')

  c.transport.close()
  await until(() => everyoneSees([a, b], 2), 'C is gone')
  assert.deepEqual(names(a), ['Screen A', 'Screen B'])
  assert.equal(a.presence.get(idOf(c)), undefined)
})

withCleanup('presence over the relay: a destroyed presence says bye while the transport stays', async () => {
  const { screens: [a, b, c] } = await room(3)
  c.presence.destroy()
  await until(() => everyoneSees([a, b], 2), 'C said bye')
  assert.equal(c.transport.status, 'open')
})

withCleanup('presence over the relay: name and colour updates propagate, and so does the meta', async () => {
  const { screens: [a, b, c] } = await room(3)
  a.presence.update({ name: 'Alice laptop', color: '#123456', meta: { page: 3 } })
  await until(() => [b, c].every((s) => s.presence.get(idOf(a))?.name === 'Alice laptop'), 'name')
  for (const s of [b, c]) {
    const p = s.presence.get(idOf(a))!
    assert.equal(p.color, '#123456')
    assert.deepEqual(p.meta, { page: 3 })
  }
  assert.ok(b.log.participants.length > 0)
  // The order of the list follows the new name: "Alice laptop" sorts before "Screen B".
  assert.deepEqual(names(c).slice(1), ['Alice laptop', 'Screen B'])
})

withCleanup('presence over the relay: a cursor arrives on the others, moves, and clears', async () => {
  const { screens: [a, b, c] } = await room(3)
  a.presence.cursor({ x: 0.25, y: 0.5, space: 'view' })
  await until(() => b.presence.get(idOf(a))?.cursor !== null && c.presence.get(idOf(a))?.cursor !== null, 'cursor shown')
  assert.deepEqual(b.presence.get(idOf(a))?.cursor, { x: 0.25, y: 0.5, space: 'view' })
  a.presence.cursor({ x: 0.75, y: 0.1, down: true })
  await until(() => b.presence.get(idOf(a))?.cursor?.x === 0.75, 'cursor moved')
  assert.deepEqual(c.presence.get(idOf(a))?.cursor, { x: 0.75, y: 0.1, down: true })
  assert.equal(a.log.cursor.length, 0)                                  // never one's own
  a.presence.cursor(null)
  await until(() => b.presence.get(idOf(a))?.cursor === null && c.presence.get(idOf(a))?.cursor === null, 'cursor cleared')
  assert.deepEqual(b.log.cursor.at(-1), { id: idOf(a), cursor: null })
  assert.equal(a.presence.self.cursor, null)
})

withCleanup('presence over the relay: following a view delivers it at once, on change, and stops when the followed one leaves', async () => {
  const { screens: [a, b, c] } = await room(3)
  a.presence.view({ yaw: 0.5, zoom: 2 })
  await until(() => b.presence.viewOf(idOf(a)) !== undefined, 'view known')
  assert.equal(b.log.view.length, 0)                                    // not following yet: nothing delivered
  assert.equal(b.presence.follow(idOf(a)), true)
  assert.deepEqual(b.log.view, [{ from: idOf(a), state: { yaw: 0.5, zoom: 2 } }])   // at once, with the last view
  assert.equal(b.presence.self.following, idOf(a))
  await until(() => c.presence.get(idOf(b))?.following === idOf(a), 'the others see who follows whom')

  a.presence.view({ yaw: 1.5, zoom: 3 })
  await until(() => b.log.view.length === 2, 'view on change')
  assert.deepEqual(b.log.view[1], { from: idOf(a), state: { yaw: 1.5, zoom: 3 } })
  c.presence.view({ yaw: 9 })                                           // another screen's view is not delivered to B
  await until(() => b.presence.viewOf(idOf(c)) !== undefined, 'C view known')
  assert.equal(b.log.view.length, 2)

  a.transport.close()
  await until(() => b.presence.get(idOf(a)) === undefined, 'A gone')
  assert.deepEqual(b.log.follow, [{ id: idOf(a) }, { id: null }])
  assert.equal(b.presence.self.following, null)
  a.presence.view({ yaw: 7 })                                           // after leaving nothing arrives
  assert.equal(b.log.view.length, 2)
})

withCleanup('presence over the relay: the owner assigns a role and the receivers enforce it', async () => {
  const { screens: [a, b, c] } = await room(3)
  // A modified client skips its own check: what B sends is raw, only the receivers can stop it.
  const rawOp = (s: Screen, type: string, body: unknown) => s.transport.send({ channel: CHANNEL_PRESENCE, type: 'op', body: { type, body } })
  const rawSetting = (s: Screen, name: string, value: unknown) => s.transport.send({ channel: CHANNEL_PRESENCE, type: 'setting', body: { name, value } })

  assert.equal(a.presence.setRole(idOf(b), 'observer'), true)
  await until(() => [a, b, c].every((s) => s.presence.get(idOf(b))?.role === 'observer'), 'B is an observer everywhere')
  assert.equal(b.log.role.at(-1)?.role, 'observer')
  assert.equal(b.presence.op('draw', 1), false)                         // the sender checks its own role too

  rawOp(b, 'draw', { x: 1 })
  rawOp(b, 'comment:add', { text: 'no' })
  rawSetting(b, 'grid', true)
  await until(() => a.log.refused.length === 3 && c.log.refused.length === 3, 'refused')
  assert.deepEqual(a.log.refused, [
    { from: idOf(b), what: 'op', type: 'draw' },
    { from: idOf(b), what: 'op', type: 'comment:add' },
    { from: idOf(b), what: 'setting', type: 'grid' },
  ])
  assert.equal(c.log.op.length, 0)
  assert.equal(a.settings.grid, false)
  assert.equal(c.settings.grid, false)

  // `comment`: only `comment:` operations pass; settings are still refused.
  assert.equal(a.presence.setRole(idOf(b), 'comment'), true)
  await until(() => [a, c].every((s) => s.presence.get(idOf(b))?.role === 'comment'), 'B may comment')
  a.log.refused.length = 0
  assert.equal(b.presence.op('comment:add', { text: 'nice' }), true)
  rawOp(b, 'draw', { x: 2 })
  rawSetting(b, 'zoom', 5)
  await until(() => a.log.op.length === 1 && a.log.refused.length === 2, 'comment passes, the rest is refused')
  assert.deepEqual(a.log.op, [{ from: idOf(b), type: 'comment:add', body: { text: 'nice' }, role: 'comment' }])
  assert.deepEqual(c.log.op.map((e) => e.type), ['comment:add'])
  assert.equal(a.settings.zoom, 1)

  // Back to full: everything is allowed again, and arrives with the sender's role.
  assert.equal(a.presence.setRole(idOf(b), 'full'), true)
  await until(() => [a, b, c].every((s) => s.presence.get(idOf(b))?.role === 'full'), 'B is full again')
  assert.equal(b.presence.op('draw', { x: 3 }), true)
  b.os.run('zoom', { to: 6 })
  await until(() => a.log.op.length === 2 && c.settings.zoom === 6, 'allowed again')
  assert.deepEqual(a.log.op[1], { from: idOf(b), type: 'draw', body: { x: 3 }, role: 'full' })
  assert.equal(a.settings.zoom, 6)
})

withCleanup('presence over the relay: a role given by the owner reaches a screen that joins later', async () => {
  const env = await setup()
  const a = screen(env.join('alice', 'Screen A'))
  const b = screen(env.join('alice', 'Screen B'))
  await until(() => everyoneSees([a, b], 2), 'A and B')
  a.presence.setRole(idOf(b), 'observer')
  await until(() => b.presence.self.role === 'observer', 'B is an observer')
  const c = screen(env.join('alice', 'Screen C'))
  await until(() => everyoneSees([a, b, c], 3), 'C joined')
  await until(() => c.presence.get(idOf(b))?.role === 'observer', 'C learns the role of B')
})

withCleanup('presence over the relay: a shared setting arrives on the others and is not echoed back', async () => {
  const { screens: [a, b, c] } = await room(3)
  a.os.run('zoom', { to: 4 })
  a.os.run('grid', { to: true })
  a.os.run('mode', { to: 'c' })
  await until(() => [b, c].every((s) => s.settings.zoom === 4 && s.settings.grid && s.settings.mode === 'c'), 'settings arrived')
  assert.deepEqual(b.log.setting.map((e) => [e.from, e.name, e.value]), [[idOf(a), 'zoom', 4], [idOf(a), 'grid', true], [idOf(a), 'mode', 'c']])
  // A restore is applied without being sent on: no echo. A change by B afterwards proves the channel is alive and that
  // nothing came back to A before it.
  b.os.run('zoom', { to: 7 })
  await until(() => a.settings.zoom === 7 && c.settings.zoom === 7, 'both ways')
  assert.deepEqual(a.log.setting.map((e) => e.name), ['zoom'])
  assert.deepEqual(c.log.setting.map((e) => e.from), [idOf(a), idOf(a), idOf(a), idOf(b)])   // C was never told by B about A's changes
  // A local restore stays local.
  b.os.restore({ toggles: { grid: false } })
  b.os.run('mode', { to: 'b' })
  await until(() => a.settings.mode === 'b', 'later change arrives')
  assert.equal(a.settings.grid, true)
})

withCleanup('presence over the relay: a setting that is not shared, or of the wrong type, changes nothing', async () => {
  const { screens: [a, b] } = await room(2, (i) => (i === 1 ? { settings: ['zoom'] } : {}))
  a.os.run('grid', { to: true })
  a.os.run('zoom', { to: 3 })
  await until(() => b.settings.zoom === 3, 'zoom arrived')
  assert.equal(b.settings.grid, false)
  a.transport.send({ channel: CHANNEL_PRESENCE, type: 'setting', body: { name: 'mode', value: 7 } })
  a.transport.send({ channel: CHANNEL_PRESENCE, type: 'setting', body: { name: 'nope', value: 1 } })
  a.os.run('zoom', { to: 4 })
  await until(() => b.settings.zoom === 4, 'a later one arrived')
  assert.equal(b.settings.mode, 'a')
  assert.deepEqual(b.log.setting.map((e) => e.name), ['zoom', 'zoom'])
})
