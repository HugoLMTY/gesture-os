import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_CONFIG, DEFAULT_PRESS, checkConfig, resolveConfig } from '../src/config.ts'

test('defaults match the spec', () => {
  assert.deepEqual({ ...DEFAULT_PRESS }, {
    tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300,
    doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
  })
  assert.equal(DEFAULT_CONFIG.press, DEFAULT_PRESS)
})

test('no layers returns a fresh copy of the defaults', () => {
  const a = resolveConfig()
  assert.deepEqual(a, DEFAULT_CONFIG)
  assert.notEqual(a, DEFAULT_CONFIG)
  assert.notEqual(a.press, DEFAULT_PRESS)
  a.press.holdMs = 1
  assert.equal(DEFAULT_PRESS.holdMs, 300)
  assert.equal(resolveConfig().press.holdMs, 300)
})

test('later layers win, partially', () => {
  const c = resolveConfig({ press: { holdMs: 500, tapPx: 8 } }, { press: { holdMs: 0 } })
  assert.equal(c.press.holdMs, 0)
  assert.equal(c.press.tapPx, 8)
  assert.equal(c.press.clickMs, 450)
})

test('null, undefined and non-object layers are ignored', () => {
  const c = resolveConfig(null, undefined, 5 as any, [] as any, { press: null } as any, { press: { holdMs: 100 } })
  assert.equal(c.press.holdMs, 100)
})

test('bad numbers fall back to the previous layer', () => {
  const c = resolveConfig(
    { press: { holdMs: 500 } },
    { press: { holdMs: NaN, tapPx: -1, clickMs: Infinity, doubleMs: '9' as any } },
  )
  assert.equal(c.press.holdMs, 500)
  assert.equal(c.press.tapPx, 5)
  assert.equal(c.press.clickMs, 450)
  assert.equal(c.press.doubleMs, 320)
})

test('unknown keys are dropped, including prototype keys', () => {
  const layer = JSON.parse('{"press":{"bogus":1,"__proto__":{"holdMs":1},"holdMs":200},"other":{}}')
  const c = resolveConfig(layer)
  assert.deepEqual(Object.keys(c), ['press'])
  assert.ok(!('bogus' in c.press))
  assert.equal(c.press.holdMs, 200)
  assert.equal(({} as any).holdMs, undefined)
})

test('checkConfig reports problems and is quiet when clean', () => {
  assert.deepEqual(checkConfig({ press: { holdMs: 200 } }), [])
  assert.deepEqual(checkConfig(undefined), [])
  assert.deepEqual(checkConfig({}), [])
  const w = checkConfig({ nope: 1, press: { holdMs: -3, zzz: 1, tapPx: 'x' } })
  assert.equal(w.length, 4)
  assert.ok(w.some((s) => s.includes('"nope"')))
  assert.ok(w.some((s) => s.includes('press.zzz')))
  assert.ok(w.some((s) => s.includes('press.holdMs')))
  assert.ok(w.some((s) => s.includes('press.tapPx')))
  assert.equal(checkConfig(42).length, 1)
  assert.equal(checkConfig([]).length, 1)
  assert.equal(checkConfig({ press: 3 }).length, 1)
})
