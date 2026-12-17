import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp, effectScope, shallowRef } from 'vue'
import { checkLayout, createLayout, createLayoutCore, type LayoutPlace, type LayoutView } from '../src/layout/index.ts'
import { layoutKey, useLayoutPlace } from '../src/layout/vue.ts'

type Fn = (ev: any) => void
class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  addEventListener(type: string, fn: Fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height } }
}
class FakeObserver {
  cb: () => void
  constructor(cb: () => void) { this.cb = cb }
  observe() {}
  unobserve() {}
  disconnect() {}
}
const original = (globalThis as any).ResizeObserver
beforeEach(() => { (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })
const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: {
    dock: { kind: 'dock', side: 'bottom', items: ['a', 'b', 'c'], place: 'page', ...over },
    rail: { kind: 'rail', side: 'left', items: ['d'] },
    sheet: { kind: 'sheet', items: ['p'] },
  },
  items: { a: it('action'), b: it('action'), c: it('action'), d: it('action'), p: it('panel') },
})
const zoneOf = (v: LayoutView, id: string) => v.zones.find((z) => z.id === id)!

test('checkLayout: place takes page or view, on a dock, rail, strip or launcher only', () => {
  assert.deepEqual(checkLayout(spec()).errors, [])
  assert.deepEqual(checkLayout(spec({ place: 'view' })).errors, [])
  assert.ok(checkLayout(spec({ place: 'other' })).errors.some((m) => m.includes('zones.dock.place')))
  assert.ok(checkLayout(spec({ place: true })).errors.some((m) => m.includes('zones.dock.place')))
  const onSheet = checkLayout({ ...spec(), zones: { sheet: { kind: 'sheet', items: ['p'], place: 'page' } } })
  assert.deepEqual(onSheet.errors, [])
  assert.ok(onSheet.warnings.some((m) => m.includes('zones.sheet.place') && m.includes('ignored')))
  const panels = checkLayout({ ...spec(), zones: { f: { kind: 'panels', items: ['p'], place: 'page' } } })
  assert.ok(panels.warnings.some((m) => m.includes('zones.f.place')))
})

test('ZoneView.place and out: null without the key, the key where the zone can leave', () => {
  const core = createLayoutCore(spec())
  const v = core.view()
  assert.equal(zoneOf(v, 'dock').place, 'page')
  assert.equal(zoneOf(v, 'dock').out, false)
  assert.equal(zoneOf(v, 'rail').place, null)
  assert.equal(zoneOf(v, 'sheet').place, null)
  assert.equal(zoneOf(createLayoutCore(spec({ place: 'view' })).view(), 'dock').place, 'view')
})

test('a zone that narrows into a sheet has no place there', () => {
  const s = { ...spec(), narrow: 600, zones: { dock: { kind: 'dock', items: ['a'], place: 'page', narrow: { kind: 'sheet' } } } }
  const core = createLayoutCore(s, { narrow: true })
  assert.equal(zoneOf(core.view(), 'dock').place, null)
  core.setZoneOut('dock', true)
  assert.equal(zoneOf(core.view(), 'dock').out, false)
  core.setNarrow(false)
  assert.equal(zoneOf(core.view(), 'dock').place, 'page')
})

test('setZoneOut: insets, keepOut, room and notifications', () => {
  const core = createLayoutCore(spec())
  core.setHostSize(800, 600)
  core.setZoneRect('dock', { x: 0, y: 540, width: 800, height: 60 })
  core.setZoneRect('rail', { x: 0, y: 0, width: 60, height: 600 })
  assert.equal(core.insets().bottom, 60)
  assert.equal(core.room('rail'), 540)
  assert.equal(core.keepOut({ width: 800, height: 600 }).length, 2)
  const seen: LayoutView[] = []
  const insets: unknown[] = []
  core.subscribe((v) => seen.push(v))
  core.subscribeInsets((i) => insets.push(i))
  core.setZoneOut('dock', true)
  assert.equal(seen.length, 1)
  assert.equal(zoneOf(seen[0], 'dock').out, true)
  assert.equal(insets.length, 1)
  assert.equal(core.insets().bottom, 0)
  assert.equal(core.room('dock'), null)
  assert.equal(core.room('rail'), 600)
  assert.equal(core.keepOut({ width: 800, height: 600 }).length, 1)
  core.setZoneOut('dock', true)
  assert.equal(seen.length, 1, 'same value: nothing')
  core.setZoneRect('dock', { x: 0, y: 500, width: 800, height: 100 })
  core.setZoneCover('dock', { x: 0, y: 500, width: 800, height: 100 })
  assert.equal(core.insets().bottom, 0, 'ignored while out')
  core.setZoneOut('dock', false)
  assert.equal(seen.length, 2)
  assert.equal(core.insets().bottom, 0, 'the box is measured again by the renderer')
  core.setZoneRect('dock', { x: 0, y: 540, width: 800, height: 60 })
  assert.equal(core.insets().bottom, 60)
})

