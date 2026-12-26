/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { between, harmonised, hexOf, hexOfTone, pointed, slice, spot, toneOf, turned } from './wheel.ts'

test('a colour goes to a tone and back', () => {
  assert.deepEqual(toneOf('#1392ec'), { h: 205, s: 85, l: 50 })
  assert.equal(hexOfTone({ h: 205, s: 85, l: 50 }), '#1392ec')
  assert.equal(hexOfTone({ h: 175, s: 85, l: 50 }), '#13ecda')
  assert.equal(hexOfTone({ h: 235, s: 85, l: 50 }), '#1325ec')
  for (const hex of ['#c93a72', '#5b8c5a', '#f2b09a', '#111111', '#ffffff', '#000000', '#ffe94a']) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    const [x, y, z] = [1, 3, 5].map((i) => parseInt(hexOfTone(toneOf(hex)).slice(i, i + 2), 16))
    // Whole degrees and percents: a few levels of 255 at most.
    assert.ok(Math.max(Math.abs(r! - x!), Math.abs(g! - y!), Math.abs(b! - z!)) <= 4, hex)
  }
})

test('a grey keeps the hue it had, black and white the saturation too', () => {
  const was = { h: 205, s: 85, l: 50 }
  assert.deepEqual(toneOf('#808080', was), { h: 205, s: 0, l: 50 })
  assert.deepEqual(toneOf('#000000', was), { h: 205, s: 85, l: 0 })
  assert.deepEqual(toneOf('#ffffff', was), { h: 205, s: 85, l: 100 })
  assert.deepEqual(toneOf('#808080'), { h: 0, s: 0, l: 50 })
})

test('harmonies turn from the first colour', () => {
  assert.deepEqual(harmonised(205, 'analogous'), [175, 235])
  assert.deepEqual(harmonised(300, 'triad'), [60, 180])
  assert.deepEqual(harmonised(10, 'split'), [160, 220])
  assert.equal(harmonised(10, 'free'), undefined)
  assert.equal(turned(-30), 330)
  assert.equal(turned(360), 0)
  assert.equal(between(350, 10), 20)
  assert.equal(between(10, 350), -20)
})

test('the wheel starts at the top and turns clockwise', () => {
  const box = { left: 100, top: 50, width: 200, height: 200 }
  assert.deepEqual(pointed(200, 60, box), { h: 0, far: 0.9 })
  assert.equal(pointed(290, 150, box).h, 90)
  assert.equal(pointed(200, 240, box).h, 180)
  assert.equal(pointed(110, 150, box).h, 270)
  assert.deepEqual(spot(0, 80), [0, -80])
  assert.deepEqual(spot(90, 80), [80, 0])
  assert.match(slice(0, 10, 96, 70), /^M0,-96 A96 96 0 0 1 .* A70 70 0 0 0 0,-70Z$/)
})

test('a code is read with or without its sign, short or long', () => {
  assert.equal(hexOf('#1392EC'), '#1392ec')
  assert.equal(hexOf('abc'), '#aabbcc')
  assert.equal(hexOf(' #fff '), '#ffffff')
  assert.equal(hexOf('#12345'), undefined)
  assert.equal(hexOf('blue'), undefined)
})
