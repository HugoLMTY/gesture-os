import test from 'node:test'
import assert from 'node:assert/strict'
import { createGauge } from '../src/gauge.ts'

function rig(fillMs = 1000, drainMs = 500) {
  let t = 0
  const g = createGauge({ fillMs, drainMs, now: () => t })
  const log: string[] = []
  g.on('full', () => log.push('full'))
  g.on('empty', () => log.push('empty'))
  return { g, log, at: (ms: number) => { t = ms } }
}

test('fills in fillMs while held, then drains in drainMs', () => {
  const { g, at, log } = rig()
  g.hold('a'); at(250)
  assert.equal(g.value, 0.25)
  at(1000)
  assert.equal(g.value, 1); assert.equal(g.full, true)
  g.release('a'); at(1250)
  assert.equal(g.value, 0.5)
  at(2000)
  assert.equal(g.value, 0)
  assert.deepEqual(log, ['full', 'empty'])
})

test('two holders do not fill faster; one releasing while the other holds keeps filling', () => {
  const { g, at } = rig()
  g.hold('a'); g.hold('b'); at(500)
  assert.equal(g.holders, 2); assert.equal(g.value, 0.5)
  g.release('a'); at(750)
  assert.equal(g.holders, 1); assert.equal(g.value, 0.75)
  g.release('b'); at(875)
  assert.equal(g.value, 0.5)
})

test('hold and release are idempotent', () => {
  const { g } = rig()
  g.hold('a'); g.hold('a'); assert.equal(g.holders, 1)
  g.release('a'); g.release('a'); g.release('zz'); assert.equal(g.holders, 0)
})

test('full once per fill and empty once per drain, again after a new cycle', () => {
  const { g, at, log } = rig()
  g.hold('a'); at(1000); g.read(); at(5000); g.read(); g.read()
  assert.deepEqual(log, ['full'])
  g.release('a'); at(5600); g.read(); at(9000); g.read(); g.read()
  assert.deepEqual(log, ['full', 'empty'])
  g.hold('a'); at(10000); g.read()
  assert.deepEqual(log, ['full', 'empty', 'full'])
})

test('empty is not told for a gauge that never filled', () => {
  const { g, at, log } = rig()
  g.hold('a'); at(300); g.release('a'); at(5000); g.read()
  assert.equal(g.value, 0)
  assert.deepEqual(log, ['empty'])
})

test('drainMs 0 falls to zero when the last holder lets go', () => {
  const { g, at, log } = rig(1000, 0)
  g.hold('a'); g.hold('b'); at(600)
  g.release('a'); assert.equal(g.value, 0.6)
  g.release('b'); assert.equal(g.value, 0)
  assert.deepEqual(log, ['empty'])
})

test('reset empties silently and forgets the holders', () => {
  const { g, at, log } = rig()
  g.hold('a'); at(1000); g.read()
  g.reset()
  assert.equal(g.value, 0); assert.equal(g.holders, 0)
  at(3000); assert.equal(g.value, 0)
  assert.deepEqual(log, ['full'])
})

test('reading an older time does not go back', () => {
  const { g, at } = rig()
  g.hold('a'); at(600)
  assert.equal(g.read(), 0.6)
  assert.equal(g.read(200), 0.6)
  at(700)
  assert.equal(g.value, 0.7)
})

test('read(t) advances to t; on returns an unsubscribe', () => {
  const { g, log } = rig()
  let n = 0
  const off = g.on('full', () => { n++ })
  g.hold('a')
  assert.equal(g.read(1000), 1)
  off()
  g.release('a'); g.read(1500); g.hold('a'); g.read(3000)
  assert.equal(n, 1)
  assert.deepEqual(log, ['full', 'empty', 'full'])
})

test('a duration that is not a finite number above 0 counts as 0', () => {
  let t = 0
  const g = createGauge({ fillMs: Number.NaN, drainMs: -5, now: () => t })
  g.hold('a')
  assert.equal(g.value, 1)
  g.release('a')
  assert.equal(g.value, 0)
  const h = createGauge({ fillMs: Number.POSITIVE_INFINITY, drainMs: 100, now: () => t })
  h.hold('a'); t = 50
  assert.equal(h.value, 1)
})
