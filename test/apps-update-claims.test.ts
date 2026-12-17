// apps.update, the `claims` event, bind(run, null) keeping what the instance knows, ctx.state read live, ctx.live.owns.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { el, makeApps, probeApp, tick } from './apps-fixtures.ts'

test('update changes name, icon and color in place and tells update then list', () => {
  const { apps } = makeApps()
  const def = { id: 'a', name: 'A', mount: () => ({ unmount() {} }) }
  apps.register(def)
  const log: string[] = []
  apps.on('update', (e) => log.push(`update ${e.id} ${e.changed.join(',')} ${e.app.name}`))
  apps.on('list', (l) => log.push(`list ${l[0]!.name}`))
  assert.equal(apps.update('a', { name: 'Alpha', icon: 'star', color: '#fff' }), true)
  assert.deepEqual(log, ['update a name,icon,color Alpha', 'list Alpha'])
  assert.equal(apps.get('a')!.name, 'Alpha'); assert.equal(apps.get('a'), def)
  assert.equal(apps.get('a')!.icon, 'star')
  assert.equal(apps.update('a', { name: 'Alpha', icon: 'star' }), true)    // nothing changes: nothing is said
  assert.equal(log.length, 2)
  assert.equal(apps.update('a', { icon: null }), true)
  assert.equal('icon' in apps.get('a')!, false)
  assert.equal(log.length, 4)
})

test('update refuses what is not valid and never touches id or mount', () => {
  const { apps, events } = makeApps()
  const mount = () => ({ unmount() {} })
  apps.register({ id: 'a', name: 'A', mount })
  assert.equal(apps.update('nope', { name: 'x' }), false)
  assert.equal(apps.update('a', { name: '' }), false)
  assert.equal(apps.update('a', { name: 3 as never }), false)
  assert.equal(apps.update('a', { claims: ['ok', 4] as never }), false)
  assert.equal(apps.update('a', 'x' as never), false)
  assert.deepEqual(events, ['refused update nope unknown', 'refused update a invalid', 'refused update a invalid', 'refused update a invalid', 'refused update a invalid'])
  assert.equal(apps.update('a', { id: 'b', mount: null, keepAlive: false, name: 'Z' } as never), true)
  assert.equal(apps.get('a')!.name, 'Z'); assert.equal(apps.get('a')!.mount, mount); assert.equal(apps.get('a')!.keepAlive, undefined)
})

test('update on a frozen definition is refused and leaves it as it was', () => {
  const { apps, events } = makeApps()
  apps.register(Object.freeze({ id: 'a', name: 'A' }))
  assert.equal(apps.update('a', { name: 'B' }), false)
  assert.equal(apps.get('a')!.name, 'A')
  assert.deepEqual(events, ['refused update a invalid'])
})

test('the claims event follows the front application', async () => {
  const { apps } = makeApps()
  apps.register(probeApp('a', { claims: ['key:ArrowLeft', 'key:Space'] }).def)
  apps.register(probeApp('b', { claims: ['key:Space', 'key:Enter'] }).def)
  apps.register(probeApp('c').def)
  const seen: string[][] = []
  apps.on('claims', (e) => seen.push([...e.claims]))
  assert.deepEqual(apps.claims(), [])
  const p = apps.open('a'); apps.attach('a', el()); await p
  assert.deepEqual(seen, [['key:ArrowLeft', 'key:Space']])
  assert.deepEqual(apps.claims(), ['key:ArrowLeft', 'key:Space'])
  assert.equal(apps.claimed('key:Space'), true)
  const q = apps.open('b'); apps.attach('b', el()); await q
  assert.deepEqual(seen.at(-1), ['key:Enter', 'key:Space'])
  const n = seen.length
  const s = apps.open('c'); apps.attach('c', el()); await s              // nothing claimed: empty
  assert.deepEqual(seen.at(-1), [])
  apps.home(); await tick()
  assert.equal(seen.length, n + 1)                                       // empty to empty: nothing new
  assert.equal(apps.claims(), apps.claims())
})

test('the claims event follows a change of claims, a page embed and a removed application', async () => {
  const { apps } = makeApps()
  const off = apps.register(probeApp('a', { claims: ['x'] }).def)
  apps.register(probeApp('w', { claims: ['y'] }).def)
  const seen: string[][] = []
  apps.on('claims', (e) => seen.push([...e.claims]))
  const p = apps.open('a'); apps.attach('a', el()); await p
  apps.update('a', { claims: ['x', 'z'] })
  assert.deepEqual(seen.at(-1), ['x', 'z'])
  apps.update('a', { claims: ['x', 'z'] })
  assert.equal(seen.length, 2)
  const e = apps.embed('w', 'k'); e.attach(el()); await tick(); e.setActive(true)
  assert.deepEqual(seen.at(-1), ['x', 'y', 'z'])
  e.setActive(false)
  assert.deepEqual(seen.at(-1), ['x', 'z'])
  apps.update('a', { claims: null })
  assert.deepEqual(seen.at(-1), [])
  apps.update('a', { claims: ['q'] })
  off()
  assert.deepEqual(seen.at(-1), [])
})

test('bind(run, null) keeps the snapshot of the instance, and ctx.state is read live', async () => {
  const { apps } = makeApps()
  apps.register({ id: 'drawn', name: 'drawn' })
  const p = apps.open('drawn')
  const ctx = apps.context('drawn')!
  assert.equal(ctx.state, undefined)                                    // bound with no state at first
  apps.bind('drawn', { snapshot: () => ({ n: 3 }), unmount() {} })
  await p
  apps.bind('drawn', null)
  assert.deepEqual(apps.context('drawn')!.state, { n: 3 })
  assert.deepEqual(apps.snapshot().runs, [{ app: 'drawn', state: { n: 3 } }])
  apps.bind('drawn', { unmount() {} })                                  // a new instance, no snapshot: the old state stays for it
  assert.deepEqual(apps.context('drawn')!.state, { n: 3 })
})

test('a throwing snapshot at bind(run, null) is an error event and the drop still happens', async () => {
  const { apps, events } = makeApps()
  apps.register({ id: 'drawn', name: 'drawn' })
  const p = apps.open('drawn')
  apps.bind('drawn', { snapshot() { throw new Error('x') }, unmount() {} })
  await p
  apps.bind('drawn', null)
  assert.ok(events.includes('error snapshot'))
  assert.equal(apps.runs()[0].state, 'starting')
})

test('ctx.live passes the sub to the canvas and owns the sub-spaces', async () => {
  const calls: unknown[] = []
  const canvas = { space: 'app:notes', here: () => [], cursor: (c: unknown, o?: unknown) => void calls.push([c, o]), channel: () => { throw new Error('no') } }
  const apps = createApps({ places: { app: () => canvas as never } })
  apps.register({ id: 'notes', name: 'Notes' })
  void apps.open('notes')
  const live = apps.context('notes')!.live!
  live.cursor({ x: 1, y: 2 }, { sub: 'n:1' })
  live.cursor(null)
  assert.deepEqual(calls, [[{ x: 1, y: 2 }, { sub: 'n:1' }], [null, undefined]])
  assert.equal(live.owns('app:notes'), true)
  assert.equal(live.owns('app:notes/n:1'), true)
  assert.equal(live.owns('app:notesx'), false)
})
