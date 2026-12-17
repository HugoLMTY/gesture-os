import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AppContext, AppPlacer, AppPlaceGrab } from '../src/apps/index.ts'
import { el, makeApps, probeApp, tick } from './apps-fixtures.ts'

const grabOf = (log: string[]): AppPlaceGrab => ({ move: () => void log.push('move'), drop: () => (log.push('drop'), true), cancel: () => void log.push('cancel') })
const placerOf = (log: string[], o: Partial<AppPlacer> = {}): AppPlacer => ({
  can: (zone) => (log.push(`can ${zone}`), true),
  grab: (zone) => (log.push(`grab ${zone}`), grabOf(log)),
  home: (zone) => (log.push(`home ${zone}`), true),
  ...o,
})
const opts = { at: { x: 1, y: 2 }, rect: { x: 0, y: 0, width: 10, height: 10 } }

async function rig() {
  const { apps, events } = makeApps()
  let ctx!: AppContext
  const a = probeApp('clock', { mount: (_el, c) => { ctx = c; return { unmount() {} } } })
  apps.register(a.def)
  const embed = apps.embed('clock', 'w', { role: 'window' })
  embed.attach(el())
  embed.setActive(true)
  await tick()
  return { apps, events, embed, ctx, def: a.def }
}

test('ctx.place gives the same object for the same name, and apps.context sees it too', async () => {
  const { apps, ctx } = await rig()
  const p = ctx.place('dock')
  assert.equal(ctx.place('dock'), p)
  assert.equal(apps.context('clock@w')!.place('dock'), p)
  assert.notEqual(ctx.place('rail'), p)
  assert.equal(p.zone, 'dock')
  assert.equal(p.el, null)
  assert.equal(p.out, false)
  assert.equal(p.can(), false)
  assert.equal(p.grab(opts), null)
  assert.equal(p.home(), false)
})

test('el follows embed.place; on is told once per change and never for the same value', async () => {
  const { embed, ctx } = await rig()
  const p = ctx.place('dock')
  let n = 0
  const off = p.on(() => { n++ })
  const e1 = el('one')
  embed.place('dock', e1)
  assert.equal(p.el, e1)
  assert.equal(p.out, true)
  assert.equal(n, 1)
  embed.place('dock', e1)
  assert.equal(n, 1)
  const e2 = el('two')
  embed.place('dock', e2)
  assert.deepEqual([p.el, n], [e2, 2])
  embed.place('rail', el('other'))                 // another zone: not this one
  assert.equal(n, 2)
  embed.place('dock', null)
  assert.deepEqual([p.el, p.out, n], [null, false, 3])
  embed.place('dock', null)
  assert.equal(n, 3)
  off()
  embed.place('dock', e1)
  assert.equal(n, 3)
  assert.equal(p.el, e1)
})

test('an element given before anyone asked for the zone is there when it is asked', async () => {
  const { embed, ctx } = await rig()
  const e1 = el('early')
  embed.place('dock', e1)
  assert.equal(ctx.place('dock').el, e1)
  embed.place('later', null)                       // nothing to forget, nothing made
  assert.equal(ctx.place('later').el, null)
})

test('no placer, then one: can, grab and home go to it; setPlacer tells even for the same object', async () => {
  const { embed, ctx } = await rig()
  const p = ctx.place('dock')
  const q = ctx.place('rail')
  let n = 0
  let m = 0
  p.on(() => { n++ })
  q.on(() => { m++ })
  assert.equal(p.can(), false)
  const log: string[] = []
  const placer = placerOf(log)
  embed.setPlacer(placer)
  assert.deepEqual([n, m], [1, 1])
  assert.equal(p.can(), true)
  const g = p.grab(opts)!
  g.move({ x: 1, y: 1 })
  assert.equal(g.drop(), true)
  g.cancel()
  assert.equal(p.home(), false, 'it is not out')
  embed.place('dock', el())
  assert.equal(p.grab(opts), null, 'already out')
  assert.equal(p.home(), true)
  assert.deepEqual(log, ['can dock', 'grab dock', 'move', 'drop', 'cancel', 'home dock'])
  embed.setPlacer(placer)
  assert.deepEqual([n, m], [3, 2])
  embed.setPlacer(null)
  assert.deepEqual([p.can(), p.home(), n], [false, false, 4])
})

