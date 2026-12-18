import test from 'node:test'
import assert from 'node:assert/strict'
import { attach } from '../src/dom.ts'
import { createGestures } from '../src/gestures.ts'
import type { Gestures } from '../src/gestures.ts'

/** Tiny stand-in for an element or window: stores listeners, can dispatch. */
class FakeTarget {
  listeners = new Map<string, Map<(ev: any) => void, boolean>>()  // fn -> capture flag
  captured: number[] = []
  failCapture = false
  addEventListener(type: string, fn: (ev: any) => void, o?: boolean | { capture?: boolean }) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Map())
    this.listeners.get(type)!.set(fn, typeof o === 'boolean' ? o : !!o?.capture)
  }
  removeEventListener(type: string, fn: (ev: any) => void, o?: boolean | { capture?: boolean }) {
    const m = this.listeners.get(type)
    const cap = typeof o === 'boolean' ? o : !!o?.capture
    if (m && m.get(fn) === cap) m.delete(fn)  // like the DOM: the capture flag must match
  }
  /** Capture flag of the single listener registered for a type (undefined if none). */
  capFlag(type: string) { return [...(this.listeners.get(type)?.values() ?? [])][0] }
  setPointerCapture(id: number) {
    if (this.failCapture) throw new Error('InvalidStateError')
    this.captured.push(id)
  }
  dispatch(type: string, ev: Record<string, unknown> = {}) {
    const e = { prevented: false, preventDefault() { this.prevented = true }, ...ev }
    for (const fn of [...(this.listeners.get(type)?.keys() ?? [])]) fn(e)
    return e
  }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
}

/** Gestures stand-in that records calls. */
function fakeGestures() {
  const calls: [string, ...unknown[]][] = []
  const g = {
    pointerDown: (i: unknown) => calls.push(['down', i]),
    pointerMove: (i: unknown) => calls.push(['move', i]),
    pointerUp: (i: unknown) => calls.push(['up', i]),
    pointerCancel: (id: number, reason: unknown) => calls.push(['pointerCancel', id, reason]),
    setMods: (m: unknown) => calls.push(['mods', m]),
    cancel: (reason: unknown) => calls.push(['cancel', reason]),
  } as unknown as Gestures
  return { g, calls }
}

const NO = { shift: false, ctrl: false, alt: false, meta: false }
const ptr = (o: Record<string, unknown> = {}) => ({
  pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 20,
  shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, target: 'T', ...o,
})
function setup(opts: Record<string, unknown> = {}) {
  const el = new FakeTarget(); const win = new FakeTarget(); const { g, calls } = fakeGestures()
  const detach = attach(el as any, g, { window: win as any, ctrlClickIsRight: false, ...opts })
  return { el, win, calls, detach }
}

test('pointerdown maps buttons, kind, position, mods, target and native', () => {
  const { el, calls } = setup()
  const ev = ptr({ button: 1, pointerType: 'pen', shiftKey: true })
  el.dispatch('pointerdown', ev)
  const [name, input] = calls[0] as [string, any]
  assert.equal(name, 'down')
  assert.deepEqual(
    { ...input, native: undefined },
    { pointerId: 1, kind: 'pen', button: 'middle', x: 10, y: 20, mods: { ...NO, shift: true }, target: 'T', native: undefined },
  )
  assert.equal(input.native.pointerId, 1)
  el.dispatch('pointerdown', ptr({ button: 2 }))
  assert.equal((calls[1][1] as any).button, 'right')
})

test('unknown buttons are ignored; unknown pointerType is mouse', () => {
  const { el, calls } = setup()
  el.dispatch('pointerdown', ptr({ button: 3 }))
  el.dispatch('pointerdown', ptr({ button: 4 }))
  assert.equal(calls.length, 0)
  el.dispatch('pointerdown', ptr({ pointerType: '' }))
  assert.equal((calls[0][1] as any).kind, 'mouse')
})

