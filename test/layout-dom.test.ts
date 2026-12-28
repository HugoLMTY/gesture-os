import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createLayout, type LayoutEvent } from '../src/layout/index.ts'
import type { PressConfig } from '../src/types.ts'

type Fn = (ev: any) => void
type Rect = { left: number; top: number; width: number; height: number }

class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  rect: Rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  addEventListener(type: string, fn: Fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height } }
  setPointerCapture() {}
  dispatch(type: string, props: Record<string, unknown> = {}) {
    const ev = {
      type, target: this, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 5, clientY: 5,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
      stopPropagation() {}, preventDefault() {}, ...props,
    }
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(ev)
  }
}

class FakeObserver {
  static all: FakeObserver[] = []
  observed = new Set<unknown>()
  disconnected = false
  cb: () => void
  constructor(cb: () => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.observed.add(el) }
  unobserve(el: unknown) { this.observed.delete(el) }
  disconnect() { this.disconnected = true; this.observed.clear() }
}

const original = (globalThis as any).ResizeObserver
beforeEach(() => { FakeObserver.all = []; (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

const press: PressConfig = { tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 60, doubleMs: 30, doublePx: 40, multiTapMs: 450, multiTapPx: 14 }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const spec = () => ({
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['a', 'b'] },
    strip: { kind: 'strip', items: [] },
  },
  items: {
    a: { type: 'action', icon: 'x', label: 'A' },
    b: { type: 'tool', icon: 'x', label: 'B', strip: 'strip' },
  },
})

function rig(opts: Record<string, unknown> = {}) {
  const host = new FakeEl()
  host.clientWidth = 800
  host.rect = { left: 10, top: 20, width: 800, height: 600 }
  let frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { frames = frames.filter((f) => f !== cb) } }
  const flush = () => { const f = frames; frames = []; for (const cb of f) cb() }
  const window = new FakeEl()
  const layout = createLayout(host as never, spec(), { press, frame, window: window as never, attach: { window: window as never }, ...opts })
  return { host, layout, flush, window, frames: () => frames.length }
}

test('narrow is measured from the host width, and again on resize', () => {
  const { layout, host, flush, window } = rig()
  assert.equal(layout.narrow, false)
  host.clientWidth = 500
  window.dispatch('resize')
  flush()
  assert.equal(layout.narrow, true)
  assert.equal(layout.view().narrow, true)
  host.clientWidth = 900
  ;[...FakeObserver.all][0].cb()
  flush()
  assert.equal(layout.narrow, false)
  layout.destroy()
})

test('a fixed narrow option is never measured', () => {
  const { layout, host, flush } = rig({ narrow: true })
  assert.equal(layout.narrow, true)
  host.clientWidth = 2000
  layout.measure()
  flush()
  assert.equal(layout.narrow, true)
  layout.destroy()
})

test('zone elements are measured relative to the host and feed keepOut; cleanup removes them', () => {
  const { layout, flush } = rig()
  const el = new FakeEl()
  el.rect = { left: 10, top: 560, width: 800, height: 60 }
  const off = layout.zone(el as never, 'bottom')
  assert.equal(FakeObserver.all[0].observed.has(el), true)
  flush()
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [{ x: 0, y: 540, width: 800, height: 60 }])
  el.rect = { left: 10, top: 500, width: 800, height: 120 }
  FakeObserver.all[0].cb()
  flush()
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [{ x: 0, y: 480, width: 800, height: 120 }])
  off()
  assert.equal(FakeObserver.all[0].observed.has(el), false)
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [])
  assert.equal(layout.zone(el as never, 'nowhere')(), undefined, 'an unknown zone registers nothing')
  layout.destroy()
})

test('an item element: a tap emits item:tap with the zone and the pointer source', async () => {
  const { layout } = rig()
  const seen: LayoutEvent[] = []
  layout.on('a:*', (e) => { seen.push(e) })
  const el = new FakeEl()
  const off = layout.item(el as never, 'a', 'bottom')
  el.dispatch('pointerdown', { clientX: 3, clientY: 4 })
  el.dispatch('pointerup', { clientX: 3, clientY: 4 })
  await sleep(80)
  assert.deepEqual(seen.map((e) => [e.gesture, e.source, e.zone, e.at]), [['tap', 'mouse', 'bottom', { x: 3, y: 4 }]])
  seen.length = 0
  el.dispatch('pointerdown', { pointerType: 'touch', pointerId: 2 })
  el.dispatch('pointerup', { pointerType: 'touch', pointerId: 2 })
  await sleep(80)
  assert.equal(seen[0].source, 'touch')
  off()
  assert.equal(el.count(), 0)
  layout.destroy()
})

