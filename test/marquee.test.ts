import { test } from 'node:test'
import assert from 'node:assert/strict'
import { marquee, marqueeTakes, rectContains, rectIntersects } from '../src/marquee.ts'
import type { Crossing } from '../src/marquee.ts'

const right = { x0: 10, y0: 10, x: 50, y: 40 }
const left = { x0: 50, y0: 10, x: 10, y: 40 }

test('crossing mode x direction x Shift', () => {
  const expected: Record<Crossing, [boolean, boolean, boolean, boolean]> = {
    // [rightward, rightward+shift, leftward, leftward+shift]
    'leftward-or-shift': [false, true, true, true],
    leftward: [false, false, true, true],
    shift: [false, true, false, true],
    never: [false, false, false, false],
    always: [true, true, true, true],
  }
  for (const [crossing, want] of Object.entries(expected) as [Crossing, boolean[]][]) {
    const got = [
      marquee(right, { crossing }).crossing,
      marquee({ ...right, mods: { shift: true } }, { crossing }).crossing,
      marquee(left, { crossing }).crossing,
      marquee({ ...left, mods: { shift: true } }, { crossing }).crossing,
    ]
    assert.deepEqual(got, want, crossing)
  }
})

test('default config is leftward-or-shift; partial cfg keeps other default', () => {
  assert.equal(marquee(left).crossing, true)
  assert.equal(marquee(right).crossing, false)
  assert.equal(marquee(right, { minPx: 5 }).crossing, false)
  assert.equal(marquee({ ...right, mods: { shift: true } }).crossing, true)
  assert.equal(marquee({ ...right, mods: { ctrl: true } }).crossing, false)
})

test('box is normalized in every direction', () => {
  for (const [x0, y0, x, y] of [[10, 10, 50, 40], [50, 40, 10, 10], [50, 10, 10, 40], [10, 40, 50, 10]]) {
    const m = marquee({ x0, y0, x, y })
    assert.deepEqual([m.left, m.top, m.right, m.bottom, m.width, m.height], [10, 10, 50, 40, 40, 30])
  }
})

test('leftward is strict', () => {
  assert.equal(marquee({ x0: 5, y0: 0, x: 5, y: 20 }).leftward, false)
  assert.equal(marquee({ x0: 5, y0: 0, x: 4.9, y: 20 }).leftward, true)
  assert.equal(marquee(right).leftward, false)
  assert.equal(marquee(left).leftward, true)
})

test('empty needs both sides below minPx', () => {
  assert.equal(marquee({ x0: 5, y0: 5, x: 5, y: 5 }).empty, true)
  assert.equal(marquee({ x0: 5, y0: 5, x: 5.5, y: 5.5 }).empty, true)
  assert.equal(marquee({ x0: 5, y0: 5, x: 6, y: 5 }).empty, false)
  assert.equal(marquee({ x0: 5, y0: 5, x: 5, y: 7 }).empty, false)
  assert.equal(marquee({ x0: 5, y0: 5, x: 8, y: 8 }, { minPx: 4 }).empty, true)
  assert.equal(marquee({ x0: 5, y0: 5, x: 9, y: 5 }, { minPx: 4 }).empty, false)
  assert.equal(marquee({ x0: 5, y0: 5, x: 5, y: 5 }, { minPx: 0 }).empty, false)
})

test('accepts a gesture event shape directly', () => {
  const e = { type: 'drag', x0: 20, y0: 20, x: 5, y: 30, dx: -15, dy: 10, mods: { shift: false, ctrl: false, alt: false, meta: false } }
  const m = marquee(e)
  assert.equal(m.crossing, true)
  assert.equal(m.left, 5)
})

const outer = { left: 0, top: 0, right: 100, bottom: 100 }

test('rectContains: inside, edges, partial, disjoint', () => {
  assert.equal(rectContains(outer, { left: 10, top: 10, right: 20, bottom: 20 }), true)
  assert.equal(rectContains(outer, outer), true)
  assert.equal(rectContains(outer, { left: 0, top: 0, right: 100, bottom: 50 }), true)
  assert.equal(rectContains(outer, { left: -1, top: 10, right: 20, bottom: 20 }), false)
  assert.equal(rectContains(outer, { left: 10, top: 10, right: 101, bottom: 20 }), false)
  assert.equal(rectContains(outer, { left: 10, top: -1, right: 20, bottom: 20 }), false)
  assert.equal(rectContains(outer, { left: 10, top: 10, right: 20, bottom: 101 }), false)
  assert.equal(rectContains(outer, { left: 200, top: 200, right: 300, bottom: 300 }), false)
  assert.equal(rectContains({ left: 10, top: 10, right: 20, bottom: 20 }, outer), false)
})

test('rectIntersects: overlap, touching edges and corners, disjoint', () => {
  assert.equal(rectIntersects(outer, { left: 50, top: 50, right: 150, bottom: 150 }), true)
  assert.equal(rectIntersects(outer, { left: 10, top: 10, right: 20, bottom: 20 }), true)
  assert.equal(rectIntersects({ left: 10, top: 10, right: 20, bottom: 20 }, outer), true)
  assert.equal(rectIntersects(outer, { left: 100, top: 10, right: 150, bottom: 20 }), true)
  assert.equal(rectIntersects(outer, { left: 10, top: 100, right: 20, bottom: 150 }), true)
  assert.equal(rectIntersects(outer, { left: 100, top: 100, right: 150, bottom: 150 }), true)
  assert.equal(rectIntersects(outer, { left: 100.1, top: 10, right: 150, bottom: 20 }), false)
  assert.equal(rectIntersects(outer, { left: -50, top: -50, right: -1, bottom: 20 }), false)
  assert.equal(rectIntersects(outer, { left: 10, top: 101, right: 20, bottom: 150 }), false)
  assert.equal(rectIntersects(outer, { left: 10, top: -50, right: 20, bottom: -0.5 }), false)
})

test('marqueeTakes: inside vs crossing', () => {
  const half = { left: 50, top: 50, right: 150, bottom: 150 }
  const inside = { left: 60, top: 60, right: 70, bottom: 70 }
  const far = { left: 300, top: 300, right: 310, bottom: 310 }
  const m = { left: 0, top: 0, right: 100, bottom: 100 }
  assert.equal(marqueeTakes({ ...m, crossing: false }, inside), true)
  assert.equal(marqueeTakes({ ...m, crossing: false }, half), false)
  assert.equal(marqueeTakes({ ...m, crossing: false }, far), false)
  assert.equal(marqueeTakes({ ...m, crossing: true }, inside), true)
  assert.equal(marqueeTakes({ ...m, crossing: true }, half), true)
  assert.equal(marqueeTakes({ ...m, crossing: true }, far), false)
  // works with a full Marquee result
  assert.equal(marqueeTakes(marquee({ x0: 0, y0: 0, x: 100, y: 100 }), half), false)
  assert.equal(marqueeTakes(marquee({ x0: 100, y0: 0, x: 0, y: 100 }), half), true)
})
