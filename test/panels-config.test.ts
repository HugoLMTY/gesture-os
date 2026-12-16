import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PANELS, checkPanelsConfig, resolvePanelsConfig } from '../src/panels/config.ts'

test('defaults match the spec (Connect numbers)', () => {
  assert.deepEqual({ ...DEFAULT_PANELS }, {
    margin: 8, snapPx: 16, obstaclePassPx: 48, gap: 8, cascadePx: 24, dragPx: null, keyStep: 10, keyFastFactor: 4,
    minOpacity: 0.4, opacityStep: 0.05, minWidth: 120, minHeight: 96, maxSize: 4000, resizeHeightPx: 6, zBase: 0, animateMs: 240,
    escapeMs: 400,
  })
})

test('no layers returns a fresh copy of the defaults', () => {
  const a = resolvePanelsConfig()
  assert.deepEqual(a, DEFAULT_PANELS)
  assert.notEqual(a, DEFAULT_PANELS)
  a.margin = 1
  assert.equal(DEFAULT_PANELS.margin, 8)
  assert.equal(resolvePanelsConfig().margin, 8)
})

test('later layers win, partially, reading layer.panels', () => {
  const c = resolvePanelsConfig({ panels: { margin: 12, snapPx: 4 } }, { panels: { margin: 0 } })
  assert.equal(c.margin, 0)
  assert.equal(c.snapPx, 4)
  assert.equal(c.gap, 8)
})

test('layers that also carry press/marquee are fine; other keys are not read', () => {
  const c = resolvePanelsConfig({ press: { holdMs: 1 }, panels: { gap: 3 }, margin: 99 })
  assert.equal(c.gap, 3)
  assert.equal(c.margin, 8)
})

test('null, undefined and non-object layers or panels are ignored', () => {
  const c = resolvePanelsConfig(null, undefined, 5, [], { panels: null }, { panels: [] }, { panels: 3 }, { panels: { gap: 2 } })
  assert.equal(c.gap, 2)
})

test('bad values fall back to the previous layer', () => {
  const c = resolvePanelsConfig(
    { panels: { margin: 20 } },
    { panels: { margin: NaN, snapPx: -1, gap: Infinity, cascadePx: '9', minOpacity: 2, dragPx: -3 } },
  )
  assert.equal(c.margin, 20)
  assert.equal(c.snapPx, 16)
  assert.equal(c.gap, 8)
  assert.equal(c.cascadePx, 24)
  assert.equal(c.minOpacity, 0.4)
  assert.equal(c.dragPx, null)
})

test('dragPx accepts null and numbers', () => {
  assert.equal(resolvePanelsConfig({ panels: { dragPx: 5 } }).dragPx, 5)
  assert.equal(resolvePanelsConfig({ panels: { dragPx: 5 } }, { panels: { dragPx: null } }).dragPx, null)
  assert.equal(resolvePanelsConfig({ panels: { margin: null } }).margin, 8)
})

test('unknown and prototype keys are dropped', () => {
  const layer = JSON.parse('{"panels":{"bogus":1,"__proto__":{"gap":1},"gap":5}}')
  const c = resolvePanelsConfig(layer)
  assert.equal(c.gap, 5)
  assert.ok(!('bogus' in c))
  assert.deepEqual(Object.keys(c), Object.keys(DEFAULT_PANELS))
})

test('never throws on hostile layers', () => {
  const evil = new Proxy({}, { get() { throw new Error('boom') }, has() { throw new Error('boom') } })
  assert.doesNotThrow(() => resolvePanelsConfig(evil))
})

test('checkPanelsConfig: clean config gives []', () => {
  assert.deepEqual(checkPanelsConfig(undefined), [])
  assert.deepEqual(checkPanelsConfig({}), [])
  assert.deepEqual(checkPanelsConfig({ press: { holdMs: 1 }, panels: { gap: 3, dragPx: null } }), [])
})

test('checkPanelsConfig reports unknown keys, bad values and bad shapes', () => {
  assert.deepEqual(checkPanelsConfig(5), ['config must be an object'])
  assert.deepEqual(checkPanelsConfig({ panels: 3 }), ['"panels" must be an object'])
  const w = checkPanelsConfig({ panels: { nope: 1, gap: -1, dragPx: 'x', minOpacity: 3 } })
  assert.equal(w.length, 4)
  assert.ok(w[0]!.includes('unknown key "panels.nope"'))
  assert.ok(w.some((m) => m.includes('"panels.gap"')))
  assert.ok(w.some((m) => m.includes('"panels.dragPx"') && m.includes('or null')))
  assert.ok(w.some((m) => m.includes('"panels.minOpacity"') && m.includes('<= 1')))
})
