import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createViewNav, checkViewConfig, resolveViewConfig, DEFAULT_VIEW, orbit, polarOf, planeHit, pickPlane, twoFingerPose, zoomAbout, panToKeep,
  type V3, type ViewCamera, type ViewNavOptions, type ViewPose,
} from '../src/view/index.ts'
import { checkConfig } from '../src/config.ts'

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l] }
const dist = (a: V3, b: V3) => Math.hypot(...sub(a, b))
const near = (a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-6) => {
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < eps, `${Array.from(a)} != ${Array.from(b)}`)
}

// ---- a pinhole camera on a 400×300 element, up = +y, focal 300 px ----
const W = 400
const H = 300
const F = 300
function basis(p: ViewPose) {
  const fwd = unit(sub(p.target, p.pos))
  const r = unit(cross(fwd, [0, 1, 0]))
  return { fwd, r, u: cross(r, fwd) }
}
/** Where a world point lands on screen (client px). */
function project(p: ViewPose, x: V3): [number, number] {
  const { fwd, r, u } = basis(p)
  const d = sub(x, p.pos)
  const z = dot(d, fwd)
  return [W / 2 + (F * dot(d, r)) / z, H / 2 - (F * dot(d, u)) / z]
}
function fakeCamera(start: ViewPose) {
  let pose = start
  const cam: ViewCamera & { set: number; stops: number } = {
    set: 0,
    stops: 0,
    pose: () => pose,
    setPose(p) { pose = p; cam.set++ },
    ray(x, y) {
      const { fwd, r, u } = basis(pose)
      const a = (x - W / 2) / F
      const b = -(y - H / 2) / F
      return { origin: pose.pos, dir: unit([fwd[0] + r[0] * a + u[0] * b, fwd[1] + r[1] * a + u[1] * b, fwd[2] + r[2] * a + u[2] * b]) }
    },
    // The ground (y = 0) under the pointer, else 10 units along the ray.
    anchor(x, y) {
      const { origin, dir } = cam.ray(x, y)
      return planeHit(origin, dir, [0, 0, 0], [0, 1, 0]) ?? [origin[0] + dir[0] * 10, origin[1] + dir[1] * 10, origin[2] + dir[2] * 10]
    },
    stop() { cam.stops++ },
  }
  return cam
}

class FakeTarget {
  listeners = new Map<string, Set<(ev: any) => void>>()
  clientHeight = H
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
  getBoundingClientRect() { return { height: H } }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
}

function setup(over: Partial<ViewNavOptions> = {}, start: ViewPose = { pos: [0, 10, 20], target: [0, 0, 0] }) {
  const el = new FakeTarget()
  const win = new FakeTarget()
  const cam = fakeCamera(start)
  let t = 0
  const frames: (() => void)[] = []
  const nav = createViewNav(el as unknown as HTMLElement, cam, {
    window: win as unknown as Window,
    now: () => t,
    frame: (cb) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } },
    ...over,
  })
  const ptr = (type: string, id: number, x: number, y: number, extra: Record<string, unknown> = {}) =>
    ({ pointerId: id, pointerType: 'mouse', button: 0, clientX: x, clientY: y, ...extra })
  const down = (id: number, x: number, y: number, extra: Record<string, unknown> = {}) => el.dispatch('pointerdown', ptr('down', id, x, y, extra))
  const move = (id: number, x: number, y: number, extra: Record<string, unknown> = {}) => { t += 16; return win.dispatch('pointermove', ptr('move', id, x, y, extra)) }
  const up = (id: number, x: number, y: number, extra: Record<string, unknown> = {}) => { t += 16; return win.dispatch('pointerup', ptr('up', id, x, y, extra)) }
  const runFrames = (n = 200) => { for (let i = 0; i < n && frames.length; i++) { t += 16; frames.shift()!() } }
  return { el, win, cam, nav, down, move, up, frames, runFrames, tick: (ms: number) => { t += ms } }
}

// ---- geometry ----

