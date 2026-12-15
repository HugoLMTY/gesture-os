import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPanelsCore, type PanelCore, type PanelRefusal, type PanelsCore, type PanelsCoreOptions } from '../src/panels/store.ts'
import type { PanelStore } from '../src/panels/stores.ts'

const make = (host: { width: number; height: number } | null, o: PanelsCoreOptions = {}) => {
  const core = createPanelsCore({ autosave: false, ...o })
  if (host) core.setHostBox(host)
  return core
}
const add = (core: PanelsCore, id: string, size = { width: 200, height: 100 }): PanelCore => {
  const p = core.define({ id, width: size.width })
  core.reportGeometry(id, size)
  return p
}
const BIG = { width: 1000, height: 800 }

test('round trip in the same host gives the same arrangement', () => {
  const a = make(BIG)
  const pa = add(a, 'one')
  const pb = add(a, 'two', { width: 300, height: 150 })
  pa.moveTo(120, 80)
  pb.moveTo(400, 300)
  pb.setOpacity(0.6)
  pb.pin()
  pb.collapse()
  pa.hide()
  pa.bringToFront()
  const snap = a.snapshot()
  const b = make(BIG)
  add(b, 'one')
  add(b, 'two', { width: 300, height: 150 })
  b.restore(JSON.parse(JSON.stringify(snap)))
  assert.deepEqual(b.snapshot(), snap)
  assert.equal(b.get('two')!.state.opacity, 0.6)
  assert.equal(b.get('two')!.state.pinned, true)
  assert.equal(b.get('two')!.state.collapsed, true)
  assert.equal(b.get('one')!.state.visible, false)
  assert.equal(b.get('one')!.state.order, 2)
})

test('shares: 0 flush left / top, 1 flush right / bottom', () => {
  const core = make(BIG)
  const p = add(core, 'a')
  p.moveTo(-50, -50)
  let e = core.snapshot().panels.a!
  assert.deepEqual([e.x, e.y, e.fx, e.fy], [8, 8, 0, 0])
  p.moveTo(5000, 5000)
  e = core.snapshot().panels.a!
  assert.deepEqual([e.x, e.y, e.fx, e.fy], [792, 692, 1, 1])
})

test('flush right stays flush right and centred stays centred in a smaller and a larger host', () => {
  const src = make(BIG)
  const flush = add(src, 'flush')
  const mid = add(src, 'mid')
  flush.moveTo(5000, 8)
  mid.moveTo(400, 350) // (1000 - 200 - 16) / 2 + 8 = 400, (800 - 100 - 16) / 2 + 8 = 350
  const snap = src.snapshot()
  assert.deepEqual([snap.panels.mid!.fx, snap.panels.mid!.fy], [0.5, 0.5])
  for (const host of [{ width: 600, height: 500 }, { width: 1600, height: 1200 }]) {
    const dst = make(host)
    add(dst, 'flush')
    add(dst, 'mid')
    dst.restore(snap)
    assert.equal(dst.get('flush')!.rect.x, host.width - 200 - 8)
    assert.equal(dst.get('mid')!.rect.x, (host.width - 200 - 16) / 2 + 8)
    assert.equal(dst.get('mid')!.rect.y, (host.height - 100 - 16) / 2 + 8)
    assert.equal(dst.get('flush')!.state.x, host.width - 200 - 8)
  }
})

test('without shares the absolute position is used and clamped', () => {
  const snap = { v: 1, host: null, panels: { a: { x: 900, y: 700, fx: null, fy: null, order: 1 } } }
  const core = make({ width: 500, height: 400 })
  const p = add(core, 'a')
  core.restore(snap)
  assert.deepEqual([p.state.x, p.state.y], [292, 292])
  const none = make(null)
  const q = add(none, 'a')
  none.restore(snap)
  assert.deepEqual([q.state.x, q.state.y], [900, 700]) // no host: nothing to clamp against
})

