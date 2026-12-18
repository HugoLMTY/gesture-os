import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlaneNav, type PlaneNavOptions, type PlaneView } from '../src/view/index.ts'

class FakeTarget {
  listeners = new Map<string, Set<(ev: any) => void>>()
  addEventListener(type: string, fn: (ev: any) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: (ev: any) => void) { this.listeners.get(type)?.delete(fn) }
  dispatch(type: string, ev: Record<string, unknown> = {}) {
    const e = { type, prevented: false, preventDefault() { this.prevented = true }, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...ev }
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(e)
    return e
  }
  // the element sits at (100, 50) in the window
  getBoundingClientRect() { return { left: 100, top: 50, width: 400, height: 300 } }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
}
const near = (a: number[], b: number[], eps = 1e-9) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < eps, `${a} != ${b}`))

function setup(over: Partial<PlaneNavOptions> = {}, v0: PlaneView = { x: 10, y: 20, k: 2 }) {
  const el = new FakeTarget()
  const win = new FakeTarget()
  let v = { ...v0 }
  let sets = 0
  let t = 0
  const frames: (() => void)[] = []
  const nav = createPlaneNav(el as unknown as HTMLElement, { get: () => v, set: (n) => { v = n; sets++ } }, {
    window: win as unknown as Window,
    now: () => t,
    frame: (cb) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } },
    ...over,
  })
  const ev = (id: number, x: number, y: number, extra: Record<string, unknown> = {}) => ({ pointerId: id, pointerType: 'mouse', button: 0, clientX: x + 100, clientY: y + 50, ...extra })
  return {
    el, win, nav, frames,
    view: () => v,
    sets: () => sets,
    /** where a world point is on the element now */
    screen: (w: [number, number]) => [w[0] * v.k + v.x, w[1] * v.k + v.y],
    world: (x: number, y: number): [number, number] => [(x - v.x) / v.k, (y - v.y) / v.k],
    down: (id: number, x: number, y: number, e = {}) => el.dispatch('pointerdown', ev(id, x, y, e)),
    move: (id: number, x: number, y: number, e = {}) => { t += 16; win.dispatch('pointermove', ev(id, x, y, e)) },
    up: (id: number, x: number, y: number, e = {}) => { t += 16; win.dispatch('pointerup', ev(id, x, y, e)) },
    wheel: (x: number, y: number, e: Record<string, unknown>) => el.dispatch('wheel', { clientX: x + 100, clientY: y + 50, deltaX: 0, deltaY: 0, deltaMode: 0, ...e }),
    run: (n = 300) => { for (let i = 0; i < n && frames.length; i++) { t += 16; frames.shift()!() } },
    tick: (ms: number) => { t += ms },
  }
}

test('plane: a click never moves; a drag keeps the point pressed under the pointer', () => {
  const s = setup()
  s.down(1, 100, 100); s.move(1, 103, 101); s.up(1, 103, 101)
  assert.equal(s.sets(), 0)
  const w = s.world(100, 100)
  s.down(2, 100, 100)
  s.move(2, 120, 90)
  s.move(2, 160, 70)
  near(s.screen(w), [160, 70])
  assert.deepEqual(s.nav.active(), { kind: 'drag', pointerIds: [2] })
})

test('plane: allow vetoes; released while moving it coasts; a press stops it; cancel does not coast', () => {
  let ok = false
  const s = setup({ allow: () => ok })
  s.down(1, 100, 100); s.move(1, 130, 100); s.up(1, 130, 100)
  assert.equal(s.sets(), 0)
  ok = true
  s.down(2, 100, 100)
  for (let x = 110; x <= 200; x += 10) s.move(2, x, 100)
  s.up(2, 200, 100)
  assert.equal(s.nav.busy(), true)
  const x0 = s.view().x
  s.frames.shift()!()
  assert.ok(s.view().x > x0)
  s.down(3, 0, 0)
  assert.equal(s.nav.busy(), false)
  s.up(3, 0, 0)
  s.down(4, 100, 100)
  for (let x = 110; x <= 200; x += 10) s.move(4, x, 100)
  s.nav.cancel(4)
  s.up(4, 200, 100)
  assert.equal(s.nav.busy(), false)
})

test('plane: two fingers keep the point under their centre and zoom with their spread', () => {
  const s = setup()
  const T = { pointerType: 'touch' }
  s.down(1, 100, 100, T)
  s.down(2, 200, 100, T)
  s.move(1, 85, 100, T)
  const w = s.world(142.5, 100)
  const k0 = s.view().k
  s.move(2, 240, 120, T)
  s.move(1, 60, 120, T)
  near(s.screen(w), [150, 120])
  near([s.view().k], [k0 * 180 / 115])
  s.up(2, 240, 120, T)
  assert.equal(s.nav.active()?.kind, 'drag')
})

