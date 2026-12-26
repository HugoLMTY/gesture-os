import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createPanels, contentMinWidth, DEFAULT_PANELS, type Panel, type PanelsOptions } from '../src/panels/index.ts'
import type { PressConfig } from '../src/types.ts'

// ---- a fake DOM: just enough surface for the controller ----

type Fn = (ev: any) => void

class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  children: FakeEl[] = []
  parentElement: FakeEl | null = null
  captured: number[] = []
  clientWidth = 0
  clientHeight = 0
  offsetWidth = 0
  offsetHeight = 0
  tag: string
  constructor(tag = 'div', props: Partial<Record<'clientWidth' | 'clientHeight' | 'offsetWidth' | 'offsetHeight', number>> = {}) {
    this.tag = tag
    Object.assign(this, props)
  }
  append(c: FakeEl) { c.parentElement = this; this.children.push(c); return c }
  addEventListener(type: string, fn: Fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) {
    for (let x = n as FakeEl | null; x; x = x.parentElement) if (x === this) return true
    return false
  }
  closest(sel: string) {
    const parts = sel.split(',').map((s) => s.trim())
    for (let x: FakeEl | null = this; x; x = x.parentElement) {
      if (parts.some((p) => (p.startsWith('[') ? x!.hasAttribute(p.slice(1, -1)) : x!.tag === p))) return x
    }
    return null
  }
  querySelector() { return null }
  querySelectorAll() { return [] as FakeEl[] }
  setPointerCapture(id: number) { this.captured.push(id) }
  getBoundingClientRect() { return { width: this.offsetWidth } }
  /** Dispatches with bubbling to the ancestors, like the DOM. */
  dispatch(type: string, props: Record<string, unknown> = {}) {
    let stopped = false
    const ev: any = {
      type, target: this, prevented: false,
      pointerId: 1, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
      stopPropagation() { stopped = true },
      preventDefault() { ev.prevented = true },
      ...props,
    }
    for (let x: FakeEl | null = this; x && !stopped; x = x.parentElement) {
      ev.currentTarget = x
      for (const fn of [...(x.listeners.get(type) ?? [])]) fn(ev)
    }
    return ev
  }
}

class FakeObserver {
  static all: FakeObserver[] = []
  observed = new Set<unknown>()
  disconnected = false
  cb: () => void
  constructor(cb: () => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.observed.add(el) }
  disconnect() { this.disconnected = true; this.observed.clear() }
  static get live() { return FakeObserver.all.filter((o) => !o.disconnected) }
}

const cfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const original = (globalThis as any).ResizeObserver
beforeEach(() => { FakeObserver.all = []; (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

function rig(opts: Partial<PanelsOptions> = {}, def: Record<string, unknown> = {}) {
  let now = 0
  const g = createGestures({ config: cfg, now: () => now, setTimer: () => 0, clearTimer: () => undefined, ticker: () => () => undefined })
  const win = new FakeEl()
  const frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } }
  const runFrame = () => { const f = frames.shift(); f?.() }
  const host = new FakeEl('div', { clientWidth: 800, clientHeight: 600 })
  const make = () => {
    const root = host.append(new FakeEl('div', { offsetWidth: 200, offsetHeight: 100 }))
    const bar = root.append(new FakeEl('div'))
    const button = bar.append(new FakeEl('button'))
    const handle = root.append(new FakeEl('button'))
    return { root, bar, button, handle, resize: handle }
  }
  const panels = createPanels({ gestures: g, window: win as any, frame, autosave: false, ...opts })
  const a = make()
  const panel = panels.define({ id: 'a', resize: 'xy', width: 200, ...def })
  const unmount = panel.mount(a as any)
  const advance = (ms: number) => { now += ms }
  const down = (el: FakeEl, x: number, y: number, props: Record<string, unknown> = {}) =>
    el.dispatch('pointerdown', { clientX: x, clientY: y, ...props })
  const move = (el: FakeEl, x: number, y: number) => el.dispatch('pointermove', { clientX: x, clientY: y })
  const up = (el: FakeEl, x: number, y: number) => el.dispatch('pointerup', { clientX: x, clientY: y })
  /** A full drag of `el` by (dx, dy) from (100, 100), in two moves. */
  const drag = (el: FakeEl, dx: number, dy: number, end = true) => {
    down(el, 100, 100)
    move(el, 100 + Math.round(dx / 2), 100 + Math.round(dy / 2))
    move(el, 100 + dx, 100 + dy)
    if (end) up(el, 100 + dx, 100 + dy)
  }
  const tap = (el: FakeEl) => { down(el, 100, 100); advance(30); up(el, 100, 100); advance(30) }
  return { panels, panel, unmount, host, win, g, frames, runFrame, advance, down, move, up, drag, tap, make, ...a }
}

// ---- mounting, geometry, attributes ----

test('mount: measures, becomes ready, animates two frames later, writes style and data-gos-* attributes', () => {
  const r = rig()
  assert.equal(r.panel.state.ready, true)
  assert.equal(r.root.getAttribute('data-gos-ready'), '')
  assert.equal(r.root.hasAttribute('data-gos-animate'), false)
  assert.equal(r.root.getAttribute('data-gos-visible'), '')
  assert.equal(r.root.style.transform, 'translate3d(8px, 8px, 0)')
  assert.equal(r.root.style.width, '200px')
  assert.equal(r.root.style.opacity, '1')
  assert.equal(r.root.style.zIndex, String(r.panel.state.order))
  r.runFrame()
  assert.equal(r.root.hasAttribute('data-gos-animate'), false)
  r.runFrame()
  assert.equal(r.root.getAttribute('data-gos-animate'), '')
  assert.deepEqual(r.panel.rect, { x: 8, y: 8, width: 200, height: 100 })
})

test('attributes follow the state: collapsed, pinned, visible, opacity, saved size', () => {
  const r = rig()
  r.panel.collapse(true); r.panel.pin(true); r.panel.hide(); r.panel.setOpacity(0.5)
  assert.equal(r.root.hasAttribute('data-gos-collapsed'), true)
  assert.equal(r.root.hasAttribute('data-gos-pinned'), true)
  assert.equal(r.root.hasAttribute('data-gos-visible'), false)
  assert.equal(r.root.style.opacity, '0.5')
  r.panel.show(); r.panel.collapse(false); r.panel.pin(false)
  assert.equal(r.root.hasAttribute('data-gos-collapsed'), false)
  r.panel.resizeTo(300, 150)
  assert.equal(r.root.style.width, '300px')
  assert.equal(r.root.style.minWidth, 'min-content')
  assert.equal(r.root.style.height, '150px')
  r.panel.collapse(true)
  assert.equal(r.root.style.height, '')
})

test('fit sizing: max-content with min width and a capped max width', () => {
  const r = rig({}, { fit: { max: 500 }, width: 240 })
  assert.equal(r.root.style.width, 'max-content')
  assert.equal(r.root.style.minWidth, '240px')
  assert.equal(r.root.style.maxWidth, 'min(500px, calc(100% - 16px))')
})

test('bar and handle get tabindex, aria-keyshortcuts (dropped while pinned) and touch-action/user-select none', () => {
  const r = rig()
  assert.equal(r.bar.getAttribute('tabindex'), '0')
  assert.match(r.bar.getAttribute('aria-keyshortcuts')!, /ArrowLeft/)
  assert.equal(r.bar.style.touchAction, 'none')
  assert.equal(r.bar.style.userSelect, 'none')
  assert.equal(r.handle.style.touchAction, 'none')
  r.panel.pin(true)
  assert.equal(r.bar.hasAttribute('aria-keyshortcuts'), false)
  r.panel.pin(false)
  assert.match(r.bar.getAttribute('aria-keyshortcuts')!, /ArrowUp/)
})

test('an existing tabindex or aria-keyshortcuts on the bar is left alone', () => {
  const host = new FakeEl('div', { clientWidth: 800, clientHeight: 600 })
  const root = host.append(new FakeEl('div', { offsetWidth: 200, offsetHeight: 100 }))
  const bar = root.append(new FakeEl('div'))
  bar.setAttribute('tabindex', '-1'); bar.setAttribute('aria-keyshortcuts', 'Enter')
  const panels = createPanels({ autosave: false, window: new FakeEl() as any })
  const un = panels.define({ id: 'z' }).mount({ root, bar } as any)
  panels.get('z')!.pin(true)
  assert.equal(bar.getAttribute('tabindex'), '-1')
  assert.equal(bar.getAttribute('aria-keyshortcuts'), 'Enter')
  un(); panels.destroy()
  assert.equal(bar.getAttribute('tabindex'), '-1')
})

test('setHost bounds the panels instead of the parent of the root', () => {
  const r = rig()
  const small = new FakeEl('div', { clientWidth: 300, clientHeight: 200 })
  r.panel.moveTo(500, 400)
  assert.equal(r.panel.rect.x, 500)
  r.panels.setHost(small as any)
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], [92, 92]) // 300 - 200 - 8, 200 - 100 - 8
  assert.ok(FakeObserver.live[0]!.observed.has(small))
})

