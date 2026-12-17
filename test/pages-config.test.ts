import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePagesConfig, checkPagesConfig, DEFAULT_PAGES } from '../src/pages/config.ts'
import { checkConfig } from '../src/config.ts'

test('defaults', () => {
  assert.deepEqual(resolvePagesConfig(), DEFAULT_PAGES)
  assert.deepEqual({ ...DEFAULT_PAGES }, { loop: true, idleMs: null, idlePage: null, idleInApp: false, dragPx: 12, dragShare: 0.12, flickSpeed: 0.5, edgeResistance: 0.3 })
  assert.notEqual(resolvePagesConfig(), DEFAULT_PAGES, 'a fresh object')
})

test('defaults < app json < user settings, never throws', () => {
  const out = resolvePagesConfig({ pages: { loop: false, idleMs: 5000, idlePage: 'home' } }, { pages: { idleMs: null, dragPx: 20 } })
  assert.equal(out.loop, false)
  assert.equal(out.idleMs, null)
  assert.equal(out.idlePage, 'home')
  assert.equal(out.dragPx, 20)
  assert.equal(out.dragShare, 0.12)
})

test('invalid values and layers are ignored', () => {
  const bad = { pages: { loop: 1, idleMs: -1, idlePage: '', dragPx: NaN, dragShare: 2, flickSpeed: 'x', edgeResistance: -0.1, nope: 1 } }
  assert.deepEqual(resolvePagesConfig(null, 3, { pages: 4 }, bad), DEFAULT_PAGES)
  assert.equal(resolvePagesConfig(Object.create({ pages: { dragPx: 99 } })).dragPx, 12, 'inherited keys are not read')
  assert.equal(resolvePagesConfig({ pages: { idleMs: 0 } }).idleMs, 0)
})

test('checkPagesConfig lists warnings and never throws', () => {
  assert.deepEqual(checkPagesConfig({ pages: { loop: false, idleMs: null } }), [])
  assert.deepEqual(checkPagesConfig({}), [])
  assert.deepEqual(checkPagesConfig(null), [])
  assert.deepEqual(checkPagesConfig(3), ['config must be an object'])
  assert.deepEqual(checkPagesConfig({ pages: 3 }), ['"pages" must be an object'])
  const w = checkPagesConfig({ pages: { dragShare: 3, nope: 1, idlePage: 4, loop: 'yes' } })
  assert.equal(w.length, 4)
  assert.match(w[0]!, /pages\.dragShare.*between 0 and 1/)
  assert.match(w[1]!, /unknown key "pages\.nope"/)
  assert.match(w[2]!, /pages\.idlePage/)
  assert.match(w[3]!, /pages\.loop.*boolean/)
})

test('the core config accepts a pages key', () => {
  assert.deepEqual(checkConfig({ pages: { idleMs: 3 } }), [])
})

test('idleInApp is a boolean: other values are ignored with a warning', () => {
  assert.equal(resolvePagesConfig({ pages: { idleInApp: true } }).idleInApp, true)
  assert.equal(resolvePagesConfig({ pages: { idleInApp: 'yes' } }).idleInApp, false)
  assert.deepEqual(checkPagesConfig({ pages: { idleInApp: 1 } }), ['"pages.idleInApp" must be a boolean (got 1); default used'])
})
