import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLayout, createLayout, createLayoutCore, DEFAULT_DETENT_MAX, parseLayout, type ItemView, type LayoutView } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })
const errors = (json: unknown) => checkLayout(json).errors
const warnings = (json: unknown) => checkLayout(json).warnings
const has = (list: string[], text: string) => list.some((m) => m.includes(text))
const zoneOf = (v: LayoutView, id: string) => v.zones.find((z) => z.id === id)!
const idsOf = (v: LayoutView, z: string) =>
  zoneOf(v, z).entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : e.type === 'group' ? e.items.map((i) => i.id) : ['|']))
const itemOf = (v: LayoutView, id: string): ItemView => {
  for (const z of v.zones) for (const e of z.entries) if (e.type === 'item' && e.item.id === id) return e.item
  throw new Error(`no ${id}`)
}

// ---- 1. hideBelow: the room the zone really has ----

const railSpec = () => ({
  version: 1,
  zones: {
    rail: { kind: 'rail', items: ['a', 'b', 'c'] },
    sheet: { kind: 'sheet', items: ['p'] },
    dock: { kind: 'dock', side: 'bottom', items: ['x'] },
  },
  items: { a: it('action'), b: it('action', { hideBelow: 400 }), c: it('action', { hideBelow: 480 }), p: it('panel'), x: it('action') },
})

test('hideBelow follows the room the rail has under a sheet, not the host height', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 100, width: 60, height: 500 })
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])      // nothing covers it: 700 of room
  // the sheet opens over the bottom 200 px of the whole width: 500 px of room left, c (480) stays
  layout.setZoneRect('sheet', { x: 0, y: 500, width: 400, height: 200 })
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setZoneRect('sheet', { x: 0, y: 400, width: 400, height: 300 })   // 400 of room: c goes
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
  layout.setZoneRect('sheet', { x: 0, y: 300, width: 400, height: 400 })   // 300: b goes too
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a'])
  assert.equal(zoneOf(layout.view(), 'rail').visible, true)
})

test('a cover that moves changes the room live, and a subscriber hears it once per change', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 700 })
  layout.setZoneRect('sheet', { x: 0, y: 0, width: 400, height: 700 })   // the sheet's own box is its final size
  layout.setZoneCover('sheet', { x: 0, y: 700, width: 400, height: 0 })   // ... but it has not come up yet
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  const seen: string[][] = []
  layout.subscribe((v) => seen.push(idsOf(v, 'rail')))
  for (const top of [600, 500, 450, 400, 350, 300, 200]) layout.setZoneCover('sheet', { x: 0, y: top, width: 400, height: 700 - top })
  assert.deepEqual(seen, [['a', 'b'], ['a']])        // c goes below 480 (top 450 -> room 450), b below 400 (top 350)
  for (const top of [300, 350, 400, 450, 500, 700]) layout.setZoneCover('sheet', { x: 0, y: top, width: 400, height: Math.max(0, 700 - top) })
  assert.deepEqual(seen.slice(2), [['a', 'b'], ['a', 'b', 'c']])
  layout.setZoneCover('sheet', null)   // no cover: its own box counts again (here it spans the host)
  assert.deepEqual(seen.slice(4), [['a']])
})

test('a dock that does not overlap the rail does not take room from it', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(1000, 500)
  layout.setZoneRect('rail', { x: 940, y: 0, width: 60, height: 500 })
  layout.setZoneRect('dock', { x: 100, y: 430, width: 600, height: 70 })   // ends at x = 700: clear of the rail
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setZoneRect('dock', { x: 100, y: 430, width: 880, height: 70 })    // now it runs under it: 430 of room
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
  layout.setZoneRect('dock', { x: 100, y: 430, width: 840, height: 70 })    // touching is not overlapping
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
})

test('a zone with no measured box counts every cover, and zones with insets: false count none', () => {
  const json = railSpec()
  const layout = createLayoutCore(json)
  layout.setHostSize(400, 700)
  layout.setZoneRect('sheet', { x: 0, y: 300, width: 400, height: 400 })
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a'])             // the rail is not measured: the sheet is over its span
  const free = createLayoutCore({ ...json, zones: { ...json.zones, sheet: { ...json.zones.sheet, insets: false } } })
  free.setHostSize(400, 700)
  free.setZoneRect('sheet', { x: 0, y: 300, width: 400, height: 400 })
  assert.deepEqual(idsOf(free.view(), 'rail'), ['a', 'b', 'c'])
})

