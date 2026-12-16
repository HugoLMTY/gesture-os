import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveProfile } from '../src/apps/index.ts'
import { el, makeApps, openWith, probeApp, tick } from './apps-fixtures.ts'

const setup = (profile?: ReturnType<typeof resolveProfile>) => {
  const { apps, events } = makeApps(profile ? { profile } : {})
  const probes = { a: probeApp('a'), b: probeApp('b') }
  apps.register(probes.a.def); apps.register(probes.b.def)
  return { apps, events, probes }
}

test('snapshot has the front, the apps and their state, no thumbnail, and survives JSON', async () => {
  const { apps } = setup()
  await openWith(apps, 'a')
  await openWith(apps, 'b')
  const s = apps.snapshot()
  assert.equal(s.v, 1)
  assert.equal(s.front, 'b')
  assert.deepEqual(s.runs.map((r) => r.app), ['b', 'a'])
  assert.ok(!JSON.stringify(s).includes('thumbnail'))
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s)
  assert.deepEqual(s.runs[0].state, { from: 'b', n: 2 })
})

test('snapshot of a fresh run without snapshot() has no state key; embeds are left out', async () => {
  const { apps } = makeApps()
  apps.register({ id: 'plain', name: 'p', mount: () => ({ unmount() {} }) })
  apps.register(probeApp('clock').def)
  await openWith(apps, 'plain')
  apps.embed('clock', 'k')
  assert.deepEqual(apps.snapshot(), { v: 1, front: 'plain', runs: [{ app: 'plain' }] })
})

test('restore reopens the front with its state and leaves the others suspended', async () => {
  const one = setup()
  await openWith(one.apps, 'a')
  await openWith(one.apps, 'b')
  const snap = JSON.parse(JSON.stringify(one.apps.snapshot()))
  const two = setup()
  two.apps.restore(snap)
  assert.equal(two.apps.front(), 'b')
  two.apps.attach('b', el())
  await tick()
  assert.deepEqual(two.apps.runs().map((r) => `${r.run}:${r.state}`), ['b:active', 'a:suspended'])
  assert.deepEqual(two.probes.b.probe.states, [{ from: 'b', n: 2 }])
  assert.deepEqual(two.probes.a.probe.calls, [])
  const reopened = two.apps.open('a')
  two.apps.attach('a', el())
  assert.equal(await reopened, true)
  assert.deepEqual(two.probes.a.probe.states, [{ from: 'a', n: 3 }])
})

test('restore reads leniently and never throws', async () => {
  const { apps, events } = setup()
  for (const bad of [null, undefined, 3, 'x', [], {}, { runs: 'no' }, { v: 1, runs: [null, 4, { app: 7 }, { app: 'ghost' }, { app: 'a' }, { app: 'a' }], front: 'ghost' }]) apps.restore(bad)
  assert.deepEqual(apps.runs().map((r) => `${r.run}:${r.state}`), ['a:suspended'])
  assert.equal(apps.front(), null)
  assert.ok(events.includes('refused restore ghost unknown'))
  apps.restore({ v: 2, runs: [{ app: 'b' }] })
  assert.ok(events.includes('refused restore  version'))
  assert.deepEqual(apps.runs().map((r) => r.run), ['a'])
})

test('restore replaces what ran before', async () => {
  const { apps, probes } = setup()
  await openWith(apps, 'a')
  apps.restore({ v: 1, front: null, runs: [{ app: 'b', state: { x: 1 } }] })
  assert.ok(probes.a.probe.calls.includes('unmount'))
  assert.deepEqual(apps.runs().map((r) => `${r.run}:${r.state}`), ['b:suspended'])
  assert.equal(apps.front(), null)
})

test('restore under a kiosk profile opens the base with its state, then the front on top', async () => {
  const { apps, probes } = setup(resolveProfile('kiosk', { kiosk: 'a' }))
  apps.restore({ v: 1, front: 'b', runs: [{ app: 'b' }, { app: 'a', state: { score: 3 } }] })
  apps.attach('a', el()); apps.attach('b', el())
  await tick()
  assert.equal(apps.front(), 'b')
  assert.deepEqual(probes.a.probe.states, [{ score: 3 }])
  assert.deepEqual(apps.runs().map((r) => `${r.run}:${r.state}`), ['b:active', 'a:paused'])
})
