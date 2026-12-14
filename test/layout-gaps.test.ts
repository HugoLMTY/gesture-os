import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { checkLayout, createLayout, createLayoutCore, parseLayout, type ItemView, type LayoutView } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })
const errors = (json: unknown) => checkLayout(json).errors
const warnings = (json: unknown) => checkLayout(json).warnings
const has = (list: string[], text: string) => list.some((m) => m.includes(text))
const itemOf = (v: LayoutView, id: string): ItemView => {
  for (const z of v.zones) for (const e of z.entries) {
    if (e.type === 'item' && e.item.id === id) return e.item
    if (e.type === 'group') for (const i of e.items) if (i.id === id) return i
  }
  throw new Error(`no ${id}`)
}
const zoneOf = (v: LayoutView, id: string) => v.zones.find((z) => z.id === id)!

// ---- spec ----

test('new item fields are read, checked and kept', () => {
  const json = {
    version: 1,
    zones: { bottom: { kind: 'dock', items: ['a'] }, strip: { kind: 'strip', items: [] } },
    items: {
      a: it('tool', { strip: 'strip', activeTitle: 'Hide', title: 'Show', badge: 'n', badgeColor: 'pink', color: 'primary', tint: 'always', expands: true, hideBelow: 600 }),
    },
  }
  assert.deepEqual(checkLayout(json), { errors: [], warnings: [] })
  const a = parseLayout(json).items.a
  assert.equal(a.activeTitle, 'Hide')
  assert.equal(a.badgeColor, 'pink')
  assert.equal(a.tint, 'always')
  assert.equal(a.expands, true)
  assert.equal(a.hideBelow, 600)
})

test('bad values of the new item fields are errors, useless ones warnings', () => {
  const mk = (over: Record<string, unknown>) => ({ version: 1, zones: { z: { kind: 'dock', items: ['a'] } }, items: { a: it('toggle', over) } })
  assert.ok(has(errors(mk({ activeTitle: '' })), 'items.a.activeTitle'))
  assert.ok(has(errors(mk({ badgeColor: 3 })), 'items.a.badgeColor: must be a string'))
  assert.ok(has(errors(mk({ tint: 'sometimes' })), 'items.a.tint: must be one of active, always'))
  assert.ok(has(errors(mk({ expands: 'yes' })), 'items.a.expands'))
  assert.ok(has(errors(mk({ hideBelow: 0 })), 'items.a.hideBelow'))
  assert.ok(has(errors(mk({ hideBelow: '600' })), 'items.a.hideBelow'))
  assert.ok(has(warnings(mk({ badgeColor: 'pink' })), 'badgeColor: ignored'))
  assert.ok(has(warnings(mk({ tint: 'always' })), 'tint: ignored'))
  const act = { version: 1, zones: { z: { kind: 'dock', items: ['a'] } }, items: { a: it('action', { expands: true }) } }
  assert.ok(has(warnings(act), 'expands: ignored'))
})

test('zone fields insets, detents and detent are read and checked', () => {
  const mk = (z: Record<string, unknown>) => ({ version: 1, zones: { s: { kind: 'sheet', items: ['p'], ...z } }, items: { p: it('panel') } })
  assert.deepEqual(checkLayout(mk({ detents: [0.5, 1], detent: 1, insets: false })), { errors: [], warnings: [] })
  const z = parseLayout(mk({ detents: [0.5, 1], detent: 1, insets: false })).zones.s
  assert.deepEqual(z.detents, [0.5, 1])
  assert.equal(z.detent, 1)
  assert.equal(z.insets, false)
  assert.ok(has(errors(mk({ detents: [] })), 'zones.s.detents'))
  assert.ok(has(errors(mk({ detents: [1, 0.5] })), 'ascending'))
  assert.ok(has(errors(mk({ detents: [0.5, 1.2] })), 'ascending'))
  assert.ok(has(errors(mk({ detents: [0.1, 0.2, 0.3, 0.4, 0.5] })), 'zones.s.detents'))
  assert.ok(has(errors(mk({ detents: [0.5], detent: 1 })), 'past the last'))
  assert.ok(has(errors(mk({ detents: [0.5], detent: 0.5 })), 'zones.s.detent'))
  assert.ok(has(warnings(mk({ detent: 0 })), 'detent: ignored'))
  assert.ok(has(errors(mk({ insets: 'no' })), 'zones.s.insets'))
  const dock = { version: 1, zones: { z: { kind: 'dock', items: ['p'], detents: [0.5] } }, items: { p: it('panel') } }
  assert.ok(has(warnings(dock), 'detents: ignored'))
  const narrowSheet = { version: 1, zones: { z: { kind: 'panels', items: ['p'], narrow: { kind: 'sheet' }, detents: [0.5, 0.9] } }, items: { p: it('panel') } }
  assert.deepEqual(checkLayout(narrowSheet), { errors: [], warnings: [] })
})

