import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp, effectScope, nextTick, ref } from 'vue'
import { checkLayout, createLayout, createLayoutCore, FIT_SPARE, parseLayout, type LayoutView } from '../src/layout/index.ts'
import { layoutKey, useLayoutObstacle } from '../src/layout/vue.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })
const errors = (json: unknown) => checkLayout(json).errors
const warnings = (json: unknown) => checkLayout(json).warnings
const has = (list: string[], text: string) => list.some((m) => m.includes(text))
const zoneOf = (v: LayoutView, id: string) => v.zones.find((z) => z.id === id)!
const idsOf = (v: LayoutView, z: string) =>
  zoneOf(v, z).entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : e.type === 'group' ? e.items.map((i) => i.id) : ['|']))

const railSpec = (extra: Record<string, unknown> = {}) => ({
  version: 1,
  zones: {
    rail: { kind: 'rail', items: ['a', 'b', 'c'], ...extra },
    dock: { kind: 'dock', side: 'bottom', items: ['x'] },
  },
  items: { a: it('action'), b: it('action', { hideBelow: 400 }), c: it('action', { hideBelow: 480 }), x: it('action') },
})

// ---- obstacles ----

test('an obstacle takes room from the rail like a zone cover, and room() says it', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 100, width: 60, height: 500 })
  assert.equal(layout.room('rail'), 700)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setObstacle('fiche', { x: 0, y: 400, width: 400, height: 300 })   // against the bottom edge
  assert.equal(layout.room('rail'), 400)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
  layout.setObstacle('band', { x: 0, y: 640, width: 400, height: 60 })    // under the fiche's top: the larger cover wins
  assert.equal(layout.room('rail'), 400)
  layout.setObstacle('fiche', null)
  assert.equal(layout.room('rail'), 640)
  layout.setObstacle('band', null)
  assert.equal(layout.room('rail'), 700)
})

test('an obstacle counts only where it overlaps the zone across its axis', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 500 })
  layout.setObstacle('left-band', { x: 0, y: 500, width: 200, height: 200 })   // left half: the rail is on the right
  assert.equal(layout.room('rail'), 700)
  layout.setObstacle('left-band', { x: 0, y: 500, width: 360, height: 200 })
  assert.equal(layout.room('rail'), 500)
})

test('the edge of an obstacle: given, else the one it sits against by its shape', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  layout.setObstacle('top', { x: 0, y: 0, width: 400, height: 50 })
  assert.deepEqual({ ...layout.insets() }, { top: 50, right: 0, bottom: 0, left: 0 })
  layout.setObstacle('top', null)
  layout.setObstacle('floating', { x: 0, y: 600, width: 400, height: 60 })   // 40 px above the bottom: still the bottom
  assert.equal(layout.insets().bottom, 100)
  layout.setObstacle('floating', null)
  layout.setObstacle('side', { x: 330, y: 0, width: 70, height: 700 })       // tall: the right edge
  assert.equal(layout.insets().right, 70)
  layout.setObstacle('side', { x: 330, y: 0, width: 70, height: 700 }, { edge: 'left' })   // told otherwise
  assert.deepEqual({ ...layout.insets() }, { top: 0, right: 0, bottom: 0, left: 400 })
})

test('insets: false keeps an obstacle out of insets() and subscribers, but not out of the room', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 500 })
  const seen: number[] = []
  layout.subscribeInsets((i) => seen.push(i.bottom))
  layout.setObstacle('band', { x: 0, y: 600, width: 400, height: 100 }, { insets: false })
  assert.equal(layout.insets().bottom, 0)
  assert.equal(layout.room('rail'), 600)
  assert.deepEqual(seen, [])
  layout.setObstacle('band', { x: 0, y: 600, width: 400, height: 100 })
  assert.equal(layout.insets().bottom, 100)
  assert.deepEqual(seen, [100])
})