test('ResizeObserver callback re-measures root and host', () => {
  const r = rig()
  r.root.offsetWidth = 260
  r.host.clientWidth = 900
  FakeObserver.live[0]!.cb()
  assert.equal(r.panel.rect.width, 260)
  assert.equal(r.panels.config.margin, 8)
  r.panel.moveTo(640, 8, { snap: false })
  assert.equal(r.panel.rect.x, 632) // 900 - 260 - 8
})

test('works without ResizeObserver (SSR-like environment)', () => {
  ;(globalThis as any).ResizeObserver = undefined
  const r = rig()
  assert.equal(r.panel.state.ready, true)
  assert.equal(FakeObserver.live.length, 0)
})

// ---- dragging ----

test('dragging the bar moves the panel (clamped), sets dragging, snaps to edges on release', () => {
  const r = rig()
  r.down(r.bar, 100, 100)
  r.move(r.bar, 130, 120)
  r.move(r.bar, 677, 100)
  assert.equal(r.panel.state.dragging, true)
  assert.equal(r.root.hasAttribute('data-gos-dragging'), true)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [585, 8])
  r.up(r.bar, 677, 100)
  assert.equal(r.panel.state.dragging, false)
  assert.equal(r.root.hasAttribute('data-gos-dragging'), false)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 8]) // snapped to the right edge (800 - 200 - 8)
  assert.equal(r.panel.state.auto, false)
  assert.deepEqual(r.bar.captured, [1])
})

test('a drag is clamped into the host while it moves', () => {
  const r = rig()
  r.drag(r.bar, 5000, 5000, false)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 492])
  r.up(r.bar, 5100, 5100)
})

test('a press that stays within the tolerance is not a drag', () => {
  const r = rig()
  r.down(r.bar, 100, 100); r.move(r.bar, 103, 102); r.up(r.bar, 103, 102)
  assert.equal(r.panel.state.auto, true)
  assert.equal(r.panel.state.dragging, false)
})

test('panels.dragPx replaces the press tolerance for a private Gestures', () => {
  const r = rig({ gestures: undefined, config: { ...DEFAULT_PANELS, dragPx: 40 }, press: cfg })
  // The private instance uses the real clock; no timer fires within this synchronous test.
  r.down(r.bar, 100, 100); r.move(r.bar, 120, 100); r.up(r.bar, 120, 100)
  assert.equal(r.panel.state.auto, true) // 20 px < dragPx 40: not a drag
  r.down(r.bar, 100, 100); r.move(r.bar, 160, 100); r.move(r.bar, 170, 100); r.up(r.bar, 170, 100)
  assert.equal(r.panel.state.auto, false)
  r.panels.destroy()
})

