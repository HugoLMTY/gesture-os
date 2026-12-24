import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  attachCursorCrossing, createCursorCrossing, createMemoryHub,
  type AttachCrossingOptions, type CrossingOptions, type Edge, type SpatialNeighbour,
} from '../src/handoff/index.ts'
import { fakeTimers } from './handoff-fixtures.ts'

const SIZE = { width: 800, height: 600 }

class Target {
  handlers = new Map<string, { fn: (e: any) => void; opts: any }[]>()
  addEventListener(type: string, fn: (e: any) => void, opts?: any) { this.handlers.set(type, [...(this.handlers.get(type) ?? []), { fn, opts }]) }
  removeEventListener(type: string, fn: (e: any) => void) { this.handlers.set(type, (this.handlers.get(type) ?? []).filter((h) => h.fn !== fn)) }
  /** Fires an event at this target's listeners, and says what was done to it. */
  fire(type: string, init: Record<string, unknown> = {}) {
    const e = {
      type, cancelable: true, prevented: false, stopped: false, target: this as unknown, ...init,
      preventDefault() { e.prevented = true },
      stopImmediatePropagation() { e.stopped = true },
    }
    for (const h of [...(this.handlers.get(type) ?? [])]) h.fn(e)
    return e
  }
  dispatchEvent(e: any) {
    for (const h of [...(this.handlers.get(e.type) ?? [])]) h.fn(e)
    return !e.defaultPrevented
  }
  get count() { return [...this.handlers.values()].reduce((n, l) => n + l.length, 0) }
}

/** An element: a button, or a scroller of `rows` px in `height` px. */
class El extends Target {
  events: any[] = []
  parentElement: El | null = null
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  scrollTop = 0; scrollLeft = 0; scrollHeight = 0; scrollWidth = 0; clientHeight = 0; clientWidth = 0
  isConnected = true
  text = ''
  tag: string
  constructor(tag: string, parent: El | null = null) { super(); this.tag = tag; this.parentElement = parent }
  get tagName() { return this.tag.toUpperCase() }
  get textContent() { return this.text }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  matches(sel: string) { return sel.split(',').map((s) => s.trim()).includes(this.tag) }
  closest(sel: string): El | null { return this.matches(sel) ? this : this.parentElement?.closest(sel) ?? null }
  dispatchEvent(e: any) { this.events.push(e); return super.dispatchEvent(e) }
  focus() {}
  scrollBy(o: { left: number; top: number }) {
    this.scrollTop = Math.min(this.scrollHeight - this.clientHeight, Math.max(0, this.scrollTop + o.top))
    this.scrollLeft = Math.min(this.scrollWidth - this.clientWidth, Math.max(0, this.scrollLeft + o.left))
  }
}

function page(o: { lock?: 'promise' | 'event' | 'none' } = {}) {
  const win = new Target() as Target & Record<string, any>
  const doc = new Target() as Target & Record<string, any>
  const root = new El('html')
  const button = new El('button', root)
  const list = new El('div', root)
  Object.assign(list, { scrollHeight: 500, clientHeight: 100, style: { overflowY: 'auto', overflowX: 'hidden' } })
  const row = new El('p', list)
  const under = { el: button as El }
  const lock = { requests: 0, exits: 0, refuse: false }
  Object.assign(doc, {
    documentElement: root, pointerLockElement: null,
    elementFromPoint: () => under.el,
    exitPointerLock: () => { lock.exits++; doc.pointerLockElement = null; doc.fire('pointerlockchange') },
  })
  if (o.lock !== 'none') {
    Object.assign(root, {
      requestPointerLock: () => {
        lock.requests++
        if (o.lock === 'event') { if (lock.refuse) doc.fire('pointerlockerror'); else grant(); return undefined }
        if (lock.refuse) return Promise.reject(new Error('NotAllowedError'))
        grant()
        return Promise.resolve()
      },
    })
  }
  const grant = () => { doc.pointerLockElement = root; doc.fire('pointerlockchange') }
  const scrolled: number[][] = []
  class Ev {
    defaultPrevented = false
    type: string
    constructor(type: string, init: object) { this.type = type; Object.assign(this, init) }
    preventDefault() { this.defaultPrevented = true }
    stopPropagation() {}
  }
  Object.assign(win, {
    innerHeight: 600, PointerEvent: Ev, MouseEvent: Ev, Event: Ev, WheelEvent: Ev,
    getComputedStyle: (el: El) => el.style,
    scrollBy: (a: { left: number; top: number }) => { scrolled.push([a.left, a.top]) },
  })
  return { win, doc, root, button, list, row, under, lock, scrolled, grant }
}