test('setObstacle says nothing when nothing changed, and ignores non-finite values', () => {
  const layout = createLayoutCore(railSpec())
  layout.setHostSize(400, 700)
  let n = 0
  layout.subscribeInsets(() => n++)
  let views = 0
  layout.subscribe(() => views++)
  layout.setObstacle('b', { x: 0, y: 600, width: 400, height: 100 })
  layout.setObstacle('b', { x: 0, y: 600, width: 400, height: 100 })
  assert.equal(n, 1)
  layout.setObstacle('b', { x: 0, y: NaN, width: 400, height: 100 })
  layout.setObstacle('b', { x: 0, y: 600, width: Infinity, height: 100 })
  layout.setObstacle('b', { x: 0, y: 600, width: 400, height: 100 }, { insets: true })
  assert.equal(n, 1)
  assert.equal(layout.insets().bottom, 100)
  layout.setObstacle('nope', null)
  layout.setObstacle('b', { x: 0, y: 600, width: 400, height: 0 })   // no size: covers nothing
  assert.equal(layout.insets().bottom, 0)
  layout.setObstacle('', { x: 0, y: 0, width: 1, height: 1 })
  void views
})

test('room() is null for an unknown zone, a zone with no axis and an unmeasured host', () => {
  const layout = createLayoutCore({ ...railSpec(), zones: { ...railSpec().zones, win: { kind: 'panels', items: [] } } })
  assert.equal(layout.room('rail'), null)
  layout.setHostSize(400, 700)
  assert.equal(layout.room('nope'), null)
  assert.equal(layout.room('win'), null)
  assert.equal(layout.room('dock'), 400)
})

// ---- fit ----

const fitSpec = (zone: Record<string, unknown> = {}, items: Record<string, unknown> = {}) => ({
  version: 1,
  zones: { rail: { kind: 'rail', fit: 'end', items: ['a', 'b', 'c', 'd'], ...zone } },
  items: { a: it('action'), b: it('action'), c: it('action'), d: it('action'), ...items },
})
const measured = (layout: ReturnType<typeof createLayoutCore>, ids = ['a', 'b', 'c', 'd'], px = 50, metrics = { gap: 10, padding: 0 }) =>
  layout.setItemExtents('rail', Object.fromEntries(ids.map((i) => [i, px])), metrics)

test('fit: end leaves out the last items until the rest fits', () => {
  const layout = createLayoutCore(fitSpec())
  layout.setHostSize(400, 700)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'], 'nothing measured: everything shows')
  measured(layout)                       // 4 x 50 + 3 x 10 = 230
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  layout.setObstacle('band', { x: 0, y: 500, width: 400, height: 200 })   // room 500
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  layout.setObstacle('band', { x: 0, y: 500 - 0, width: 400, height: 200 })
  layout.setHostSize(400, 200)           // 3 x 50 + 2 x 10 = 170 fits, 230 does not
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setHostSize(400, 120)           // 2 x 50 + 10 = 110
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
  layout.setHostSize(400, 20)            // not even one: all droppable items go
  assert.deepEqual(idsOf(layout.view(), 'rail'), [])
})

test('fit follows an obstacle, and the padding counts', () => {
  const layout = createLayoutCore(fitSpec())
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 300 })
  measured(layout, undefined, 50, { gap: 10, padding: 20 })      // 250 with the padding
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  layout.setObstacle('fiche', { x: 0, y: 460, width: 400, height: 240 })   // room 460 - 20 = 440: fits
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  layout.setObstacle('fiche', { x: 0, y: 240, width: 400, height: 460 })   // room 240 - 20 = 220: three do not fit (230 - gap...)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setObstacle('fiche', null)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
})

test('hideBelow applies first, so fewer shown items leave more room for the others', () => {
  const layout = createLayoutCore(fitSpec({}, { c: it('action', { hideBelow: 800 }) }))
  layout.setHostSize(400, 700)       // c is hidden by hideBelow already
  measured(layout, undefined, 50, { gap: 10, padding: 0 })   // a b d = 170
  layout.setHostSize(400, 180)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'd'])
  layout.setHostSize(400, 120)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
})

test('a keep item is never left out; when only keep items remain nothing more goes', () => {
  const layout = createLayoutCore(fitSpec({}, { b: it('action', { keep: true }), d: it('action', { keep: true }) }))
  layout.setHostSize(400, 100)
  measured(layout)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['b', 'd'], 'a and c go; b and d overflow but stay')
  layout.setHostSize(400, 30)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['b', 'd'])
})

test('an item comes back only with FIT_SPARE px to spare, and the view does not flicker at the limit', () => {
  const layout = createLayoutCore(fitSpec())
  measured(layout)                       // 230 for four, 170 for three
  layout.setHostSize(400, 200)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setHostSize(400, 230)           // d would just fit, with nothing to spare
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setHostSize(400, 230 + FIT_SPARE - 1)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setHostSize(400, 230 + FIT_SPARE)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  layout.setHostSize(400, 230)           // shown already: it stays while it fits
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  layout.setHostSize(400, 229)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
})