test('a pinned panel does not drag', () => {
  const r = rig()
  r.panel.pin(true)
  r.drag(r.bar, 100, 100)
  assert.equal(r.panel.state.auto, true)
  assert.equal(r.panel.state.dragging, false)
})

test('a press on a button, link or [data-gos-no-drag] inside the bar does not drag', () => {
  const r = rig()
  const marked = r.bar.append(new FakeEl('span'))
  marked.setAttribute('data-gos-no-drag', '')
  const inner = marked.append(new FakeEl('i'))
  for (const el of [r.button, marked, inner]) {
    r.drag(el, 100, 100)
    assert.equal(r.panel.state.auto, true, el.tag)
  }
  assert.deepEqual(r.bar.captured, [])
})

test('Escape while dragging restores the origin (an auto panel becomes auto again)', () => {
  const r = rig()
  r.drag(r.bar, 100, 100, false)
  assert.equal(r.panel.state.auto, false)
  r.win.dispatch('keydown', { key: 'Escape' })
  assert.equal(r.panel.state.auto, true)
  assert.equal(r.panel.state.dragging, false)
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], [8, 8])
  r.up(r.bar, 200, 200)
  r.panel.moveTo(120, 140)
  r.drag(r.bar, 100, 100, false)
  r.win.dispatch('blur')
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [120, 140])
  assert.equal(r.panel.state.dragging, false)
})

test('a drag on the bar of one panel never moves another', () => {
  const r = rig()
  const b = r.make()
  const other = r.panels.define({ id: 'b', defaultPosition: { anchor: 'top-left', x: 400, y: 8 } })
  other.mount(b as any)
  r.drag(b.bar, 60, 60)
  assert.equal(other.state.auto, false)
  assert.equal(r.panel.state.auto, true)
})

// ---- collapse and keyboard ----

test('double tap on the bar toggles collapse; a single tap does not', () => {
  const r = rig()
  r.tap(r.bar)
  assert.equal(r.panel.state.collapsed, false)
  r.tap(r.bar)
  assert.equal(r.panel.state.collapsed, true)
  r.advance(1000)
  r.tap(r.bar); r.tap(r.bar)
  assert.equal(r.panel.state.collapsed, false)
})

test('double tap on a button of the bar does nothing', () => {
  const r = rig()
  r.tap(r.button); r.tap(r.button)
  assert.equal(r.panel.state.collapsed, false)
})

test('keyboard on the bar: arrows move by keyStep, Shift by 4x, Enter collapses, only for the bar itself', () => {
  const r = rig()
  const e1 = r.bar.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(e1.prevented, true)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [18, 8])
  r.bar.dispatch('keydown', { key: 'ArrowDown', shiftKey: true })
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [18, 48])
  r.bar.dispatch('keydown', { key: 'ArrowLeft', shiftKey: true })
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [8, 48]) // clamped at the margin
  r.bar.dispatch('keydown', { key: 'Enter' })
  assert.equal(r.panel.state.collapsed, true)
  const e2 = r.button.dispatch('keydown', { key: 'Enter' })
  assert.equal(e2.prevented, false)
  assert.equal(r.panel.state.collapsed, true)
  r.panel.pin(true)
  r.bar.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.panel.state.x, 8)
})

test('keyStep and keyFastFactor come from the config', () => {
  const r = rig({ config: { ...DEFAULT_PANELS, keyStep: 3, keyFastFactor: 2 } })
  r.bar.dispatch('keydown', { key: 'ArrowRight', shiftKey: true })
  assert.equal(r.panel.state.x, 14)
})

// ---- resize ----

test("resize 'x': dragging the handle changes the width only", () => {
  const r = rig({}, { resize: 'x' })
  r.drag(r.handle, 50, 40)
  assert.equal(r.panel.state.width, 250)
  assert.equal(r.panel.state.height, null)
  assert.equal(r.panel.state.resizing, false)
  assert.equal(r.panel.state.auto, false) // frozen where it was displayed
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [8, 8])
})

test("resize 'xy': height follows only after resizeHeightPx of vertical travel", () => {
  const r = rig()
  r.down(r.handle, 100, 100)
  r.move(r.handle, 150, 103)
  assert.equal(r.panel.state.resizing, true)
  assert.equal(r.root.hasAttribute('data-gos-resizing'), true)
  assert.equal(r.panel.state.width, 250)
  assert.equal(r.panel.state.height, null)
  r.move(r.handle, 150, 110)
  assert.equal(r.panel.state.height, 110)
  r.move(r.handle, 160, 100) // back to level: the height stays in control
  assert.equal(r.panel.state.height, 100)
  assert.equal(r.panel.state.width, 260)
  r.up(r.handle, 160, 100)
  assert.equal(r.root.hasAttribute('data-gos-resizing'), false)
})

test('resize respects minWidth (number) and the host edge', () => {
  const r = rig({}, { minWidth: 150 })
  r.drag(r.handle, -150, 0)
  assert.equal(r.panel.state.width, 150)
  r.drag(r.handle, 2000, 0)
  assert.equal(r.panel.state.width, 784) // 800 - 8 - 8
})

test("minWidth 'content' is measured when the resize starts", () => {
  const r = rig({}, { minWidth: 'content' })
  r.root.offsetWidth = 200
  // The fake layout: 'min-content' = 80, 'max-content' = 320, content overflows below 180.
  Object.defineProperty(r.root, 'getBoundingClientRect', {
    value: () => {
      const w = r.root.style.width
      return { width: w === 'min-content' ? 80 : w === 'max-content' ? 320 : parseInt(w) }
    },
  })
  const content = r.root.append(new FakeEl('div'))
  Object.defineProperty(content, 'scrollWidth', { get: () => 180 })
  Object.defineProperty(content, 'clientWidth', { get: () => parseInt(r.root.style.width) })
  r.unmount()
  r.panel.mount({ root: r.root, bar: r.bar, resize: r.handle, content } as any)
  r.drag(r.handle, -150, 0)
  assert.equal(r.panel.state.width, 179) // 1 px of tolerance, like Connect
  assert.equal(r.root.style.minWidth, 'min-content') // the root's own styles were restored after the measure
})

