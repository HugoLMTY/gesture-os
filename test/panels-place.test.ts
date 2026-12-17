import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createPanels, createPanelsCore, panelZone, type PanelPlace, type PanelsOptions } from '../src/panels/index.ts'
import type { PressConfig } from '../src/types.ts'

// ---- a fake DOM: enough surface for the controller, with a tree that can be re-parented ----

type Fn = (ev: any) => void

class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  children: FakeEl[] = []
  parentNode: FakeEl | null = null
  captured: number[] = []
  clientWidth = 0
  clientHeight = 0
  clientLeft = 0
  clientTop = 0
  offsetWidth = 0
  offsetHeight = 0
  tag: string
  constructor(tag = 'div', props: Partial<Record<'clientWidth' | 'clientHeight' | 'offsetWidth' | 'offsetHeight', number>> = {}) {
    this.tag = tag
    Object.assign(this, props)
  }
  get parentElement() { return this.parentNode }
  get nextSibling(): FakeEl | null { return this.parentNode ? (this.parentNode.children[this.parentNode.children.indexOf(this) + 1] ?? null) : null }
  append(c: FakeEl) { return this.appendChild(c) }
  appendChild(c: FakeEl) {
    c.parentNode?.removeChild(c)
    c.parentNode = this
    this.children.push(c)
    return c
  }
  insertBefore(c: FakeEl, ref: FakeEl | null) {
    c.parentNode?.removeChild(c)
    c.parentNode = this
    const i = ref ? this.children.indexOf(ref) : -1
    if (i < 0) this.children.push(c)
    else this.children.splice(i, 0, c)
    return c
  }
  removeChild(c: FakeEl) {
    const i = this.children.indexOf(c)
    if (i >= 0) this.children.splice(i, 1)
    c.parentNode = null
    return c
  }
  addEventListener(type: string, fn: Fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) {
    for (let x = n as FakeEl | null; x; x = x.parentNode) if (x === this) return true
    return false
  }
  closest(sel: string) {
    const parts = sel.split(',').map((s) => s.trim())
    for (let x: FakeEl | null = this; x; x = x.parentNode) {
      if (parts.some((p) => (p.startsWith('[') ? x!.hasAttribute(p.slice(1, -1)) : x!.tag === p))) return x
    }
    return null
  }
  querySelector() { return null }
  querySelectorAll() { return [] as FakeEl[] }
  setPointerCapture(id: number) { this.captured.push(id) }
  rect = { left: 0, top: 0 }
  getBoundingClientRect() { return { width: this.offsetWidth, ...this.rect } }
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
    for (let x: FakeEl | null = this; x && !stopped; x = x.parentNode) {
      ev.currentTarget = x
      for (const fn of [...(x.listeners.get(type) ?? [])]) fn(ev)
    }
    return ev
  }
}

class FakeObserver {
  cb: () => void
  constructor(cb: () => void) { this.cb = cb }
  observe() {}
  unobserve() {}
  disconnect() {}
}

const cfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const original = (globalThis as any).ResizeObserver
beforeEach(() => { (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

// ---- a fake place: what `ctx.place` of gesture-os/apps gives ----

class FakePlace implements PanelPlace {
  zone: string
  el: any = null
  allowed = true
  /** What `grab` answers: a grab, or null (refused). */
  refuse = false
  /** When set, `home()` answers false and nothing changes. */
  stuck = false
  grabs: any[] = []
  moves: { x: number; y: number }[] = []
  drops = 0
  cancels = 0
  homes = 0
  private fns = new Set<() => void>()
  constructor(zone: string) { this.zone = zone }
  get out() { return this.el !== null }
  can() { return this.allowed }
  grab(o: any) {
    this.grabs.push(o)
    if (this.refuse) return null
    return {
      move: (p: { x: number; y: number }) => { this.moves.push(p) },
      drop: () => { this.drops++; return true },
      cancel: () => { this.cancels++; this.set(null) },
    }
  }
  home() {
    this.homes++
    if (this.stuck) return false
    this.set(null)
    return true
  }
  on(fn: () => void) { this.fns.add(fn); return () => { this.fns.delete(fn) } }
  /** The page puts the zone in an element (or takes it back) and says so. */
  set(el: FakeEl | null) { this.el = el; for (const fn of [...this.fns]) fn() }
  get listening() { return this.fns.size }
}

function rig(opts: Partial<PanelsOptions> = {}, def: Record<string, unknown> = {}, mountParts: Record<string, unknown> = {}) {
  let now = 0
  const g = createGestures({ config: cfg, now: () => now, setTimer: () => 0, clearTimer: () => undefined, ticker: () => () => undefined })
  const win = new FakeEl()
  const frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } }
  const host = new FakeEl('div', { clientWidth: 800, clientHeight: 600 })
  host.rect = { left: 100, top: 50 }
  const before = host.append(new FakeEl('div'))
  const root = host.append(new FakeEl('div', { offsetWidth: 200, offsetHeight: 100 }))
  const after = host.append(new FakeEl('div'))
  const bar = root.append(new FakeEl('div'))
  const button = bar.append(new FakeEl('button'))
  const handle = root.append(new FakeEl('i'))
  const page = new FakeEl('div')
  const zoneBody = page.append(new FakeEl('div'))
  const places = new Map<string, FakePlace>()
  const place = new FakePlace(panelZone('a'))
  places.set(place.zone, place)
  const panels = createPanels({
    gestures: g, window: win as any, frame, autosave: false,
    place: (z) => places.get(z) ?? null,
    ...opts,
  })
  const panel = panels.define({ id: 'a', resize: 'xy', width: 200, place: 'page', ...def })
  const parts: any = { root, bar, resize: handle, ...mountParts }
  const unmount = opts.place === null ? () => undefined : panel.mount(parts)
  const down = (el: FakeEl, x: number, y: number, props: Record<string, unknown> = {}) => el.dispatch('pointerdown', { clientX: x, clientY: y, ...props })
  // The panel follows its pointer on the window: the moves and the release come from there.
  // (a panel with no place follows its pointer on its bar, one that may leave on the window: both are fed, only one listens)
  const move = (x: number, y: number) => { bar.dispatch('pointermove', { clientX: x, clientY: y }); win.dispatch('pointermove', { clientX: x, clientY: y }) }
  const up = (x: number, y: number) => { bar.dispatch('pointerup', { clientX: x, clientY: y }); win.dispatch('pointerup', { clientX: x, clientY: y }) }
  return { panels, panel, unmount, host, win, frames, g, root, bar, button, handle, before, after, page, zoneBody, place, places, down, move, up, advance: (ms: number) => { now += ms } }
}
type Rig = ReturnType<typeof rig>

/** Presses the bar and drags it in two moves (the first crosses the tolerance). */
function pull(r: Rig, to: { x: number; y: number }, from = { x: 300, y: 200 }) {
  r.down(r.bar, from.x, from.y)
  r.move(from.x + 10, from.y + 5)
  r.move(to.x, to.y)
}

// ---- without a place nothing changes ----

test('without a place, a drag at the edge is held by the host and nothing is asked of a page', () => {
  const r = rig({ place: undefined })
  pull(r, { x: 5000, y: 5000 })
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 492])
  assert.equal(r.place.grabs.length, 0)
  assert.equal(r.place.listening, 0)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.hasAttribute('data-gos-out'), false)
  assert.equal(r.bar.hasAttribute('data-gos-handle'), false)
  r.up(5000, 5000)
})

test('with a place but no def.place, the panel stays in its host', () => {
  const r = rig({}, { place: undefined })
  pull(r, { x: 5000, y: 5000 })
  assert.equal(r.place.grabs.length, 0)
  assert.equal(r.place.listening, 0)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 492])
  assert.equal(r.panel.home(), false)
  assert.equal(r.panel.outEl, null)
})

test('a place that gives nothing for the panel leaves it in its host', () => {
  const r = rig({ place: () => null })
  pull(r, { x: 5000, y: 5000 })
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 492])
  r.up(5000, 5000)
})

