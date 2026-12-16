import { test } from 'node:test'
import assert from 'node:assert/strict'
import { el, makeApps, probeApp, tick } from './apps-fixtures.ts'

test('an embed is starting, then paused when its element is attached', async () => {
  const { apps } = makeApps()
  const a = probeApp('clock')
  apps.register(a.def)
  const e = apps.embed('clock', 'wall')
  assert.equal(e.run, 'clock@wall')
  assert.deepEqual(apps.embeds().map((r) => `${r.run}:${r.role}:${r.state}`), ['clock@wall:page:starting'])
  assert.equal(apps.front(), null)
  assert.deepEqual(apps.runs(), [])
  e.attach(el())
  await tick()
  assert.equal(apps.embeds()[0].state, 'paused')
  assert.deepEqual(a.probe.calls, ['mount', 'pause'])
  e.setActive(true)
  assert.equal(apps.embeds()[0].state, 'active')
  assert.deepEqual(a.probe.calls, ['mount', 'pause', 'resume'])
  e.setActive(false)
  assert.equal(apps.embeds()[0].state, 'paused')
})

test('setActive before the element is there: mounted active straight away', async () => {
  const { apps } = makeApps()
  const a = probeApp('clock')
  apps.register(a.def)
  const e = apps.embed('clock', 'k')
  e.setActive(true)
  e.attach(el())
  await tick()
  assert.equal(apps.embeds()[0].state, 'active')
  assert.deepEqual(a.probe.calls, ['mount'])
})

test('two embeds active together, each in its own element, with two different boxes', async () => {
  const boxes: Record<string, { width: number; height: number; landscape: boolean }> = {
    'clock@left': { width: 200, height: 100, landscape: true },
    'clock@right': { width: 80, height: 300, landscape: false },
  }
  const { apps } = makeApps({ box: (run) => boxes[run] })
  const a = probeApp('clock')
  apps.register(a.def)
  const l = apps.embed('clock', 'left')
  const r = apps.embed('clock', 'right')
  l.attach(el('l')); r.attach(el('r'))
  l.setActive(true); r.setActive(true)
  await tick()
  assert.deepEqual(apps.embeds().map((x) => x.state), ['active', 'active'])
  assert.equal(a.probe.instances.length, 2)
  assert.deepEqual(apps.context('clock@left')!.box(), boxes['clock@left'])
  assert.deepEqual(apps.context('clock@right')!.box(), boxes['clock@right'])
  boxes['clock@right'] = { width: 90, height: 300, landscape: false }
  apps.resize('clock@right')
  assert.deepEqual(a.probe.calls.filter((c) => c.startsWith('resize')), ['resize 90x300'])
})

test('a free role name is accepted; front is refused', async () => {
  const { apps, events } = makeApps()
  apps.register(probeApp('clock').def)
  const win = apps.embed('clock', 'w1', { role: 'scene-window' })
  assert.equal(apps.embeds()[0].role, 'scene-window')
  win.stop()
  const bad = apps.embed('clock', 'w2', { role: 'front' })
  assert.ok(events.includes('refused embed clock@w2 role'))
  bad.setActive(true); bad.attach(el()); bad.stop()      // a dead handle does nothing
  assert.deepEqual(apps.embeds(), [])
})

test('an embed never takes the front and does not disturb it', async () => {
  const { apps } = makeApps()
  const f = probeApp('game')
  apps.register(f.def); apps.register(probeApp('clock').def)
  const p = apps.open('game'); apps.attach('game', el())
  await p
  const e = apps.embed('clock', 'k', { role: 'backdrop' })
  e.attach(el()); e.setActive(true)
  await tick()
  assert.equal(apps.front(), 'game')
  assert.deepEqual(f.probe.calls, ['mount'])
  assert.deepEqual(apps.runs().map((r) => r.run), ['game'])
})

test('stop unmounts and forgets the embed; the same key gives the same run', async () => {
  const { apps } = makeApps()
  const a = probeApp('clock')
  apps.register(a.def)
  const e = apps.embed('clock', 'k')
  const again = apps.embed('clock', 'k')
  assert.equal(apps.embeds().length, 1)
  again.attach(el())
  await tick()
  e.stop()
  assert.deepEqual(apps.embeds(), [])
  assert.deepEqual(a.probe.calls, ['mount', 'pause', 'unmount'])
  e.setActive(true)                                      // a stopped embed does nothing
  assert.deepEqual(apps.embeds(), [])
})

test('attach(null) takes the instance away; the next element brings it back when the embed is wanted', async () => {
  const { apps } = makeApps()
  const a = probeApp('clock')
  apps.register(a.def)
  const e = apps.embed('clock', 'k')
  e.setActive(true)
  e.attach(el('1'))
  await tick()
  e.attach(null)
  assert.equal(apps.embeds()[0].state, 'starting')
  assert.deepEqual(a.probe.calls, ['mount', 'snapshot', 'unmount'])
  e.attach(el('2'))
  await tick()
  assert.equal(apps.embeds()[0].state, 'active')
  assert.equal(a.probe.instances.length, 2)
})

test('an embed whose mount fails is removed with an error', async () => {
  const { apps, events } = makeApps()
  apps.register({ id: 'bad', name: 'b', mount() { throw new Error('x') } })
  const e = apps.embed('bad', 'k')
  e.attach(el())
  await tick()
  assert.ok(events.includes('error mount'))
  assert.deepEqual(apps.embeds(), [])
})