test('minWidth as a function of the root is called when the resize starts', () => {
  const r = rig({}, { minWidth: (root: unknown) => (root === undefined ? 0 : 170) })
  r.drag(r.handle, -150, 0)
  assert.equal(r.panel.state.width, 170)
})

test('Escape during a resize puts the size and the auto position back', () => {
  const r = rig()
  r.drag(r.handle, 60, 30, false)
  assert.equal(r.panel.state.width, 260)
  r.win.dispatch('keydown', { key: 'Escape' })
  assert.equal(r.panel.state.width, null)
  assert.equal(r.panel.state.height, null)
  assert.equal(r.panel.state.auto, true)
  assert.equal(r.panel.state.resizing, false)
})

test('a pinned panel does not resize, collapsed or not', () => {
  const r = rig()
  r.panel.pin(true)
  r.drag(r.handle, 50, 0)
  assert.equal(r.panel.state.width, null)
  r.panel.collapse(true)
  r.drag(r.handle, 50, 0)
  r.handle.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.panel.state.width, null)
})

test('a collapsed panel resizes in width only and keeps its stored height', () => {
  const r = rig()
  r.panel.resizeTo(300, 200)
  r.panel.collapse(true)
  assert.equal(r.root.style.height, '')
  r.drag(r.handle, -30, 60) // the vertical travel is ignored
  assert.equal(r.panel.state.width, 170)
  assert.equal(r.panel.state.height, 200)
  assert.equal(r.root.style.width, '170px')
  assert.equal(r.root.style.height, '')
  r.panel.resizeTo(250) // no height asked: kept
  assert.equal(r.panel.state.height, 200)
  r.panel.collapse(false)
  assert.equal(r.panel.state.width, 250)
  assert.equal(r.panel.state.height, 200)
  assert.equal(r.root.style.height, '200px')
})

test('a collapsed panel never goes under the minimum width', () => {
  const r = rig({}, { minWidth: 120 })
  r.panel.collapse(true)
  r.drag(r.handle, -500, 0)
  assert.equal(r.panel.state.width, 120)
})

test('keyboard on the handle of a collapsed panel: left/right only, the height stays', () => {
  const r = rig()
  r.panel.resizeTo(300, 200)
  r.panel.collapse(true)
  r.handle.dispatch('keydown', { key: 'ArrowLeft', shiftKey: true })
  assert.equal(r.panel.state.width, 260)
  r.handle.dispatch('keydown', { key: 'ArrowDown' })
  r.handle.dispatch('keydown', { key: 'ArrowUp', shiftKey: true })
  assert.equal(r.panel.state.height, 200)
  assert.equal(r.panel.state.width, 260)
  r.panel.collapse(false)
  assert.equal(r.panel.state.height, 200)
})

test("resize 'none' never resizes", () => {
  const r = rig({}, { resize: 'none' })
  r.drag(r.handle, 50, 0)
  assert.equal(r.panel.state.width, null)
})

test('double tap on the handle resets the size', () => {
  const r = rig()
  r.panel.resizeTo(300, 200)
  r.tap(r.handle); r.tap(r.handle)
  assert.equal(r.panel.state.width, null)
  assert.equal(r.panel.state.height, null)
  assert.equal(r.panel.state.collapsed, false)
})

test('keyboard on the handle: left/right resize the width, up/down the height for xy only', () => {
  const r = rig()
  r.handle.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.panel.state.width, 210)
  assert.equal(r.panel.state.height, null)
  r.handle.dispatch('keydown', { key: 'ArrowDown', shiftKey: true })
  assert.equal(r.panel.state.height, 140)
  r.handle.dispatch('keydown', { key: 'ArrowLeft' })
  assert.equal(r.panel.state.width, 200)
  const x = rig({}, { resize: 'x' })
  x.handle.dispatch('keydown', { key: 'ArrowDown' })
  assert.equal(x.panel.state.height, null)
  assert.equal(x.panel.state.width, null)
})

// ---- stacking and isolation ----

test('a pointerdown on the root brings the panel to the front', () => {
  const r = rig()
  const b = r.make()
  const other = r.panels.define({ id: 'b' })
  other.mount(b as any)
  assert.ok(other.state.order > r.panel.state.order)
  r.root.dispatch('pointerdown', { clientX: 5, clientY: 5 })
  assert.ok(r.panel.state.order > other.state.order)
  assert.equal(r.root.style.zIndex, String(r.panel.state.order))
})

test('isolate (default) stops pointerdown at the root; isolate: false lets it reach the host', () => {
  for (const [isolate, reached] of [[undefined, 0], [true, 0], [false, 1]] as const) {
    const r = rig(isolate === undefined ? {} : { isolate })
    let seen = 0
    r.host.addEventListener('pointerdown', () => { seen++ })
    r.bar.dispatch('pointerdown', { clientX: 1, clientY: 1 })
    r.bar.dispatch('pointerup', { clientX: 1, clientY: 1 })
    assert.equal(seen, reached, String(isolate))
  }
})

// ---- unmount ----

test('unmount removes every listener, observer, attribute and style it added', () => {
  const r = rig()
  assert.ok(r.root.count() > 0 && r.bar.count() > 0 && r.handle.count() > 0 && r.win.count() > 0)
  r.drag(r.bar, 60, 60, false) // unmount in the middle of a drag
  r.unmount()
  for (const el of [r.root, r.bar, r.handle, r.win]) assert.equal(el.count(), 0)
  assert.equal(FakeObserver.live.length, 0)
  assert.equal(r.frames.length, 0)
  assert.equal(r.panel.state.ready, false)
  assert.equal(r.panel.state.dragging, false)
  assert.equal([...r.root.attrs.keys()].filter((k) => k.startsWith('data-gos-')).length, 0)
  assert.equal(r.root.style.transform, '')
  assert.equal(r.bar.attrs.has('tabindex'), false)
  assert.ok(!r.bar.style.touchAction)
  r.up(r.bar, 200, 200) // a late event of the old press is harmless
  r.unmount() // idempotent
})