// ---- the grab ----

test('the first move whose wanted rectangle sticks out asks the page once, then follows with move, then drops', () => {
  const r = rig()
  r.down(r.bar, 300, 200)
  r.move(310, 205)                 // the wanted rectangle (8 + 10, 8 + 5) is inside the host
  assert.equal(r.place.grabs.length, 0)
  r.move(900, 205)                 // wanted x = 8 + 600: right edge at 808 > 800
  assert.equal(r.place.grabs.length, 1)
  const o = r.place.grabs[0]
  // wanted = start (8, 8) + (600, 5) in host px, plus the host's origin (100, 50) in client px
  assert.deepEqual(o.rect, { x: 708, y: 63, width: 200, height: 100 })
  assert.deepEqual(o.at, { x: 900, y: 205 })
  assert.equal(o.layer, 'page')
  assert.equal(o.pointer, 'panel:1')
  assert.equal('pointerId' in o, false, 'the panel keeps the pointer: no pointerId')
  assert.equal(r.place.moves.length, 0)
  // held back by the host meanwhile
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 13])
  r.move(950, 210)
  r.move(1000, 220)
  assert.deepEqual(r.place.moves, [{ x: 950, y: 210 }, { x: 1000, y: 220 }])
  assert.equal(r.place.grabs.length, 1)
  r.up(1000, 220)
  assert.equal(r.place.drops, 1)
  assert.equal(r.place.cancels, 0)
  assert.equal(r.panel.state.dragging, false)
})

test('the layer is the definition\'s', () => {
  const r = rig({}, { place: 'view' })
  pull(r, { x: 900, y: 205 })
  assert.equal(r.place.grabs[0].layer, 'view')
  r.up(900, 205)
})

test('can() false: no grab, and no new try in the same drag', () => {
  const r = rig()
  r.place.allowed = false
  pull(r, { x: 900, y: 205 })
  assert.equal(r.place.grabs.length, 0)
  r.place.allowed = true
  r.move(950, 205)
  assert.equal(r.place.grabs.length, 0)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [592, 13])
  r.up(950, 205)
  // the next drag may try again
  pull(r, { x: 900, y: 205 })
  assert.equal(r.place.grabs.length, 1)
  r.up(900, 205)
})

test('a grab the page refuses is asked once per drag', () => {
  const r = rig()
  r.place.refuse = true
  pull(r, { x: 900, y: 205 })
  r.move(950, 205)
  r.move(990, 205)
  assert.equal(r.place.grabs.length, 1)
  assert.equal(r.place.moves.length, 0)
  assert.equal(r.panel.state.out, false)
  r.up(990, 205)
  assert.equal(r.place.drops, 0)
})

test('a pinned panel never asks', () => {
  const r = rig()
  r.panel.pin(true)
  pull(r, { x: 900, y: 205 })
  assert.equal(r.place.grabs.length, 0)
})

test('Escape cancels the grab and the panel is back where it was, inside', () => {
  const r = rig()
  r.panel.moveTo(120, 140)
  r.down(r.bar, 300, 200)
  r.move(310, 205)
  r.move(900, 300)
  assert.equal(r.place.grabs.length, 1)
  r.win.dispatch('keydown', { key: 'Escape' })
  assert.equal(r.place.cancels, 1)
  assert.equal(r.place.drops, 0)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [120, 140])
  assert.equal(r.panel.state.dragging, false)
  assert.equal(r.panel.state.out, false)
})

// ---- out ----

/** Drags the panel out and lets the page give its zone's element. */
function leave(r: Rig) {
  pull(r, { x: 900, y: 205 })
  r.place.set(r.zoneBody)
}