const n = (peer: string, edge: Edge): SpatialNeighbour => ({ device: `dev-${peer}`, peer, name: peer, edge, from: 0, to: 1, map: (p) => p })

/** A on the left of B, each with its page and its binder; one memory hub, timers fired by hand. */
function rig(a: Parameters<typeof page>[0] = {}, binder: Partial<AttachCrossingOptions> = {}) {
  const hub = createMemoryHub()
  const timers = fakeTimers()
  let t = 0
  const make = (id: string, side: Edge, other: string, opts: Partial<CrossingOptions> = {}) =>
    createCursorCrossing({
      transport: hub.join({ id, name: id }), spatial: { neighbours: () => [n(other, side)] }, size: () => SIZE,
      now: () => (t += 100), setTimer: timers.setTimer, clearTimer: timers.clearTimer, ...opts,
    })
  const A = make('A', 'right', 'B'), B = make('B', 'left', 'A')
  const pa = page(a), pb = page()
  const bind = (x: typeof A, p: ReturnType<typeof page>, extra: Partial<AttachCrossingOptions> = {}) =>
    attachCursorCrossing(x, { window: p.win as never, document: p.doc as never, ...extra })
  const ba = bind(A, pa, binder), bb = bind(B, pb, binder)
  const at = (x: number, y: number, extra: object = {}) => pa.win.fire('pointermove', { pointerType: 'mouse', clientX: x, clientY: y, buttons: 0, ...extra })
  /** Against the right edge, then the dwell. */
  const cross = () => { at(799, 300); timers.fire() }
  const mouse = (type: string, extra: object = {}) => pa.win.fire(type, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, ...extra })
  return { A, B, pa, pb, ba, bb, at, cross, mouse, timers, bind }
}
const sent = (el: El, type: string) => el.events.filter((e) => e.type === type)

test('only a real mouse feeds hover; leaving the page and the window blur clear it', () => {
  const r = rig()
  r.at(799, 300, { pointerType: 'touch' })
  r.at(799, 300, { pointerType: 'pen' })
  r.at(799, 300, { isTrusted: false })                            // a guest's or a hand's own events
  assert.equal(r.A.state, 'idle')
  r.at(799, 300)
  assert.equal(r.A.state, 'near')
  r.pa.root.fire('pointerleave', { target: r.pa.button })         // not the document element's own
  r.pa.win.fire('blur', { target: r.pa.button })                  // an element's blur, seen by the capture phase
  r.pa.root.fire('pointerleave', { isTrusted: false })
  assert.equal(r.A.state, 'near')
  r.pa.root.fire('pointerleave')
  assert.equal(r.A.state, 'idle')
  r.at(799, 300)
  r.pa.win.fire('blur')
  assert.equal(r.A.state, 'idle')
  r.at(799, 300)
  r.mouse('pointerdown', { clientX: 799, clientY: 300, buttons: 1 })
  r.timers.fire()
  assert.equal(r.A.state, 'near', 'a press without a move cancels the dwell too')
})

test('the lock is asked at ready; granted, the cursor crosses', () => {
  const r = rig()
  assert.equal(r.ba.supported, true)
  assert.equal(r.ba.locked, false)
  r.cross()
  assert.equal(r.pa.lock.requests, 1)
  assert.equal(r.ba.locked, true)
  assert.equal(r.A.state, 'away')
  assert.equal(r.B.guests().length, 1)
})

test('a refused lock (promise or pointerlockerror) blocks; the click that unlocks is swallowed', async () => {
  for (const mode of ['promise', 'event'] as const) {
    const r = rig({ lock: mode })
    r.pa.lock.refuse = true
    r.cross()
    await new Promise((done) => setImmediate(done))
    assert.equal(r.A.state, 'blocked', mode)
    r.pa.lock.refuse = false
    const down = r.mouse('pointerdown', { clientX: 799, clientY: 300, buttons: 1 })
    assert.ok(down.stopped && down.prevented)
    assert.equal(r.A.state, 'away')
    assert.equal(r.pa.lock.requests, 2)
    for (const type of ['mousedown', 'pointerup', 'mouseup', 'click']) {
      const e = r.mouse(type, { detail: 1 })
      assert.ok(e.stopped && e.prevented, type)
    }
    assert.equal(r.B.guests()[0].down, false)
    assert.equal(sent(r.pb.button, 'pointerdown').length, 0)
  }
})