test('dropping items does not change the room: it comes from the host and the others, not the zone', () => {
  const layout = createLayoutCore(fitSpec())
  layout.setHostSize(400, 200)
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 230 })
  measured(layout)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 170 })   // the zone shrank after the drop
  assert.equal(layout.room('rail'), 200)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c'])
})

test('the extent of a dropped item is remembered, new items count as the average, null forgets', () => {
  const layout = createLayoutCore(fitSpec())
  layout.setHostSize(400, 120)
  layout.setItemExtents('rail', { a: 50, b: 50, c: 90, d: 50 }, { gap: 10 })   // 270 in all
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
  layout.setItemExtents('rail', { a: 50, b: 50 })       // the renderer only measures what is drawn
  layout.setHostSize(400, 200)                          // a, b and a 50 px c would fit (170); the remembered 90 does not (210)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'])
  layout.setHostSize(400, 700)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b', 'c', 'd'])
  const other = createLayoutCore(fitSpec())
  other.setHostSize(400, 130)
  other.setItemExtents('rail', { a: 50, b: 50 }, { gap: 10 })   // c and d never measured: 50 each (the average)
  assert.deepEqual(idsOf(other.view(), 'rail'), ['a', 'b'])
  other.setItemExtents('rail', null)
  assert.deepEqual(idsOf(other.view(), 'rail'), ['a', 'b', 'c', 'd'])
})

test('groups and separators: no orphan separator, an emptied group goes, the group gap counts', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { rail: { kind: 'rail', fit: 'end', items: ['a', '|', ['b', 'c'], '|', 'd'] } },
    items: { a: it('action'), b: it('action'), c: it('action'), d: it('action') },
  })
  layout.setHostSize(400, 700)
  layout.setItemExtents('rail', { a: 50, b: 50, c: 50, d: 50 }, { gap: 10, groupGap: 1, groupPadding: 2, separator: 2, padding: 0 })
  // a 50, sep 2, group 103 (2 items, 1 between, 2 of border), sep 2, d 50 + 4 gaps of 10 = 247
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', '|', 'b', 'c', '|', 'd'])
  layout.setHostSize(400, 246)
  assert.deepEqual(zoneOf(layout.view(), 'rail').entries.map((e) => e.type), ['item', 'separator', 'group'], 'd and its separator leave together')
  layout.setHostSize(400, 120)   // a, sep, group of one (50): 50 + 2 + 50 + 20 = 122 > 120 -> the group's last item goes too
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a'], 'only a: the separator never trails')
  layout.setHostSize(400, 700)
  assert.deepEqual(idsOf(layout.view(), 'rail').length, 6)
})

test('a dropped active tool stays the active tool for when it fits again', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { rail: { kind: 'rail', fit: 'end', items: ['a', 't'] }, st: { kind: 'strip', items: [] } },
    items: { a: it('action'), t: it('tool', { strip: 'st' }) },
  })
  layout.setHostSize(400, 700)
  layout.setItemExtents('rail', { a: 50, t: 50 }, { gap: 10 })
  layout.setTool('rail', 't')
  layout.setHostSize(400, 80)
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a'])
  layout.setHostSize(400, 700)
  assert.equal(layout.view().zones[0].entries.flatMap((e) => (e.type === 'item' ? [e.item] : []))[1].active, true)
})

test('fit works along the width for a dock, and not at all without the option', () => {
  const layout = createLayoutCore({
    version: 1,
    zones: { dock: { kind: 'dock', fit: 'end', items: ['a', 'b', 'c'] }, plain: { kind: 'strip', items: ['d', 'e'] } },
    items: { a: it('action'), b: it('action'), c: it('action'), d: it('action'), e: it('action') },
  })
  layout.setHostSize(150, 700)
  layout.setItemExtents('dock', { a: 60, b: 60, c: 60 }, { gap: 2 })
  layout.setItemExtents('plain', { d: 60, e: 60 }, { gap: 2 })
  assert.deepEqual(idsOf(layout.view(), 'dock'), ['a', 'b'])
  assert.deepEqual(idsOf(layout.view(), 'plain'), ['d', 'e'])
})