test('the place goes out: state, attribute, no transform, the root in the page, the bar a handle, the press reaches the page', () => {
  const r = rig()
  leave(r)
  assert.equal(r.panel.state.out, true)
  assert.equal(r.root.getAttribute('data-gos-out'), '')
  assert.equal(r.root.style.transform, '')
  assert.equal(r.root.style.zIndex, '')
  assert.equal(r.root.style.width, '200px')
  assert.equal(r.root.parentNode, r.zoneBody)
  assert.equal(r.panel.outEl, r.zoneBody)
  assert.equal(r.bar.getAttribute('data-gos-handle'), '')
  // the drag goes on and only follows the pointer on the page
  const x = r.panel.state.x
  r.move(1000, 250)
  assert.equal(r.place.moves.at(-1)!.x, 1000)
  assert.equal(r.panel.state.x, x, 'the place kept for its return is unchanged')
  r.up(1000, 250)
  assert.equal(r.place.drops, 1)
  assert.equal(r.panel.state.out, true)
  // a press on the bar of an out panel is left to the stage of the page
  let reached = false
  r.host.addEventListener('pointerdown', () => { reached = true })
  r.page.addEventListener('pointerdown', () => { reached = true })
  r.down(r.bar, 10, 10)
  assert.equal(reached, true)
  r.up(10, 10)
})

test('a press on an out panel does not stop at the root; in its host it does', () => {
  const r = rig()
  let reached = 0
  r.host.addEventListener('pointerdown', () => { reached++ })
  r.down(r.bar, 10, 10); r.up(10, 10)
  assert.equal(reached, 0)
  r.place.set(r.zoneBody)
  r.page.addEventListener('pointerdown', () => { reached++ })
  r.down(r.bar, 10, 10); r.up(10, 10)
  assert.equal(reached, 1)
})

test('it comes back: everything is put back, the root before the sibling it had', () => {
  const r = rig()
  r.panel.moveTo(120, 140)
  leave(r)
  assert.equal(r.root.parentNode, r.zoneBody)
  r.up(900, 205)
  r.place.set(null)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.hasAttribute('data-gos-out'), false)
  assert.equal(r.bar.hasAttribute('data-gos-handle'), false)
  assert.equal(r.root.parentNode, r.host)
  assert.deepEqual(r.host.children, [r.before, r.root, r.after])
  assert.equal(r.root.style.transform, `translate3d(${r.panel.rect.x}px, ${r.panel.rect.y}px, 0)`)
  assert.notEqual(r.root.style.zIndex, '')
  assert.equal(r.panel.outEl, null)
})

test('back in the same drag, the panel follows the pointer again, held by the host', () => {
  const r = rig()
  leave(r)
  r.place.set(null)                // the page gave it back (16 px from the window)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.parentNode, r.host)
  const moves = r.place.moves.length
  r.move(400, 260)                 // the pointer is back over the window
  assert.equal(r.place.moves.length, moves + 1, 'the page still gets the pointer')
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [8 + 100, 8 + 60])
  r.up(400, 260)
  assert.equal(r.place.drops, 1)
  assert.equal(r.panel.state.out, false)
})

test('the root goes back at the end when its next sibling is gone', () => {
  const r = rig()
  r.panel.moveTo(10, 10)
  leave(r)
  r.up(900, 205)
  r.host.removeChild(r.after)
  r.place.set(null)
  assert.deepEqual(r.host.children, [r.before, r.root])
})

test('reparent: false leaves the root where it is (the renderer moves it)', () => {
  const r = rig({}, {}, { reparent: false })
  leave(r)
  assert.equal(r.panel.state.out, true)
  assert.equal(r.root.parentNode, r.host)
  assert.equal(r.root.getAttribute('data-gos-out'), '')
  assert.equal(r.root.style.transform, '')
  assert.equal(r.panel.outEl, r.zoneBody)
  r.up(900, 205)
  r.place.set(null)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.parentNode, r.host)
})

test('the pointer is taken again when the root is moved during a drag', () => {
  const r = rig()
  pull(r, { x: 900, y: 205 })
  const before = r.bar.captured.length
  r.place.set(r.zoneBody)
  assert.equal(r.bar.captured.length, before + 1)
  r.up(900, 205)
})

