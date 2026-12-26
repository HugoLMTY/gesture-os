// gesture-os/view, the controller: every way to move a 3D view with a pointer, in one place and with one feel.
//
//  - one pointer (left button, one finger, pen): `drag` of the config (rotate or pan); right or middle button, Shift + left,
//    or a press the app swapped (`nav.swap(id)`, e.g. after a long press): the other one. A press only moves the view once
//    it leaves the click tolerance of the core press config, so clicks and taps never move it.
//  - two fingers: they hold the scene (`twoFingers: 'pin'`): drag moves, turning yaws, pinching zooms, all at once.
//  - three fingers or more: the scene follows their centre (pan).
//  - wheel: zoom about the point under the pointer (or the app's pivot); a trackpad pinch (ctrlKey) zooms; a trackpad
//    scroll zooms or pans (`padScroll`); Shift + wheel moves the view up or down. Safari's trackpad rotation yaws.
//
// One feel for all of them: during a gesture the view follows the pointer exactly (no smoothing, no lag); released while
// moving, a drag coasts and slows down (`inertiaMs`); a mouse wheel notch eases over `wheelMs`. Nothing else animates.
//
// The controller knows no renderer: the app gives a `ViewCamera` (read the pose, set it, the ray and the scene point under
// a pointer) and may veto any gesture (`allow`). It never calls preventDefault on pointer events; it does on the wheel and
// Safari gesture events it uses. Give the element `touch-action: none`.
import { DEFAULT_PRESS } from '../config.ts'
import { MENU_GUARD_MS, menuGuard } from '../menu-guard.ts'
import type { PressConfig } from '../types.ts'
import { DEFAULT_VIEW, resolveViewConfig, type DragAction, type ViewConfig } from './config.ts'
import {
  add, axisTarget, length, normalize, orbit, panToKeep, pickPlane, facingPlane, planeHit, scale, sub, twoFingerPose, yawAbout, zoomAbout,
  type Plane, type V3, type ViewPose,
} from './math.ts'

export interface ViewCamera {
  /** The camera now. */
  pose(): ViewPose
  /** Put the camera there at once (no transition of the app's own): `ray` must see the new pose right away. */
  setPose(p: ViewPose): void
  /** The ray under a point of the window (client coordinates); `dir` is a unit vector. */
  ray(x: number, y: number): { origin: V3; dir: V3 }
  /** The scene point a gesture holds when it starts at (x, y): the surface under it, or a sensible point when there is
   *  none (the last depth, the content's bubble: see `pivotInBubble`, `rayAtDepth`). A rotation does not turn about one
   *  farther than three times the camera-to-target distance: it turns about the target then. */
  anchor(x: number, y: number): V3
  /** Stop the app's own camera animation, if it has one (a gesture takes the camera from where it is). */
  stop?(): void
}

export type NavKind = 'drag' | 'pin' | 'multi' | 'wheel' | 'pad-rotate'
export type NavAction = DragAction | 'pin' | 'zoom' | 'elevate' | 'yaw'

/** A gesture about to start, for `allow`. */
export interface NavStart {
  kind: NavKind
  action: NavAction
  /** The pointer (drag) or pointers (pin, multi); none for the wheel. */
  pointerIds: number[]
  pointerType: string
  /** The DOM button of a drag (0 left, 1 middle, 2 right); -1 otherwise. */
  button: number
  x: number
  y: number
  native: Event
}