test('a panel item can be a button and its window with one id; nothing else can be placed twice', () => {
  const json = {
    version: 1,
    zones: { stack: { kind: 'launcher', items: ['layers', 'save'] }, float: { kind: 'panels', items: ['layers'], narrow: { kind: 'sheet' } } },
    items: { layers: it('panel'), save: it('action') },
  }
  assert.deepEqual(checkLayout(json), { errors: [], warnings: [] })
  // twice as a button
  const two = { ...json, zones: { ...json.zones, other: { kind: 'rail', items: ['layers'] } } }
  assert.ok(has(errors(two), 'item "layers" is placed twice'))
  // twice as a window
  const win = { ...json, zones: { ...json.zones, w2: { kind: 'panels', items: ['layers'] } } }
  assert.ok(has(errors(win), 'item "layers" is placed twice'))
  // an action in a panels zone is still a duplicate of its button
  const act = { ...json, zones: { stack: { kind: 'launcher', items: ['save'] }, float: { kind: 'panels', items: ['save'] } } }
  assert.ok(has(errors(act), 'item "save" is placed twice'))
})

// ---- core: labels, flags, badge colour, tint ----

test('title and label follow the active state (activeTitle, activeLabel)', () => {
  const state: Record<string, unknown> = { shell: true }
  const layout = createLayoutCore({
    version: 1,
    zones: { r: { kind: 'rail', items: ['shell', 'plain'] } },
    items: {
      shell: it('toggle', { label: 'Shell', activeLabel: 'Hide shell', title: 'Show the shell', activeTitle: 'Hide the shell', icon: 'box', activeIcon: 'box-select' }),
      plain: it('toggle', { title: 'Tip', activeLabel: 'On' }),
    },
  }, { state: () => state })
  let s = itemOf(layout.view(), 'shell')
  assert.deepEqual([s.label, s.title, s.icon], ['Hide shell', 'Hide the shell', 'box-select'])
  state.shell = false
  layout.refresh()
  s = itemOf(layout.view(), 'shell')
  assert.deepEqual([s.label, s.title, s.icon], ['Shell', 'Show the shell', 'box'])
  // without activeTitle the title stays
  state.plain = true
  layout.refresh()
  assert.equal(itemOf(layout.view(), 'plain').title, 'Tip')
  assert.equal(itemOf(layout.view(), 'plain').label, 'On')
})

test('expands is on for a tool with a strip and for the flag; tint and badgeColor ride on the view', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { b: { kind: 'dock', items: ['t', 'tool', 'band', 'plain'] }, strip: { kind: 'strip', items: [] } },
    items: {
      t: it('tool', { strip: 'strip' }),
      tool: it('tool'),
      band: it('toggle', { expands: true, badge: 'n', badgeColor: 'pink', color: 'primary', tint: 'always' }),
      plain: it('toggle', { color: 'primary' }),
    },
  }, { state: () => ({ n: 3 }) })
  const v = layout.view()
  assert.equal(itemOf(v, 't').expands, true)
  assert.equal(itemOf(v, 'tool').expands, false)
  assert.equal(itemOf(v, 'band').expands, true)
  assert.equal(itemOf(v, 'plain').expands, false)
  assert.equal(itemOf(v, 'band').badgeColor, 'pink')
  assert.equal(itemOf(v, 'plain').badgeColor, null)
  assert.equal(itemOf(v, 'band').tint, 'always')
  assert.equal(itemOf(v, 'plain').tint, 'active')
})