test('orbit: the pivot stays on screen, the distance to it too; the polar angle is bounded', () => {
  const p: ViewPose = { pos: [0, 10, 20], target: [0, 0, 0] }
  const pivot: V3 = [3, 0, -2]
  const s0 = project(p, pivot)
  const q = orbit(p, pivot, 0.4, 0.2)
  near(project(q, pivot), s0, 1e-6)
  near([dist(q.pos, pivot)], [dist(p.pos, pivot)])
  // straight down at most minPolar
  const top = orbit(p, [0, 0, 0], 0, -10, { minPolar: 0.1 })
  near([polarOf(top)], [0.1])
  const bottom = orbit(p, [0, 0, 0], 0, 10, { maxPolar: 2 })
  near([polarOf(bottom)], [2])
})

test('zoomAbout and panToKeep keep their point under the pointer', () => {
  const p: ViewPose = { pos: [0, 10, 20], target: [0, 0, 0] }
  const at: V3 = [2, 0, 1]
  const [np, nt] = zoomAbout(p.pos, p.target, at, -100)
  near(project({ pos: np, target: nt }, at), project(p, at), 1e-6)
  assert.ok(dist(np, at) < dist(p.pos, at))
  const fwd = unit(sub(p.target, p.pos))
  const dir = unit(sub([5, 0, 0], p.pos))
  const m = panToKeep(p.pos, dir, at, [-fwd[0], -fwd[1], -fwd[2]])
  const q: ViewPose = { pos: [p.pos[0] + m[0], p.pos[1] + m[1], p.pos[2] + m[2]], target: [p.target[0] + m[0], p.target[1] + m[1], p.target[2] + m[2]] }
  near(project(q, at), project(p, [5, 0, 0]), 1e-6)
})

test('twoFingerPose: the two points come back under the fingers (flat plane)', () => {
  const p: ViewPose = { pos: [0, 10, 20], target: [0, 0, 0] }
  const pl = pickPlane(unit(sub(p.target, p.pos)), [0, 0, 0])
  assert.equal(pl.kind, 'flat')
  const a: V3 = [-2, 0, 0]
  const b: V3 = [2, 0, 1]
  const cam = fakeCamera(p)
  const hitAt = (x: number, y: number) => { const r = cam.ray(x, y); return planeHit(r.origin, r.dir, pl.p0, pl.n)! }
  const [fa, fb] = [[150, 140], [260, 170]] as [number, number][]
  const ha = hitAt(...fa)
  const hb = hitAt(...fb)
  const r = twoFingerPose(p, { a, b }, { ha, hb }, pl)!
  near(project(r, a), fa, 1e-6)
  near(project(r, b), fb, 1e-6)
})

// ---- config ----

test('view config: defaults < layers, bad values ignored, warnings', () => {
  assert.deepEqual(resolveViewConfig(), DEFAULT_VIEW)
  const c = resolveViewConfig({ view: { drag: 'pan', inertiaMs: 0, padScroll: 'pan' } }, { view: { drag: 'spin', pinchGain: -1, rotateTurns: 2 } })
  assert.equal(c.drag, 'pan')
  assert.equal(c.inertiaMs, 0)
  assert.equal(c.padScroll, 'pan')
  assert.equal(c.pinchGain, DEFAULT_VIEW.pinchGain)
  assert.equal(c.rotateTurns, 2)
  assert.deepEqual(checkViewConfig({ view: { drag: 'rotate' } }), [])
  const w = checkViewConfig({ view: { drag: 'spin', nope: 1, wheelMs: 'x' } })
  assert.equal(w.length, 3)
  assert.deepEqual(checkConfig({ view: { drag: 'pan' } }), [])
})

// ---- the controller ----

test('a click within the tolerance never moves the view', () => {
  const s = setup()
  s.down(1, 200, 150)
  s.move(1, 203, 152)
  s.up(1, 203, 152)
  s.runFrames()
  assert.equal(s.cam.set, 0)
  assert.equal(s.nav.busy(), false)
})

test('left drag rotates about the point pressed; it stays on screen', () => {
  const s = setup({ retarget: false })
  const anchor = s.cam.anchor(250, 200)
  s.down(1, 250, 200)
  s.move(1, 280, 190)
  assert.deepEqual(s.nav.active(), { kind: 'drag', action: 'rotate', pointerIds: [1] })
  s.move(1, 320, 170)
  near(project(s.cam.pose(), anchor), [250, 200], 1e-6)
  assert.ok(s.cam.stops > 0)
})