test('hold emits item:hold; a double tap nobody takes is a tap, one somebody takes is not', async () => {
  const { layout } = rig()
  const seen: string[] = []
  layout.on('a:*', (e) => { seen.push(e.gesture); return false })   // watches, takes nothing
  const el = new FakeEl()
  layout.item(el as never, 'a')
  el.dispatch('pointerdown')
  await sleep(120)
  el.dispatch('pointerup')
  assert.ok(seen.includes('hold'))
  seen.length = 0
  for (let i = 0; i < 2; i++) { el.dispatch('pointerdown', { pointerId: 3 + i }); el.dispatch('pointerup', { pointerId: 3 + i }) }
  await sleep(80)
  assert.deepEqual(seen, ['tap', 'doubleTap', 'tap'])
  let taken = 0
  layout.on('a:doubleTap', () => { taken++ })   // more specific than the watcher: it takes it
  seen.length = 0
  for (let i = 0; i < 2; i++) { el.dispatch('pointerdown', { pointerId: 7 + i }); el.dispatch('pointerup', { pointerId: 7 + i }) }
  await sleep(80)
  assert.deepEqual(seen, ['tap'])
  assert.equal(taken, 1)
  layout.destroy()
})

test('a tool tapped through the element runs the built-in: its strip shows', async () => {
  const { layout } = rig()
  const el = new FakeEl()
  layout.item(el as never, 'b', 'bottom')
  el.dispatch('pointerdown'); el.dispatch('pointerup')
  await sleep(80)
  assert.equal(layout.view().zones.find((z) => z.id === 'strip')!.visible, true)
  layout.destroy()
})

test('destroy removes every listener and observer; later registrations do nothing', () => {
  const { layout, window } = rig()
  const z = new FakeEl(); const i = new FakeEl()
  layout.zone(z as never, 'bottom')
  layout.item(i as never, 'a')
  assert.ok(i.count() > 0)
  layout.destroy()
  assert.equal(i.count(), 0)
  assert.equal(window.count(), 0)
  assert.equal(FakeObserver.all[0].disconnected, true)
  layout.zone(z as never, 'bottom')()
  layout.item(i as never, 'a')()
  assert.equal(i.count(), 0)
  layout.destroy()
  assert.equal(layout.emit('a', 'tap'), false)
})

test('nothing touches the globals at import: createLayout works with no ResizeObserver', () => {
  ;(globalThis as any).ResizeObserver = undefined
  const { layout } = rig()
  const el = new FakeEl()
  el.rect = { left: 10, top: 20, width: 5, height: 5 }
  layout.zone(el as never, 'bottom')
  layout.measure()
  assert.equal(layout.keepOut({ width: 800, height: 600 }).length, 1)
  layout.destroy()
})

test('a tap on a menu item\'s element opens its menu with the element as anchor; item(id) reads a view', async () => {
  const host = new FakeEl()
  host.clientWidth = 800
  const layout = createLayout(host as never, {
    version: 1,
    zones: { bar: { kind: 'menubar', items: ['file'] } },
    items: { file: { type: 'menu', label: 'File', items: ['save'] }, save: { type: 'action', label: 'Save' } },
  }, { press, window: new FakeEl() as never, attach: { window: new FakeEl() as never } })
  const el = new FakeEl()
  el.rect = { left: 3, top: 4, width: 50, height: 24 }
  const off = layout.item(el as never, 'file', 'bar')
  el.dispatch('pointerdown')
  el.dispatch('pointerup')
  await sleep(press.doubleMs + 20)
  assert.equal(layout.menu.view()?.item, 'file')
  assert.deepEqual(layout.menu.view()?.anchor, { x: 3, y: 4, width: 50, height: 24 })
  assert.equal(layout.item('save')?.label, 'Save')
  assert.equal(layout.item('file')?.active, true)
  off()
  layout.destroy()
})