test('setZoneOut: no effect without a place key, on an unknown zone, or a non boolean', () => {
  const core = createLayoutCore(spec())
  let n = 0
  core.subscribe(() => n++)
  core.setZoneOut('rail', true)
  core.setZoneOut('sheet', true)
  core.setZoneOut('nope', true)
  core.setZoneOut('dock', 1 as never)
  assert.equal(n, 0)
  assert.equal(zoneOf(core.view(), 'rail').out, false)
})

test('fit leaves no item out of a zone that is out; out is not in the snapshot', () => {
  const s = spec({ fit: 'end' })
  const core = createLayoutCore(s)
  core.setHostSize(300, 600)
  core.setZoneRect('dock', { x: 0, y: 540, width: 300, height: 60 })
  core.setItemExtents('dock', { a: 100, b: 100, c: 100 }, { gap: 8, padding: 0 })
  const shown = (): string[] => zoneOf(core.view(), 'dock').entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : []))
  assert.ok(shown().length < 3)
  core.setZoneOut('dock', true)
  assert.deepEqual(shown(), ['a', 'b', 'c'])
  assert.equal(JSON.stringify(core.snapshot()).includes('out'), false)
  core.setZoneOut('dock', false)
  assert.ok(shown().length < 3)
})

// ---- the DOM layer ----

class Place implements LayoutPlace {
  el: HTMLElement | null = null
  out = false
  canNow = true
  subs = new Set<() => void>()
  grabs: any[] = []
  homed = 0
  refuse = false
  can() { return this.canNow }
  grab(o: any) { this.grabs.push(o); return this.refuse ? null : { move() {}, drop() { return true }, cancel() {} } }
  home() { this.homed++; return this.out }
  on(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn) } }
  set(out: boolean) { this.out = out; this.el = out ? ({} as HTMLElement) : null; for (const f of [...this.subs]) f() }
}

function rig(withPlace = true) {
  const host = new FakeEl()
  host.clientWidth = 800
  host.rect = { left: 10, top: 20, width: 800, height: 600 }
  const places = new Map<string, Place>()
  const asked: string[] = []
  const place = (zone: string) => { asked.push(zone); const p = new Place(); places.set(zone, p); return p }
  const layout = createLayout(host as never, spec(), {
    frame: (cb) => { void cb; return () => {} },
    window: new FakeEl() as never,
    ...(withPlace ? { place } : {}),
  })
  return { host, layout, places, asked }
}

test('createLayout({ place }) asks the place of the zones that have the key only, and follows out', () => {
  const { layout, places, asked } = rig()
  assert.deepEqual(asked, ['dock'])
  assert.equal(layout.placeOf('dock'), places.get('dock'))
  assert.equal(layout.placeOf('rail'), null)
  assert.equal(layout.placeOf('nope'), null)
  const el = new FakeEl()
  el.rect = { left: 110, top: 560, width: 600, height: 60 }
  layout.zone(el as never, 'dock')
  layout.measure()
  assert.equal(layout.insets().bottom, 60)
  places.get('dock')!.set(true)
  assert.equal(zoneOf(layout.view(), 'dock').out, true)
  assert.equal(layout.insets().bottom, 0)
  el.rect = { left: 10, top: 500, width: 800, height: 100 }
  layout.measure()
  assert.equal(layout.insets().bottom, 0, 'an out zone is not measured')
  el.rect = { left: 110, top: 560, width: 600, height: 60 }
  places.get('dock')!.set(false)
  assert.equal(layout.insets().bottom, 60, 'measured again as soon as it is back')
  layout.destroy()
})