test('right drag pans: the point pressed follows the pointer exactly', () => {
  const s = setup()
  const anchor = s.cam.anchor(180, 200)
  s.down(1, 180, 200, { button: 2 })
  s.move(1, 230, 180, { button: 2 })
  s.move(1, 260, 150, { button: 2 })
  assert.equal(s.nav.active()?.action, 'pan')
  near(project(s.cam.pose(), anchor), [260, 150], 1e-6)
})

test('retarget puts the target on the line of sight, at the depth of the point pressed', () => {
  const s = setup()
  const anchor = s.cam.anchor(300, 220)
  s.down(1, 300, 220, { button: 2 })
  s.move(1, 300, 230, { button: 2 })
  const p = s.cam.pose()
  const fwd = unit(sub(p.target, p.pos))
  near([dot(sub(anchor, p.pos), fwd)], [dot(sub(p.target, p.pos), fwd)], 1e-6)
})

test('drag: config pan by default, Shift swaps, swap() swaps, mid-gesture Shift restarts', () => {
  const s = setup({ config: { drag: 'pan' } })
  s.down(1, 200, 150)
  s.move(1, 220, 150)
  assert.equal(s.nav.active()?.action, 'pan')
  s.win.dispatch('keydown', { key: 'Shift', shiftKey: true })
  assert.equal(s.nav.active()?.action, 'rotate')
  s.win.dispatch('keyup', { key: 'Shift' })
  assert.equal(s.nav.active()?.action, 'pan')
  s.nav.swap(1)
  assert.equal(s.nav.active()?.action, 'rotate')
  s.up(1, 220, 150)
  const t = setup()
  t.down(2, 200, 150, { shiftKey: true })
  t.move(2, 220, 150, { shiftKey: true })
  assert.equal(t.nav.active()?.action, 'pan')
  const u = setup()
  u.down(3, 200, 150)
  u.nav.swap(3) // a long press before moving
  u.move(3, 220, 150)
  assert.equal(u.nav.active()?.action, 'pan')
})

test('allow vetoes a drag; the pointer stays ignored until released; cancel stops without coasting', () => {
  let ok = false
  const seen: string[] = []
  const s = setup({ allow: (g) => { seen.push(`${g.kind}:${g.action}:${g.button}`); return ok } })
  s.down(1, 200, 150)
  s.move(1, 230, 150)
  s.move(1, 260, 150)
  assert.equal(s.cam.set, 0)
  assert.deepEqual(seen, ['drag:rotate:0'])
  s.up(1, 260, 150)
  ok = true
  s.down(2, 200, 150)
  s.move(2, 230, 150)
  s.move(2, 260, 150)
  assert.ok(s.cam.set > 0)
  s.nav.cancel(2)
  const n = s.cam.set
  s.move(2, 300, 150)
  s.up(2, 300, 150)
  s.runFrames()
  assert.equal(s.cam.set, n)
  assert.equal(s.nav.busy(), false)
})

test('released while moving, a drag coasts and slows; a new press stops it', () => {
  const ends: string[] = []
  const s = setup({ onEnd: (e) => ends.push(e.kind) })
  s.down(1, 100, 150)
  for (let x = 110; x <= 200; x += 10) s.move(1, x, 150)
  s.up(1, 200, 150)
  assert.deepEqual(ends, ['drag'])
  assert.equal(s.nav.busy(), true)
  const n = s.cam.set
  s.frames.shift()!()
  assert.ok(s.cam.set > n)
  s.down(2, 50, 50)
  assert.equal(s.nav.busy(), false)
  assert.equal(s.frames.length, 0)
  // a release after a pause does not coast
  const t = setup()
  t.down(1, 100, 150)
  t.move(1, 150, 150)
  t.tick(200)
  t.up(1, 150, 150)
  assert.equal(t.nav.busy(), false)
  // inertiaMs 0: never
  const u = setup({ config: { inertiaMs: 0 } })
  u.down(1, 100, 150)
  for (let x = 110; x <= 200; x += 10) u.move(1, x, 150)
  u.up(1, 200, 150)
  assert.equal(u.nav.busy(), false)
})