test('mounting an already mounted panel replaces the first mount', () => {
  const r = rig()
  const b = r.make()
  r.panel.mount(b as any)
  assert.equal(r.root.count(), 0)
  assert.equal(FakeObserver.live.length, 1)
  assert.ok(b.root.count() > 0)
})

test('unmount frees the place of a panel: the others slide in', () => {
  const r = rig()
  const b = r.make()
  const other = r.panels.define({ id: 'b' })
  other.mount(b as any)
  assert.notDeepEqual([other.rect.x, other.rect.y], [8, 8]) // pushed aside by panel a
  r.unmount()
  assert.deepEqual([other.rect.x, other.rect.y], [8, 8])
})

test('update() swaps the handle without remounting the root', () => {
  const r = rig()
  const observers = FakeObserver.all.length
  const handle2 = r.root.append(new FakeEl('button'))
  r.unmount.update({ resize: handle2 as any })
  assert.equal(r.handle.count(), 0)
  assert.ok(handle2.count() > 0)
  assert.equal(FakeObserver.all.length, observers)
  assert.equal(r.panel.state.ready, true)
  r.drag(handle2, 40, 0)
  assert.equal(r.panel.state.width, 240)
  r.unmount.update({ resize: undefined })
  assert.equal(handle2.count(), 0)
})

test('destroy unmounts everything and unregisters the handlers of a shared Gestures', () => {
  const r = rig()
  const before = r.g.describe().filter((h) => h.id?.startsWith('panel.')).length
  assert.ok(before >= 5)
  r.panels.destroy()
  assert.equal(r.root.count() + r.bar.count() + r.handle.count() + r.win.count(), 0)
  assert.equal(r.g.describe().filter((h) => h.id?.startsWith('panel.')).length, 0)
  r.panels.destroy()
})

test('handlers are described for help tables', () => {
  const r = rig()
  const ids = r.g.describe().map((h) => h.id)
  for (const id of ['panel.move', 'panel.resize', 'panel.collapse', 'panel.resetSize']) assert.ok(ids.includes(id), id)
})

test('dirty and save pass through; moving marks the draft dirty', async () => {
  const r = rig()
  assert.equal(r.panels.dirty, false)
  r.drag(r.bar, 100, 100)
  assert.equal(r.panels.dirty, true)
  assert.equal(r.panels.canRearrange, true)
  assert.equal(await r.panels.save(), 'saved')
  assert.equal(r.panels.dirty, false)
  r.panels.rearrange()
  assert.equal(r.panel.state.auto, true)
  const same: Panel | undefined = r.panels.get('a')
  assert.equal(same!.id, 'a')
  assert.equal(r.panels.list().length, 1)
})

// ---- contentMinWidth ----

test('contentMinWidth: bisects between min-content and max-content, restores the root styles', () => {
  const root = new FakeEl('div') as any
  root.style = { width: '300px', minWidth: '10px', maxWidth: '900px', height: '50px' }
  let calls = 0
  root.getBoundingClientRect = () => {
    const w = root.style.width
    return { width: w === 'min-content' ? 80 : w === 'max-content' ? 320 : parseInt(w) }
  }
  const content = { get scrollWidth() { return 237 }, get clientWidth() { calls++; return parseInt(root.style.width) } }
  assert.equal(contentMinWidth(root, { content: content as any }), 236) // scrollWidth 237 - 1 px of tolerance
  assert.ok(calls <= 12, `bisection should take about ten measures (took ${calls})`)
  assert.deepEqual(root.style, { width: '300px', minWidth: '10px', maxWidth: '900px', height: '50px' })
})

test('contentMinWidth: nothing overflows -> min-content width (and the floor applies)', () => {
  const root = new FakeEl('div') as any
  root.getBoundingClientRect = () => ({ width: root.style.width === 'min-content' ? 80 : 320 })
  assert.equal(contentMinWidth(root), 80)
  assert.equal(contentMinWidth(root, { floor: 120 }), 120)
})

test('contentMinWidth: clipped text found through `scan` counts as overflow', () => {
  const root = new FakeEl('div') as any
  root.getBoundingClientRect = () => {
    const w = root.style.width
    return { width: w === 'min-content' ? 50 : w === 'max-content' ? 200 : parseInt(w) }
  }
  const title = {
    get clientWidth() { return parseInt(root.style.width) },
    scrollWidth: 120,
    textContent: 'A long title',
  }
  ;(globalThis as any).getComputedStyle = () => ({ textOverflow: 'ellipsis', overflowX: 'hidden', whiteSpace: 'nowrap' })
  try {
    assert.equal(contentMinWidth(root, { scan: () => [title as any] }), 119)
  } finally {
    delete (globalThis as any).getComputedStyle
  }
})

// ---- width never exceeds the area; relayout; z-index ----

/** Fake layout: the root's min-content width is `minContent`, whatever width is set (unless min-width is 0 and a px width is set). */
function withIntrinsic(r: ReturnType<typeof rig>, minContent: number) {
  Object.defineProperty(r.root, 'getBoundingClientRect', {
    value: () => {
      const w = r.root.style.width
      if (w === 'min-content') return { width: minContent }
      const px = parseInt(w)
      return { width: r.root.style.minWidth === 'min-content' ? Math.max(px, minContent) : px }
    },
  })
}

