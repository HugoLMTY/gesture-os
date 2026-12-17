import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AppInstance } from '../src/apps/index.ts'
import { resolveProfile } from '../src/apps/index.ts'
import { el, makeApps, openWith, probeApp, tick } from './apps-fixtures.ts'

const kiosk = () => {
  const { apps, events } = makeApps({ profile: resolveProfile('kiosk', { kiosk: 'game' }) })
  const game = probeApp('game')
  const settings = probeApp('settings')
  const wifi = probeApp('wifi')
  apps.register(game.def)
  apps.register(settings.def)
  apps.register(wifi.def)
  return { apps, events, game, settings, wifi }
}
const states = (apps: ReturnType<typeof makeApps>['apps']) => apps.runs().map((r) => `${r.run}:${r.state}`)

test('the base opens on its own as soon as it is registered', async () => {
  const { apps, game } = kiosk()
  assert.equal(apps.front(), 'game')
  apps.attach('game', el())
  await tick()
  assert.deepEqual(states(apps), ['game:active'])
  assert.deepEqual(game.probe.calls, ['mount'])
})

test('close of the base is refused, with the reason kiosk', async () => {
  const { apps, events, game } = kiosk()
  apps.attach('game', el())
  await tick()
  assert.equal(await apps.close('game'), false)
  assert.equal(await apps.close(), false)
  assert.ok(events.includes('refused close game kiosk'))
  assert.equal(await apps.suspend('game'), false)
  assert.ok(events.includes('refused suspend game kiosk'))
  assert.deepEqual(game.probe.calls, ['mount'])
})

test('another application opens over the base: the base is paused, still mounted', async () => {
  const { apps, game, settings } = kiosk()
  apps.attach('game', el())
  await tick()
  assert.equal(await openWith(apps, 'settings'), true)
  assert.equal(apps.front(), 'settings')
  assert.deepEqual(states(apps), ['settings:active', 'game:paused'])
  assert.deepEqual(game.probe.calls, ['mount', 'pause'])
  assert.deepEqual(settings.probe.calls, ['mount'])
})

test('home() closes the application on top and the base resumes', async () => {
  const { apps, game, settings } = kiosk()
  apps.attach('game', el())
  await tick()
  await openWith(apps, 'settings')
  assert.equal(apps.home(), true)
  assert.equal(apps.front(), 'game')
  assert.deepEqual(states(apps), ['game:active'])
  assert.deepEqual(game.probe.calls, ['mount', 'pause', 'resume'])      // never unmounted
  assert.deepEqual(settings.probe.calls, ['mount', 'pause', 'unmount'])
})

test('home() is false when the base is already in front', async () => {
  const { apps } = kiosk()
  apps.attach('game', el())
  await tick()
  assert.equal(apps.home(), false)
  assert.equal(apps.front(), 'game')
})

test('opening a second application over the first closes the first', async () => {
  const { apps, settings, wifi } = kiosk()
  apps.attach('game', el())
  await tick()
  await openWith(apps, 'settings')
  await openWith(apps, 'wifi')
  assert.deepEqual(states(apps), ['wifi:active', 'game:paused'])
  assert.deepEqual(settings.probe.calls, ['mount', 'pause', 'unmount'])
  assert.deepEqual(wifi.probe.calls, ['mount'])
})

test('an application on top is closed even with keepAlive true, and reopens without state', async () => {
  const { apps, settings } = kiosk()
  apps.attach('game', el())
  await tick()
  await openWith(apps, 'settings')
  apps.home()
  await openWith(apps, 'settings')
  assert.deepEqual(settings.probe.states, [undefined, undefined])
  assert.equal(settings.probe.instances.length, 2)
})

test('front() is never null once the base is open', async () => {
  const { apps } = kiosk()
  apps.attach('game', el())
  await tick()
  const seen: (string | null)[] = []
  apps.on('front', (e) => seen.push(e.front))
  await openWith(apps, 'settings')
  apps.home()
  await openWith(apps, 'wifi')
  await apps.close()                                     // close the one on top: back to the base
  assert.equal(apps.front(), 'game')
  assert.ok(!seen.includes(null))
  assert.deepEqual(states(apps), ['game:active'])
})

test('opening the base while another application is on top is home()', async () => {
  const { apps } = kiosk()
  apps.attach('game', el())
  await tick()
  await openWith(apps, 'settings')
  assert.equal(await apps.open('game'), true)
  assert.equal(apps.front(), 'game')
  assert.deepEqual(states(apps), ['game:active'])
})

