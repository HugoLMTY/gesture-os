/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { approach, inside, pointerAxis, riseLeft, round3, scrollProgress } from './motion-math.ts'

test('the pointer is 0 at the centre of a box, 1 on its edge and beyond', () => {
  assert.equal(pointerAxis(300, 100, 400), 0)
  assert.equal(pointerAxis(100, 100, 400), -1)
  assert.equal(pointerAxis(500, 100, 400), 1)
  assert.equal(pointerAxis(4000, 100, 400), 1)
  assert.equal(pointerAxis(50, 0, 0), 0)
})

test('a point is inside a box up to its edges', () => {
  const box = { left: 100, top: 50, width: 400, height: 200 }
  assert.ok(inside(300, 150, box))
  assert.ok(inside(100, 50, box))
  assert.ok(inside(500, 250, box))
  assert.ok(!inside(99, 150, box))
  assert.ok(!inside(501, 150, box))
  assert.ok(!inside(300, 49, box))
  assert.ok(!inside(300, 251, box))
})

test('the scroll progress goes from -1 at the bottom edge to 1 at the top one', () => {
  assert.equal(scrollProgress(700, 200, 800), -1)
  assert.equal(scrollProgress(300, 200, 800), 0)
  assert.equal(scrollProgress(-100, 200, 800), 1)
  assert.equal(scrollProgress(-900, 200, 800), 1)
})

test('smoothing draws the same curve at 60 and 120 Hz', () => {
  let slow = 0
  let fast = 0
  for (let i = 0; i < 12; i++) slow = approach(slow, 1, 1000 / 60, 120, 0.002)
  for (let i = 0; i < 24; i++) fast = approach(fast, 1, 1000 / 120, 120, 0.002)
  assert.ok(Math.abs(slow - fast) < 1e-9)
})

test('smoothing lands on the target, within a second for a full swing', () => {
  let v = -1
  let frames = 0
  while (v !== 1 && frames < 200) {
    v = approach(v, 1, 1000 / 60, 120, 0.002)
    frames++
  }
  assert.equal(v, 1)
  assert.ok(frames < 60, `${frames} frames`)
})

test('numbers are written with at most 3 decimals', () => {
  assert.equal(round3(0.123456), 0.123)
  assert.ok(Object.is(round3(-0.0001), 0))
})

// A page of 800 px windows that scrolls 4000 px; a block 2000 px down, 50 px of lead, 400 px of way.
const rise = (scroll: number, top = 2000, max = 4000) => riseLeft(scroll, top, 800, max, 50, 400)

test('a block rises steadily from where it enters the window to its place', () => {
  assert.equal(rise(0), 1)
  assert.equal(rise(1250), 1)
  assert.equal(rise(1650), 0)
  assert.equal(rise(3000), 0)
  for (let s = 1260; s <= 1650; s += 10) assert.ok(rise(s) < rise(s - 10), `${s}`)
})

test('a block in the window with the page at the top does not rise', () => {
  assert.equal(rise(0, 799), 0)
  assert.equal(rise(0, 100), 0)
  assert.ok(rise(0, 801) > 0)
})

test('every block is in its place at the end of the page', () => {
  for (const top of [810, 2000, 4400, 4750, 4799]) assert.equal(rise(4000, top), 0, `${top}`)
  // The last one still has a way to do before the end.
  assert.ok(rise(3920, 4750) > 0)
})

test('a page that does not scroll moves nothing', () => {
  assert.equal(riseLeft(0, 900, 800, 0, 50, 400), 0)
})