test('setItemExtents ignores unknown zones and items, and non-finite values', () => {
  const layout = createLayoutCore(fitSpec())
  layout.setHostSize(400, 120)
  layout.setItemExtents('nope', { a: 5 })
  layout.setItemExtents('rail', { zzz: 50, a: NaN, b: -3, c: 50 }, { gap: NaN, padding: -1 })
  assert.deepEqual(idsOf(layout.view(), 'rail'), ['a', 'b'], 'only c is known (50): the others count as 50, the bad gap as 0: two fit 120')
})

// ---- the spec ----

test('fit and keep are validated', () => {
  assert.deepEqual(errors(fitSpec()), [])
  assert.ok(has(errors(fitSpec({ fit: 'start' })), 'fit: must be one of end'))
  assert.ok(has(warnings({ ...fitSpec(), zones: { s: { kind: 'sheet', fit: 'end', items: [] } } }), 'fit: ignored'))
  assert.ok(has(errors(fitSpec({}, { a: it('action', { keep: 'yes' }) })), 'keep: must be true or false'))
  assert.equal(parseLayout(fitSpec({}, { a: it('action', { keep: true }) })).items.a.keep, true)
  assert.equal(parseLayout(fitSpec()).zones.rail.fit, 'end')
  // a narrow dock that is a rail when narrow is fine
  assert.deepEqual(warnings({ ...fitSpec(), zones: { s: { kind: 'sheet', fit: 'end', narrow: { kind: 'rail' }, items: [] } } }).filter((w) => w.includes('fit')), [])
})

const sheetSpec = (detents: unknown) => ({
  version: 1,
  zones: { sheet: { kind: 'sheet', detents, items: ['p'] } },
  items: { p: it('panel') },
})

test('a detent can be { share, header, px }, the larger of them', () => {
  const stops = ['header', { share: 0.52, header: 90 }, 'content']
  assert.deepEqual(errors(sheetSpec(stops)), [])
  assert.deepEqual(parseLayout(sheetSpec(stops)).zones.sheet.detents, stops)
  assert.deepEqual(errors(sheetSpec([{ px: 200 }])), [])
  assert.deepEqual(errors(sheetSpec([0.3, { header: 80 }, 0.8])), [])
  assert.deepEqual(errors(sheetSpec([0.3, { share: 0.2 }, 0.8])), [], 'objects are not compared with the shares')
  const core = createLayoutCore(sheetSpec(stops))
  assert.deepEqual(core.view().zones[0].detents, stops)
  assert.notEqual(core.view().zones[0].detents[1], stops[1], 'the view holds a copy')
})

test('a detent object needs a field, positive finite numbers, a share at most 1, and stays between header and content', () => {
  for (const bad of [{}, { share: 0 }, { share: 1.2 }, { share: NaN }, { header: -1 }, { px: 0 }, { px: Infinity }, { share: '0.5' }, { other: 5 }, { share: 0.5, extra: 1 }]) {
    assert.ok(has(errors(sheetSpec([bad])), 'detents'), JSON.stringify(bad))
  }
  assert.ok(has(errors(sheetSpec([{ share: 0.5 }, 'header'])), 'detents'), 'header only first')
  assert.ok(has(errors(sheetSpec(['content', { share: 0.5 }])), 'detents'), 'content only last')
  assert.ok(has(errors(sheetSpec([0.6, 0.4])), 'detents'))
  assert.ok(has(errors(sheetSpec([[]])), 'detents'))
  assert.ok(has(errors(sheetSpec([{ share: 0.5 }, { px: 1 }, { px: 2 }, { px: 3 }, { px: 4 }])), 'detents'), 'at most 4')
})

// ---- the DOM layer and Vue ----

