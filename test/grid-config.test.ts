import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveGridConfig, checkGridConfig, DEFAULT_GRID } from '../src/grid/config.ts'
import { checkConfig } from '../src/config.ts'

test('resolveGridConfig: defaults < app json < user settings, never throws', () => {
  assert.deepEqual(resolveGridConfig(), DEFAULT_GRID)
  assert.equal(DEFAULT_GRID.touchHoldMs, 220)
  const out = resolveGridConfig({ grid: { gap: 12, dragPx: null } }, { grid: { gap: 4, touchHoldMs: 300 } })
  assert.equal(out.gap, 4)
  assert.equal(out.dragPx, null)
  assert.equal(out.touchHoldMs, 300)
  assert.equal(out.edgeScrollZone, 72)
})

test('invalid values and layers are ignored', () => {
  const out = resolveGridConfig(null, 3, { grid: 4 }, { grid: { gap: -1, touchHoldMs: 'x', edgeScrollSpeed: NaN, edgeScrollZone: null, unknown: 1 } })
  assert.deepEqual(out, DEFAULT_GRID)
  assert.notEqual(resolveGridConfig(), DEFAULT_GRID, 'a fresh object')
  const proto = Object.create({ grid: { gap: 99 } })
  assert.equal(resolveGridConfig(proto).gap, DEFAULT_GRID.gap)
})

test('checkGridConfig lists warnings; the core config accepts a grid key', () => {
  assert.deepEqual(checkGridConfig({ grid: { gap: 8 } }), [])
  assert.deepEqual(checkGridConfig({}), [])
  assert.deepEqual(checkGridConfig({ grid: 3 }), ['"grid" must be an object'])
  const w = checkGridConfig({ grid: { gap: -2, nope: 1, dragPx: null } })
  assert.equal(w.length, 2)
  assert.match(w[0], /grid\.gap/)
  assert.match(w[1], /unknown key "grid\.nope"/)
  assert.deepEqual(checkConfig({ grid: { gap: 3 } }), [])
})