test('snapshot without a host or a size has no shares', () => {
  const core = make(null)
  const p = core.define({ id: 'a', width: 200 })
  p.moveTo(100, 100)
  const s = core.snapshot()
  assert.equal(s.host, null)
  assert.deepEqual([s.panels.a!.x, s.panels.a!.y, s.panels.a!.fx, s.panels.a!.fy], [100, 100, null, null])
  const sized = make(BIG)
  const q = sized.define({ id: 'a', width: 200 }) // height never measured
  q.moveTo(100, 100)
  const e = sized.snapshot().panels.a!
  assert.notEqual(e.fx, null)
  assert.equal(e.fy, null)
})

test('automatic panels stay automatic', () => {
  const src = make(BIG)
  add(src, 'a')
  const snap = src.snapshot()
  assert.deepEqual([snap.panels.a!.x, snap.panels.a!.y, snap.panels.a!.fx, snap.panels.a!.fy], [null, null, null, null])
  const dst = make(BIG)
  const p = add(dst, 'a')
  p.moveTo(300, 300)
  dst.restore(snap)
  assert.equal(p.state.auto, true)
})

test('sizes are kept within the bounds and the host', () => {
  const core = make({ width: 500, height: 400 })
  const p = add(core, 'a')
  core.restore({ v: 1, panels: { a: { x: 8, y: 8, width: 3000, height: 90000 } } })
  assert.equal(p.state.width, 484)
  assert.equal(p.state.height, 384)
  core.restore({ v: 1, panels: { a: { x: null, y: null, width: 10, height: 10 } } })
  assert.deepEqual([p.state.width, p.state.height], [120, 96])
})

test('order follows the snapshot, relative order kept, unlisted panels stay put', () => {
  const core = make(BIG)
  for (const id of ['a', 'b', 'c', 'd']) add(core, id)
  core.restore({ v: 1, panels: { a: { order: 9 }, c: { order: 2 }, b: { order: 5 } } })
  const orders = Object.fromEntries(core.list().map((p) => [p.id, p.state.order]))
  assert.deepEqual(orders, { c: 1, b: 2, a: 3, d: 4 })
  assert.deepEqual([...Object.values(orders)].sort(), [1, 2, 3, 4])
})

test('an entry for a panel defined later is applied at definition, once, until the next restore', () => {
  const core = make(BIG)
  add(core, 'a')
  core.restore({ v: 1, panels: { a: { order: 2 }, late: { x: 500, y: 400, fx: 0, fy: 0, visible: false, opacity: 0.5, order: 1 } } })
  const late = add(core, 'late')
  assert.equal(late.state.visible, false)
  assert.equal(late.state.opacity, 0.5)
  assert.deepEqual([late.state.x, late.state.y], [8, 8]) // the share wins over the absolute position
  assert.equal(late.state.order, 1)
  assert.equal(core.get('a')!.state.order, 2)
  core.remove('late')
  const again = add(core, 'late')
  assert.equal(again.state.visible, true) // not applied twice
  core.restore({ v: 1, panels: { other: { visible: false } } })
  assert.equal(add(core, 'late2').state.visible, true)
  const other = add(core, 'other')
  assert.equal(other.state.visible, false)
})

test('a defined panel the snapshot does not list is left alone', () => {
  const core = make(BIG)
  const a = add(core, 'a')
  const b = add(core, 'b')
  b.moveTo(300, 300)
  b.hide()
  core.restore({ v: 1, panels: { a: { visible: false } } })
  assert.equal(a.state.visible, false)
  assert.deepEqual([b.state.x, b.state.y, b.state.visible], [300, 300, false])
})

test('garbage does nothing and does not throw', () => {
  const core = make(BIG)
  const p = add(core, 'a')
  p.moveTo(100, 100)
  const before = JSON.stringify(core.snapshot())
  let changes = 0
  core.on('change', () => changes++)
  const junk: unknown[] = [
    undefined, null, 0, 'x', [], {}, { v: 2, panels: { a: { visible: false } } }, { v: 1 }, { v: 1, panels: null },
    { v: 1, panels: [] }, { v: '1', panels: { a: { visible: false } } },
  ]
  for (const j of junk) assert.doesNotThrow(() => core.restore(j))
  assert.equal(JSON.stringify(core.snapshot()), before)
  assert.equal(changes, 0)
  core.restore({ v: 1, panels: { a: 5, b: null, c: { x: 'no', visible: 'yes', opacity: NaN, order: 'top' }, a2: { x: 5 } } })
  assert.equal(JSON.stringify(core.snapshot()), before)
  core.restore({ v: 1, panels: { a: { opacity: -3, x: 100, y: Infinity, fx: 'z', pinned: true } } })
  assert.equal(p.state.opacity, 0.4)
  assert.equal(p.state.pinned, true)
  assert.deepEqual([p.state.x, p.state.y], [100, 100])
})