type Fn = (ev: any) => void
class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  clientHeight = 0
  isConnected = true
  addEventListener(type: string, fn: Fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height } }
  getAnimations() { return this.animating ? [{ playState: 'running' }] : [] }
  animating = false
  emit(type: string) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn({ type }) }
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
const original = (globalThis as any).ResizeObserver
beforeEach(() => { FakeObserver.all = []; (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

function rig() {
  const host = new FakeEl()
  host.clientWidth = 400
  host.clientHeight = 700
  host.rect = { left: 10, top: 20, width: 400, height: 700 }
  let frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { frames = frames.filter((f) => f !== cb) } }
  const flush = () => { const f = frames; frames = []; for (const cb of f) cb() }
  const window = new FakeEl()
  const layout = createLayout(host as never, railSpec(), { frame, window: window as never, narrow: false })
  return { host, layout, flush, frames: () => frames.length }
}

test('trackObstacle measures the element relative to the host, follows it while it animates, and untracks', () => {
  const { layout, flush, frames } = rig()
  const el = new FakeEl()
  el.rect = { left: 10, top: 20 + 500, width: 400, height: 200 }
  const off = layout.trackObstacle('fiche', el as never)
  assert.equal(layout.room('dock'), 400)
  assert.deepEqual({ ...layout.insets() }, { top: 0, right: 0, bottom: 200, left: 0 })
  assert.equal(FakeObserver.all[0].observed.has(el), true)
  // it slides up: a transition starts, the loop measures every frame until it ends
  el.animating = true
  el.emit('transitionrun')
  assert.equal(frames() > 0, true)
  el.rect = { left: 10, top: 20 + 400, width: 400, height: 300 }
  flush()
  assert.equal(layout.insets().bottom, 300)
  el.rect = { left: 10, top: 20 + 300, width: 400, height: 400 }
  flush()
  assert.equal(layout.insets().bottom, 400)
  el.animating = false
  flush()
  flush()
  assert.equal(frames(), 0, 'the loop stops with the animation')
  off()
  assert.equal(layout.insets().bottom, 0)
  assert.equal(FakeObserver.all[0].observed.has(el), false)
  assert.equal(el.listeners.get('transitionrun')?.size ?? 0, 0)
  layout.destroy()
})

test('trackObstacle: options go through, a removed element and a hidden one stop covering', () => {
  const { layout, flush } = rig()
  const el = new FakeEl()
  el.rect = { left: 10, top: 20 + 600, width: 400, height: 100 }
  layout.trackObstacle('band', el as never, { insets: false })
  assert.equal(layout.insets().bottom, 0)
  layout.setZoneRect('rail', { x: 340, y: 0, width: 60, height: 500 })
  assert.equal(layout.room('rail'), 600)
  el.isConnected = false
  FakeObserver.all[0].cb()
  flush()
  assert.equal(layout.room('rail'), 700, 'removed from the document')
  el.isConnected = true
  FakeObserver.all[0].cb()
  flush()
  assert.equal(layout.room('rail'), 600)
  el.rect = { left: 10, top: 20, width: 0, height: 0 }   // display: none
  FakeObserver.all[0].cb()
  flush()
  assert.equal(layout.room('rail'), 700)
  layout.destroy()
})

test('tracking an id again replaces its element; the old cleanup does not remove the new one', () => {
  const { layout } = rig()
  const a = new FakeEl(); const b = new FakeEl()
  a.rect = { left: 10, top: 620, width: 400, height: 100 }
  b.rect = { left: 10, top: 520, width: 400, height: 200 }
  const offA = layout.trackObstacle('x', a as never)
  assert.equal(layout.insets().bottom, 100)
  layout.trackObstacle('x', b as never)
  assert.equal(layout.insets().bottom, 200)
  offA()
  assert.equal(layout.insets().bottom, 200)
  layout.destroy()
})

test('useLayoutObstacle tracks while the element is set, follows its options, and stops with the scope', async () => {
  const log: string[] = []
  const layout = Object.assign(createLayoutCore(railSpec()), {
    zone: () => () => {},
    item: () => () => {},
    trackObstacle: (id: string, _el: unknown, o?: unknown) => { log.push(`+${id}${JSON.stringify(o)}`); return () => { log.push(`-${id}`) } },
  })
  const app = createApp({})
  app.provide(layoutKey, layout)
  const scope = effectScope()
  const el = ref<object | null>(null)
  const edge = ref<'top' | 'bottom'>('bottom')
  scope.run(() => app.runWithContext(() => useLayoutObstacle('fiche', el as never, () => ({ edge: edge.value }))))
  await nextTick()
  assert.deepEqual(log, [])
  el.value = {}
  await nextTick()
  assert.deepEqual(log, ['+fiche{"edge":"bottom"}'])
  edge.value = 'top'
  await nextTick()
  assert.deepEqual(log.slice(1), ['-fiche', '+fiche{"edge":"top"}'])
  scope.stop()
  assert.equal(log.at(-1), '-fiche')
  // a plain core has nothing to track with
  const plain = createApp({})
  plain.provide(layoutKey, createLayoutCore(railSpec()))
  const s2 = effectScope()
  s2.run(() => plain.runWithContext(() => useLayoutObstacle('x', ref({}) as never)))
  s2.stop()
})