test('a horizontal zone loses width to a rail that overlaps it, and a top bar takes room from the rail', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { rail: { kind: 'rail', items: ['a'] }, dock: { kind: 'dock', items: ['x', 'y'] }, bar: { kind: 'strip', side: 'top', items: ['s'] } },
    items: { a: it('action', { hideBelow: 450 }), x: it('action'), y: it('action', { hideBelow: 500 }), s: it('action') },
  })
  layout.setHostSize(600, 500)
  layout.setZoneRect('dock', { x: 0, y: 440, width: 600, height: 60 })
  assert.deepEqual(idsOf(layout.view(), 'dock'), ['x', 'y'])
  layout.setZoneRect('rail', { x: 540, y: 0, width: 60, height: 440 })    // above the dock: no overlap on y
  assert.deepEqual(idsOf(layout.view(), 'dock'), ['x', 'y'])
  layout.setZoneRect('rail', { x: 540, y: 100, width: 60, height: 400 })  // over it: 540 of width left
  assert.deepEqual(idsOf(layout.view(), 'dock'), ['x', 'y'])
  layout.setZoneRect('rail', { x: 480, y: 100, width: 120, height: 400 }) // 480 of width left
  assert.deepEqual(idsOf(layout.view(), 'dock'), ['x'])
  layout.setZoneRect('bar', { x: 0, y: 0, width: 600, height: 80 })       // the rail has 500 - 80 - 0 = 420 < 450
  assert.deepEqual(idsOf(layout.view(), 'rail'), [])
})

test('createLayout takes hostSize (a size or a function) and measures against it', () => {
  const host = {
    clientWidth: 1000, clientHeight: 1000,
    addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000 }),
  }
  let box = { width: 500, height: 450 }
  const layout = createLayout(host as never, railSpec(), { hostSize: () => box, frame: () => () => {} })
  assert.equal(layout.narrow, true)                                // 500 < 600: the given width counts
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])       // 450 of room: c needs 480
  box = { width: 800, height: 700 }
  layout.measure()
  assert.equal(layout.narrow, false)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.destroy()
  const fixed = createLayout(host as never, railSpec(), { hostSize: { width: 800, height: 300 }, frame: () => () => {} })
  assert.deepEqual(idsOf(fixed.view(), 'rail'), ['a'])
  fixed.destroy()
})

// ---- 3. spoken names ----

test('ariaLabel and activeAriaLabel are read, checked and carried to the view', () => {
  const json = {
    version: 1,
    zones: { d: { kind: 'dock', items: ['a', 'b'] } },
    items: {
      a: it('toggle', { label: 'Multi', ariaLabel: { fr: 'Choix multiple', en: 'Multiple choice' }, activeAriaLabel: 'Multiple choice on' }),
      b: it('action', { label: 'Plain' }),
    },
  }
  assert.deepEqual(checkLayout(json), { errors: [], warnings: [] })
  const state: Record<string, unknown> = { a: false }
  const layout = createLayoutCore(json, { state: () => state, lang: 'fr' })
  assert.equal(itemOf(layout.view(), 'a').ariaLabel, 'Choix multiple')
  assert.equal(itemOf(layout.view(), 'a').label, 'Multi')
  assert.equal(itemOf(layout.view(), 'b').ariaLabel, null)
  state.a = true
  layout.refresh()
  assert.equal(itemOf(layout.view(), 'a').ariaLabel, 'Multiple choice on')   // no fr: the first language
  layout.setLang('en')
  state.a = false
  layout.refresh()
  assert.equal(itemOf(layout.view(), 'a').ariaLabel, 'Multiple choice')
  const bad = (over: Record<string, unknown>) => ({ ...json, items: { ...json.items, b: it('action', over) } })
  assert.ok(has(errors(bad({ ariaLabel: '' })), 'items.b.ariaLabel'))
  assert.ok(has(errors(bad({ activeAriaLabel: 3 })), 'items.b.activeAriaLabel'))
})

test('an active aria label shows while an item is armed, and an item with only an active one says nothing at rest', () => {
  let now = 0
  const layout = createLayoutCore({
    version: 1,
    zones: { d: { kind: 'dock', items: ['k', 'only'] } },
    items: { k: it('action', { confirm: true, ariaLabel: 'Delete', activeAriaLabel: 'Confirm delete' }), only: it('toggle', { activeAriaLabel: 'On' }) },
  }, { now: () => now, setTimer: () => 1, clearTimer: () => {} })
  assert.equal(itemOf(layout.view(), 'k').ariaLabel, 'Delete')
  assert.equal(itemOf(layout.view(), 'only').ariaLabel, null)
  layout.emit('k', 'tap')
  assert.equal(itemOf(layout.view(), 'k').ariaLabel, 'Confirm delete')
})