test('out, the host no longer holds the panel nor does its host count it: a drag of the bar moves nothing', () => {
  const r = rig()
  r.panel.moveTo(120, 140)
  r.place.set(r.zoneBody)
  const g = r.place.grabs.length
  r.down(r.bar, 100, 100); r.move(110, 105); r.move(300, 300); r.up(300, 300)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [120, 140])
  assert.equal(r.panel.state.dragging, false)
  assert.equal(r.place.grabs.length, g)
  // nor the keyboard
  r.panel.moveTo(1, 1)
  r.bar.dispatch('keydown', { key: 'ArrowRight' })
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [120, 140])
})

test('double tap on the out bar collapses and expands as inside', () => {
  const r = rig()
  r.place.set(r.zoneBody)
  const tap = () => { r.down(r.bar, 100, 100); r.advance(30); r.up(100, 100); r.advance(30) }
  tap(); tap()
  assert.equal(r.panel.state.collapsed, true)
  assert.equal(r.root.hasAttribute('data-gos-collapsed'), true)
  r.advance(1000)
  tap(); tap()
  assert.equal(r.panel.state.collapsed, false)
})

test('Enter on the out bar collapses it; the arrows do not move it', () => {
  const r = rig()
  r.panel.moveTo(50, 50)
  r.place.set(r.zoneBody)
  r.bar.dispatch('keydown', { key: 'ArrowDown' })
  assert.equal(r.panel.state.y, 50)
  r.bar.dispatch('keydown', { key: 'Enter' })
  assert.equal(r.panel.state.collapsed, true)
})

test('the resize handle works out, bounded by the sizes of the definition only, and is a no-grab where it sits in the bar', () => {
  const r = rig({}, { width: 200 })
  r.panel.moveTo(500, 8)
  r.place.set(r.zoneBody)
  // the handle is not in the bar here
  assert.equal(r.handle.hasAttribute('data-gos-no-grab'), false)
  r.panel.resizeTo(900, 300)                    // inside, it would stop at the host's edge
  assert.deepEqual([r.panel.state.width, r.panel.state.height], [900, 300])
  assert.equal(r.root.style.width, '900px')
  r.panel.resizeTo(5000)
  assert.equal(r.panel.state.width, r.panels.config.maxSize)
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [500, 8])
})

test('a resize handle inside the bar is a data-gos-no-grab while the panel is out', () => {
  const r = rig({}, {}, {})
  const grip = r.bar.append(new FakeEl('span'))
  r.panel.mount({ root: r.root as any, bar: r.bar as any, resize: grip as any })
  assert.equal(grip.hasAttribute('data-gos-no-grab'), false)
  r.place.set(r.zoneBody)
  assert.equal(grip.getAttribute('data-gos-no-grab'), '')
  r.place.set(null)
  assert.equal(grip.hasAttribute('data-gos-no-grab'), false)
  // one that was already a no-grab is left alone
  grip.setAttribute('data-gos-no-grab', '')
  r.panel.mount({ root: r.root as any, bar: r.bar as any, resize: grip as any })
  r.place.set(r.zoneBody)
  r.place.set(null)
  assert.equal(grip.hasAttribute('data-gos-no-grab'), true)
})

test('a bar that already is a handle keeps its attribute', () => {
  const r = rig({}, {}, {})
  r.bar.setAttribute('data-gos-handle', '')
  r.panel.mount({ root: r.root as any, bar: r.bar as any })
  r.place.set(r.zoneBody)
  r.place.set(null)
  assert.equal(r.bar.hasAttribute('data-gos-handle'), true)
})

// ---- placement, rearrange, hide, home ----

test('an out panel is not in the automatic placement: the others take its place', () => {
  const r = rig({}, { place: 'page' })
  // `a` is automatic at (8, 8); `b` is automatic too and is placed beside / below it
  const bRoot = r.host.append(new FakeEl('div', { offsetWidth: 200, offsetHeight: 100 }))
  const b = r.panels.define({ id: 'b', width: 200 })
  b.mount({ root: bRoot as any })
  const where = b.rect
  assert.notDeepEqual([where.x, where.y], [8, 8])
  r.place.set(r.zoneBody)
  assert.deepEqual([b.rect.x, b.rect.y], [8, 8])
  r.place.set(null)
  assert.deepEqual([b.rect.x, b.rect.y], [where.x, where.y])
})

