import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSpace, SPACE_PROFILES } from '../src/space/index.ts'
import type { SpacePage } from '../src/space/index.ts'
import { makeApps, probeApp, tick } from './apps-fixtures.ts'
import { page, win } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const wins = (n: number, extra = {}): SpacePage => page(Array.from({ length: n }, (_, i) => win(`w${i}`, { at: { to: 'page', corner: 'top-left', x: 10 + i * 5, y: 10 + i * 5 }, ...extra })))
const setup = (p: SpacePage, o: { app?: Record<string, unknown>; profile?: keyof typeof SPACE_PROFILES } = {}) => {
  const { apps } = makeApps()
  const a = probeApp('clock', o.app)
  apps.register(a.def)
  const space = createSpace({ page: p, view, apps, profile: o.profile })
  return { apps, a, space }
}

test('windows get embeds: animated first, the rest frozen, a window past the profile suspended', () => {
  const { space, apps } = setup(wins(6), { profile: 'tablet' })
  const b = space.budget
  assert.ok(b.animated.length <= SPACE_PROFILES.tablet.animated)
  for (const id of b.animated) assert.equal(space.mountOf(id), 'animated')
  for (const id of b.frozen) assert.equal(space.mountOf(id), 'frozen')
  for (const id of b.unmounted) assert.equal(space.mountOf(id), 'unmounted')
  assert.equal(space.mountOf('nope'), null)
  const live = [...b.animated, ...b.frozen]
  for (const id of live) assert.ok(space.embedOf(id))
  assert.equal(apps.embeds().length, live.length + b.unmounted.filter((id) => space.embedOf(id)).length)
})

test('the embeds event comes once per change, and setActive(false) freezes the animated windows', () => {
  const { space } = setup(wins(2))
  let n = 0
  space.on('embeds', () => { n++ })
  assert.equal(space.mountOf('w0'), 'animated')
  space.setActive(false)
  assert.equal(space.active, false)
  assert.equal(space.mountOf('w0'), 'frozen')
  space.setActive(true)
  assert.equal(space.mountOf('w0'), 'animated')
  assert.equal(n, 0)
})

test('a window that leaves the page is stopped and forgotten, one that comes is embedded', () => {
  const { space, apps } = setup(wins(2))
  const e = space.embedOf('w1')!
  assert.ok(e)
  let events = 0
  space.on('embeds', () => { events++ })
  space.setPage(wins(1))
  assert.equal(space.embedOf('w1'), null)
  assert.ok(!apps.embeds().some((r) => r.run === e.run))
  assert.equal(events, 1)
  space.setPage(wins(3))
  assert.ok(space.embedOf('w2'))
  assert.deepEqual(space.snapshot().states, {})
})

test('an application registered later gets its embeds when the list changes', () => {
  const { apps } = makeApps()
  const space = createSpace({ page: wins(1), view, apps })
  assert.equal(space.embedOf('w0'), null)
  let events = 0
  space.on('embeds', () => { events++ })
  apps.register(probeApp('clock').def)
  assert.ok(space.embedOf('w0'))
  assert.equal(events, 1)
})

test('the contexts ceiling: gl windows past it are unmounted, others untouched', () => {
  const { space } = setup(wins(4), { app: { gl: true }, profile: 'phone' })
  const gl = SPACE_PROFILES.phone.contexts
  const mounted = [...space.budget.animated, ...space.budget.frozen]
  assert.ok(mounted.length <= gl)
  assert.equal(space.budget.unmounted.length, 4 - mounted.length)
  for (const id of space.budget.unmounted) assert.equal(space.mountOf(id), 'unmounted')
})