test('plane: wheel zooms about the pointer like the 3D view; a notch eases; ctrl is stronger; Shift and padScroll pan; bounds', () => {
  const s = setup()
  const w = s.world(150, 120)
  s.wheel(150, 120, { deltaY: -10 })
  near([s.view().k], [2 * Math.pow(0.95, -10 / 25)])
  near(s.screen(w), [150, 120])
  const n = s.sets()
  s.wheel(150, 120, { deltaY: -100 })
  assert.equal(s.sets(), n)
  s.run()
  near(s.screen(w), [150, 120])
  near([s.view().k], [2 * Math.pow(0.95, -110 / 25)], 1e-6)
  const a = setup()
  a.wheel(0, 0, { deltaY: -5, ctrlKey: true })
  near([a.view().k], [2 * Math.pow(0.95, -40 / 25)])
  const b = setup()
  b.wheel(0, 0, { deltaY: 30, shiftKey: true })
  near([b.view().x, b.view().y, b.view().k], [-20, 20, 2])
  const c = setup({ config: { padScroll: 'pan' } })
  c.wheel(0, 0, { deltaX: 5, deltaY: 7 })
  near([c.view().x, c.view().y], [5, 13])
  const d = setup({ maxK: () => 2.5 })
  d.wheel(0, 0, { deltaY: -1000, ctrlKey: true })
  assert.equal(d.view().k, 2.5)
  const r = setup({ allow: () => false })
  assert.equal(r.wheel(0, 0, { deltaY: -10 }).prevented, false)
})

test('plane: destroy removes every listener', () => {
  const s = setup()
  s.nav.destroy()
  assert.equal(s.el.count() + s.win.count(), 0)
})

test('plane: each wheel event reports onStart and onEnd', () => {
  const seen: string[] = []
  const s = setup({ onStart: (k) => seen.push(`start:${k.kind}:${k.action}`), onEnd: (k) => seen.push(`end:${k.kind}`) })
  s.wheel(0, 0, { deltaY: -3 })
  s.wheel(0, 0, { deltaY: 3, shiftKey: true })
  assert.deepEqual(seen, ['start:wheel:zoom', 'end:wheel', 'start:wheel:pan', 'end:wheel'])
})

test('contextmenu: blocked on the surface, Shift and fields pass, option false disables', () => {
  const { el } = setup()
  assert.equal(el.dispatch('contextmenu', { target: {} }).prevented, true)
  assert.equal(el.dispatch('contextmenu', { target: {}, shiftKey: true }).prevented, false)
  assert.equal(el.dispatch('contextmenu', { target: { tagName: 'TEXTAREA' } }).prevented, false)
  assert.equal(setup({ preventContextMenu: false }).el.dispatch('contextmenu', { target: {} }).prevented, false)
})

test('contextmenu: the window blocks it during a drag and for menuGuardMs after, then lets go', () => {
  const t = setup()
  const menu = (ev: Record<string, unknown> = {}) => t.win.dispatch('contextmenu', { cancelable: true, target: {}, ...ev }).prevented
  assert.equal(menu(), false)
  t.down(1, 50, 50, { button: 2 })
  assert.equal(menu({ shiftKey: true }), false)
  assert.equal(menu({ cancelable: false }), false)
  assert.equal(menu({ target: { tagName: 'INPUT', type: 'text' } }), false)
  t.up(1, 200, 200, { button: 2 })
  t.tick(399)
  assert.equal(menu(), true)
  t.tick(2)
  assert.equal(menu(), false)
  const custom = setup({ menuGuardMs: 50 })
  custom.down(1, 50, 50); custom.up(1, 50, 50); custom.tick(60)
  assert.equal(custom.win.dispatch('contextmenu', { cancelable: true, target: {} }).prevented, false)
  const off = setup({ preventContextMenu: false })
  off.down(1, 50, 50)
  assert.equal(off.win.dispatch('contextmenu', { cancelable: true, target: {} }).prevented, false)
})

test('contextmenu: Shift + right click passes on the window and the element, held or within menuGuardMs after release', () => {
  const t = setup()
  const win = (ev: Record<string, unknown> = {}) => t.win.dispatch('contextmenu', { cancelable: true, target: {}, ...ev }).prevented
  const elm = (ev: Record<string, unknown> = {}) => t.el.dispatch('contextmenu', { cancelable: true, target: {}, ...ev }).prevented
  t.down(1, 50, 50, { button: 2 })
  assert.equal(win({ shiftKey: true }), false)
  assert.equal(elm({ shiftKey: true }), false)
  assert.equal(win(), true)
  assert.equal(elm(), true)
  t.up(1, 50, 50, { button: 2 })
  t.tick(100)
  assert.equal(win({ shiftKey: true }), false)
  assert.equal(win(), true)
})

test('contextmenu: listeners are removed on destroy', () => {
  const t = setup()
  assert.equal(t.el.listeners.get('contextmenu')!.size, 1)
  assert.equal(t.win.listeners.get('contextmenu')!.size, 1)
  t.nav.destroy()
  assert.equal(t.el.count(), 0)
  assert.equal(t.win.count(), 0)
})
