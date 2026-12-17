import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adapt, createSpace, resolve, sanitizeInsets, SPACE_PROFILES } from '../src/space/index.ts'
import { control, page, win } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const rectOf = (r: ReturnType<typeof resolve>, id: string) => r.elements.find((p) => p.id === id)!.rect
const A = { to: 'page', corner: 'top-left', x: 0, y: 0 } as const

test('sanitizeInsets: four whole non-negative sides, anything else is 0, never throws', () => {
  assert.deepEqual(sanitizeInsets(), { top: 0, right: 0, bottom: 0, left: 0 })
  assert.deepEqual(sanitizeInsets({ top: 10.4, bottom: 20.6 }), { top: 10, right: 0, bottom: 21, left: 0 })
  assert.deepEqual(sanitizeInsets({ top: -5, left: NaN, right: Infinity, bottom: '4' as never }), { top: 0, right: 0, bottom: 0, left: 0 })
  for (const bad of [null, 3, 'x', [], undefined]) assert.deepEqual(sanitizeInsets(bad), { top: 0, right: 0, bottom: 0, left: 0 })
  assert.equal(Object.is(sanitizeInsets({ top: -0 }).top, 0), true)
})

test('sanitizeInsets with a view keeps 64 px of width and of height, in proportion', () => {
  assert.deepEqual(sanitizeInsets({ top: 100, bottom: 100 }, { width: 500, height: 800 }), { top: 100, right: 0, bottom: 100, left: 0 })
  const i = sanitizeInsets({ top: 300, bottom: 100, left: 600, right: 600 }, { width: 500, height: 264 })
  assert.equal(i.top + i.bottom, 200)
  assert.ok(i.top > i.bottom, 'in proportion')
  assert.ok(500 - i.left - i.right >= 64 && 500 - i.left - i.right <= 65)
  assert.equal(i.left, i.right)
  const tiny = sanitizeInsets({ top: 10, left: 10 }, { width: 30, height: 0 })
  assert.deepEqual(tiny, { top: 0, right: 0, bottom: 0, left: 0 }, 'a view under 64 keeps no margin')
})

test('stack: the front window is the view minus the insets, the others behind it keep that size', () => {
  const p = page([win('a'), win('b')])
  const r = resolve(p, view, SPACE_PROFILES.phone, { insets: { bottom: 56, top: 10 } })
  assert.deepEqual(rectOf(r, 'b'), { x: 0, y: 10, width: 1000, height: 734 })
  assert.deepEqual(rectOf(r, 'a'), { x: 0, y: 10, width: 1000, height: 734 })
  const same = resolve(p, view, SPACE_PROFILES.phone)
  assert.deepEqual(rectOf(same, 'b'), { x: 0, y: 0, width: 1000, height: 800 })
})

test('tiled: the margin applies inside the reduced zone', () => {
  const p = page([win('a'), win('b'), win('c')])
  const prof = SPACE_PROFILES.tablet
  const none = resolve(p, view, prof)
  const withInsets = resolve(p, view, prof, { insets: { top: 40, left: 20, right: 20, bottom: 0 } })
  const a = rectOf(withInsets, 'a')
  assert.equal(a.x, 20 + prof.margin)
  assert.equal(a.y, 40 + prof.margin)
  const b = rectOf(withInsets, 'b')
  assert.equal(b.x + b.width, 1000 - 20 - prof.margin)
  const c = rectOf(withInsets, 'c')
  assert.equal(c.y + c.height, 800 - prof.margin)
  assert.deepEqual(rectOf(none, 'a'), { x: 8, y: 8, width: 488, height: 388 })
  const list = adapt(p.elements, view, prof, { insets: { top: 40 } })
  assert.equal((list[0] as any).at.y, 48)
})

test('a max window is the zone, in every profile; a free layout and controls are untouched', () => {
  const ins = { top: 30, bottom: 50, left: 4, right: 6 }
  for (const id of ['desktop', 'tablet', 'phone', 'wall'] as const) {
    const r = resolve(page([win('a', { max: true }), win('b')]), view, SPACE_PROFILES[id], { insets: ins })
    assert.deepEqual(rectOf(r, 'a'), { x: 4, y: 30, width: 990, height: 720 }, id)
  }
  const free = page([win('a'), control('c', { width: 40, height: 40 })])
  const base = resolve(free, view, SPACE_PROFILES.desktop)
  const reduced = resolve(free, view, SPACE_PROFILES.desktop, { insets: ins })
  assert.deepEqual(reduced.elements.map((e) => e.rect), base.elements.map((e) => e.rect))
  assert.deepEqual(rectOf(reduced, 'c'), { x: 8, y: 752, width: 40, height: 40 }, 'a control still lives in the reserved band')
})

test('no insets, empty insets and junk change nothing', () => {
  const p = page([win('a'), win('b'), win('c', { max: true })])
  for (const prof of [SPACE_PROFILES.tablet, SPACE_PROFILES.phone, SPACE_PROFILES.desktop]) {
    const base = resolve(p, view, prof)
    for (const insets of [{}, { top: 0 }, { top: -9, left: NaN }, null as never]) assert.deepEqual(resolve(p, view, prof, { insets }), base)
  }
})

test('the controller: option, getter, setInsets emits layout once, same values nothing', () => {
  const s = createSpace({ page: page([win('a', { max: true })]), profile: 'phone', view, insets: { bottom: 40.2, top: -1 } })
  assert.deepEqual(s.insets, { top: 0, right: 0, bottom: 40, left: 0 })
  assert.equal(Object.isFrozen(s.insets), true)
  assert.deepEqual(s.resolved.elements[0]!.rect, { x: 0, y: 0, width: 1000, height: 760 })
  const layouts: number[] = []
  s.on('layout', () => layouts.push(1))
  s.setInsets({ bottom: 40 })
  s.setInsets({ bottom: 40.4, top: 0 })
  assert.equal(layouts.length, 0)
  s.setInsets({ bottom: 80 })
  assert.equal(layouts.length, 1)
  assert.deepEqual(s.resolved.elements[0]!.rect, { x: 0, y: 0, width: 1000, height: 720 })
  s.setInsets({})
  assert.equal(layouts.length, 2)
  assert.deepEqual(s.resolved.elements[0]!.rect, { x: 0, y: 0, width: 1000, height: 800 })
  s.setInsets(null as never)
  assert.equal(layouts.length, 2)
  assert.equal('insets' in (s.snapshot() as object), false)
  s.destroy()
  s.setInsets({ top: 5 })
})

test('setInsets during a grab changes the layout and leaves the grab alone, like setView', () => {
  const s = createSpace({ page: page([win('a'), win('b')]), profile: 'tablet', view })
  s.grab('a', { pointer: 'p1', at: { x: 100, y: 100 } })
  assert.equal(s.grabs().length, 1)
  s.setInsets({ top: 60 })
  assert.equal(s.grabs().length, 1, 'the grab goes on')
  s.setView({ width: 900, height: 800 })
  assert.equal(s.grabs().length, 1)
  s.destroy()
})