test('without the place option placeOf, grabZone and homeZone are inert and nothing changes', () => {
  const { layout } = rig(false)
  assert.equal(layout.placeOf('dock'), null)
  assert.equal(layout.grabZone('dock', { clientX: 1, clientY: 1 }), false)
  assert.equal(layout.homeZone('dock'), false)
  assert.equal(zoneOf(layout.view(), 'dock').out, false)
  layout.destroy()
})

test('grabZone hands the client point and the element rectangle to the place', () => {
  const { layout, places } = rig()
  const p = places.get('dock')!
  assert.equal(layout.grabZone('dock', { clientX: 5, clientY: 6 }), false, 'no element registered')
  const el = new FakeEl()
  el.rect = { left: 110, top: 560, width: 600, height: 60 }
  layout.zone(el as never, 'dock')
  assert.equal(layout.grabZone('dock', { clientX: 120, clientY: 570, pointerId: 7 }), true)
  assert.deepEqual(p.grabs[0], {
    at: { x: 120, y: 570 }, rect: { x: 110, y: 560, width: 600, height: 60 }, layer: 'page', pointer: '7', pointerId: 7,
  })
  assert.equal(layout.grabZone('dock', { clientX: 120, clientY: 570 }), true)
  assert.equal('pointerId' in p.grabs[1], false)
  p.refuse = true
  assert.equal(layout.grabZone('dock', { clientX: 120, clientY: 570 }), false)
  p.refuse = false
  assert.equal(layout.grabZone('dock', { clientX: Number.NaN, clientY: 1 }), false)
  assert.equal(layout.grabZone('rail', { clientX: 1, clientY: 1 }), false)
  p.set(true)
  assert.equal(layout.grabZone('dock', { clientX: 120, clientY: 570 }), false, 'already out')
  assert.equal(layout.homeZone('dock'), true)
  assert.equal(p.homed, 1)
  assert.equal(layout.homeZone('rail'), false)
  layout.destroy()
})

test('the layer is the value of the key', () => {
  const host = new FakeEl()
  host.clientWidth = 800
  host.rect = { left: 0, top: 0, width: 800, height: 600 }
  const p = new Place()
  const layout = createLayout(host as never, spec({ place: 'view' }), { frame: () => () => {}, window: new FakeEl() as never, place: () => p })
  const el = new FakeEl()
  el.rect = { left: 0, top: 540, width: 800, height: 60 }
  layout.zone(el as never, 'dock')
  layout.grabZone('dock', { clientX: 1, clientY: 541 })
  assert.equal(p.grabs[0].layer, 'view')
  layout.destroy()
})

test('destroy unsubscribes from the places; a place that throws is not out', () => {
  const { layout, places } = rig()
  const p = places.get('dock')!
  assert.equal(p.subs.size, 1)
  layout.destroy()
  assert.equal(p.subs.size, 0)
  assert.equal(layout.grabZone('dock', { clientX: 1, clientY: 1 }), false)
  const host = new FakeEl()
  host.clientWidth = 800
  const bad = createLayout(host as never, spec(), { frame: () => () => {}, window: new FakeEl() as never, place: () => { throw new Error('no') } })
  assert.equal(bad.placeOf('dock'), null)
  bad.destroy()
})

test('useLayoutPlace follows the place, and is inert for a core', () => {
  const { layout, places } = rig()
  const app = createApp({})
  app.provide(layoutKey, layout)
  const scope = effectScope()
  const r = scope.run(() => app.runWithContext(() => useLayoutPlace('dock')))!
  const p = places.get('dock')!
  assert.equal(r.el.value, null)
  assert.equal(r.can.value, true)
  p.canNow = false
  p.set(true)
  assert.equal(r.out.value, true)
  assert.ok(r.el.value)
  assert.equal(r.can.value, false)
  assert.equal(r.home(), true)
  scope.stop()
  assert.equal(p.subs.size, 1, 'only the layout still listens')
  layout.destroy()

  const core = createLayoutCore(spec())
  const app2 = createApp({})
  app2.provide(layoutKey, core)
  const s2 = effectScope()
  const inert = s2.run(() => app2.runWithContext(() => useLayoutPlace(shallowRef('dock'))))!
  assert.equal(inert.el.value, null)
  assert.equal(inert.out.value, false)
  assert.equal(inert.can.value, false)
  assert.equal(inert.grab({ clientX: 1, clientY: 1 }), false)
  assert.equal(inert.home(), false)
  s2.stop()
})