test('a window pushed past the mounted ceiling is suspended with its state, and wakes when it comes back', async () => {
  const { space, apps, a } = setup(wins(8), { profile: 'phone' })
  const tick = () => new Promise((r) => setImmediate(r))
  for (let i = 0; i < 8; i++) space.embedOf(`w${i}`)!.attach({} as HTMLElement)
  await tick()
  assert.equal(a.probe.instances.length, 8)
  const old = space.embedOf('w0')!
  const stateOf = () => apps.embeds().find((r) => r.run === old.run)!.state
  space.setPage(wins(10))
  assert.equal(space.mountOf('w0'), 'unmounted')
  assert.equal(stateOf(), 'suspended')
  assert.ok(a.probe.calls.includes('unmount'))
  assert.ok(old.snapshot() !== undefined)
  space.setPage(wins(8))
  assert.notEqual(space.mountOf('w0'), 'unmounted')
  assert.notEqual(stateOf(), 'suspended')
})

test('thumbnailOf and the thumbnail event follow the embed', () => {
  const { space } = setup(wins(1))
  assert.equal(space.thumbnailOf('w0'), null)
  assert.equal(space.thumbnailOf('zz'), null)
  const seen: unknown[] = []
  space.on('thumbnail', (e) => { seen.push(e) })
  space.setView({ width: 900, height: 700 })
  assert.deepEqual(seen, [])
})

test('setApps with the registry the space already has does nothing: no remount, no event, same embeds', () => {
  const { apps, a, space } = setup(wins(3))
  const elOf = (id: string) => ({ name: id } as unknown as HTMLElement)
  for (let i = 0; i < 3; i++) space.embedOf(`w${i}`)!.attach(elOf(`w${i}`))
  assert.equal(a.probe.calls.filter((c) => c === 'mount').length, 3)
  const before = [0, 1, 2].map((i) => space.embedOf(`w${i}`))
  let events = 0
  space.on('embeds', () => { events++ })
  const calls = a.probe.calls.length
  space.setApps(apps)
  assert.equal(a.probe.calls.length, calls)
  assert.equal(a.probe.calls.filter((c) => c === 'unmount').length, 0)
  assert.equal(a.probe.calls.filter((c) => c === 'mount').length, 3)
  assert.equal(events, 0)
  assert.deepEqual([0, 1, 2].map((i) => space.embedOf(`w${i}`)), before)
  const bare = createSpace({ page: wins(1), view })
  let n = 0
  bare.on('embeds', () => { n++ })
  bare.setApps(null)
  assert.equal(n, 0)
})

test('setApps(null) stops every embed, destroy stops them and nothing throws afterwards', () => {
  const { space, apps } = setup(wins(2))
  assert.ok(apps.embeds().length > 0)
  space.setApps(null)
  assert.equal(apps.embeds().length, 0)
  assert.equal(space.embedOf('w0'), null)
  space.setApps(apps)
  assert.ok(apps.embeds().length > 0)
  space.destroy()
  assert.equal(apps.embeds().length, 0)
  space.destroy()
  space.setApps(apps)
  assert.equal(apps.embeds().length, 0)
})

test('captureThumbnail asks the application now and emits thumbnail', async () => {
  let n = 0
  const { space } = setup(wins(1))
  assert.equal(await space.captureThumbnail('w0'), null)    // not mounted yet
  assert.equal(await space.captureThumbnail('zz'), null)
  const { apps } = makeApps()
  apps.register(probeApp('clock', {}, { thumbnail: () => `data:image/png;base64,${++n}` }).def)
  const s = createSpace({ page: wins(1), view, apps })
  s.embedOf('w0')!.attach({ name: 'w0' } as unknown as HTMLElement)
  await tick()
  const seen: unknown[] = []
  s.on('thumbnail', (e) => { seen.push(e) })
  assert.equal(await s.captureThumbnail('w0'), 'data:image/png;base64,1')
  assert.equal(s.thumbnailOf('w0'), 'data:image/png;base64,1')
  assert.deepEqual(seen, [{ id: 'w0', thumbnail: 'data:image/png;base64,1' }])
  s.destroy()
  assert.equal(await s.captureThumbnail('w0'), null)
})
