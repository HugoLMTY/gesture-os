import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages, type PagesOptions } from '../src/pages/core.ts'

const make = (o: PagesOptions = {}) => {
  const pages = createPages({ pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], setTimer: () => 0, clearTimer: () => undefined, ...o })
  const log: [string, any][] = []
  for (const type of ['change', 'drag'] as const) pages.on(type, (e) => { log.push([type, e]) })
  return { pages, log, changes: () => log.filter(([t]) => t === 'change').map(([, e]) => e) }
}

test('beginDrag, dragTo and endDrag report the offset in pages', () => {
  const { pages, log } = make({ current: 'b' })
  pages.dragTo(0.3)
  assert.deepEqual({ ...pages.drag }, { active: false, offset: 0 }, 'no drag without beginDrag')
  pages.beginDrag()
  assert.deepEqual({ ...pages.drag }, { active: true, offset: 0 })
  pages.dragTo(0.3)
  assert.equal(pages.drag.offset, 0.3)
  pages.dragTo(-0.5)
  assert.equal(pages.drag.offset, -0.5)
  pages.dragTo(NaN)
  assert.equal(pages.drag.offset, -0.5)
  pages.endDrag({ cancel: true })
  assert.deepEqual({ ...pages.drag }, { active: false, offset: 0 })
  assert.deepEqual(log.at(-1), ['drag', { active: false, offset: 0 }])
})

test('edge resistance: beyond the first or last page the track follows by the resistance share, and never loops', () => {
  const { pages } = make({ config: { edgeResistance: 0.3 } })   // on 'a': nothing before
  pages.beginDrag()
  pages.dragTo(-1)
  assert.ok(Math.abs(pages.drag.offset - -0.3) < 1e-9)
  pages.dragTo(0.8)
  assert.equal(pages.drag.offset, 0.8, 'room ahead: free')
  pages.dragTo(1.5)
  assert.equal(pages.drag.offset, 1.5)
  pages.dragTo(3)
  assert.ok(Math.abs(pages.drag.offset - (2 + 0.3)) < 1e-9, 'two pages ahead are free, the rest resists')
  pages.endDrag({ cancel: true })
  const last = make({ current: 'c', config: { edgeResistance: 0.5 } })
  last.pages.beginDrag()
  last.pages.dragTo(1)
  assert.equal(last.pages.drag.offset, 0.5)
  last.pages.endDrag({})
  assert.equal(last.pages.current, 'c', 'a loop-enabled list still does not loop by dragging')
  assert.equal(last.pages.config.loop, true)
})

test('endDrag changes by one page past dragShare, either way', () => {
  const next = make({ current: 'b' })
  next.pages.beginDrag(); next.pages.dragTo(0.13); next.pages.endDrag()
  assert.equal(next.pages.current, 'c')
  assert.deepEqual(next.changes(), [{ current: 'c', previous: 'b', why: 'drag' }])
  const prev = make({ current: 'b' })
  prev.pages.beginDrag(); prev.pages.dragTo(-0.13); prev.pages.endDrag()
  assert.equal(prev.pages.current, 'a')
})

test('endDrag springs back under the threshold; the threshold itself does not change', () => {
  const { pages, changes } = make({ current: 'b' })
  pages.beginDrag(); pages.dragTo(0.12); pages.endDrag()
  assert.equal(pages.current, 'b')
  pages.beginDrag(); pages.dragTo(-0.05); pages.endDrag({ velocity: 0.4 })
  assert.equal(pages.current, 'b')
  assert.deepEqual(changes(), [])
  assert.equal(pages.drag.active, false)
})

test('a flick changes page whatever the distance, in the direction of the velocity', () => {
  const a = make({ current: 'b' })
  a.pages.beginDrag(); a.pages.dragTo(0.02); a.pages.endDrag({ velocity: 0.6 })
  assert.equal(a.pages.current, 'c')
  const b = make({ current: 'b' })
  b.pages.beginDrag(); b.pages.dragTo(0.02); b.pages.endDrag({ velocity: -0.6 })
  assert.equal(b.pages.current, 'a')
  const slow = make({ current: 'b', config: { flickSpeed: 2 } })
  slow.pages.beginDrag(); slow.pages.dragTo(0.02); slow.pages.endDrag({ velocity: 1.5 })
  assert.equal(slow.pages.current, 'b')
})

test('a flick at the end of the list does nothing', () => {
  const { pages, changes } = make({ current: 'c' })
  pages.beginDrag(); pages.dragTo(0.1); pages.endDrag({ velocity: 3 })
  assert.equal(pages.current, 'c')
  assert.deepEqual(changes(), [])
  const first = make()
  first.pages.beginDrag(); first.pages.dragTo(-0.5); first.pages.endDrag({ velocity: -3 })
  assert.equal(first.pages.current, 'a')
})

test('cancel never changes page, whatever the offset or velocity', () => {
  const { pages, changes } = make({ current: 'b' })
  pages.beginDrag(); pages.dragTo(0.9); pages.endDrag({ velocity: 5, cancel: true })
  assert.equal(pages.current, 'b')
  assert.deepEqual(changes(), [])
  pages.endDrag()   // nothing to end: harmless
})

test('go during a drag ends it; the change comes with the drag off', () => {
  const { pages } = make()
  pages.beginDrag(); pages.dragTo(0.5)
  pages.go('c')
  assert.equal(pages.current, 'c')
  assert.deepEqual({ ...pages.drag }, { active: false, offset: 0 })
})

test('a single page resists both ways', () => {
  const { pages } = make({ pages: [{ id: 'a' }], config: { edgeResistance: 0.25 } })
  pages.beginDrag(); pages.dragTo(1)
  assert.equal(pages.drag.offset, 0.25)
  pages.dragTo(-1)
  assert.equal(pages.drag.offset, -0.25)
  pages.endDrag({ velocity: 2 })
  assert.equal(pages.current, 'a')
})