test('a stored width never makes the panel wider than the area: the min-content floor is released when it would not fit', () => {
  const r = rig({}, { resize: 'x' })
  withIntrinsic(r, 543) // like Teardown's header: 543 px of min-content in a 390 px area
  r.host.clientWidth = 390
  r.panels.relayout() // the area is measured again
  r.drag(r.handle, 0, 80) // the first resize, straight down: width is stored
  assert.ok(r.panel.state.width !== null)
  r.panels.relayout() // (a browser's ResizeObserver does it)
  assert.ok(r.panel.state.width! <= 390 - 16)
  assert.equal(r.root.style.minWidth, '0')
  assert.equal(r.root.style.maxWidth, 'calc(100% - 16px)')
  // Roomy again: the floor comes back (the area grew past the content's minimum).
  r.host.clientWidth = 800
  r.panels.relayout()
  assert.equal(r.root.style.minWidth, 'min-content')
})

test('a measured content minimum larger than the area is capped by the area when resizing', () => {
  const r = rig({}, { minWidth: () => 900 })
  r.host.clientWidth = 390
  r.panels.relayout()
  r.drag(r.handle, 50, 0)
  assert.ok(r.panel.state.width! <= 390 - 16)
  r.panel.resizeTo(2000)
  assert.ok(r.panel.state.width! <= 390 - 16)
})

test('relayout() re-measures the host and places the automatic panels again, not the ones the user placed', () => {
  let zones: { x: number; y: number; width: number; height: number }[] = []
  const r = rig({ keepOut: () => zones })
  const b = r.make()
  const other = r.panels.define({ id: 'b', defaultPosition: { anchor: 'bottom-right', x: 8, y: 8 } })
  other.mount(b as any)
  const placed = r.panels.define({ id: 'c' })
  const c = r.make()
  placed.mount(c as any)
  placed.moveTo(300, 300)
  const autoBefore = { x: r.panel.rect.x, y: r.panel.rect.y }
  assert.deepEqual(autoBefore, { x: 8, y: 8 })
  zones = [{ x: 0, y: 0, width: 56, height: 600 }]
  r.panels.relayout()
  assert.deepEqual({ x: r.panel.rect.x, y: r.panel.rect.y }, { x: 56, y: 8 })
  assert.deepEqual({ x: placed.rect.x, y: placed.rect.y }, { x: 300, y: 300 })
  r.host.clientWidth = 500
  r.panels.relayout() // the host box is read again
  assert.equal(other.rect.x, 500 - 8 - 200)
})

test('z-index: orders stay compact (1..n) however often panels come to the front, and follow panels.zBase', () => {
  const r = rig({ config: { ...DEFAULT_PANELS, zBase: 1000 } })
  const p2 = r.panels.define({ id: 'b' })
  const p3 = r.panels.define({ id: 'c' })
  for (let i = 0; i < 50; i++) {
    for (const p of [r.panel, p2, p3]) p.bringToFront()
  }
  assert.deepEqual([r.panel, p2, p3].map((p) => p.state.order), [1, 2, 3])
  r.panel.bringToFront()
  assert.deepEqual([r.panel, p2, p3].map((p) => p.state.order), [3, 1, 2])
  assert.equal(r.root.style.zIndex, '1003')
})

test('a hidden panel keeps its last transform (its root may still be fading out)', () => {
  const r = rig()
  r.panel.moveTo(120, 90)
  assert.equal(r.root.style.transform, 'translate3d(120px, 90px, 0)')
  r.panel.hide()
  r.panels.relayout()
  assert.equal(r.root.style.transform, 'translate3d(120px, 90px, 0)')
  r.panel.show()
  r.panel.resetPosition()
  assert.equal(r.root.style.transform, 'translate3d(8px, 8px, 0)')
})

// ---- refusals ----

test('a bar drag against the host edge reports the contact once; the end snap reports nothing', () => {
  const r = rig()
  const seen: any[] = []
  r.panels.on('refused', (x) => seen.push(x))
  r.down(r.bar, 100, 100)
  r.move(r.bar, 60, 100)
  r.move(r.bar, 10, 100)   // 100 - 90 = x of 8 - 90: against the left edge
  r.move(r.bar, 5, 100)
  r.move(r.bar, 3, 100)
  r.up(r.bar, 3, 100)
  assert.deepEqual(seen.map((x) => [x.kind, x.edge, x.source, x.fresh]), [
    ['move', 'left', 'pointer', true],
    ['move', 'left', 'pointer', false],
    ['move', 'left', 'pointer', false],
    ['move', 'left', 'pointer', false],
  ])
  assert.equal(r.panel.rect.x, 8)
})

test('a handle drag against the host edge reports resize on the right edge', () => {
  const r = rig()
  const seen: any[] = []
  r.panels.on('refused', (x) => seen.push(x))
  r.drag(r.handle, 700, 0, false)
  assert.equal(r.panel.state.width, 800 - 8 - 8)
  assert.ok(seen.length > 0)
  assert.deepEqual([seen[0].kind, seen[0].edge, seen[0].reason, seen[0].fresh], ['resize', 'right', 'edge', true])
  r.up(r.handle, 800, 100)
})

test('a handle drag under the content minimum reports min (the drag still stops at it)', () => {
  const r = rig({}, { minWidth: 170 })
  const seen: any[] = []
  r.panels.on('refused', (x) => seen.push(x))
  r.drag(r.handle, -150, 0)
  assert.equal(r.panel.state.width, 170)
  assert.ok(seen.some((x) => x.edge === 'right' && x.reason === 'min'))
})

test('keyboard: a bar arrow at the edge and a handle arrow at the maximum are reported as key steps', () => {
  const r = rig()
  const seen: any[] = []
  r.panels.on('refused', (x) => seen.push(x))
  r.bar.dispatch('keydown', { key: 'ArrowLeft' })
  r.bar.dispatch('keydown', { key: 'ArrowUp' })
  r.panel.resizeTo(300, 600 - 8 - 8)
  r.handle.dispatch('keydown', { key: 'ArrowDown' })
  assert.deepEqual(seen.map((x) => [x.kind, x.edge, x.source, x.requested, x.granted]), [
    ['move', 'left', 'key', 10, 0],
    ['move', 'top', 'key', 10, 0],
    ['grow', 'bottom', 'key', 10, 0],
  ])
})

