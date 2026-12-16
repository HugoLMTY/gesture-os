import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveProfile } from '../src/apps/index.ts'
import { el, makeApps, openWith, probeApp, tick } from './apps-fixtures.ts'

const three = (maxAlive: number, extra: Record<string, object> = {}) => {
  const { apps, events } = makeApps({ profile: resolveProfile('tablet', { maxAlive }) })
  const probes: Record<string, ReturnType<typeof probeApp>> = {}
  for (const id of ['a', 'b', 'c', 'd']) { probes[id] = probeApp(id, extra[id]); apps.register(probes[id].def) }
  return { apps, events, probes }
}
const states = (apps: ReturnType<typeof makeApps>['apps']) => apps.runs().map((r) => `${r.run}:${r.state}`)

test('beyond maxAlive the oldest paused run is suspended, its state kept', async () => {
  const { apps, probes } = three(2)
  await openWith(apps, 'a')
  await openWith(apps, 'b')
  assert.deepEqual(states(apps), ['b:active', 'a:paused'])
  await openWith(apps, 'c')
  assert.deepEqual(states(apps), ['c:active', 'b:paused', 'a:suspended'])
  assert.deepEqual(probes.a.probe.calls, ['mount', 'pause', 'snapshot', 'unmount'])
})

test('reopening a suspended run mounts it again with the state it kept', async () => {
  const { apps, probes } = three(2)
  await openWith(apps, 'a')
  await openWith(apps, 'b')
  await openWith(apps, 'c')
  assert.equal(await apps.open('a'), true)               // the element is still known to the core
  assert.deepEqual(probes.a.probe.states, [undefined, { from: 'a', n: 3 }])
  assert.deepEqual(states(apps), ['a:active', 'c:paused', 'b:suspended'])
})

test('open(id, { state }) gives the state to a fresh run', async () => {
  const { apps, probes } = three(2)
  await openWith(apps, 'a', { state: { page: 7 } })
  assert.deepEqual(probes.a.probe.states, [{ page: 7 }])
})

test('keepAlive: false suspends as soon as the application leaves the front', async () => {
  const { apps, probes } = three(5, { a: { keepAlive: false } })
  await openWith(apps, 'a')
  await openWith(apps, 'b')
  assert.deepEqual(states(apps), ['b:active', 'a:suspended'])
  assert.deepEqual(probes.a.probe.calls, ['mount', 'pause', 'snapshot', 'unmount'])
  apps.home()
  assert.deepEqual(states(apps), ['b:paused', 'a:suspended'])
})

test('home with a keepAlive: false front suspends it too', async () => {
  const { apps } = three(5, { a: { keepAlive: false } })
  await openWith(apps, 'a')
  apps.home()
  assert.deepEqual(states(apps), ['a:suspended'])
  assert.equal(await apps.open('a'), true)
  assert.deepEqual(states(apps), ['a:active'])
})

test('suspend(run) by hand: refused for the active front, accepted for a paused run', async () => {
  const { apps, events } = three(5)
  await openWith(apps, 'a')
  assert.equal(await apps.suspend('a'), false)
  assert.ok(events.includes('refused suspend a front'))
  await openWith(apps, 'b')
  assert.equal(await apps.suspend('a'), true)
  assert.equal(await apps.suspend('a'), true)            // already
  assert.deepEqual(states(apps), ['b:active', 'a:suspended'])
})

test('the thumbnail survives a suspension', async () => {
  const { apps } = makeApps({ profile: resolveProfile('tablet', { maxAlive: 1 }) })
  apps.register(probeApp('a', {}, { thumbnail: () => 'data:image/png;base64,AA' }).def)
  apps.register(probeApp('b').def)
  await openWith(apps, 'a')
  await openWith(apps, 'b')
  await tick()
  const a = apps.runs().find((r) => r.run === 'a')!
  assert.equal(a.state, 'suspended')
  assert.equal(a.thumbnail, 'data:image/png;base64,AA')
})

test('embeds do not count toward maxAlive', async () => {
  const { apps } = three(1)
  await openWith(apps, 'a')
  const e = apps.embed('b', 'x')
  e.attach(el())
  await tick()
  assert.deepEqual(states(apps), ['a:active'])
  assert.equal(apps.embeds()[0].state, 'paused')
})

test('lowering maxAlive with setProfile suspends what is over', async () => {
  const { apps } = three(3)
  await openWith(apps, 'a')
  await openWith(apps, 'b')
  await openWith(apps, 'c')
  apps.setProfile({ ...apps.profile, maxAlive: 1 })
  assert.deepEqual(states(apps), ['c:active', 'b:suspended', 'a:suspended'])
})