// ---- core: hideBelow ----

test('hideBelow leaves an item out while the host is shorter than it, along the zone axis', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { r: { kind: 'rail', items: ['a', 'b', '|', 'c'] }, d: { kind: 'dock', items: ['x', 'y'] }, s: { kind: 'sheet', items: ['p'] } },
    items: {
      a: it('action'), b: it('action', { hideBelow: 700 }), c: it('action', { hideBelow: 500 }),
      x: it('action'), y: it('action', { hideBelow: 700 }), p: it('panel', { hideBelow: 5000 }),
    },
  })
  const ids = (z: string) => zoneOf(layout.view(), z).entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : e.type === 'group' ? e.items.map((i) => i.id) : ['|']))
  // host unknown: nothing is hidden
  assert.deepEqual(ids('r'), ['a', 'b', '|', 'c'])
  layout.setHostSize(1000, 650)
  // a rail is measured by the host's height, a dock by its width
  assert.deepEqual(ids('r'), ['a', '|', 'c'])      // b needs 700 of height, c only 500
  assert.deepEqual(ids('d'), ['x', 'y'])
  layout.setHostSize(1000, 400)
  assert.deepEqual(ids('r'), ['a'])
  assert.equal(zoneOf(layout.view(), 'r').visible, true)
  layout.setHostSize(600, 1000)
  assert.deepEqual(ids('r'), ['a', 'b', '|', 'c'])
  assert.deepEqual(ids('d'), ['x'])
  // a zone with no side / axis (a sheet reads as bottom: its width) still lists the item the same way
  layout.setHostSize(6000, 100)
  assert.equal(zoneOf(layout.view(), 's').visible, true)
  layout.setHostSize(1000, 100)
  assert.equal(zoneOf(layout.view(), 's').visible, false)
})

test('hideBelow notifies subscribers once when an item goes, and not for an unchanged size', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { r: { kind: 'rail', items: ['a', 'b'] } },
    items: { a: it('action'), b: it('action', { hideBelow: 700 }) },
  })
  let n = 0
  layout.subscribe(() => { n++ })
  layout.setHostSize(1000, 800)
  assert.equal(n, 0)               // nothing visible changed (b still shown)
  layout.setHostSize(1000, 600)
  assert.equal(n, 1)
  layout.setHostSize(1000, 600)
  assert.equal(n, 1)
  layout.setHostSize(-1, 10)       // junk is ignored
  layout.setHostSize(NaN, 10)
  assert.equal(n, 1)
})

// ---- core: zone summary ----

test('a zone says whether an item of it is modified and sums the badges', () => {
  const state: Record<string, unknown> = { n: 2, label: 'x', set: false }
  const layout = createLayoutCore({
    version: 1,
    zones: { stack: { kind: 'launcher', items: ['a', 'b', 'c'] } },
    items: { a: it('action', { badge: 'n' }), b: it('action', { badge: 'label', modified: 'set' }), c: it('action', { badge: 'none' }) },
  }, { state: () => state })
  let z = zoneOf(layout.view(), 'stack')
  assert.equal(z.badge, 3)                   // 2 + one for the text badge
  assert.equal(z.modified, false)
  state.set = true; state.n = 0
  layout.refresh()
  z = zoneOf(layout.view(), 'stack')
  assert.equal(z.badge, 1)
  assert.equal(z.modified, true)
  state.label = ''
  layout.refresh()
  assert.equal(zoneOf(layout.view(), 'stack').badge, null)
})

// ---- core: confirm and folding ----