// ---- the min-content width is measured once, then kept until the content changes ----

class FakeMutations {
  static all: FakeMutations[] = []
  cb: () => void
  observed: { el: unknown; options: unknown }[] = []
  disconnected = false
  constructor(cb: () => void) { this.cb = cb; FakeMutations.all.push(this) }
  observe(el: unknown, options: unknown) { this.observed.push({ el, options }) }
  disconnect() { this.disconnected = true }
  static get live() { return FakeMutations.all.filter((o) => !o.disconnected) }
}
const noMutations = (globalThis as any).MutationObserver
beforeEach(() => { FakeMutations.all = [] })
afterEach(() => { (globalThis as any).MutationObserver = noMutations })

/** Counts the measures the controller makes on a root: `min` the min-content ones, `max` the contentMinWidth ones. */
function meter(root: FakeEl) {
  const m = { min: 0, max: 0 }
  root.style = new Proxy(root.style, {
    set(target, key, value) {
      if (key === 'width' && value === 'min-content') m.min++
      if (key === 'width' && value === 'max-content') m.max++
      ;(target as any)[key] = value
      return true
    },
  })
  return m
}

/** A panel with a stored width, mounted again with the meter on, and a layout whose min-content width is `layout.minContent`. */
function cached(watch = true, def: Record<string, unknown> = {}) {
  ;(globalThis as any).MutationObserver = watch ? FakeMutations : undefined
  const r = rig({}, def)
  r.panel.resizeTo(300)
  r.unmount()
  const layout = { minContent: 400 }
  Object.defineProperty(r.root, 'getBoundingClientRect', {
    value: () => {
      const w = r.root.style.width
      return { width: w === 'min-content' ? layout.minContent : w === 'max-content' ? layout.minContent + 200 : parseInt(w) }
    },
  })
  const m = meter(r.root)
  const unmount = r.panel.mount({ root: r.root, bar: r.bar, resize: r.handle } as any)
  const flush = () => { while (r.frames.length) r.runFrame() }
  flush()
  const roCallback = () => FakeObserver.live[0]!.cb()
  return { ...r, m, layout, unmount, flush, roCallback }
}

test('measure cache: one measure at mount, none for the resize callbacks after it, the geometry still follows', () => {
  const r = cached()
  assert.equal(r.m.min, 1)
  for (let i = 0; i < 10; i++) {
    r.root.offsetWidth = 300 + i
    r.host.clientWidth = 800 + i
    r.roCallback()
    assert.equal(r.panel.rect.width, 300 + i)
  }
  assert.equal(r.m.min, 1)
})

test('measure cache: the area shrinking under the kept width releases min-width, growing back restores it, with no measure', () => {
  const r = cached()
  assert.equal(r.root.style.minWidth, 'min-content') // 400 fits in 800 - 16
  r.host.clientWidth = 380 // 400 > 380 - 16
  r.roCallback()
  assert.equal(r.root.style.minWidth, '0')
  r.host.clientWidth = 800
  r.roCallback()
  assert.equal(r.root.style.minWidth, 'min-content')
  assert.equal(r.m.min, 1)
})

test('measure cache: a mutation alone measures nothing, however many, and schedules no frame', () => {
  const r = cached()
  const [mo] = FakeMutations.live
  const frames = r.frames.length
  for (let i = 0; i < 10; i++) {
    mo!.cb()
    r.root.append(new FakeEl('img')).dispatch('load')
    r.flush()
  }
  assert.equal(r.frames.length, frames)
  assert.equal(r.m.min, 1) // the mount's: ten mutations, ten frames, no measure
})

test('measure cache: a mutation then a resize callback make exactly one measure, with the new width, then none', () => {
  const r = cached()
  assert.equal(FakeMutations.live.length, 1)
  const [watched] = FakeMutations.live[0]!.observed
  assert.equal(watched!.el, r.root)
  assert.deepEqual(watched!.options, { childList: true, subtree: true, characterData: true })
  r.layout.minContent = 900
  const mo = FakeMutations.live[0]!
  mo.cb(); mo.cb(); mo.cb()
  r.root.append(new FakeEl('img')).dispatch('load')
  assert.equal(r.m.min, 1)
  r.roCallback()
  assert.equal(r.m.min, 2)
  assert.equal(r.root.style.minWidth, '0') // 900 does not fit: the new value is the one used
  r.roCallback(); r.roCallback()
  assert.equal(r.m.min, 2)
})

test('measure cache: a resize measures once while it lasts, whatever the callbacks, and once when it ends', () => {
  const r = cached()
  r.layout.minContent = 500
  r.drag(r.handle, 50, 0, false)
  assert.equal(r.panel.state.resizing, true)
  FakeMutations.live[0]!.cb() // the content changes during the gesture: the kept width stays until it ends
  r.flush()
  for (let i = 0; i < 5; i++) r.roCallback()
  assert.equal(r.m.min, 1)
  r.up(r.handle, 150, 100)
  assert.equal(r.panel.state.resizing, false)
  assert.equal(r.m.min, 2)
  r.roCallback()
  assert.equal(r.m.min, 2)
})

test('measure cache: an auto-width panel whose width is chosen by a resize is measured once during it, then at its end', () => {
  ;(globalThis as any).MutationObserver = FakeMutations
  const r = rig({}, {}) // no stored width: automatic
  assert.equal(r.panel.state.width, null)
  const layout = { minContent: 400 }
  Object.defineProperty(r.root, 'getBoundingClientRect', {
    value: () => ({ width: r.root.style.width === 'min-content' ? layout.minContent : 300 }),
  })
  const m = meter(r.root)
  r.drag(r.handle, 50, 0, false)
  assert.equal(r.panel.state.resizing, true)
  assert.notEqual(r.panel.state.width, null) // the width became chosen at the start of the gesture
  const ro = () => FakeObserver.live[0]!.cb()
  for (let i = 0; i < 6; i++) ro()
  assert.equal(m.min, 1)
  r.up(r.handle, 150, 100)
  ro(); ro()
  assert.equal(m.min, 2)
})

