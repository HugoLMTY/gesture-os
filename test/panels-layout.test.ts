import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PANELS } from '../src/panels/config.ts'
import {
  clampHeight,
  clampOpacity,
  clampWidth,
  defaultLayout,
  mergeLayouts,
  pickLayout,
  sameLayout,
  sanitizeLayout,
  sanitizeLayouts,
  type PanelLayout,
} from '../src/panels/layout.ts'

const layout = (o: Partial<PanelLayout> = {}): PanelLayout => ({ ...defaultLayout(), ...o })
const MIN_OPACITY = DEFAULT_PANELS.minOpacity

test('defaultLayout: open, expanded, unpinned, opaque, default position and size', () => {
  assert.deepEqual(defaultLayout(), {
    x: null, y: null, pinned: false, collapsed: false, visible: true, opacity: 1, width: null, height: null,
  })
  assert.notEqual(defaultLayout(), defaultLayout())
})

test('sameLayout compares field by field', () => {
  assert.equal(sameLayout(layout(), layout()), true)
  assert.equal(sameLayout(layout({ x: 10, y: 20 }), layout({ x: 10, y: 20 })), true)
  for (const change of [
    { x: 1, y: 2 }, { pinned: true }, { collapsed: true }, { visible: false }, { opacity: 0.5 }, { width: 320 }, { height: 240 }, { behind: true },
  ] as Partial<PanelLayout>[]) {
    assert.equal(sameLayout(layout(), layout(change)), false, JSON.stringify(change))
  }
  assert.equal(sameLayout(layout({ x: null, y: null }), layout({ x: 0, y: 0 })), false)
})

test('clampOpacity: between the readable minimum and 1', () => {
  assert.equal(MIN_OPACITY, 0.4)
  assert.equal(clampOpacity(0.6), 0.6)
  assert.equal(clampOpacity(0), MIN_OPACITY)
  assert.equal(clampOpacity(-5), MIN_OPACITY)
  assert.equal(clampOpacity(7), 1)
})

test('clamp functions take their bounds from the config', () => {
  assert.equal(clampOpacity(0.1, { minOpacity: 0.2 }), 0.2)
  assert.equal(clampWidth(10, { minWidth: 50, maxSize: 100 }), 50)
  assert.equal(clampWidth(1000, { minWidth: 50, maxSize: 100 }), 100)
  assert.equal(clampHeight(1, { minHeight: 30, maxSize: 100 }), 30)
  assert.equal(clampWidth(10), 120)
  assert.equal(clampHeight(5), 96)
  assert.equal(clampWidth(1e9), 4000)
})

test('pickLayout drops the stacking order and any foreign field', () => {
  assert.deepEqual(pickLayout({ ...layout({ x: 3, y: 4 }), order: 9 } as PanelLayout), layout({ x: 3, y: 4 }))
  assert.equal('order' in pickLayout({ ...layout(), order: 9 } as PanelLayout), false)
})

test('sanitizeLayout keeps a complete entry and drops unknown fields', () => {
  assert.deepEqual(sanitizeLayout({ ...layout({ x: 5, y: 6 }), evil: 'x' }), layout({ x: 5, y: 6 }))
})

test('sanitizeLayout: half a position, non-finite or non-numeric is ignored, the rest kept', () => {
  assert.deepEqual(sanitizeLayout({ x: 5, y: null, pinned: true }), { pinned: true })
  assert.deepEqual(sanitizeLayout({ x: 'a', y: 1, collapsed: true }), { collapsed: true })
  assert.deepEqual(sanitizeLayout({ x: Number.NaN, y: 1 }), {})
  assert.deepEqual(sanitizeLayout({ x: Infinity, y: 1 }), {})
})

test('sanitizeLayout: opacity valid, out of bounds clamped, invalid ignored', () => {
  assert.deepEqual(sanitizeLayout({ opacity: 0.55 }), { opacity: 0.55 })
  assert.deepEqual(sanitizeLayout({ opacity: 0 }), { opacity: MIN_OPACITY })
  assert.deepEqual(sanitizeLayout({ opacity: 3 }), { opacity: 1 })
  assert.deepEqual(sanitizeLayout({ opacity: '0.5' }), {})
  assert.deepEqual(sanitizeLayout({ opacity: Number.NaN }), {})
  assert.deepEqual(sanitizeLayout({ opacity: 0 }, { ...DEFAULT_PANELS, minOpacity: 0.7 }), { opacity: 0.7 })
})

test('sanitizeLayout: an entry saved before the opacity field stays valid', () => {
  assert.deepEqual(sanitizeLayout({ x: 1, y: 2, pinned: false, collapsed: false, visible: true }), {
    x: 1, y: 2, pinned: false, collapsed: false, visible: true,
  })
})

test('sanitizeLayout: mistyped booleans ignored, invalid input gives {}', () => {
  assert.deepEqual(sanitizeLayout({ pinned: 'yes', visible: 1 }), {})
  for (const bad of [null, undefined, 'x', 42]) assert.deepEqual(sanitizeLayout(bad), {})
})

test('sanitizeLayout: size is clamped and rounded, null = default size, junk ignored', () => {
  assert.deepEqual(sanitizeLayout({ width: 320.4, height: 210.6 }), { width: 320, height: 211 })
  assert.deepEqual(sanitizeLayout({ width: null, height: null }), { width: null, height: null })
  assert.deepEqual(sanitizeLayout({ width: 10, height: 5 }), { width: 120, height: 96 })
  assert.deepEqual(sanitizeLayout({ width: 1e9 }), { width: 4000 })
  assert.deepEqual(sanitizeLayout({ width: '300', height: Number.NaN }), {})
  assert.deepEqual(sanitizeLayout({ height: 300 }), { height: 300 })
})

test('sanitizeLayouts (strict): needs position and the three booleans, valid ids only', () => {
  const ok = { x: 1, y: 2, pinned: false, collapsed: false, visible: true }
  const out = sanitizeLayouts({
    good: ok,
    'bad id!': ok,
    noBool: { x: 1, y: 2 },
    halfPos: { ...ok, y: null },
    junk: 5,
    withSize: { ...ok, width: 10 },
  })
  assert.deepEqual(Object.keys(out).sort(), ['good', 'withSize'])
  assert.equal(out.withSize!.width, 120)
  assert.deepEqual(sanitizeLayouts([1, 2]), {})
  assert.deepEqual(sanitizeLayouts(null), {})
})

test('mergeLayouts merges panel by panel and ignores invalid incoming entries', () => {
  const a = { x: 1, y: 2, pinned: false, collapsed: false, visible: true }
  const b = { ...a, x: 9 }
  const merged = mergeLayouts({ a, b }, { b: { ...b, x: 50 }, c: a, bad: { x: 1 } })
  assert.deepEqual(Object.keys(merged).sort(), ['a', 'b', 'c'])
  assert.equal(merged.a!.x, 1)
  assert.equal(merged.b!.x, 50)
})

test('mergeLayouts: beyond maxPanels the existing ones are kept, newcomers dropped', () => {
  const e = { x: 1, y: 2, pinned: false, collapsed: false, visible: true }
  const merged = mergeLayouts({ a: e, b: e }, { c: e, d: e }, { maxPanels: 3 })
  assert.deepEqual(Object.keys(merged).sort(), ['a', 'b', 'c'])
})