test('ctrl+click is a right click when ctrlClickIsRight; mods.ctrl stays true', () => {
  const on = setup({ ctrlClickIsRight: true })
  on.el.dispatch('pointerdown', ptr({ ctrlKey: true }))
  assert.equal((on.calls[0][1] as any).button, 'right')
  assert.equal((on.calls[0][1] as any).mods.ctrl, true)
  on.el.dispatch('pointerdown', ptr({ ctrlKey: false }))
  assert.equal((on.calls[1][1] as any).button, 'left')
  on.el.dispatch('pointerdown', ptr({ ctrlKey: true, button: 1 }))
  assert.equal((on.calls[2][1] as any).button, 'middle')
  const off = setup({ ctrlClickIsRight: false })
  off.el.dispatch('pointerdown', ptr({ ctrlKey: true }))
  assert.equal((off.calls[0][1] as any).button, 'left')
})

test('move and up pass position, mods and native (no button, no kind)', () => {
  const { el, calls } = setup()
  el.dispatch('pointermove', ptr({ clientX: 5, clientY: 6, altKey: true }))
  el.dispatch('pointerup', ptr({ clientX: 7, clientY: 8, metaKey: true }))
  const [m, u] = calls as [string, any][]
  assert.deepEqual([m[0], m[1].pointerId, m[1].x, m[1].y, m[1].mods.alt], ['move', 1, 5, 6, true])
  assert.deepEqual([u[0], u[1].x, u[1].y, u[1].mods.meta], ['up', 7, 8, true])
  assert.equal('button' in m[1], false)
  assert.ok(m[1].native)
})

test('pointercancel -> pointerCancel with reason', () => {
  const { el, calls } = setup()
  el.dispatch('pointercancel', ptr({ pointerId: 7 }))
  assert.deepEqual(calls, [['pointerCancel', 7, 'pointercancel']])
})

test('contextmenu is prevented by default, not when disabled', () => {
  assert.equal(setup().el.dispatch('contextmenu').prevented, true)
  assert.equal(setup({ preventContextMenu: false }).el.dispatch('contextmenu').prevented, false)
})

const elem = (o: Record<string, unknown> = {}) => ({ tagName: 'DIV', closest: () => null, ...o })
const field = (tagName: string, o: Record<string, unknown> = {}) =>
  ({ tagName, closest: function (this: unknown, sel: string) { return sel.startsWith('[data') ? null : this }, getAttribute: () => null, ...o })

test('contextmenu: Shift, editable fields and data-gos-native-menu keep the native menu', () => {
  const menu = (ev: Record<string, unknown>, o = {}) => setup(o).el.dispatch('contextmenu', ev).prevented
  assert.equal(menu({ target: elem() }), true)
  assert.equal(menu({ shiftKey: true, target: elem() }), false)
  assert.equal(menu({ shiftKey: true, target: elem() }, { shiftNativeMenu: false }), true)
  assert.equal(menu({ target: field('INPUT', { type: 'text' }) }), false)
  assert.equal(menu({ target: field('INPUT', { type: 'checkbox' }) }), true)
  assert.equal(menu({ target: field('TEXTAREA') }), false)
  assert.equal(menu({ target: field('SELECT') }), false)
  assert.equal(menu({ target: field('DIV', { getAttribute: () => '' }) }), false)
  assert.equal(menu({ target: field('DIV', { getAttribute: () => 'false' }) }), true)
  assert.equal(menu({ target: elem({ isContentEditable: true }) }), false)
  assert.equal(menu({ target: elem({ closest: (s: string) => (s === '[data-gos-native-menu]' ? {} : null) }) }), false)
})

test('pointer events are never default-prevented', () => {
  const { el } = setup()
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    assert.equal(el.dispatch(t, ptr()).prevented, false, t)
  }
})

