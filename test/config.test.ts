import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_CONFIG, DEFAULT_MARQUEE, DEFAULT_PRESS, checkConfig, resolveConfig } from '../src/config.ts'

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
  assert.deepEqual(Object.keys(c), ['press', 'marquee'])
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

test('marquee defaults and fresh copy', () => {
  assert.deepEqual({ ...DEFAULT_MARQUEE }, { crossing: 'leftward-or-shift', minPx: 1 })
  assert.equal(DEFAULT_CONFIG.marquee, DEFAULT_MARQUEE)
  const c = resolveConfig()
  assert.notEqual(c.marquee, DEFAULT_MARQUEE)
  c.marquee.crossing = 'never'
  assert.equal(resolveConfig().marquee.crossing, 'leftward-or-shift')
})

test('marquee layers merge, bad values fall back to the lower layer', () => {
  const c = resolveConfig(
    { marquee: { crossing: 'shift', minPx: 4 } },
    { marquee: { crossing: 'bogus' as any, minPx: -1 } },
  )
  assert.deepEqual(c.marquee, { crossing: 'shift', minPx: 4 })
  const d = resolveConfig({ marquee: { crossing: 'leftward' } }, { marquee: { minPx: NaN } as any }, { marquee: { minPx: 0 } })
  assert.deepEqual(d.marquee, { crossing: 'leftward', minPx: 0 })
  for (const crossing of ['leftward-or-shift', 'leftward', 'shift', 'never', 'always'] as const) {
    assert.equal(resolveConfig({ marquee: { crossing } }).marquee.crossing, crossing)
  }
  assert.equal(resolveConfig({ marquee: { crossing: 3 as any, minPx: '2' as any } }).marquee.minPx, 1)
})

test('marquee unknown keys are dropped; non-object marquee ignored', () => {
  const c = resolveConfig(JSON.parse('{"marquee":{"x":1,"__proto__":{"minPx":9},"minPx":2}}'), { marquee: 5 } as any)
  assert.deepEqual(c.marquee, { crossing: 'leftward-or-shift', minPx: 2 })
})

test('checkConfig reports marquee problems', () => {
  assert.deepEqual(checkConfig({ marquee: { crossing: 'always', minPx: 3 } }), [])
  const w = checkConfig({ marquee: { crossing: 'sideways', minPx: -2, zzz: 1 } })
  assert.equal(w.length, 3)
  assert.ok(w.some((s) => s.includes('marquee.crossing')))
  assert.ok(w.some((s) => s.includes('marquee.minPx')))
  assert.ok(w.some((s) => s.includes('marquee.zzz')))
  assert.equal(checkConfig({ marquee: 3 }).length, 1)
})

test('hold keys: absent by default, accept null and numbers >= 0', () => {
  const d = resolveConfig()
  assert.equal(d.press.holdPx ?? null, null)
  const c = resolveConfig({ press: { holdPx: 3, holdTouchPx: 10, holdDragPx: 0 } })
  assert.deepEqual([c.press.holdPx, c.press.holdTouchPx, c.press.holdDragPx], [3, 10, 0])
  const back = resolveConfig({ press: { holdPx: 3 } }, { press: { holdPx: null } })
  assert.equal(back.press.holdPx, null)
  assert.deepEqual(checkConfig({ press: { holdPx: null, holdTouchPx: 10, holdDragPx: 0 } }), [])
})

test('hold keys: bad values are ignored and warned', () => {
  const bad = { press: { holdPx: -1, holdTouchPx: 'x', holdDragPx: Infinity, tapPx: null } } as never
  const c = resolveConfig(bad)
  assert.equal(c.press.holdPx ?? null, null)
  assert.equal(c.press.holdTouchPx ?? null, null)
  assert.equal(c.press.holdDragPx ?? null, null)
  assert.equal(c.press.tapPx, 5)
  const w = checkConfig(bad)
  assert.equal(w.length, 4)
  assert.ok(w.some((m) => m.includes('press.holdPx') && m.includes('or null')))
  assert.ok(w.some((m) => m.includes('press.tapPx') && !m.includes('or null')))
})

test('a top-level "panels" key is accepted without a warning and ignored by resolveConfig', () => {
  const layer = { press: { holdMs: 400 }, panels: { snapPx: 20 } }
  assert.deepEqual(checkConfig(layer), [])
  assert.deepEqual(checkConfig({ panels: 3 }), ['"panels" must be an object'])
  assert.deepEqual(checkConfig({ nope: 1 }), ['unknown key "nope"'])
  const c = resolveConfig(layer as never)
  assert.equal(c.press.holdMs, 400)
  assert.deepEqual(Object.keys(c).sort(), ['marquee', 'press'])
})

test('checkConfig looks inside panels, grid, pages, hands and view', () => {
  const w = checkConfig({ panels: { snapPxx: 1 }, grid: { gapp: 1 }, pages: { loop: 'yes' }, hands: { wall: { pinchOnn: 1 } }, view: { drag: 'spin' } })
  for (const key of ['panels.snapPxx', 'grid.gapp', 'pages.loop', 'hands.wall.pinchOnn', 'view.drag']) {
    assert.ok(w.some((line) => line.includes(key)), `${key} in ${JSON.stringify(w)}`)
  }
  assert.equal(w.length, 5)
  assert.deepEqual(checkConfig({ panels: { snapPx: 20 }, grid: { touchHoldMs: 250 }, pages: { idleMs: 60000 }, view: { drag: 'pan' }, hands: { dominant: 'right' } }), [])
})