test('measure cache: a mutation every frame during a resize still measures once while it lasts', () => {
  const r = cached()
  r.drag(r.handle, 50, 0, false)
  assert.equal(r.panel.state.resizing, true)
  for (let i = 0; i < 8; i++) {
    FakeMutations.live[0]!.cb()
    r.root.offsetWidth = 310 + i
    r.roCallback()
  }
  assert.equal(r.m.min, 1)
  r.up(r.handle, 150, 100)
  assert.equal(r.m.min, 2)
})

test("measure cache: the 'content' minimum is dropped at the end of a gesture only if the content changed during it", () => {
  const r = cached(true, { minWidth: 'content' })
  r.drag(r.handle, -20, 0) // a whole gesture, nothing mutated
  assert.equal(r.m.max, 1)
  r.drag(r.handle, 20, 0)
  assert.equal(r.m.max, 1)
  r.drag(r.handle, 30, 0, false)
  FakeMutations.live[0]!.cb()
  r.up(r.handle, 150, 100)
  r.drag(r.handle, -20, 0)
  assert.equal(r.m.max, 2) // measured again, after the gesture that saw a mutation
  r.drag(r.handle, 20, 0)
  assert.equal(r.m.max, 2)
})

test('measure cache: a move of the bar measures once when it ends', () => {
  const r = cached()
  r.drag(r.bar, 40, 40, false)
  assert.equal(r.panel.state.dragging, true)
  r.roCallback()
  assert.equal(r.m.min, 1)
  r.up(r.bar, 140, 140)
  assert.equal(r.m.min, 2)
})

test('measure cache: relayout() measures every mounted panel again, once', () => {
  const r = cached()
  const other = r.make()
  const second = r.panels.define({ id: 'b', resize: 'xy', width: 200 })
  second.resizeTo(300)
  second.mount(other as any)
  Object.defineProperty(other.root, 'getBoundingClientRect', { value: () => ({ width: other.root.style.width === 'min-content' ? 100 : 300 }) })
  const m2 = meter(other.root)
  r.panels.relayout()
  assert.deepEqual([r.m.min, m2.min], [2, 1])
  r.roCallback()
  assert.deepEqual([r.m.min, m2.min], [2, 1])
})

test('measure cache: a changed bar or content (update) drops the width, measured at the next callback, not before', () => {
  const r = cached()
  r.layout.minContent = 900
  r.unmount.update({ bar: r.root.append(new FakeEl('div')) as any })
  r.unmount.update({ content: r.root.append(new FakeEl('div')) as any })
  r.flush()
  assert.equal(r.m.min, 1)
  r.roCallback()
  assert.equal(r.m.min, 2)
  assert.equal(r.root.style.minWidth, '0')
})

test('measure cache: a width measured while the panel is not shown (0) is not kept', () => {
  const r = cached()
  r.unmount()
  r.layout.minContent = 0
  const again = r.panel.mount({ root: r.root, bar: r.bar, resize: r.handle } as any)
  const before = r.m.min
  r.roCallback()
  assert.equal(r.m.min, before + 1) // measured again at the callback
  r.layout.minContent = 400
  r.roCallback()
  r.roCallback()
  assert.equal(r.m.min, before + 2) // then kept
  again()
})

test('measure cache: without a MutationObserver every callback measures, as it always did', () => {
  const r = cached(false)
  assert.equal(FakeMutations.all.length, 0)
  assert.equal(r.m.min, 1)
  r.roCallback(); r.roCallback(); r.roCallback()
  assert.equal(r.m.min, 4)
})

test('measure cache: unmounting disconnects the mutation observer and the load listener, and nothing is measured after', () => {
  const r = cached()
  const mo = FakeMutations.live[0]!
  assert.ok((r.root.listeners.get('load')?.size ?? 0) > 0)
  const ro = FakeObserver.live[0]!
  r.unmount()
  assert.equal(FakeMutations.live.length, 0)
  assert.equal(r.root.listeners.get('load')?.size ?? 0, 0)
  const before = r.m.min
  mo.cb()
  ro.cb()
  r.flush()
  assert.equal(r.m.min, before)
})

test("measure cache: minWidth 'content' is measured once until the content changes", () => {
  const r = cached(true, { minWidth: 'content' })
  r.drag(r.handle, -20, 0)
  assert.equal(r.m.max, 1)
  r.drag(r.handle, 20, 0)
  r.drag(r.handle, -20, 0)
  assert.equal(r.m.max, 1)
  FakeMutations.live[0]!.cb()
  r.drag(r.handle, -20, 0)
  r.drag(r.handle, 20, 0)
  assert.equal(r.m.max, 2)
  r.panels.relayout()
  r.drag(r.handle, -20, 0)
  assert.equal(r.m.max, 3)
})

test("measure cache: without a MutationObserver minWidth 'content' is measured at every resize", () => {
  const r = cached(false, { minWidth: 'content' })
  r.drag(r.handle, -20, 0)
  r.drag(r.handle, 20, 0)
  assert.equal(r.m.max, 2)
})

test('a default width wider than the host is capped to it, and let go when the host has room again', () => {
  const r = rig({}, { width: 320 })
  const small = new FakeEl('div', { clientWidth: 294, clientHeight: 500 })
  assert.equal(r.root.style.maxWidth ?? '', '')
  r.panels.setHost(small as any)
  assert.equal(r.root.style.width, '320px')
  assert.equal(r.root.style.maxWidth, 'calc(100% - 16px)')
  r.panels.setHost(r.host as any)
  assert.equal(r.root.style.maxWidth, '')
})