test('an out panel is no reason to rearrange, and rearrange() leaves its place', () => {
  const r = rig()
  r.panel.moveTo(120, 140)
  assert.equal(r.panels.canRearrange, true)
  r.place.set(r.zoneBody)
  assert.equal(r.panels.canRearrange, false)
  r.panels.rearrange()
  assert.deepEqual([r.panel.state.x, r.panel.state.y], [120, 140])
  r.place.set(null)
  assert.equal(r.panels.canRearrange, true)
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], [120, 140])
})

test('hide() asks the page to take it home first, then hides it', () => {
  const r = rig()
  r.place.set(r.zoneBody)
  r.panel.hide()
  assert.equal(r.place.homes, 1)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.panel.state.visible, false)
  assert.equal(r.root.hasAttribute('data-gos-visible'), false)
  assert.equal(r.root.parentNode, r.host)
})

test('hide() when the page refuses: hidden all the same, still out, the root loses data-gos-visible', () => {
  const r = rig()
  r.place.stuck = true
  r.place.set(r.zoneBody)
  r.panel.hide()
  assert.equal(r.place.homes, 1)
  assert.equal(r.panel.state.out, true)
  assert.equal(r.panel.state.visible, false)
  assert.equal(r.root.hasAttribute('data-gos-visible'), false)
  // show() does not change where it is
  r.panel.show()
  assert.equal(r.panel.state.out, true)
  assert.equal(r.root.parentNode, r.zoneBody)
})

test('toggle() of an out panel goes through hide()', () => {
  const r = rig()
  r.place.set(r.zoneBody)
  r.panel.toggle()
  assert.equal(r.place.homes, 1)
  assert.equal(r.panel.state.visible, false)
})

test('the third Escape press closes a reopenable out panel, home first', () => {
  const r = rig({}, { reopenable: true })
  r.place.set(r.zoneBody)
  for (const t of [0, 100, 200]) r.win.dispatch('keydown', { key: 'Escape', timeStamp: t + 1 })
  assert.equal(r.panel.state.visible, false)
  assert.equal(r.place.homes, 1)
  assert.equal(r.panel.state.out, false)
})

test('Panel.home() asks the page; false when it is not out or the page refuses', () => {
  const r = rig()
  assert.equal(r.panel.home(), false)
  assert.equal(r.place.homes, 0)
  r.place.set(r.zoneBody)
  r.place.stuck = true
  assert.equal(r.panel.home(), false)
  assert.equal(r.panel.state.out, true)
  r.place.stuck = false
  assert.equal(r.panel.home(), true)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.parentNode, r.host)
})

// ---- mounting and unmounting ----

test('a panel whose zone is already out at mount is out from the start', () => {
  const r = rig({ place: null as never })
  const place = r.place
  place.set(r.zoneBody)
  const panels = createPanels({ autosave: false, window: new FakeEl() as any, place: (z) => (z === place.zone ? place : null) })
  const p = panels.define({ id: 'a', place: 'page', width: 200 })
  const un = p.mount({ root: r.root as any, bar: r.bar as any })
  assert.equal(p.state.out, true)
  assert.equal(r.root.getAttribute('data-gos-out'), '')
  assert.equal(r.root.parentNode, r.zoneBody)
  assert.equal(r.bar.getAttribute('data-gos-handle'), '')
  assert.equal(r.root.style.transform, '')
  un(); panels.destroy()
})