test('the base is never suspended, even under maxAlive pressure', async () => {
  const { apps } = makeApps({ profile: resolveProfile('kiosk', { kiosk: 'game', maxAlive: 1 }) })
  const game = probeApp('game')
  apps.register(game.def); apps.register(probeApp('settings').def)
  apps.attach('game', el())
  await tick()
  await openWith(apps, 'settings')
  assert.equal(apps.runs().find((r) => r.run === 'game')!.state, 'paused')
  assert.ok(!game.probe.calls.includes('unmount'))
})

test('the mount of the application on top can be a promise', async () => {
  const { apps, game } = kiosk()
  apps.attach('game', el())
  await tick()
  let release!: (i: AppInstance) => void
  apps.register({ id: 'slow', name: 'slow', mount: () => new Promise<AppInstance>((r) => { release = r }) })
  const p = apps.open('slow')
  apps.attach('slow', el())
  await tick()
  assert.deepEqual(game.probe.calls, ['mount', 'pause'])
  assert.equal(apps.front(), 'slow')
  release({ unmount() {} })
  assert.equal(await p, true)
  assert.deepEqual(states(apps), ['slow:active', 'game:paused'])
})

test('an application on top whose mount fails: the base takes the front back', async () => {
  const { apps, game } = kiosk()
  apps.attach('game', el())
  await tick()
  apps.register({ id: 'bad', name: 'bad', mount() { throw new Error('x') } })
  const p = apps.open('bad')
  apps.attach('bad', el())
  assert.equal(await p, false)
  assert.equal(apps.front(), 'game')
  assert.deepEqual(game.probe.calls, ['mount', 'pause', 'resume'])
  assert.deepEqual(states(apps), ['game:active'])
})

test('the base opened by the host before its element exists is not cancelled by another open', async () => {
  const { apps, game } = kiosk()                          // base is starting, no element yet
  void apps.open('settings')
  apps.attach('settings', el())
  apps.attach('game', el())
  await tick()
  assert.deepEqual(states(apps), ['settings:active', 'game:paused'])
  assert.deepEqual(game.probe.calls, ['mount', 'pause'])
})

test('the switcher is refused under the kiosk profile', () => {
  const { apps, events } = kiosk()
  assert.equal(apps.setSwitcher(true), false)
  assert.ok(events.includes('refused switcher  switcher'))
})

test('a base registered after the profile still opens; one registered before does too (setProfile)', async () => {
  const { apps } = makeApps({ profile: resolveProfile('tablet') })
  const g = probeApp('game')
  apps.register(g.def)
  assert.equal(apps.front(), null)
  apps.setProfile(resolveProfile('kiosk', { kiosk: 'game' }))
  assert.equal(apps.front(), 'game')
  apps.attach('game', el())
  await tick()
  assert.deepEqual(states(apps), ['game:active'])
})

test('switching to a kiosk profile with nothing in front brings the base back, with its state', async () => {
  const { apps } = makeApps({ profile: resolveProfile('tablet') })
  const game = probeApp('game', { keepAlive: false })
  const other = probeApp('other')
  apps.register(game.def); apps.register(other.def)
  const els = new Map<string, HTMLElement>()
  apps.on('runs', (runs) => { for (const r of runs) if (r.state !== 'suspended') apps.attach(r.run, els.get(r.run) ?? els.set(r.run, el(r.run)).get(r.run)!) })
  await apps.open('game')
  apps.home()                                            // keepAlive false: suspended, nothing in front
  assert.deepEqual(states(apps), ['game:suspended'])
  assert.equal(apps.front(), null)
  apps.setProfile(resolveProfile('kiosk', { kiosk: 'game' }))
  await tick()
  assert.equal(apps.front(), 'game')
  assert.deepEqual(states(apps), ['game:active'])
  assert.equal(game.probe.states.length, 2)
  assert.notEqual(game.probe.states[1], undefined, 'it starts again from its kept state')
})

test('switching to a kiosk profile while another application is in front leaves it there; home() goes to the base', async () => {
  const { apps } = makeApps({ profile: resolveProfile('tablet') })
  const game = probeApp('game')
  const other = probeApp('other')
  apps.register(game.def); apps.register(other.def)
  const els = new Map<string, HTMLElement>()
  apps.on('runs', (runs) => { for (const r of runs) if (r.state !== 'suspended') apps.attach(r.run, els.get(r.run) ?? els.set(r.run, el(r.run)).get(r.run)!) })
  await apps.open('game')
  await apps.open('other')
  apps.setProfile(resolveProfile('kiosk', { kiosk: 'game' }))
  await tick()
  assert.equal(apps.front(), 'other')
  assert.equal(apps.home(), true)
  await tick()
  assert.equal(apps.front(), 'game')
  assert.deepEqual(states(apps), ['game:active'])
})
