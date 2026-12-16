// The element can be attached from inside a `runs` listener (the DOM stage does): the core must already be set up then.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { el, probeApp, tick } from './apps-fixtures.ts'

function attachOnRuns(apps: ReturnType<typeof createApps>) {
  const els = new Map<string, HTMLElement>()
  apps.on('runs', (runs) => {
    for (const r of [...runs, ...apps.embeds()]) if (r.state !== 'suspended') apps.attach(r.run, els.get(r.run) ?? els.set(r.run, el(r.run)).get(r.run)!)
  })
}

test('a mount that fails at once, with the element attached by a runs listener, answers false and leaves no front', async () => {
  const apps = createApps()
  apps.register({ id: 'bad', name: 'bad', mount() { throw new Error('no') } })
  attachOnRuns(apps)
  assert.equal(await apps.open('bad'), false)
  assert.equal(apps.front(), null)
  assert.deepEqual(apps.runs(), [])
})

test('the same failure over another application gives the front back to it', async () => {
  const apps = createApps()
  const a = probeApp('a')
  apps.register(a.def)
  apps.register({ id: 'bad', name: 'bad', mount() { throw new Error('no') } })
  attachOnRuns(apps)
  assert.equal(await apps.open('a'), true)
  assert.equal(await apps.open('bad'), false)
  assert.equal(apps.front(), 'a')
  assert.equal(apps.runs()[0]!.state, 'active')
})

test('restore with a listener that attaches: the runs stay suspended and the front gets its state', async () => {
  const apps = createApps()
  const a = probeApp('a')
  const b = probeApp('b')
  apps.register(a.def); apps.register(b.def)
  attachOnRuns(apps)
  apps.restore({ v: 1, front: 'a', runs: [{ app: 'a', state: { n: 1 } }, { app: 'b', state: { n: 2 } }] })
  await tick(); await tick()
  assert.deepEqual(a.probe.states, [{ n: 1 }])
  assert.deepEqual(b.probe.calls, [], 'b was not mounted')
  assert.equal(apps.runs().find((r) => r.app === 'b')!.state, 'suspended')
})
