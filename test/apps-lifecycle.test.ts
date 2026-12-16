import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AppInstance } from '../src/apps/index.ts'
import { el, makeApps, openWith, probeApp, tick } from './apps-fixtures.ts'

test('open waits for the element, mounts, then the run is active', async () => {
  const { apps } = makeApps()
  const { def, probe } = probeApp('alpha')
  apps.register(def)
  let done = false
  const p = apps.open('alpha').then((ok) => { done = ok })
  await tick()
  assert.equal(done, false)
  assert.equal(apps.runs()[0].state, 'starting')
  assert.equal(apps.front(), 'alpha')
  assert.deepEqual(probe.calls, [])
  apps.attach('alpha', el())
  await p
  assert.equal(done, true)
  assert.deepEqual(probe.calls, ['mount'])
  assert.equal(apps.runs()[0].state, 'active')
})

test('an element attached before open is used at once', async () => {
  const { apps } = makeApps()
  const { def, probe } = probeApp('alpha')
  apps.register(def)
  apps.attach('alpha', el())
  assert.equal(await apps.open('alpha'), true)
  assert.deepEqual(probe.calls, ['mount'])
})

test('opening B pauses A; going back resumes it without mounting again', async () => {
  const { apps } = makeApps()
  const a = probeApp('alpha')
  const b = probeApp('beta')
  apps.register(a.def); apps.register(b.def)
  await openWith(apps, 'alpha')
  await openWith(apps, 'beta')
  assert.deepEqual(a.probe.calls, ['mount', 'pause'])
  assert.deepEqual(apps.runs().map((r) => `${r.run}:${r.state}`), ['beta:active', 'alpha:paused'])
  assert.equal(apps.front(), 'beta')
  assert.equal(await apps.open('alpha'), true)
  assert.deepEqual(a.probe.calls, ['mount', 'pause', 'resume'])
  assert.deepEqual(b.probe.calls, ['mount', 'pause'])
  assert.deepEqual(apps.runs().map((r) => r.run), ['alpha', 'beta'])
})

test('opening the front again changes nothing', async () => {
  const { apps } = makeApps()
  const a = probeApp('alpha')
  apps.register(a.def)
  await openWith(apps, 'alpha')
  assert.equal(await apps.open('alpha'), true)
  assert.deepEqual(a.probe.calls, ['mount'])
})

test('home pauses the front; open brings it back', async () => {
  const { apps } = makeApps()
  const a = probeApp('alpha')
  apps.register(a.def)
  await openWith(apps, 'alpha')
  assert.equal(apps.home(), true)
  assert.equal(apps.front(), null)
  assert.equal(apps.runs()[0].state, 'paused')
  assert.equal(apps.home(), false)
  assert.equal(await apps.open('alpha'), true)
  assert.deepEqual(a.probe.calls, ['mount', 'pause', 'resume'])
  assert.equal(apps.front(), 'alpha')
})

test('close unmounts and forgets the run', async () => {
  const { apps } = makeApps()
  const a = probeApp('alpha')
  apps.register(a.def)
  await openWith(apps, 'alpha')
  assert.equal(await apps.close(), true)
  assert.deepEqual(a.probe.calls, ['mount', 'unmount'])
  assert.deepEqual(apps.runs(), [])
  assert.equal(apps.front(), null)
})

test('a mount that throws: error event, run removed, A resumes, open gives false', async () => {
  const { apps, events } = makeApps()
  const a = probeApp('alpha')
  apps.register(a.def)
  apps.register({ id: 'bad', name: 'bad', mount() { throw new Error('nope') } })
  await openWith(apps, 'alpha')
  const p = apps.open('bad')
  apps.attach('bad', el())
  assert.equal(await p, false)
  assert.ok(events.includes('error mount'))
  assert.deepEqual(a.probe.calls, ['mount', 'pause', 'resume'])
  assert.equal(apps.front(), 'alpha')
  assert.deepEqual(apps.runs().map((r) => `${r.run}:${r.state}`), ['alpha:active'])
})

test('a mount that rejects does the same', async () => {
  const { apps, events } = makeApps()
  apps.register({ id: 'bad', name: 'bad', mount: () => Promise.reject(new Error('late')) })
  const p = apps.open('bad')
  apps.attach('bad', el())
  assert.equal(await p, false)
  assert.ok(events.includes('error mount'))
  assert.equal(apps.front(), null)
  assert.deepEqual(apps.runs(), [])
})

test('an async mount: the run is starting until it resolves', async () => {
  const { apps } = makeApps()
  let release!: (i: AppInstance) => void
  apps.register({ id: 'slow', name: 'slow', mount: () => new Promise<AppInstance>((r) => { release = r }) })
  const p = apps.open('slow')
  apps.attach('slow', el())
  await tick()
  assert.equal(apps.runs()[0].state, 'starting')
  release({ unmount() {} })
  assert.equal(await p, true)
  assert.equal(apps.runs()[0].state, 'active')
})

test('a mount that finishes after the run was cancelled is unmounted at once', async () => {
  const { apps } = makeApps()
  let release!: (i: AppInstance) => void
  const calls: string[] = []
  apps.register({ id: 'slow', name: 'slow', mount: () => new Promise<AppInstance>((r) => { release = r }) })
  apps.register(probeApp('other').def)
  const p = apps.open('slow')
  apps.attach('slow', el())
  await tick()
  await openWith(apps, 'other')                  // slow is cancelled
  assert.equal(await p, false)
  release({ unmount: () => void calls.push('unmount') })
  await tick()
  assert.deepEqual(calls, ['unmount'])
  assert.deepEqual(apps.runs().map((r) => r.run), ['other'])
})