test('the swallowing holds with mute off', async () => {
  const r = rig({}, { mute: false })
  r.pa.lock.refuse = true
  r.cross()
  await new Promise((done) => setImmediate(done))
  r.pa.lock.refuse = false
  r.mouse('pointerdown', { clientX: 799, clientY: 300 })
  assert.ok(r.mouse('click').stopped)
  assert.ok(!r.mouse('click').stopped, 'the next click is the page\'s')
  assert.ok(!r.mouse('pointermove', { movementX: 5, movementY: 0 }).stopped)
  assert.equal(r.B.guests()[0].x, 11)
})

test('away: moves, presses and the wheel go to the guest, and the page hears nothing', () => {
  const r = rig()
  r.cross()
  const move = r.mouse('pointermove', { movementX: 94, movementY: -20, clientX: 799, clientY: 300 })
  assert.ok(move.stopped && move.prevented)
  assert.deepEqual([r.B.guests()[0].x, r.B.guests()[0].y], [100, 280])
  const pointer = r.bb.pointerOf(r.B.guests()[0].id)!
  assert.deepEqual([pointer.x, pointer.y], [100, 280])
  assert.ok(r.mouse('pointerdown', { shiftKey: true }).stopped)
  assert.equal(r.B.guests()[0].down, true)
  assert.equal(sent(r.pb.button, 'pointerdown')[0].shiftKey, true)
  assert.ok(r.mouse('pointerup').stopped)
  assert.equal(sent(r.pb.button, 'pointerup').length, 1)
  assert.equal(sent(r.pb.button, 'click').length, 1)
  for (const type of ['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'auxclick', 'contextmenu']) assert.ok(r.mouse(type).stopped, type)
  r.mouse('pointerdown', { button: 2 })
  assert.equal(r.B.guests()[0].button, 'right')
  r.mouse('pointerup', { button: 2 })
  // what is not my mouse passes: a finger, a keyboard click, a guest's own event on my page
  for (const e of [{ pointerType: 'touch' }, { pointerId: -1 }, { isTrusted: false }]) assert.ok(!r.mouse('click', e).stopped)
  assert.ok(!r.mouse('pointerdown', { isTrusted: false }).stopped)
  assert.equal(r.B.guests()[0].down, false)
})

test('the wheel dispatches on what is under the guest and scrolls it unless prevented; lines and pages become px', () => {
  const r = rig()
  assert.equal(r.pa.win.handlers.get('wheel')?.length ?? 0, 0, 'no wheel listener while the mouse is free')
  r.cross()
  assert.equal(r.pa.win.handlers.get('wheel')![0].opts.passive, false)
  r.pb.under.el = r.pb.row
  const e = r.mouse('wheel', { deltaX: 0, deltaY: 3, deltaMode: 1 })
  assert.ok(e.stopped && e.prevented)
  const w = sent(r.pb.row, 'wheel')[0]
  assert.deepEqual([w.deltaY, w.deltaMode, w.clientX, w.clientY], [48, 0, 6, 300])
  assert.equal(r.pb.list.scrollTop, 48)
  r.mouse('wheel', { deltaX: 0, deltaY: 1, deltaMode: 2 })
  assert.equal(r.pb.list.scrollTop, 400)
  r.mouse('wheel', { deltaX: 0, deltaY: 50, deltaMode: 0 })       // no room left: the window
  assert.deepEqual(r.pb.scrolled, [[0, 50]])
  r.pb.row.addEventListener('wheel', (ev) => ev.preventDefault())
  r.mouse('wheel', { deltaX: 0, deltaY: -50, deltaMode: 0 })
  assert.equal(r.pb.list.scrollTop, 400, 'the app took the wheel')
})

test('wheel: false leaves the page alone; a skipped element gets no wheel', () => {
  const r = rig({}, { wheel: false })
  r.cross()
  r.pb.under.el = r.pb.row
  r.mouse('wheel', { deltaX: 0, deltaY: 10, deltaMode: 0 })
  assert.equal(sent(r.pb.row, 'wheel').length, 0)
  const s = rig({}, { air: () => ({ skip: 'p' }) })
  s.cross()
  s.pb.under.el = s.pb.row
  s.mouse('wheel', { deltaX: 0, deltaY: 10, deltaMode: 0 })
  assert.equal(sent(s.pb.row, 'wheel').length, 0)
  assert.equal(s.pb.list.scrollTop, 0)
})

test('the lock lost (Escape) brings the cursor back', () => {
  const r = rig()
  r.cross()
  r.pa.doc.pointerLockElement = null
  r.pa.doc.fire('pointerlockchange')
  assert.equal(r.A.state, 'idle')
  assert.equal(r.B.guests().length, 0)
  assert.equal(r.ba.locked, false)
  assert.equal(r.pa.lock.exits, 0)
})

test('the end of the crossing releases the lock', () => {
  const r = rig()
  r.cross()
  r.B.dismiss()
  assert.equal(r.A.state, 'idle')
  assert.equal(r.pa.lock.exits, 1)
  assert.equal(r.ba.locked, false)
  assert.equal(r.pa.win.handlers.get('wheel')?.length ?? 0, 0)
})

test('a lock granted after the cursor moved away, or while refused by the target, is given back', () => {
  const r = rig({ lock: 'none' })
  Object.assign(r.pa.root, { requestPointerLock: () => new Promise(() => {}) })
  const late = attachCursorCrossing(r.A, { window: r.pa.win as never, document: r.pa.doc as never })
  r.cross()
  r.at(400, 300)
  r.pa.grant()
  assert.equal(r.pa.lock.exits, 1)
  assert.equal(r.A.state, 'idle')
  late.destroy()
  const s = rig()
  s.B.enable(false)
  s.cross()
  assert.equal(s.A.state, 'idle')
  assert.equal(s.pa.lock.exits, 1)
})

test('under the app\'s own lock nothing is fed, and its lock is not released', () => {
  const r = rig()
  r.pa.doc.pointerLockElement = r.pa.button
  r.at(799, 300)
  assert.equal(r.A.state, 'idle')
  r.pa.doc.pointerLockElement = r.pa.root
  r.pa.doc.fire('pointerlockchange')                              // not asked by the binder
  assert.equal(r.ba.locked, false)
  assert.equal(r.pa.lock.exits, 0)
})

test('a guest gets an air pointer that leaves with it; attaching late picks up the guests', () => {
  const r = rig()
  r.cross()
  const id = r.B.guests()[0].id
  r.mouse('pointerdown')
  assert.ok(r.bb.pointerOf(id)!.isDown)
  r.A.back()
  assert.equal(r.bb.pointerOf(id), undefined)
  assert.equal(sent(r.pb.button, 'pointercancel').length, 1, 'a guest that leaves while down is cancelled')
  r.bb.destroy()
  r.at(400, 300)
  r.cross()
  const again = r.bind(r.B, r.pb)
  assert.ok(again.pointerOf(r.B.guests()[0].id))
})

test('destroy takes every listener off, the pointers and the lock; the crossing lives', () => {
  const r = rig()
  r.cross()
  const id = r.B.guests()[0].id
  r.ba.destroy()
  r.ba.destroy()
  r.bb.destroy()
  for (const p of [r.pa, r.pb]) assert.equal(p.win.count + p.doc.count + p.root.count, 0)
  assert.equal(r.pa.lock.exits, 1)
  assert.equal(r.bb.pointerOf(id), undefined)
  assert.equal(r.B.guests().length, 1)
  const s = rig()
  s.A.destroy()
  assert.equal(s.pa.win.count, 0, 'the binder goes with the crossing')
})

test('without Pointer Lock nothing is sent, and guests are still received', () => {
  const r = rig({ lock: 'none' })
  assert.equal(r.ba.supported, false)
  r.at(799, 300)
  r.timers.fire()
  assert.equal(r.A.state, 'idle')
  r.pb.win.fire('pointermove', { pointerType: 'mouse', clientX: 0, clientY: 300, buttons: 0 })
  r.timers.fire()
  assert.equal(r.A.guests().length, 1)
})