test('garbage does not drop what a previous restore is still waiting for', () => {
  const core = make(BIG)
  core.restore({ v: 1, panels: { late: { visible: false } } })
  core.restore('nope')
  assert.equal(add(core, 'late').state.visible, false)
})

test('shares wait for the host when it is not known yet', () => {
  const core = make(null)
  const p = core.define({ id: 'a', width: 200 })
  core.restore({ v: 1, host: BIG, panels: { a: { x: 792, y: 692, fx: 1, fy: 1, pinned: true } } })
  assert.equal(p.state.pinned, true) // the rest applies at once
  assert.equal(p.state.x, null) // the position waits
  core.setHostBox({ width: 600, height: 500 })
  assert.equal(p.state.x, null) // and for the size of the panel
  core.reportGeometry('a', { width: 200, height: 100 })
  assert.deepEqual([p.state.x, p.state.y], [392, 392])
  core.setHostBox({ width: 700, height: 500 })
  assert.equal(p.state.x, 392) // applied once
})

test('goes through the draft: events, dirty, autosave', async () => {
  let timer: (() => void) | undefined
  const calls: unknown[] = []
  const store: PanelStore = { load: () => ({}), save: async (_s, changed) => { calls.push(changed); return 'saved' } }
  const core = make(BIG, { store, autosave: true, setTimeout: (fn) => { timer = fn; return 1 }, clearTimeout: () => { timer = undefined } })
  const p = add(core, 'a')
  const seen: string[] = []
  core.on('change', (e) => seen.push(`change:${e.ids}`))
  core.on('dirty', (d) => seen.push(`dirty:${d}`))
  p.on('hide', () => seen.push('hide'))
  p.on('move', () => seen.push('move'))
  core.restore({ v: 1, panels: { a: { x: 300, y: 200, fx: null, fy: null, visible: false } } })
  assert.ok(seen.includes('hide') && seen.includes('move') && seen.includes('change:a') && seen.includes('dirty:true'))
  assert.equal(core.dirty, true)
  assert.ok(timer, 'autosave scheduled')
  timer!()
  await new Promise((r) => setImmediate(r))
  assert.equal(calls.length, 1)
})

test('without autosave the draft waits for save() and revert() undoes it', async () => {
  const core = make(BIG)
  const p = add(core, 'a')
  core.restore({ v: 1, panels: { a: { x: 300, y: 200, pinned: true } } })
  assert.equal(core.dirty, true)
  core.revert()
  assert.deepEqual([p.state.x, p.state.pinned, core.dirty], [null, false, false])
  core.restore({ v: 1, panels: { a: { x: 300, y: 200 } } })
  assert.equal(await core.save(), 'saved')
  assert.equal(core.dirty, false)
})

test('a restore that clamps or cuts a move short never reports a refusal', () => {
  const core = make({ width: 500, height: 400 })
  const p = add(core, 'a')
  const seen: PanelRefusal[] = []
  core.on('refused', (r) => seen.push(r))
  core.restore({ v: 1, panels: { a: { x: 9000, y: -9000, width: 3000, height: 3000, fx: null, fy: null } } })
  core.restore({ v: 1, panels: { a: { x: 800, y: 600, width: 100, fx: 1, fy: 1 } } })
  assert.deepEqual(seen, [])
  assert.deepEqual([p.state.x, p.state.y], [372, 292]) // the minimum width (120) leaves room up to 372
})

test('a snapshot after destroy does nothing', () => {
  const core = make(BIG)
  add(core, 'a')
  core.destroy()
  assert.doesNotThrow(() => core.restore({ v: 1, panels: { a: { visible: false } } }))
})