test('bind route: no mount, the host hands the instance over', async () => {
  const { apps } = makeApps()
  const calls: string[] = []
  apps.register({ id: 'drawn', name: 'drawn' })
  const p = apps.open('drawn')
  await tick()
  assert.equal(apps.runs()[0].state, 'starting')
  const ctx = apps.context('drawn')!
  assert.equal(ctx.run, 'drawn')
  assert.equal(ctx.role, 'front')
  apps.bind('drawn', { pause: () => void calls.push('pause'), resume: () => void calls.push('resume'), unmount: () => void calls.push('unmount') })
  assert.equal(await p, true)
  assert.equal(apps.runs()[0].state, 'active')
  apps.home()
  assert.deepEqual(calls, ['pause'])
  await apps.close('drawn')
  assert.deepEqual(calls, ['pause', 'unmount'])
})

test('bind(run, null) drops the instance without unmounting it', async () => {
  const { apps } = makeApps()
  const calls: string[] = []
  apps.register({ id: 'drawn', name: 'drawn' })
  const p = apps.open('drawn')
  apps.bind('drawn', { unmount: () => void calls.push('unmount') })
  await p
  apps.bind('drawn', null)
  assert.deepEqual(calls, [])
  assert.equal(apps.runs()[0].state, 'starting')           // it is still the front: it waits for a new instance
})

test('bind is refused for an application that has a mount', async () => {
  const { apps, events } = makeApps()
  apps.register(probeApp('alpha').def)
  void apps.open('alpha')
  apps.bind('alpha', { unmount() {} })
  assert.ok(events.includes('refused bind alpha mount'))
})

test('thumbnail is asked at pause, kept when small, dropped when over 64 KB, async allowed', async () => {
  const { apps } = makeApps()
  let big = false
  const a = probeApp('alpha', {}, { thumbnail: () => (big ? 'x'.repeat(70000) : Promise.resolve('data:image/png;base64,AAA')) })
  apps.register(a.def); apps.register(probeApp('beta').def)
  await openWith(apps, 'alpha')
  await openWith(apps, 'beta')
  await tick()
  assert.equal(apps.runs().find((r) => r.run === 'alpha')!.thumbnail, 'data:image/png;base64,AAA')
  big = true
  await apps.open('alpha')
  await apps.open('beta')
  await tick()
  assert.equal(apps.runs().find((r) => r.run === 'alpha')!.thumbnail, 'data:image/png;base64,AAA')   // the huge one was not kept
})

test('a throwing pause is an error event, not an exception', async () => {
  const { apps, events } = makeApps()
  apps.register(probeApp('alpha', {}, { pause() { throw new Error('x') } }).def)
  apps.register(probeApp('beta').def)
  await openWith(apps, 'alpha')
  await openWith(apps, 'beta')
  assert.ok(events.includes('error pause'))
  assert.equal(apps.runs().find((r) => r.run === 'alpha')!.state, 'paused')
})

test('resize reads the element box and tells the instance only when it changed', async () => {
  const boxes: Record<string, { width: number; height: number; landscape: boolean }> = { alpha: { width: 100, height: 50, landscape: true } }
  const { apps } = makeApps({ box: (run, e) => (e ? boxes[run] : { width: 9, height: 9, landscape: false }) })
  const a = probeApp('alpha')
  apps.register(a.def)
  await openWith(apps, 'alpha')
  assert.deepEqual(apps.context('alpha')!.box(), { width: 100, height: 50, landscape: true })
  apps.resize()
  assert.deepEqual(a.probe.calls, ['mount'])               // same box as at mount
  boxes.alpha = { width: 120, height: 50, landscape: true }
  apps.resize('alpha')
  apps.resize()
  assert.deepEqual(a.probe.calls, ['mount', 'resize 120x50'])
})

test('box is zero without an element or without options.box', async () => {
  const { apps } = makeApps()
  apps.register({ id: 'drawn', name: 'd' })
  void apps.open('drawn')
  assert.deepEqual(apps.context('drawn')!.box(), { width: 0, height: 0, landscape: false })
  const { apps: b } = makeApps({ box: () => ({ width: 5, height: 5, landscape: false }) })
  b.register({ id: 'drawn', name: 'd' })
  void b.open('drawn')
  assert.deepEqual(b.context('drawn')!.box(), { width: 0, height: 0, landscape: false })   // no element attached
  assert.equal(b.context('nope'), null)
})

test('the switcher is open and closed through the profile', () => {
  const { apps, events } = makeApps()
  const seen: boolean[] = []
  apps.on('switcher', (v) => seen.push(v))
  assert.equal(apps.setSwitcher(true), true)
  assert.equal(apps.switcher, true)
  assert.equal(apps.setSwitcher(false), true)
  assert.deepEqual(seen, [true, false])
  apps.setProfile({ ...apps.profile, switcher: false })
  assert.equal(apps.setSwitcher(true), false)
  assert.ok(events.includes('refused switcher  switcher'))
})

test('opening an application closes the switcher', async () => {
  const { apps } = makeApps()
  apps.register(probeApp('alpha').def)
  apps.setSwitcher(true)
  await openWith(apps, 'alpha')
  assert.equal(apps.switcher, false)
})

test('a new element for a mounted run remounts it with its state', async () => {
  const { apps } = makeApps()
  const a = probeApp('alpha')
  apps.register(a.def)
  await openWith(apps, 'alpha')
  apps.attach('alpha', el('other'))
  await tick()
  assert.deepEqual(a.probe.calls, ['mount', 'snapshot', 'unmount', 'mount'])
  assert.equal(apps.runs()[0].state, 'active')
  assert.deepEqual(a.probe.states[1], { from: 'alpha', n: 2 })
})