test('coasting comes to rest', () => {
  const s = setup()
  s.down(1, 100, 150)
  for (let x = 110; x <= 200; x += 10) s.move(1, x, 150)
  s.up(1, 200, 150)
  s.runFrames(500)
  assert.equal(s.nav.busy(), false)
})

test('wheel: a trackpad zooms at once about the point under it, a mouse notch eases, ctrl pinches harder', () => {
  const s = setup()
  const at = s.cam.anchor(250, 200)
  const d0 = dist(s.cam.pose().pos, at)
  const e = s.el.dispatch('wheel', { clientX: 250, clientY: 200, deltaX: 0, deltaY: -10, deltaMode: 0 })
  assert.equal(e.prevented, true)
  const d1 = dist(s.cam.pose().pos, at)
  assert.ok(d1 < d0)
  near(project(s.cam.pose(), at), [250, 200], 1e-6)
  // a notch: nothing at once, then the frames bring it
  const n = s.cam.set
  s.el.dispatch('wheel', { clientX: 250, clientY: 200, deltaX: 0, deltaY: -100, deltaMode: 0 })
  assert.equal(s.cam.set, n)
  s.runFrames()
  assert.ok(dist(s.cam.pose().pos, at) < d1)
  near(project(s.cam.pose(), at), [250, 200], 1e-6)
  // ctrl: pinchGain times the delta
  const a = setup()
  const b = setup({ config: { pinchGain: 1 } })
  a.el.dispatch('wheel', { clientX: 200, clientY: 150, deltaX: 0, deltaY: -5, deltaMode: 0, ctrlKey: true })
  b.el.dispatch('wheel', { clientX: 200, clientY: 150, deltaX: 0, deltaY: -5, deltaMode: 0, ctrlKey: true })
  assert.ok(dist(a.cam.pose().pos, a.cam.pose().target) < dist(b.cam.pose().pos, b.cam.pose().target))
})

test('wheel: a fixed pivot zooms to it; padScroll pan moves; Shift elevates; allow can refuse', () => {
  const pivot: V3 = [1, 0, -1]
  const s = setup({ pivot: () => pivot })
  const sp = project(s.cam.pose(), pivot)
  s.el.dispatch('wheel', { clientX: 10, clientY: 10, deltaX: 0, deltaY: -20, deltaMode: 0 })
  near(project(s.cam.pose(), pivot), sp, 1e-6)
  const p = setup({ config: { padScroll: 'pan' } })
  const at = p.cam.anchor(200, 150)
  p.el.dispatch('wheel', { clientX: 200, clientY: 150, deltaX: 10, deltaY: 20, deltaMode: 0 })
  near(project(p.cam.pose(), at), [190, 130], 1e-6)
  const e = setup()
  const y0 = e.cam.pose().pos[1]
  e.el.dispatch('wheel', { clientX: 200, clientY: 150, deltaX: 0, deltaY: -100, deltaMode: 0, shiftKey: true })
  assert.ok(e.cam.pose().pos[1] > y0)
  const r = setup({ allow: () => false })
  const ev = r.el.dispatch('wheel', { clientX: 200, clientY: 150, deltaX: 0, deltaY: -10, deltaMode: 0 })
  assert.equal(ev.prevented, false)
  assert.equal(r.cam.set, 0)
})

test('two fingers: a gesture, then one finger lifted carries on as a drag', () => {
  const s = setup()
  const T = { pointerType: 'touch' }
  s.down(1, 150, 200, T)
  s.down(2, 250, 200, T)
  s.move(1, 130, 205, T)
  assert.equal(s.nav.active()?.kind, 'pin')
  s.move(2, 280, 190, T)
  assert.ok(s.cam.set > 0)
  s.up(2, 280, 190, T)
  assert.equal(s.nav.active()?.kind, 'drag')
  s.up(1, 120, 210, T)
  assert.equal(s.nav.active(), null)
})