// ---- 4. zone-level modified ----

test('a zone can be modified by its own condition, or by an item of it', () => {
  const json = {
    version: 1,
    zones: { l: { kind: 'launcher', modified: ['dirty', '!saving'], items: ['save', 'plain'] } },
    items: { save: it('action'), plain: it('action', { modified: 'itemDirty' }) },
  }
  assert.deepEqual(checkLayout(json), { errors: [], warnings: [] })
  assert.deepEqual(parseLayout(json).zones.l.modified, ['dirty', '!saving'])
  const state: Record<string, unknown> = { dirty: false, saving: false, itemDirty: false }
  const layout = createLayoutCore(json, { state: () => state })
  assert.equal(zoneOf(layout.view(), 'l').modified, false)
  state.dirty = true; layout.refresh()
  assert.equal(zoneOf(layout.view(), 'l').modified, true)
  assert.equal(itemOf(layout.view(), 'save').modified, false)        // the item's own dot and aria label are untouched
  state.saving = true; layout.refresh()
  assert.equal(zoneOf(layout.view(), 'l').modified, false)
  state.itemDirty = true; layout.refresh()
  assert.equal(zoneOf(layout.view(), 'l').modified, true)
  assert.ok(has(errors({ ...json, zones: { l: { ...json.zones.l, modified: 3 } } }), 'zones.l.modified'))
})

// ---- 6. detents: header, content ----

test('detents may mix shares with "header" first and "content" last, and detentMax caps the content stop', () => {
  const mk = (z: Record<string, unknown>) => ({ version: 1, zones: { s: { kind: 'sheet', items: ['p'], ...z } }, items: { p: it('panel') } })
  assert.deepEqual(checkLayout(mk({ detents: ['header', 0.5, 'content'], detent: 2, detentMax: 0.8 })), { errors: [], warnings: [] })
  assert.deepEqual(checkLayout(mk({ detents: ['header', 'content'] })), { errors: [], warnings: [] })
  assert.deepEqual(checkLayout(mk({ detents: ['content'] })), { errors: [], warnings: [] })
  const z = parseLayout(mk({ detents: ['header', 0.5, 'content'], detentMax: 0.8 })).zones.s
  assert.deepEqual(z.detents, ['header', 0.5, 'content'])
  assert.equal(z.detentMax, 0.8)
  assert.ok(has(errors(mk({ detents: [0.5, 'header'] })), 'zones.s.detents'))
  assert.ok(has(errors(mk({ detents: ['content', 0.5] })), 'zones.s.detents'))
  assert.ok(has(errors(mk({ detents: ['header', 'header'] })), 'zones.s.detents'))
  assert.ok(has(errors(mk({ detents: ['header', 0.6, 0.4] })), 'ascending'))
  assert.ok(has(errors(mk({ detents: ['tall'] })), 'zones.s.detents'))
  assert.ok(has(errors(mk({ detents: ['header', 'content'], detentMax: 0 })), 'zones.s.detentMax'))
  assert.ok(has(errors(mk({ detents: ['header', 'content'], detentMax: 1.5 })), 'zones.s.detentMax'))
  assert.ok(has(warnings(mk({ detents: [0.5, 1], detentMax: 0.9 })), 'detentMax: ignored'))
  assert.ok(has(warnings(mk({ detentMax: 0.9 })), 'detentMax: ignored'))
})

test('the view carries the stops and the cap (default 0.92), and the numeric form is unchanged', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: {
      a: { kind: 'sheet', items: ['p'], detents: ['header', 0.5, 'content'], detentMax: 0.8, detent: 1 },
      b: { kind: 'sheet', items: ['q'], detents: [0.4, 1] },
      c: { kind: 'dock', items: ['x'] },
    },
    items: { p: it('panel'), q: it('panel'), x: it('action') },
  })
  const v = layout.view()
  assert.deepEqual(zoneOf(v, 'a').detents, ['header', 0.5, 'content'])
  assert.equal(zoneOf(v, 'a').detentMax, 0.8)
  assert.equal(zoneOf(v, 'a').detent, 1)
  assert.deepEqual(zoneOf(v, 'b').detents, [0.4, 1])
  assert.equal(zoneOf(v, 'b').detentMax, DEFAULT_DETENT_MAX)
  assert.equal(DEFAULT_DETENT_MAX, 0.92)
  layout.setDetent('a', 2)
  assert.equal(zoneOf(layout.view(), 'a').detent, 2)
})