test('unmounting stops listening to the place, does not call home, and puts the root back', () => {
  const r = rig()
  r.place.set(r.zoneBody)
  assert.equal(r.place.listening, 1)
  r.unmount()
  assert.equal(r.place.listening, 0)
  assert.equal(r.place.homes, 0)
  assert.equal(r.place.out, true, 'the page keeps its zone')
  assert.equal(r.root.parentNode, r.host)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.hasAttribute('data-gos-out'), false)
  assert.equal(r.bar.hasAttribute('data-gos-handle'), false)
  // the place changing after that touches nothing
  r.place.set(null)
  assert.equal(r.root.parentNode, r.host)
})

test('remove() and destroy() stop listening without calling home', () => {
  const r = rig()
  r.place.set(r.zoneBody)
  r.panels.remove('a')
  assert.equal(r.place.listening, 0)
  assert.equal(r.place.homes, 0)
  const q = rig()
  q.place.set(q.zoneBody)
  q.panels.destroy()
  assert.equal(q.place.listening, 0)
  assert.equal(q.place.homes, 0)
})

test('unmounting during a drag cancels the grab', () => {
  const r = rig()
  pull(r, { x: 900, y: 205 })
  r.unmount()
  assert.equal(r.place.cancels, 1)
})

// ---- never saved ----

test('out is in neither the saved layout, the draft, nor the snapshot', async () => {
  const saved: unknown[] = []
  const store = { load: () => ({}), save: (_s: string, layouts: unknown) => { saved.push(layouts); return 'saved' as const } }
  const r = rig({ store: store as any })
  r.panel.moveTo(120, 140)
  r.place.set(r.zoneBody)
  assert.equal(r.panels.dirty, true)
  await r.panels.save()
  assert.equal(JSON.stringify(saved).includes('out'), false)
  assert.equal(JSON.stringify(r.panels.snapshot()).includes('"out"'), false)
  assert.deepEqual(r.panels.snapshot().panels.a!.x, 120)
})

test('the core carries out in the state, apart from the layout', () => {
  const core = createPanelsCore({ autosave: false })
  const p = core.define({ id: 'a' })
  core.setHostBox({ width: 800, height: 600 })
  p.moveTo(20, 30)
  assert.equal(p.state.out, false)
  p.setStatus({ out: true })
  assert.equal(p.state.out, true)
  assert.equal(core.dirty, true)               // the move, not the status
  p.moveTo(300, 300)                           // out, the page places it
  assert.deepEqual([p.rect.x, p.rect.y], [20, 30])
  assert.equal('out' in core.snapshot().panels.a!, false)
  p.setStatus({ out: false })
  assert.equal(p.state.out, false)
})

test('panelZone is the name of the zone of a panel', () => {
  assert.equal(panelZone('layers'), 'panel:layers')
})

// ---- reparent: false: the renderer moves the root, the host stays where the panel comes from ----

/** A fake renderer (Vue's Teleport): moves the root into the place's element when it changes, and back. `late`: only at `flush()`. */
function teleporter(r: Rig, late = false) {
  const home = r.root.parentNode!
  const apply = () => { (r.place.el ? r.place.el : home).appendChild(r.root) }
  r.place.on(() => { if (!late) apply() })
  return { flush: apply }
}
const inHost = (r: Rig, w = 200, h = 100) => {
  const { x, y } = r.panel.rect
  assert.ok(x >= 8 && y >= 8 && x + w <= 800 - 8 && y + h <= 600 - 8, `[${x}, ${y}] is inside the host`)
}

test('reparent: false: the host stays the original parent while a renderer keeps the root in the page', () => {
  const r = rig({}, {}, { reparent: false })
  r.zoneBody.clientWidth = 300; r.zoneBody.clientHeight = 200
  teleporter(r)
  r.panel.moveTo(560, 450)
  leave(r)
  const at = [r.panel.rect.x, r.panel.rect.y]
  assert.equal(r.root.parentNode, r.zoneBody)
  r.panels.relayout()
  r.up(900, 205)
  r.panels.relayout()
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], at, 'measured against the host, not the body of the zone')
  r.place.set(null)
  assert.equal(r.root.parentNode, r.host)
  inHost(r)
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], at)
})