test('two fingers: the held points follow the fingers exactly', () => {
  const s = setup()
  const T = { pointerType: 'touch' }
  s.down(1, 150, 200, T)
  s.down(2, 250, 200, T)
  s.move(1, 140, 200, T) // leaves the tolerance (12 px? no: 5 × 2.4 = 12)
  s.move(1, 130, 200, T) // past it: the gesture holds the points under (130, 200) and (250, 200)
  const pl = { p0: [0, 0, 0] as V3, n: [0, 1, 0] as V3 }
  const hit = (x: number, y: number) => { const r = s.cam.ray(x, y); return planeHit(r.origin, r.dir, pl.p0, pl.n)! }
  const a = hit(130, 200)
  const b = hit(250, 200)
  s.move(1, 110, 220, T)
  s.move(2, 290, 180, T)
  near(project(s.cam.pose(), a), [110, 220], 1e-6)
  near(project(s.cam.pose(), b), [290, 180], 1e-6)
})

test('three fingers pan by their centre; Safari rotation yaws about the point under it', () => {
  const s = setup()
  const T = { pointerType: 'touch' }
  s.down(1, 100, 100, T)
  s.down(2, 200, 100, T)
  s.down(3, 150, 200, T)
  assert.equal(s.nav.active()?.kind, 'multi')
  const c = s.cam.anchor(150, 400 / 3)
  s.move(1, 130, 120, T)
  s.move(2, 230, 120, T)
  s.move(3, 180, 220, T)
  near(project(s.cam.pose(), c), [180, 400 / 3 + 20], 1e-6)
  const r = setup()
  const at = r.cam.anchor(200, 150)
  r.el.dispatch('gesturestart', { rotation: 0, clientX: 200, clientY: 150 })
  r.el.dispatch('gesturechange', { rotation: 20, clientX: 200, clientY: 150 })
  near(project(r.cam.pose(), at), [200, 150], 1e-6)
  assert.ok(r.cam.set > 0)
  r.el.dispatch('gestureend', {})
  assert.equal(r.nav.busy(), false)
})

test('destroy removes every listener', () => {
  const s = setup()
  assert.ok(s.el.count() > 0 && s.win.count() > 0)
  s.nav.destroy()
  assert.equal(s.el.count(), 0)
  assert.equal(s.win.count(), 0)
})

test("two fingers 'zoom-pan': the centre keeps its point, spreading zooms in", () => {
  const s = setup({ config: { twoFingers: 'zoom-pan' } })
  const T = { pointerType: 'touch' }
  s.down(1, 150, 200, T)
  s.down(2, 250, 200, T)
  s.move(1, 135, 200, T)
  assert.equal(s.nav.active()?.kind, 'pin')
  const at = s.cam.anchor(192.5, 200)
  const d0 = dist(s.cam.pose().pos, at)
  s.move(2, 290, 210, T)
  s.move(1, 100, 210, T)
  near(project(s.cam.pose(), at), [195, 210], 1e-6)
  assert.ok(dist(s.cam.pose().pos, at) < d0)
  const o = setup({ config: { twoFingers: 'off' } })
  o.down(1, 150, 200, T)
  o.down(2, 250, 200, T)
  o.move(1, 100, 200, T)
  assert.equal(o.nav.active(), null)
  assert.equal(o.cam.set, 0)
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

// ---- the pivot of an orbit stays near what is looked at

test('rotate: a drag starting on a far ground point turns about the target, the scene stays in view', () => {
  // The camera looks 14 degrees below the horizon at a target 41 units away: the top of the canvas hits the ground far behind it.
  const start: ViewPose = { pos: [0, 10, 40], target: [0, 0, 0] }
  const s = setup({}, start)
  const far = s.cam.anchor(200, 90)
  assert.ok(dist(far, start.pos) > 3 * dist(start.target, start.pos), 'the point under the pointer is far away')
  s.down(1, 200, 90)
  s.move(1, 260, 90)
  near(s.cam.pose().target, start.target, 1e-6)
  near([dist(s.cam.pose().pos, start.target)], [dist(start.pos, start.target)], 1e-6)
  assert.ok(dist(s.cam.pose().pos, start.pos) > 1, 'it did turn')
  s.up(1, 260, 90)
})

test('rotate: a point under the pointer that is near enough is still the pivot', () => {
  const s = setup()
  const at = s.cam.anchor(120, 190)
  const held = project(s.cam.pose(), at)
  s.down(1, 120, 190)
  s.move(1, 180, 190)
  near(project(s.cam.pose(), at), held, 1e-6)
})