test('folding a zone cancels the pending confirmations of its items', () => {
  let t = 0
  const timers: { fn: () => void; at: number }[] = []
  const layout = createLayoutCore({
    version: 1,
    zones: { stack: { kind: 'launcher', items: ['wipe', 'keep'] } },
    items: { wipe: it('action', { confirm: true, label: 'Wipe', activeLabel: 'Sure?' }), keep: it('action') },
  }, {
    now: () => t, confirmMs: 3000,
    setTimer: (fn, ms) => { const x = { fn, at: t + ms }; timers.push(x); return x },
    clearTimer: (h) => { const i = timers.indexOf(h as never); if (i >= 0) timers.splice(i, 1) },
  })
  const taps: string[] = []
  layout.on('wipe:tap', () => { taps.push('wipe') })
  layout.emit('wipe', 'tap')
  assert.equal(itemOf(layout.view(), 'wipe').armed, true)
  layout.setCollapsed('stack', true)
  assert.equal(itemOf(layout.view(), 'wipe').armed, false)
  assert.equal(timers.length, 0)
  layout.setCollapsed('stack', false)
  // the first tap after unfolding arms again, it does not run
  layout.emit('wipe', 'tap')
  assert.deepEqual(taps, [])
  assert.equal(itemOf(layout.view(), 'wipe').armed, true)
  layout.toggleCollapsed('stack')
  assert.equal(itemOf(layout.view(), 'wipe').armed, false)
})

// ---- core: detents ----

test('a sheet has detents, an index, and setDetent / snapshot / restore keep it', () => {
  const json = {
    version: 1,
    zones: { s: { kind: 'sheet', items: ['p'], detents: [0.4, 0.7, 1], detent: 1 }, d: { kind: 'dock', items: ['x'] } },
    items: { p: it('panel'), x: it('action') },
  }
  const layout = createLayoutCore(json, { panels: { get: () => ({ state: { visible: true }, toggle() {}, show() {}, hide() {} }), relayout() {} } })
  let z = zoneOf(layout.view(), 's')
  assert.deepEqual(z.detents, [0.4, 0.7, 1])
  assert.equal(z.detent, 1)
  layout.setDetent('s', 2)
  assert.equal(zoneOf(layout.view(), 's').detent, 2)
  layout.setDetent('s', 3)       // out of range
  layout.setDetent('s', -1)
  layout.setDetent('s', 0.5)
  layout.setDetent('d', 0)       // not a sheet
  assert.equal(zoneOf(layout.view(), 's').detent, 2)
  assert.equal(zoneOf(layout.view(), 'd').detent, 0)
  assert.deepEqual(zoneOf(layout.view(), 'd').detents, [])
  const snap = layout.snapshot()
  assert.deepEqual(snap.detents, { s: 2 })
  const other = createLayoutCore(json)
  other.restore({ ...snap, detents: { s: 7, d: 1, nope: 0 } })
  assert.equal(zoneOf(other.view(), 's').detent, 1)
  other.restore(snap)
  assert.equal(zoneOf(other.view(), 's').detent, 2)
  z = zoneOf(other.view(), 's')
  // an old snapshot without detents is fine
  const { detents: _drop, ...old } = snap
  other.restore(old)
  assert.equal(zoneOf(other.view(), 's').detent, 2)
})

// ---- core: insets ----

test('insets are the distance from each edge to the far side of the zones that count', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: {
      dock: { kind: 'dock', items: ['a'] },
      rail: { kind: 'rail', items: ['b'] },
      stack: { kind: 'launcher', items: ['c'] },
      sheet: { kind: 'sheet', items: ['p'] },
      top: { kind: 'strip', side: 'top', items: [] },
    },
    items: { a: it('action'), b: it('action'), c: it('action'), p: it('panel') },
  }, { panels: { get: () => ({ state: { visible: true }, toggle() {}, show() {}, hide() {} }), relayout() {} } })
  const seen: unknown[] = []
  layout.subscribeInsets((i) => { seen.push(i) })
  assert.deepEqual(layout.insets(), { top: 0, right: 0, bottom: 0, left: 0 })
  layout.setHostSize(1000, 800)
  layout.setZoneRect('dock', { x: 300, y: 730, width: 400, height: 62 })
  layout.setZoneRect('rail', { x: 930, y: 8, width: 56, height: 300 })
  layout.setZoneRect('stack', { x: 16, y: 600, width: 176, height: 190 })   // a launcher does not count
  assert.deepEqual(layout.insets(), { top: 0, right: 70, bottom: 70, left: 0 })
  // the sheet is measured by its cover, which moves while it opens; the dock stays below it
  layout.setZoneCover('sheet', { x: 100, y: 800, width: 800, height: 0 })
  assert.equal(layout.insets().bottom, 70)
  layout.setZoneCover('sheet', { x: 100, y: 500, width: 800, height: 300 })
  assert.equal(layout.insets().bottom, 300)
  layout.setZoneCover('sheet', { x: 100, y: 650, width: 800, height: 150 })
  assert.equal(layout.insets().bottom, 150)
  layout.setZoneCover('sheet', null)
  assert.equal(layout.insets().bottom, 70)
  assert.ok(seen.length >= 4)
  // same values: no new call
  const n = seen.length
  layout.setZoneRect('dock', { x: 301, y: 730, width: 400, height: 62 })
  assert.equal(seen.length, n)
  // a zone that does not count
  layout.setZoneRect('dock', null)
  assert.equal(layout.insets().bottom, 0)
})