test('reparent: false: back in the host, the panel is brought inside it (the host shrank while it was out)', () => {
  const r = rig({}, {}, { reparent: false })
  r.zoneBody.clientWidth = 300; r.zoneBody.clientHeight = 200
  teleporter(r)
  r.panel.moveTo(560, 450)
  leave(r)
  r.up(900, 205)
  r.host.clientWidth = 500
  r.host.clientHeight = 300
  r.place.set(null)
  const { x, y } = r.panel.rect
  assert.ok(x + 200 <= 500 - 8 && y + 100 <= 300 - 8, `[${x}, ${y}] is inside the 500 x 300 host`)
})

test('reparent: false: given back by the page outside any drag (attach, home), it is inside', () => {
  const r = rig({}, {}, { reparent: false })
  r.zoneBody.clientWidth = 300; r.zoneBody.clientHeight = 200
  teleporter(r)
  r.panel.moveTo(560, 450)
  leave(r)
  const at = [r.panel.rect.x, r.panel.rect.y]
  r.up(900, 205)
  assert.equal(r.panel.state.out, true)
  assert.equal(r.panel.home(), true)
  assert.equal(r.panel.state.out, false)
  assert.equal(r.root.parentNode, r.host)
  inHost(r)
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], at, 'where it was when it left')
})

test('reparent: false: the root is only put back a tick after the place said so', () => {
  const r = rig({}, {}, { reparent: false })
  r.zoneBody.clientWidth = 300; r.zoneBody.clientHeight = 200
  const t = teleporter(r, true)
  r.panel.moveTo(560, 450)
  leave(r)
  t.flush()
  assert.equal(r.root.parentNode, r.zoneBody)
  r.up(900, 205)
  r.host.clientWidth = 500
  r.place.set(null)   // the root is still in the page
  assert.equal(r.root.parentNode, r.zoneBody)
  r.panels.relayout()
  assert.equal(r.panel.rect.x, 500 - 200 - 8, 'bounded by the host (not by the zone it is still in) while the root is not back')
  t.flush()
  while (r.frames.length) r.frames.shift()!()
  assert.equal(r.root.parentNode, r.host)
  r.panels.relayout()
  inHost(r)
  assert.ok(r.panel.rect.x + 200 <= 500 - 8)
})

test('reparent: false: a panel mounted already out takes the host of the other panels, and is inside once it is home', () => {
  const r = rig({ place: null as never })
  const place = r.place
  const zoneBody = r.zoneBody
  zoneBody.clientWidth = 300; zoneBody.clientHeight = 200
  const panels = createPanels({ autosave: false, window: new FakeEl() as any, frame: (cb) => { r.frames.push(cb); return () => undefined }, place: (z) => (z === place.zone ? place : null) })
  // another panel, at home, makes the host known
  const other = new FakeEl('div', { offsetWidth: 100, offsetHeight: 50 })
  r.host.append(other)
  const b = panels.define({ id: 'b', width: 100 })
  const unB = b.mount({ root: other as any })
  // the renderer already moved the root before the first mount
  place.set(zoneBody)
  zoneBody.appendChild(r.root)
  const a = panels.define({ id: 'a', place: 'page', width: 200 })
  const unA = a.mount({ root: r.root as any, bar: r.bar as any, reparent: false })
  assert.equal(a.state.out, true)
  a.moveTo(560, 450)
  panels.relayout()
  assert.ok(b.rect.x + 100 <= 800 - 8 + 0.5 && b.rect.y >= 0)
  place.on(() => { (place.el ?? r.host).appendChild(r.root) })
  place.set(null)
  assert.equal(r.root.parentNode, r.host)
  panels.relayout()
  const { x, y } = a.rect
  assert.ok(x >= 8 && y >= 8 && x + 200 <= 800 - 8 && y + 100 <= 600 - 8, `[${x}, ${y}] is inside the host`)
  a.moveTo(700, 500)
  assert.deepEqual([a.rect.x, a.rect.y], [800 - 200 - 8, 600 - 100 - 8], 'held by the host box, not the zone\'s')
  unA(); unB(); panels.destroy()
})