test('pointer capture is set on down; failures are swallowed; capture:false skips it', () => {
  const a = setup()
  a.el.dispatch('pointerdown', ptr({ pointerId: 4 }))
  assert.deepEqual(a.el.captured, [4])
  const b = setup(); b.el.failCapture = true
  b.el.dispatch('pointerdown', ptr())
  assert.equal(b.calls.length, 1)           // still forwarded
  const c = setup({ capture: false })
  c.el.dispatch('pointerdown', ptr())
  assert.deepEqual(c.el.captured, [])
})

test('filter can reject a pointerdown entirely', () => {
  const { el, calls } = setup({ filter: (ev: any) => ev.target !== 'skip' })
  el.dispatch('pointerdown', ptr({ target: 'skip' }))
  assert.equal(calls.length, 0)
  assert.deepEqual(el.captured, [])
  el.dispatch('pointerdown', ptr())
  assert.equal(calls.length, 1)
})

test('keys: modifiers update mods; Escape cancels; escapeCancels:false disables', () => {
  const { win, calls } = setup()
  win.dispatch('keydown', { key: 'Shift', shiftKey: true, ctrlKey: false, altKey: false, metaKey: false })
  assert.deepEqual(calls[0], ['mods', { ...NO, shift: true }])
  win.dispatch('keyup', { key: 'Shift', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false })
  assert.deepEqual(calls[1], ['mods', NO])
  win.dispatch('keydown', { key: 'Escape', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false })
  assert.deepEqual(calls.at(-1), ['cancel', 'escape'])
  const off = setup({ escapeCancels: false })
  off.win.dispatch('keydown', { key: 'Escape' })
  assert.equal(off.calls.some((c) => c[0] === 'cancel'), false)
})

test('window blur cancels', () => {
  const { win, calls } = setup()
  win.dispatch('blur')
  assert.deepEqual(calls, [['cancel', 'blur']])
})

test('blurCancels false does not bind blur; Escape still cancels', () => {
  const { win, calls } = setup({ blurCancels: false })
  assert.equal(win.listeners.get('blur')?.size ?? 0, 0)
  win.dispatch('blur')
  assert.equal(calls.length, 0)
  win.dispatch('keydown', { key: 'Escape' })
  assert.deepEqual(calls.at(-1), ['cancel', 'escape'])
  const on = setup({ blurCancels: true })
  on.win.dispatch('blur')
  assert.deepEqual(on.calls, [['cancel', 'blur']])
})

test('detach removes every listener it added', () => {
  const { el, win, calls, detach } = setup()
  assert.ok(el.count() >= 5)
  assert.ok(win.count() >= 3)
  detach()
  assert.equal(el.count(), 0)
  assert.equal(win.count(), 0)
  el.dispatch('pointerdown', ptr())
  win.dispatch('blur')
  assert.equal(calls.length, 0)
})

test('works without a window (listens on the element only)', () => {
  const el = new FakeTarget(); const { g, calls } = fakeGestures()
  const saved = (globalThis as any).window
  delete (globalThis as any).window
  try {
    const detach = attach(el as any, g, { ctrlClickIsRight: false })
    el.dispatch('pointerdown', ptr())
    assert.equal(calls.length, 1)
    detach()
    assert.equal(el.count(), 0)
  } finally {
    if (saved !== undefined) (globalThis as any).window = saved
  }
})

test('integration with real gestures: ctrl+click drag and escape', () => {
  const el = new FakeTarget(); const win = new FakeTarget()
  let now = 0
  const g = createGestures({ now: () => now, setTimer: () => 0, clearTimer: () => {} })
  const seen: string[] = []
  g.on('drag', (e) => { seen.push(`${e.button}:${e.phase}:${e.cancelled ?? ''}`); return true })
  attach(el as any, g, { window: win as any, ctrlClickIsRight: true })
  el.dispatch('pointerdown', ptr({ ctrlKey: true, clientX: 0, clientY: 0 }))
  el.dispatch('pointermove', ptr({ ctrlKey: true, clientX: 30, clientY: 0 }))
  win.dispatch('keydown', { key: 'Escape', shiftKey: false, ctrlKey: true, altKey: false, metaKey: false })
  assert.deepEqual(seen, ['right:start:', 'right:end:true'])
})