test('insets: a hidden zone with a rect counts nothing, a zone can opt out, a launcher can opt in', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: {
      dock: { kind: 'dock', items: ['a'], insets: false },
      stack: { kind: 'launcher', items: ['c'], side: 'right', insets: true },
      rail: { kind: 'rail', items: ['b'], side: 'left' },
    },
    items: { a: it('action'), b: it('action', { show: 'on' }), c: it('action') },
  }, { state: () => ({ on: false }) })
  layout.setHostSize(1000, 800)
  layout.setZoneRect('dock', { x: 0, y: 700, width: 1000, height: 100 })
  layout.setZoneRect('stack', { x: 800, y: 600, width: 176, height: 190 })
  layout.setZoneRect('rail', { x: 8, y: 8, width: 60, height: 400 })   // its only item is not shown: the zone is hidden
  assert.deepEqual(layout.insets(), { top: 0, right: 200, bottom: 0, left: 0 })
  layout.destroy()
})

// ---- DOM layer: host size and covers ----

type Fn = (ev: unknown) => void
class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  clientHeight = 0
  cover: FakeEl | null = null
  addEventListener(type: string, fn: Fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height } }
  closest(sel: string) { return sel === '[data-gos-cover]' ? this.cover : null }
  setPointerCapture() {}
}
class FakeObserver {
  static all: FakeObserver[] = []
  observed = new Set<unknown>()
  cb: () => void
  constructor(cb: () => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.observed.add(el) }
  unobserve(el: unknown) { this.observed.delete(el) }
  disconnect() { this.observed.clear() }
}
const originalRO = (globalThis as { ResizeObserver?: unknown }).ResizeObserver
beforeEach(() => { FakeObserver.all = []; (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as { ResizeObserver?: unknown }).ResizeObserver = originalRO })

test('createLayout measures the host size, and the cover of a zone inside a data-gos-cover box', () => {
  const host = new FakeEl()
  host.clientWidth = 1000
  host.clientHeight = 800
  host.rect = { left: 10, top: 20, width: 1000, height: 800 }
  let frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { frames = frames.filter((f) => f !== cb) } }
  const flush = () => { const f = frames; frames = []; for (const cb of f) cb() }
  const layout = createLayout(host as never, {
    version: 1,
    zones: { r: { kind: 'rail', items: ['a', 'b'] }, sheet: { kind: 'sheet', items: ['p'] } },
    items: { a: it('action'), b: it('action', { hideBelow: 900 }), p: it('panel') },
  }, { frame, window: new FakeEl() as never, panels: { get: () => ({ state: { visible: true }, toggle() {}, show() {}, hide() {} }), relayout() {} } })
  assert.equal(zoneOf(layout.view(), 'r').entries.length, 1)    // 800 < 900: b is out from the first measure
  const el = new FakeEl()
  el.rect = { left: 10 + 100, top: 20 + 500, width: 800, height: 300 }
  const box = new FakeEl()
  box.rect = { left: 10 + 100, top: 20 + 800, width: 800, height: 0 }
  el.cover = box
  layout.zone(el as never, 'sheet')
  flush()
  assert.equal(layout.insets().bottom, 0)          // the box has no height: the sheet covers nothing yet
  box.rect = { left: 10 + 100, top: 20 + 620, width: 800, height: 180 }
  ;[...FakeObserver.all][0].cb()
  flush()
  assert.equal(layout.insets().bottom, 180)
  assert.ok([...FakeObserver.all[0].observed].includes(box))
  layout.destroy()
})