test('the errors of a listener or of the placer are swallowed', async () => {
  const { embed, ctx } = await rig()
  const p = ctx.place('dock')
  let later = 0
  p.on(() => { throw new Error('listener') })
  p.on(() => { later++ })
  embed.place('dock', el())
  assert.equal(later, 1)
  embed.setPlacer({ can: () => { throw new Error('x') }, grab: () => { throw new Error('x') }, home: () => { throw new Error('x') } })
  assert.equal(p.can(), false)
  embed.place('dock', null)
  assert.equal(p.grab(opts), null)
  embed.place('dock', el())
  assert.equal(p.home(), false)
  embed.setPlacer({ can: () => 1 as never, grab: () => 'no' as never, home: () => 'yes' as never })
  embed.place('dock', null)
  assert.deepEqual([p.can(), p.grab(opts)], [false, null])
})

test('invalid names give an inert place and make nothing', async () => {
  const { embed, ctx } = await rig()
  for (const name of ['', 'x'.repeat(65), 3 as never, null as never, undefined as never]) {
    const p = ctx.place(name)
    assert.equal(p.el, null)
    assert.equal(p.can(), false)
    assert.equal(p.grab(opts), null)
    assert.equal(p.home(), false)
    let n = 0
    const off = p.on(() => { n++ })
    embed.place(name, el())
    embed.setPlacer(placerOf([]))
    assert.equal(n, 0)
    assert.equal(p.el, null)
    off()
    embed.setPlacer(null)
  }
  assert.ok(ctx.place('x'.repeat(64)).zone.length === 64)
})

test('stop forgets the places and tells them one last time', async () => {
  const { apps, embed, ctx } = await rig()
  const p = ctx.place('dock')
  embed.place('dock', el())
  embed.setPlacer(placerOf([]))
  const seen: (boolean)[] = []
  p.on(() => { seen.push(p.out) })
  embed.stop()
  assert.deepEqual(seen, [false])
  assert.deepEqual([p.el, p.out, p.can(), p.home()], [null, false, false, false])
  embed.place('dock', el())                          // a stopped handle does nothing
  assert.equal(p.el, null)
  // a new run of the same name starts clean
  const again = apps.embed('clock', 'w', { role: 'window' })
  assert.equal(apps.context('clock@w')!.place('dock').el, null)
  assert.notEqual(apps.context('clock@w')!.place('dock'), p)
  again.stop()
})

test('a suspended then woken run finds its places again', async () => {
  const { apps, embed } = await rig()
  const e1 = el('kept')
  const log: string[] = []
  embed.place('dock', e1)
  embed.setPlacer(placerOf(log))
  embed.suspend()
  await tick()
  assert.equal(apps.embeds()[0]!.state, 'suspended')
  embed.wake()
  await tick()
  const p = apps.context('clock@w')!.place('dock')
  assert.equal(p.el, e1)
  assert.equal(p.can(), true)
})

test('the place object is the run\'s: it survives the context of a mounting, which is inert once it is over', async () => {
  const { apps, embed, ctx } = await rig()
  const p = ctx.place('dock')
  embed.place('dock', el('x'))
  embed.suspend()
  await tick()
  assert.equal(ctx.place('dock').el, null, 'the old context is dead')
  assert.equal(ctx.place('dock').can(), false)
  assert.equal(apps.context('clock@w')!.place('dock'), p)
})

test('a front application never has a place; an application drawn by the host has', async () => {
  const { apps } = makeApps()
  let frontCtx!: AppContext
  apps.register({ id: 'main', name: 'main', mount: (_el, c) => { frontCtx = c; return { unmount() {} } } })
  void apps.open('main')
  apps.attach('main', el())
  await tick()
  const fp = frontCtx.place('dock')
  assert.deepEqual([fp.can(), fp.el, fp.out], [false, null, false])
  assert.equal(fp.grab(opts), null)
  // no mount: the host draws it and binds it
  apps.register({ id: 'host', name: 'host' })
  const embed = apps.embed('host', 'k', { role: 'window' })
  embed.setPlacer(placerOf([]))
  const hp = apps.context('host@k')!.place('dock')
  assert.equal(hp.can(), true)
  embed.place('dock', el())
  assert.equal(hp.out, true)
})

test('destroy forgets every place', async () => {
  const { apps, ctx } = await rig()
  const p = ctx.place('dock')
  let n = 0
  p.on(() => { n++ })
  apps.destroy()
  assert.equal(n, 1)
  assert.equal(p.can(), false)
  assert.equal(ctx.place('dock').el, null)
})