export interface ViewNavOptions {
  /** The view config, read at each gesture (a function: user settings may change). A partial one is completed. */
  config?: Partial<ViewConfig> | (() => Partial<ViewConfig>)
  /** The press tolerances (tapPx, touchFactor), read at each press. Default: the core defaults. */
  press?: Partial<PressConfig> | (() => Partial<PressConfig>)
  /** Veto: false and the gesture does not start (a drag stays ignored until its pointer is released). */
  allow?: (s: NavStart) => boolean
  /** A fixed pivot (a selection's centre): rotation, the wheel and Safari's rotation turn or zoom about it rather than the
   *  point under the pointer. null: the point under the pointer. */
  pivot?: () => V3 | null
  /** Before a gesture without a fixed pivot, the target is put on the line of sight at the depth of the point held, without
   *  the image moving (`axisTarget`): the camera's distance then means something. Default true. */
  retarget?: boolean
  /** The closest the wheel brings the camera to the point it zooms to before pushing through it. Default 2. */
  minDistance?: () => number
  /** The farthest the camera goes from its target. Default Infinity. */
  maxDistance?: () => number
  /** The world's up. Default +y. Two fingers' flat plane is always horizontal (+y). */
  up?: V3
  /** Register the element's listeners in the capture phase, to hear presses before the app's own listeners. Default false:
   *  an app listener that stops a press's propagation keeps it from the view (moves are heard on the window, bubble phase). */
  listenCapture?: boolean
  /** Block the native context menu on the element (Shift and editable fields pass), and on the window while a pointer is held
   *  and for `menuGuardMs` after (a right-drag may end outside). Default true. */
  preventContextMenu?: boolean
  /** Milliseconds the window keeps blocking `contextmenu` after a release. Default 400. */
  menuGuardMs?: number
  window?: Window
  /** Schedules `cb` for the next frame; returns a cancel function. Default requestAnimationFrame. */
  frame?: (cb: () => void) => () => void
  /** Milliseconds, monotonic. Default performance.now. */
  now?: () => number
  /** The pose changed (render a frame). */
  onChange?: () => void
  onStart?: (s: { kind: NavKind; action: NavAction }) => void
  onEnd?: (s: { kind: NavKind; action: NavAction }) => void
}

export interface ViewNav {
  /** A press's drag does the other action (on: true) or its own again; a drag under way restarts from where it is. */
  swap(pointerId: number, on?: boolean): void
  /** Stop the gesture of this pointer (or every gesture), at once and without coasting: the app took the pointer. The
   *  pointer stays ignored until it is released. */
  cancel(pointerId?: number): void
  /** Stop coasting and wheel easing, keep the gesture under way. */
  stop(): void
  /** A gesture is under way, or the view still coasts or eases. */
  busy(): boolean
  /** The gesture under way, or null. */
  active(): { kind: NavKind; action: NavAction; pointerIds: number[] } | null
  destroy(): void
}

interface Ptr { id: number; type: string; button: number; x0: number; y0: number; x: number; y: number; shift: boolean; swapped: boolean; refused: boolean }
interface Sample { t: number; x: number; y: number }
interface DragG { kind: 'drag' | 'multi'; ids: number[]; action: DragAction; button: number; type: string; pivot: V3; anchor: V3; n: V3; x: number; y: number; samples: Sample[] }
interface PinG { kind: 'pin'; ids: [number, number]; mode: 'pin' | 'zoom-pan'; started: boolean; plane: Plane | null; a: V3; b: V3; span: number }
type Gesture = DragG | PinG

const isTouch = (t: string) => t === 'touch'
/** An orbit does not turn about a point farther from the camera than this many times the camera-to-target distance. */
const MAX_PIVOT = 3
const TAU = Math.PI * 2

