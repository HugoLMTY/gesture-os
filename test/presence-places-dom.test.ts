// The DOM side of the places: an element that shows a canvas while it is on screen and publishes my pointer over it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attachCanvas } from '../src/presence/dom.ts'
import { attach } from '../src/dom.ts'
import { createGestures } from '../src/gestures.ts'

type Fn = (ev: any) => void
class FakeEl {
  listeners = new Map<string, Map<Fn, unknown>>()
  box = { left: 100, top: 50, width: 400, height: 200 }
  addEventListener(type: string, fn: Fn, o?: unknown) { (this.listeners.get(type) ?? this.listeners.set(type, new Map()).get(type)!).set(fn, o) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  getBoundingClientRect() { return this.box }
  setPointerCapture() {}
  count() { return [...this.listeners.values()].reduce((n, m) => n + m.size, 0) }
  options(type: string) { return [...(this.listeners.get(type)?.values() ?? [])] }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    const ev = { type, clientX: 0, clientY: 0, buttons: 0, pointerId: 1, pointerType: 'mouse', button: 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...props }
    for (const fn of [...(this.listeners.get(type)?.keys() ?? [])]) fn(ev)
    return ev
  }
}
/** An IntersectionObserver by hand. */
function fakeWindow() {
  const watchers: { cb: (entries: any[]) => void; el?: unknown; gone: boolean }[] = []
  class IO {
    w: (typeof watchers)[number]
    constructor(cb: (entries: any[]) => void) { this.w = { cb, gone: false }; watchers.push(this.w) }
    observe(el: unknown) { this.w.el = el }
    disconnect() { this.w.gone = true }
  }
  const win = new FakeEl() as any
  win.IntersectionObserver = IO
  return { win, watchers, see: (i: number, v: boolean) => watchers[i].cb([{ isIntersecting: v, target: watchers[i].el }]) }
}
function fakeCanvas() {
  const calls: string[] = []
  const cursors: unknown[] = []
  return {
    calls, cursors,
    show: (on?: boolean) => void calls.push(`show ${on}`),
    cursor: (c: unknown) => { cursors.push(c); calls.push('cursor') },
  }
}

test('without an observer: shown at once, hidden when detached, listeners passive and all removed', () => {
  const el = new FakeEl(), cv = fakeCanvas()
  const win = new FakeEl() as any
  const off = attachCanvas(el as never, cv, { window: win })
  assert.deepEqual(cv.calls, ['show true'])
  assert.ok(el.count() > 0)
  for (const type of ['pointermove', 'pointerdown', 'pointerleave', 'pointercancel']) assert.deepEqual(el.options(type), [{ passive: true }])
  off(); off()
  assert.deepEqual(cv.calls, ['show true', 'cursor', 'show false'])   // the cursor is cleared, then the canvas hidden, once
  assert.equal(el.count(), 0)
})

test('with an observer: shown while the element is on screen; watch: false shows it while attached', () => {
  const w = fakeWindow(), el = new FakeEl(), cv = fakeCanvas()
  const off = attachCanvas(el as never, cv, { window: w.win })
  assert.deepEqual(cv.calls, [])
  w.see(0, true); w.see(0, true); w.see(0, false); w.see(0, true)
  assert.deepEqual(cv.calls, ['show true', 'show false', 'show true'])
  off()
  assert.equal(w.watchers[0].gone, true)
  assert.deepEqual(cv.calls.slice(-1), ['show false'])
  const el2 = new FakeEl(), cv2 = fakeCanvas()
  attachCanvas(el2 as never, cv2, { window: w.win, watch: false })
  assert.deepEqual(cv2.calls, ['show true']); assert.equal(w.watchers.length, 1)
})

test('the pointer publishes 0..1 of the box, down while a button is held, null when it leaves', () => {
  const el = new FakeEl(), cv = fakeCanvas()
  attachCanvas(el as never, cv, { window: new FakeEl() as never })
  const e1 = el.dispatch('pointermove', { clientX: 300, clientY: 100 })
  el.dispatch('pointermove', { clientX: 300, clientY: 100, buttons: 1 })
  el.dispatch('pointerdown', { clientX: 100, clientY: 250 })
  el.dispatch('pointerleave'); el.dispatch('pointercancel')
  assert.deepEqual(cv.cursors, [{ x: 0.5, y: 0.25 }, { x: 0.5, y: 0.25, down: true }, { x: 0, y: 1, down: true }, null, null])
  assert.equal(e1.defaultPrevented, false)
})

test('point replaces the computation, null publishes nothing, a throwing point is contained', () => {
  const el = new FakeEl(), cv = fakeCanvas()
  let mode: 'xyz' | 'none' | 'throw' = 'xyz'
  attachCanvas(el as never, cv, {
    window: new FakeEl() as never,
    point: (ev, box) => { if (mode === 'throw') throw new Error('x'); return mode === 'none' ? null : { x: ev.clientX - box.left, y: 1, z: 2 } },
  })
  el.dispatch('pointermove', { clientX: 110 })
  mode = 'none'; el.dispatch('pointermove', { clientX: 120 })
  const log = console.error; console.error = () => {}
  try { mode = 'throw'; el.dispatch('pointermove', { clientX: 130 }) } finally { console.error = log }
  assert.deepEqual(cv.cursors, [{ x: 10, y: 1, z: 2 }])
})

test('nothing is published while the canvas is not shown, and an empty box publishes nothing', () => {
  const w = fakeWindow(), el = new FakeEl(), cv = fakeCanvas()
  attachCanvas(el as never, cv, { window: w.win })
  el.dispatch('pointermove', { clientX: 300, clientY: 100 })
  assert.deepEqual(cv.cursors, [])
  w.see(0, true)
  el.box = { left: 0, top: 0, width: 0, height: 0 }
  el.dispatch('pointermove', { clientX: 1, clientY: 1 })
  assert.deepEqual(cv.cursors, [])
  w.see(0, false); el.dispatch('pointerleave')
  assert.deepEqual(cv.cursors, [])
})

test('detaching clears my cursor when the canvas was shown', () => {
  const el = new FakeEl(), cv = fakeCanvas()
  const off = attachCanvas(el as never, cv, { window: new FakeEl() as never })
  off()
  assert.deepEqual(cv.calls, ['show true', 'cursor', 'show false'])
  assert.deepEqual(cv.cursors, [null])
})

test('attach(el, gestures, { canvas }) shows the canvas, publishes the cursor and detaches everything', () => {
  const el = new FakeEl(), win = new FakeEl() as any, cv = fakeCanvas()
  const g = createGestures({ now: () => 0, setTimer: () => 0, clearTimer: () => undefined } as never)
  const off = attach(el as never, g, { window: win, canvas: cv })
  assert.deepEqual(cv.calls, ['show true'])
  el.dispatch('pointermove', { clientX: 200, clientY: 150 })
  assert.deepEqual(cv.cursors, [{ x: 0.25, y: 0.5 }])
  off()
  assert.deepEqual(cv.calls.slice(-1), ['show false'])
  assert.equal(el.count(), 0); assert.equal(win.count(), 0)
  const el2 = new FakeEl(), cv2 = fakeCanvas()
  const off2 = attach(el2 as never, g, { window: new FakeEl() as never, canvas: cv2, canvasPoint: (ev) => ({ x: ev.clientX, y: 0 }) })
  el2.dispatch('pointermove', { clientX: 7 })
  assert.deepEqual(cv2.cursors, [{ x: 7, y: 0 }])
  off2()
  const el3 = new FakeEl(); attach(el3 as never, g, { window: new FakeEl() as never })
  assert.equal(el3.count() > 0, true)
})