const PTR = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']

test('listenCapture: pointer listeners are registered in the capture phase and removed with it', () => {
  const def = setup()
  for (const t of PTR) assert.equal(def.el.capFlag(t), false, t)
  const { el, win, calls, detach } = setup({ listenCapture: true })
  for (const t of PTR) assert.equal(el.capFlag(t), true, t)
  assert.equal(el.capFlag('contextmenu'), false)
  assert.equal(win.capFlag('keydown'), false)
  el.dispatch('pointerdown', ptr())
  assert.equal(calls.length, 1)
  detach()
  assert.equal(el.count(), 0)
  assert.equal(win.count(), 0)
})

test("track:'window': move/up/cancel go on the window, down and contextmenu stay on the element", () => {
  const { el, win, calls, detach } = setup({ track: 'window', listenCapture: true })
  assert.ok(el.listeners.get('pointerdown')!.size === 1 && el.listeners.get('contextmenu')!.size === 1)
  for (const t of ['pointermove', 'pointerup', 'pointercancel']) {
    assert.equal(el.listeners.get(t)?.size ?? 0, 0, t)
    assert.equal(win.capFlag(t), true, t)
  }
  el.dispatch('pointerdown', ptr())
  win.dispatch('pointermove', ptr({ clientX: 50 }))
  win.dispatch('pointerup', ptr({ clientX: 60 }))
  assert.deepEqual(calls.map((c) => c[0]), ['down', 'move', 'up'])
  detach()
  assert.equal(el.count(), 0)
  assert.equal(win.count(), 0)
})

test("track:'window' without listenCapture uses bubble listeners on the window", () => {
  const { win } = setup({ track: 'window' })
  assert.equal(win.capFlag('pointermove'), false)
})

test("track:'window' only forwards pointers that went down on the element", () => {
  const { el, win, calls } = setup({ track: 'window' })
  win.dispatch('pointermove', ptr())
  win.dispatch('pointerup', ptr())
  win.dispatch('pointercancel', ptr())
  assert.equal(calls.length, 0)
  el.dispatch('pointerdown', ptr({ pointerId: 3 }))
  win.dispatch('pointermove', ptr({ pointerId: 9 }))
  win.dispatch('pointermove', ptr({ pointerId: 3 }))
  win.dispatch('pointerup', ptr({ pointerId: 3 }))
  win.dispatch('pointermove', ptr({ pointerId: 3 }))   // already up
  win.dispatch('pointerup', ptr({ pointerId: 3 }))
  assert.deepEqual(calls.map((c) => c[0]), ['down', 'move', 'up'])
  el.dispatch('pointerdown', ptr({ pointerId: 4 }))
  win.dispatch('pointercancel', ptr({ pointerId: 4 }))
  win.dispatch('pointercancel', ptr({ pointerId: 4 }))
  assert.deepEqual(calls.slice(3).map((c) => c[0]), ['down', 'pointerCancel'])
})

test("track:'window' ignores a rejected or unknown-button pointerdown", () => {
  const { el, win, calls } = setup({ track: 'window', filter: (ev: any) => ev.target !== 'skip' })
  el.dispatch('pointerdown', ptr({ target: 'skip' }))
  el.dispatch('pointerdown', ptr({ button: 4 }))
  win.dispatch('pointermove', ptr())
  assert.equal(calls.length, 0)
})

test("track:'window' without a window falls back to the element", () => {
  const el = new FakeTarget(); const { g, calls } = fakeGestures()
  const saved = (globalThis as any).window
  delete (globalThis as any).window
  try {
    attach(el as any, g, { ctrlClickIsRight: false, track: 'window' })
    el.dispatch('pointermove', ptr())
    assert.equal(calls.length, 1)
  } finally {
    if (saved !== undefined) (globalThis as any).window = saved
  }
})