export function createViewNav(el: HTMLElement, camera: ViewCamera, opts: ViewNavOptions = {}): ViewNav {
  const win = opts.window ?? (globalThis as { window?: Window }).window
  const now = opts.now ?? (() => (globalThis.performance ? globalThis.performance.now() : Date.now()))
  const frame = opts.frame ?? ((cb: () => void) => {
    const g = globalThis as { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (h: number) => void }
    if (typeof g.requestAnimationFrame === 'function') { const h = g.requestAnimationFrame(cb); return () => g.cancelAnimationFrame?.(h) }
    const h = setTimeout(cb, 16)
    return () => clearTimeout(h)
  })
  const up: V3 = opts.up ?? [0, 1, 0]
  const retarget = opts.retarget ?? true
  const cfg = (): ViewConfig => {
    const c = typeof opts.config === 'function' ? opts.config() : opts.config
    return c ? resolveViewConfig({ view: c }) : { ...DEFAULT_VIEW }
  }
  const press = (): PressConfig => ({ ...DEFAULT_PRESS, ...(typeof opts.press === 'function' ? opts.press() : opts.press) })
  const tol = (type: string) => { const p = press(); return isTouch(type) || type === 'pen' ? p.tapPx * p.touchFactor : p.tapPx }
  const height = () => Math.max(1, el.clientHeight || el.getBoundingClientRect().height || 1)
  const changed = () => opts.onChange?.()

  const ptrs = new Map<number, Ptr>()
  let g: Gesture | null = null
  // Coasting after a release, and the wheel easing.
  let coast: { action: DragAction; pivot: V3; anchor: V3; n: V3; x: number; y: number; vx: number; vy: number } | null = null
  let wheelLeft = 0
  let wheelAt: V3 | null = null
  let lastWheel = -Infinity
  let padCur: [number, number] = [0, 0]
  let cancelFrame: (() => void) | null = null
  let lastFrame = 0

  // ---- pose helpers ----
  const fwdOf = (p: ViewPose) => normalize(sub(p.target, p.pos))
  function put(p: ViewPose) {
    camera.setPose(p)
    changed()
  }
  function maybeRetarget(at: V3) {
    if (!retarget) return
    const p = camera.pose()
    put({ pos: p.pos, target: axisTarget(p.pos, fwdOf(p), at) })
  }
  const fixedPivot = () => opts.pivot?.() ?? null
  /** The point an orbit turns about: the one under the pointer, or the target when that one is far behind what is looked
   *  at (the ground near the horizon), which would swing the whole scene out of view. */
  function orbitPoint(at: V3): V3 {
    const p = camera.pose()
    return length(sub(at, p.pos)) > MAX_PIVOT * length(sub(p.target, p.pos)) ? p.target : at
  }

  // ---- one pointer (or the centre of three fingers) ----
  function actionOf(p: Ptr, c: ViewConfig): DragAction {
    const other: DragAction = c.drag === 'rotate' ? 'pan' : 'rotate'
    let alt = p.button === 1 || p.button === 2
    if (p.button === 0 && p.shift && !isTouch(p.type)) alt = !alt
    if (p.swapped) alt = !alt
    return alt ? other : c.drag
  }
  function beginDrag(kind: 'drag' | 'multi', ids: number[], action: DragAction, x: number, y: number, button: number, type: string, ev: Event, x0 = x, y0 = y): boolean {
    if (opts.allow && !opts.allow({ kind, action, pointerIds: ids, pointerType: type, button, x: x0, y: y0, native: ev })) return false
    stopAnim()
    camera.stop?.()
    const fixed = action === 'rotate' ? fixedPivot() : null
    const under = camera.anchor(x0, y0)
    const anchor = action === 'rotate' && !fixed ? orbitPoint(under) : under
    if (!fixed) maybeRetarget(anchor)
    const n = facingPlane(fwdOf(camera.pose()), anchor).n
    g = { kind, ids, action, button, type, pivot: fixed ?? anchor, anchor, n, x: x0, y: y0, samples: [{ t: now(), x: x0, y: y0 }] }
    opts.onStart?.({ kind, action })
    stepDrag(g, x, y)
    return true
  }
  function stepDrag(d: DragG, x: number, y: number) {
    const dx = x - d.x
    const dy = y - d.y
    d.x = x
    d.y = y
    const t = now()
    d.samples.push({ t, x, y })
    while (d.samples.length > 2 && t - d.samples[0].t > 100) d.samples.shift()
    if (!dx && !dy) return
    move(d.action, d.pivot, d.anchor, d.n, x, y, dx, dy)
  }
  /** One step of a drag or of its coasting: rotate by (dx, dy), or pan so `anchor` sits under (x, y). */
  function move(action: DragAction, pivot: V3, anchor: V3, n: V3, x: number, y: number, dx: number, dy: number) {
    const c = cfg()
    const p = camera.pose()
    if (action === 'rotate') {
      const k = (TAU * c.rotateTurns) / height()
      const deg = Math.PI / 180
      put(orbit(p, pivot, -dx * k, -dy * k, { up, minPolar: c.minPolarDeg * deg, maxPolar: c.maxPolarDeg * deg }))
    } else {
      const r = camera.ray(x, y)
      const t = panToKeep(p.pos, r.dir, anchor, n)
      if (t[0] || t[1] || t[2]) put({ pos: add(p.pos, t), target: add(p.target, t) })
    }
  }
  function endDrag(coastToo: boolean) {
    if (!g || g.kind === 'pin') return
    const d = g
    g = null
    const c = cfg()
    const t = now()
    const last = d.samples[d.samples.length - 1]
    const first = d.samples.find((s) => t - s.t <= 100) ?? d.samples[0]
    const span = last.t - first.t
    if (coastToo && c.inertiaMs > 0 && span > 0 && t - last.t < 50) {
      const vx = (last.x - first.x) / span
      const vy = (last.y - first.y) / span
      if (Math.hypot(vx, vy) > 0.05) {
        coast = { action: d.action, pivot: d.pivot, anchor: d.anchor, n: d.n, x: d.x, y: d.y, vx, vy }
        schedule()
      }
    }
    opts.onEnd?.({ kind: d.kind, action: d.action })
  }
  function centre(ids: number[]): [number, number] {
    let x = 0
    let y = 0
    for (const id of ids) { const p = ptrs.get(id)!; x += p.x; y += p.y }
    return [x / ids.length, y / ids.length]
  }

  // ---- two fingers ----
  function hit(f: Ptr, pl: Plane): V3 | null {
    const r = camera.ray(f.x, f.y)
    return planeHit(r.origin, r.dir, pl.p0, pl.n)
  }
  function holdPin(pin: PinG): boolean {
    const [fa, fb] = [ptrs.get(pin.ids[0])!, ptrs.get(pin.ids[1])!]
    const p = camera.pose()
    const fwd = fwdOf(p)
    const anchor = camera.anchor((fa.x + fb.x) / 2, (fa.y + fb.y) / 2)
    if (retarget) { put({ pos: p.pos, target: axisTarget(p.pos, fwd, anchor) }) }
    if (pin.mode === 'zoom-pan') {
      pin.plane = facingPlane(fwd, anchor)
      pin.a = anchor
      pin.span = Math.max(1, Math.hypot(fa.x - fb.x, fa.y - fb.y))
      return true
    }
    let pl = pickPlane(fwd, anchor, cfg().grazingDeg)
    let a = hit(fa, pl)
    let b = hit(fb, pl)
    if (pl.kind === 'flat' && (!a || !b)) { pl = facingPlane(fwd, anchor); a = hit(fa, pl); b = hit(fb, pl) }
    if (!a || !b) return false
    pin.plane = pl
    pin.a = a
    pin.b = b
    return true
  }
  function stepPin(pin: PinG) {
    const pl = pin.plane
    if (!pl) return
    if (pin.mode === 'zoom-pan') {
      // The centre keeps the point it held under it, the spread zooms about that point.
      const [fa, fb] = [ptrs.get(pin.ids[0])!, ptrs.get(pin.ids[1])!]
      const span = Math.max(1, Math.hypot(fa.x - fb.x, fa.y - fb.y))
      let p = camera.pose()
      const r = camera.ray((fa.x + fb.x) / 2, (fa.y + fb.y) / 2)
      const m = panToKeep(p.pos, r.dir, pin.a, pl.n)
      p = { pos: add(p.pos, m), target: add(p.target, m) }
      const k = pin.span / span
      pin.span = span
      const at = pin.a
      const z = (v: V3): V3 => add(at, scale(sub(v, at), k))
      const next = { pos: z(p.pos), target: z(p.target) }
      const d = length(sub(next.pos, next.target))
      const ok = d >= (opts.minDistance?.() ?? 0) && d <= (opts.maxDistance?.() ?? Infinity)
      put(ok ? next : p)
      return
    }
    const ha = hit(ptrs.get(pin.ids[0])!, pl)
    const hb = hit(ptrs.get(pin.ids[1])!, pl)
    if (!ha || !hb) return
    const c = cfg()
    const r = twoFingerPose(camera.pose(), { a: pin.a, b: pin.b }, { ha, hb }, pl, { kMin: c.pinKMin, kMax: c.pinKMax })
    if (!r) return
    const d = length(sub(r.pos, r.target))
    const min = opts.minDistance?.() ?? 0
    const max = opts.maxDistance?.() ?? Infinity
    if (!(d >= min && d <= max)) return
    put(r)
  }
  function endPin() {
    if (!g || g.kind !== 'pin') return
    const started = g.started
    g = null
    if (started) opts.onEnd?.({ kind: 'pin', action: 'pin' })
  }

  // ---- frames: coasting and wheel easing ----
  function schedule() {
    if (cancelFrame) return
    lastFrame = now()
    cancelFrame = frame(tick)
  }
  function tick() {
    cancelFrame = null
    const t = now()
    const dt = Math.max(1, Math.min(64, t - lastFrame))
    lastFrame = t
    const c = cfg()
    if (coast) {
      const k = coast
      const dx = k.vx * dt
      const dy = k.vy * dt
      k.x += dx
      k.y += dy
      move(k.action, k.pivot, k.anchor, k.n, k.x, k.y, dx, dy)
      const decay = Math.exp(-dt / Math.max(1, c.inertiaMs))
      k.vx *= decay
      k.vy *= decay
      if (Math.hypot(k.vx, k.vy) < 0.01) coast = null
    }
    if (wheelLeft && wheelAt) {
      const part = Math.abs(wheelLeft) < 0.5 ? wheelLeft : wheelLeft * (1 - Math.exp(-dt / Math.max(1, c.wheelMs)))
      wheelLeft -= part
      zoomBy(part, c)
    }
    if (coast || wheelLeft) { lastFrame = t; cancelFrame = frame(tick) }
  }
  function stopAnim() {
    coast = null
    wheelLeft = 0
    cancelFrame?.()
    cancelFrame = null
  }

  // ---- the wheel ----
  function zoomBy(dy: number, c: ViewConfig) {
    if (!wheelAt || !dy) return
    const p = camera.pose()
    const [np, nt, na] = zoomAbout(p.pos, p.target, wheelAt, dy, opts.minDistance?.() ?? 2, c.wheelStep || 25)
    const max = opts.maxDistance?.() ?? Infinity
    if (dy > 0 && length(sub(np, nt)) > max) return
    wheelAt = na
    put({ pos: np, target: nt })
  }
  const onWheel = (e: WheelEvent) => {
    if (e.metaKey) return
    const c = cfg()
    const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1
    const main = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * px
    const action: NavAction = e.shiftKey && !e.ctrlKey ? 'elevate' : !e.ctrlKey && c.padScroll === 'pan' ? 'pan' : 'zoom'
    if (opts.allow && !opts.allow({ kind: 'wheel', action, pointerIds: [], pointerType: 'mouse', button: -1, x: e.clientX, y: e.clientY, native: e })) return
    e.preventDefault()
    coast = null
    camera.stop?.()
    const t = now()
    const fresh = t - lastWheel > c.idleMs || !wheelAt
    lastWheel = t
    if (action === 'elevate') {
      const p = camera.pose()
      const m = scale(up, -main * length(sub(p.pos, p.target)) * c.elevateRate)
      put({ pos: add(p.pos, m), target: add(p.target, m) })
      wheelAt = null
      return
    }
    const fixed = fixedPivot()
    if (fresh || fixed) {
      wheelLeft = 0
      wheelAt = fixed ?? camera.anchor(e.clientX, e.clientY)
      padCur = [e.clientX, e.clientY]
      if (!fixed && fresh) maybeRetarget(wheelAt)
    }
    if (action === 'pan') {
      padCur = [padCur[0] - e.deltaX * px, padCur[1] - e.deltaY * px]
      const p = camera.pose()
      const r = camera.ray(padCur[0], padCur[1])
      const m = panToKeep(p.pos, r.dir, wheelAt!, facingPlane(fwdOf(p), wheelAt!).n)
      if (m[0] || m[1] || m[2]) put({ pos: add(p.pos, m), target: add(p.target, m) })
      return
    }
    if (e.ctrlKey) { zoomBy(e.deltaY * px * c.pinchGain, c); return }
    // A mouse notch (big, or counted in lines) eases; a trackpad's stream of small deltas follows at once.
    if (c.wheelMs > 0 && (e.deltaMode !== 0 || Math.abs(main) >= 50)) { wheelLeft += main; schedule() }
    else zoomBy(main, c)
  }

  // ---- Safari's trackpad rotation (gesturestart / gesturechange / gestureend) ----
  type PadGesture = Event & { rotation?: number; clientX?: number; clientY?: number }
  let padRot: { at: V3; last: number } | null = null
  const fingersDown = () => [...ptrs.values()].some((p) => isTouch(p.type))
  const onGestureStart = (ev: Event) => {
    const e = ev as PadGesture
    e.preventDefault()
    padRot = null
    if (fingersDown()) return
    const x = e.clientX ?? 0
    const y = e.clientY ?? 0
    if (opts.allow && !opts.allow({ kind: 'pad-rotate', action: 'yaw', pointerIds: [], pointerType: 'mouse', button: -1, x, y, native: e })) return
    stopAnim()
    camera.stop?.()
    padRot = { at: fixedPivot() ?? orbitPoint(camera.anchor(x, y)), last: e.rotation ?? 0 }
    opts.onStart?.({ kind: 'pad-rotate', action: 'yaw' })
  }
  const onGestureChange = (ev: Event) => {
    const e = ev as PadGesture
    e.preventDefault()
    if (!padRot || fingersDown()) return
    const r = e.rotation ?? 0
    const d = ((r - padRot.last) * Math.PI) / 180
    padRot.last = r
    if (!d) return
    const p = camera.pose()
    put({ pos: yawAbout(p.pos, padRot.at, -d), target: yawAbout(p.target, padRot.at, -d) })
  }
  const onGestureEnd = (ev: Event) => {
    ev.preventDefault()
    if (padRot) opts.onEnd?.({ kind: 'pad-rotate', action: 'yaw' })
    padRot = null
  }

  // ---- pointers ----
  const touches = () => [...ptrs.values()].filter((p) => isTouch(p.type))
  const onDown = (e: PointerEvent) => {
    if (e.button > 2) return
    stopAnim()
    const p: Ptr = { id: e.pointerId, type: e.pointerType || 'mouse', button: e.button, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, shift: e.shiftKey && !e.altKey, swapped: false, refused: false }
    ptrs.set(p.id, p)
    if (!isTouch(p.type)) return
    const fingers = touches()
    const c = cfg()
    if (fingers.length === 2 && c.twoFingers !== 'off') {
      // The second finger: a drag under way stops where it is; the two fingers may become one gesture.
      if (g?.kind === 'drag') endDrag(false)
      g = { kind: 'pin', ids: [fingers[0].id, fingers[1].id], mode: c.twoFingers, started: false, plane: null, a: [0, 0, 0], b: [0, 0, 0], span: 1 }
    } else if (fingers.length >= 3) {
      if (g?.kind === 'pin') endPin()
      else if (g) endDrag(false)
      const ids = fingers.map((f) => f.id)
      const [x, y] = centre(ids)
      beginDrag('multi', ids, 'pan', x, y, -1, 'touch', e)
    }
  }
  const onMove = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId)
    if (!p) return
    p.x = e.clientX
    p.y = e.clientY
    if (g?.kind === 'pin') {
      if (!g.ids.includes(p.id)) return
      if (!g.started) {
        const t = tol('touch')
        const out = g.ids.some((id) => { const f = ptrs.get(id)!; return Math.hypot(f.x - f.x0, f.y - f.y0) > t })
        if (!out) return
        const [x, y] = centre(g.ids)
        if (opts.allow && !opts.allow({ kind: 'pin', action: 'pin', pointerIds: [...g.ids], pointerType: 'touch', button: -1, x, y, native: e })) { g = null; for (const id of [...ptrs.keys()]) ptrs.get(id)!.refused = true; return }
        stopAnim()
        camera.stop?.()
        if (!holdPin(g)) { g = null; return }
        g.started = true
        opts.onStart?.({ kind: 'pin', action: 'pin' })
        return
      }
      stepPin(g)
      return
    }
    if (g?.kind === 'multi') {
      if (!g.ids.includes(p.id)) return
      const [x, y] = centre(g.ids)
      stepDrag(g, x, y)
      return
    }
    if (g?.kind === 'drag') {
      if (g.ids[0] === p.id) stepDrag(g, p.x, p.y)
      return
    }
    if (p.refused || ptrs.size !== 1) return
    if (Math.hypot(p.x - p.x0, p.y - p.y0) <= tol(p.type)) return
    if (!beginDrag('drag', [p.id], actionOf(p, cfg()), p.x, p.y, p.button, p.type, e, p.x0, p.y0)) p.refused = true
  }
  const onUp = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId)
    if (!p) return
    ptrs.delete(p.id)
    menu.release()
    if (g?.kind === 'pin' && g.ids.includes(p.id)) {
      const was = g.started
      endPin()
      // One finger left: it carries on with its own drag from where it is (no jump, no tolerance to cross again).
      const rest = touches()
      if (was && rest.length === 1 && e.type === 'pointerup' && !rest[0].refused) {
        const f = rest[0]
        if (!beginDrag('drag', [f.id], actionOf(f, cfg()), f.x, f.y, f.button, f.type, e)) f.refused = true
      }
      return
    }
    if ((g?.kind === 'drag' || g?.kind === 'multi') && g.ids.includes(p.id)) {
      if (g.kind === 'multi') {
        const rest = g.ids.filter((id) => ptrs.has(id))
        endDrag(false)
        if (rest.length >= 3) { const [x, y] = centre(rest); beginDrag('multi', rest, 'pan', x, y, -1, 'touch', e) }
        return
      }
      endDrag(e.type === 'pointerup')
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Shift') return
    const shift = e.type === 'keydown'
    for (const p of ptrs.values()) if (!isTouch(p.type)) p.shift = shift && !e.altKey
    if (g?.kind !== 'drag' || g.button !== 0 || isTouch(g.type)) return
    const p = ptrs.get(g.ids[0])
    if (!p) return
    const next = actionOf(p, cfg())
    if (next !== g.action) restart(p, next, e)
  }
  function restart(p: Ptr, action: DragAction, ev: Event) {
    endDrag(false)
    if (!beginDrag('drag', [p.id], action, p.x, p.y, p.button, p.type, ev)) p.refused = true
  }
  const onBlur = () => cancel()

  function cancel(pointerId?: number) {
    if (pointerId === undefined) {
      stopAnim()
      if (g?.kind === 'pin') endPin()
      else endDrag(false)
      for (const p of ptrs.values()) p.refused = true
      return
    }
    const p = ptrs.get(pointerId)
    if (p) p.refused = true
    if (!g || !g.ids.includes(pointerId)) return
    if (g.kind === 'pin') endPin()
    else endDrag(false)
  }

  const menu = menuGuard(el, win, { prevent: opts.preventContextMenu ?? true, ms: opts.menuGuardMs ?? MENU_GUARD_MS, now, held: () => ptrs.size > 0 })
  const cap = opts.listenCapture ?? false
  const bindings: [EventTarget, string, (ev: never) => void, AddEventListenerOptions][] = [
    [el, 'pointerdown', onDown, { capture: cap }],
    [el, 'wheel', onWheel, { capture: cap, passive: false }],
    [el, 'gesturestart', onGestureStart, { capture: cap }],
    [el, 'gesturechange', onGestureChange, { capture: cap }],
    [el, 'gestureend', onGestureEnd, { capture: cap }],
  ]
  const moveTarget: EventTarget = win ?? el
  // Moves are heard in the bubble phase: an app listener that stops a move's propagation hides it (a press it holds still).
  // Releases are heard in the capture phase: a pointer is never left behind.
  bindings.push([moveTarget, 'pointermove', onMove, {}], [moveTarget, 'pointerup', onUp, { capture: true }], [moveTarget, 'pointercancel', onUp, { capture: true }])
  bindings.push(...menu.bindings)
  if (win) bindings.push([win, 'keydown', onKey, {}], [win, 'keyup', onKey, {}], [win, 'blur', onBlur, {}])
  for (const [t, type, fn, o] of bindings) t.addEventListener(type, fn as EventListener, o)

  return {
    swap(pointerId, on = true) {
      const p = ptrs.get(pointerId)
      if (!p || p.swapped === on) return
      p.swapped = on
      if (g?.kind === 'drag' && g.ids[0] === pointerId) {
        const next = actionOf(p, cfg())
        if (next !== g.action) restart(p, next, new Event('swap'))
      }
    },
    cancel,
    stop: stopAnim,
    busy: () => !!g && (g.kind !== 'pin' || g.started) || !!coast || !!wheelLeft || !!padRot,
    active: () => (g && (g.kind !== 'pin' || g.started) ? { kind: g.kind, action: g.kind === 'pin' ? 'pin' : g.action, pointerIds: [...g.ids] } : padRot ? { kind: 'pad-rotate', action: 'yaw', pointerIds: [] } : null),
    destroy() {
      stopAnim()
      for (const [t, type, fn, o] of bindings) t.removeEventListener(type, fn as EventListener, o)
      ptrs.clear()
      g = null
    },
  }
}

