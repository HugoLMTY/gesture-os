// gesture-os/view, the flat counterpart of createViewNav: move and zoom a 2D plan (a schematic, a map, a canvas) with the
// same feel as a 3D view. The app owns the transform `{ x, y, k }` (screen = world × k + (x, y), in the element's own
// pixels) and gives `get` / `set`; the controller turns pointers, the wheel and trackpad gestures into new transforms.
//
//  - one pointer: pans, the point pressed stays exactly under it (once it leaves the core click tolerance; `allow` decides
//    whether this press pans at all: the app may use it to drag an item instead);
//  - two fingers: their centre keeps its point, their spread zooms;
//  - wheel: zooms about the pointer (0.95 per `wheelStep` of deltaY, like the 3D view), ctrlKey (trackpad pinch) `pinchGain`
//    times stronger; Shift + wheel pans sideways; a trackpad scroll zooms or pans (`padScroll`).
//
// One feel: exact follow during a gesture, coasting after a pan is released (`inertiaMs`), a mouse wheel notch eases over
// `wheelMs`. Listeners: presses on the element (bubble phase unless `listenCapture`), moves on the window (bubble), releases
// on the window (capture), like createViewNav.
import { DEFAULT_PRESS } from '../config.ts'
import { MENU_GUARD_MS, menuGuard } from '../menu-guard.ts'
import type { PressConfig } from '../types.ts'
import { DEFAULT_VIEW, resolveViewConfig, type ViewConfig } from './config.ts'

export interface PlaneView { x: number; y: number; k: number }
export interface PlaneCamera {
  get(): PlaneView
  set(v: PlaneView): void
}
export type PlaneNavKind = 'drag' | 'pinch' | 'wheel'
export interface PlaneStart {
  kind: PlaneNavKind
  action: 'pan' | 'zoom'
  pointerIds: number[]
  pointerType: string
  /** The DOM button of a drag; -1 otherwise. */
  button: number
  /** In the element's pixels. */
  x: number
  y: number
  native: Event
}
export interface PlaneNavOptions {
  config?: Partial<ViewConfig> | (() => Partial<ViewConfig>)
  press?: Partial<PressConfig> | (() => Partial<PressConfig>)
  allow?: (s: PlaneStart) => boolean
  /** Zoom bounds. Default 0.05 and 20. */
  minK?: () => number
  maxK?: () => number
  listenCapture?: boolean
  /** Block the native context menu on the element (Shift and editable fields pass), and on the window while a pointer is held
   *  and for `menuGuardMs` after (a right-drag may end outside). Default true. */
  preventContextMenu?: boolean
  /** Milliseconds the window keeps blocking `contextmenu` after a release. Default 400. */
  menuGuardMs?: number
  window?: Window
  frame?: (cb: () => void) => () => void
  now?: () => number
  onChange?: (v: PlaneView) => void
  onStart?: (s: { kind: PlaneNavKind; action: 'pan' | 'zoom' }) => void
  onEnd?: (s: { kind: PlaneNavKind; action: 'pan' | 'zoom' }) => void
}
export interface PlaneNav {
  /** Stop the gesture of this pointer (or every gesture) at once, without coasting; the pointer stays ignored until released. */
  cancel(pointerId?: number): void
  /** Stop coasting and wheel easing. */
  stop(): void
  busy(): boolean
  active(): { kind: PlaneNavKind; pointerIds: number[] } | null
  /** Zoom by `factor` about a point of the element (px), at once: buttons, keys. */
  zoomBy(factor: number, x: number, y: number): void
  destroy(): void
}

interface Ptr { id: number; type: string; button: number; x0: number; y0: number; x: number; y: number; refused: boolean }
type G =
  | { kind: 'drag'; id: number; wx: number; wy: number; samples: { t: number; x: number; y: number }[] }
  | { kind: 'pinch'; ids: [number, number]; started: boolean; wx: number; wy: number; d0: number; k0: number }

export function createPlaneNav(el: HTMLElement, plane: PlaneCamera, opts: PlaneNavOptions = {}): PlaneNav {
  const win = opts.window ?? (globalThis as { window?: Window }).window
  const now = opts.now ?? (() => (globalThis.performance ? globalThis.performance.now() : Date.now()))
  const frame = opts.frame ?? ((cb: () => void) => {
    const g = globalThis as { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (h: number) => void }
    if (typeof g.requestAnimationFrame === 'function') { const h = g.requestAnimationFrame(cb); return () => g.cancelAnimationFrame?.(h) }
    const h = setTimeout(cb, 16)
    return () => clearTimeout(h)
  })
  const cfg = (): ViewConfig => {
    const c = typeof opts.config === 'function' ? opts.config() : opts.config
    return c ? resolveViewConfig({ view: c }) : { ...DEFAULT_VIEW }
  }
  const press = (): PressConfig => ({ ...DEFAULT_PRESS, ...(typeof opts.press === 'function' ? opts.press() : opts.press) })
  const tol = (type: string) => { const p = press(); return type === 'touch' || type === 'pen' ? p.tapPx * p.touchFactor : p.tapPx }
  const minK = () => opts.minK?.() ?? 0.05
  const maxK = () => opts.maxK?.() ?? 20
  const clampK = (k: number) => Math.min(maxK(), Math.max(minK(), k))
  const local = (cx: number, cy: number): [number, number] => { const r = el.getBoundingClientRect(); return [cx - r.left, cy - r.top] }

  const ptrs = new Map<number, Ptr>()
  let g: G | null = null
  let coast: { vx: number; vy: number } | null = null
  let wheelLeft = 0
  let wheelAt: [number, number] = [0, 0]
  let cancelFrame: (() => void) | null = null
  let lastFrame = 0

  function put(v: PlaneView) {
    plane.set(v)
    opts.onChange?.(v)
  }
  /** The world point under (x, y) of the element now. */
  const world = (x: number, y: number): [number, number] => { const v = plane.get(); return [(x - v.x) / v.k, (y - v.y) / v.k] }
  function zoomAt(x: number, y: number, k: number) {
    const v = plane.get()
    const nk = clampK(k)
    if (nk === v.k) return
    const [wx, wy] = [(x - v.x) / v.k, (y - v.y) / v.k]
    put({ k: nk, x: x - wx * nk, y: y - wy * nk })
  }
  const stepFactor = (dy: number, c: ViewConfig) => Math.pow(0.95, dy / (c.wheelStep || 25))

  // ---- frames ----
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
      const v = plane.get()
      put({ ...v, x: v.x + coast.vx * dt, y: v.y + coast.vy * dt })
      const decay = Math.exp(-dt / Math.max(1, c.inertiaMs))
      coast.vx *= decay
      coast.vy *= decay
      if (Math.hypot(coast.vx, coast.vy) < 0.01) coast = null
    }
    if (wheelLeft) {
      const part = Math.abs(wheelLeft) < 0.5 ? wheelLeft : wheelLeft * (1 - Math.exp(-dt / Math.max(1, c.wheelMs)))
      wheelLeft -= part
      zoomAt(wheelAt[0], wheelAt[1], plane.get().k * stepFactor(part, c))
    }
    if (coast || wheelLeft) { lastFrame = t; cancelFrame = frame(tick) }
  }
  function stopAnim() {
    coast = null
    wheelLeft = 0
    cancelFrame?.()
    cancelFrame = null
  }

  // ---- pointers ----
  const touches = () => [...ptrs.values()].filter((p) => p.type === 'touch')
  function beginDrag(p: Ptr, ev: Event, fromStart: boolean): boolean {
    const [x, y] = fromStart ? [p.x0, p.y0] : [p.x, p.y]
    if (opts.allow && !opts.allow({ kind: 'drag', action: 'pan', pointerIds: [p.id], pointerType: p.type, button: p.button, x, y, native: ev })) return false
    stopAnim()
    const [wx, wy] = world(x, y)
    g = { kind: 'drag', id: p.id, wx, wy, samples: [{ t: now(), x: p.x, y: p.y }] }
    opts.onStart?.({ kind: 'drag', action: 'pan' })
    stepDrag(g, p)
    return true
  }
  function stepDrag(d: Extract<G, { kind: 'drag' }>, p: Ptr) {
    const t = now()
    d.samples.push({ t, x: p.x, y: p.y })
    while (d.samples.length > 2 && t - d.samples[0].t > 100) d.samples.shift()
    const v = plane.get()
    const x = p.x - d.wx * v.k
    const y = p.y - d.wy * v.k
    if (x !== v.x || y !== v.y) put({ k: v.k, x, y })
  }
  function endDrag(coastToo: boolean) {
    if (g?.kind !== 'drag') return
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
      if (Math.hypot(vx, vy) > 0.05) { coast = { vx, vy }; schedule() }
    }
    opts.onEnd?.({ kind: 'drag', action: 'pan' })
  }
  function holdPinch(pg: Extract<G, { kind: 'pinch' }>) {
    const [a, b] = [ptrs.get(pg.ids[0])!, ptrs.get(pg.ids[1])!]
    const [wx, wy] = world((a.x + b.x) / 2, (a.y + b.y) / 2)
    pg.wx = wx
    pg.wy = wy
    pg.d0 = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    pg.k0 = plane.get().k
  }
  function stepPinch(pg: Extract<G, { kind: 'pinch' }>) {
    const [a, b] = [ptrs.get(pg.ids[0])!, ptrs.get(pg.ids[1])!]
    const k = clampK((pg.k0 * Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))) / pg.d0)
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    put({ k, x: mx - pg.wx * k, y: my - pg.wy * k })
  }
  function endPinch() {
    if (g?.kind !== 'pinch') return
    const started = g.started
    g = null
    if (started) opts.onEnd?.({ kind: 'pinch', action: 'zoom' })
  }

  const onDown = (e: PointerEvent) => {
    if (e.button > 2) return
    stopAnim()
    const [x, y] = local(e.clientX, e.clientY)
    const p: Ptr = { id: e.pointerId, type: e.pointerType || 'mouse', button: e.button, x0: x, y0: y, x, y, refused: false }
    ptrs.set(p.id, p)
    if (p.type !== 'touch') return
    const fingers = touches()
    if (fingers.length === 2) {
      if (g?.kind === 'drag') endDrag(false)
      g = { kind: 'pinch', ids: [fingers[0].id, fingers[1].id], started: false, wx: 0, wy: 0, d0: 1, k0: 1 }
    } else if (fingers.length > 2 && g?.kind === 'pinch') endPinch()
  }
  const onMove = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId)
    if (!p) return
    ;[p.x, p.y] = local(e.clientX, e.clientY)
    if (g?.kind === 'pinch') {
      if (!g.ids.includes(p.id)) return
      if (!g.started) {
        const t = tol('touch')
        const out = g.ids.some((id) => { const f = ptrs.get(id)!; return Math.hypot(f.x - f.x0, f.y - f.y0) > t })
        if (!out) return
        const [a, b] = [ptrs.get(g.ids[0])!, ptrs.get(g.ids[1])!]
        if (opts.allow && !opts.allow({ kind: 'pinch', action: 'zoom', pointerIds: [...g.ids], pointerType: 'touch', button: -1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, native: e })) {
          g = null
          for (const q of ptrs.values()) q.refused = true
          return
        }
        stopAnim()
        holdPinch(g)
        g.started = true
        opts.onStart?.({ kind: 'pinch', action: 'zoom' })
      }
      stepPinch(g)
      return
    }
    if (g?.kind === 'drag') {
      if (g.id === p.id) stepDrag(g, p)
      return
    }
    if (p.refused || ptrs.size !== 1) return
    if (Math.hypot(p.x - p.x0, p.y - p.y0) <= tol(p.type)) return
    if (!beginDrag(p, e, true)) p.refused = true
  }
  const onUp = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId)
    if (!p) return
    ptrs.delete(p.id)
    menu.release()
    if (g?.kind === 'pinch' && g.ids.includes(p.id)) {
      const was = g.started
      endPinch()
      // One finger left: it carries on panning from where it is.
      const rest = touches()
      if (was && rest.length === 1 && e.type === 'pointerup' && !rest[0].refused && !beginDrag(rest[0], e, false)) rest[0].refused = true
      return
    }
    if (g?.kind === 'drag' && g.id === p.id) endDrag(e.type === 'pointerup')
  }

  // ---- wheel ----
  const onWheel = (e: WheelEvent) => {
    if (e.metaKey) return
    const c = cfg()
    const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1
    const [x, y] = local(e.clientX, e.clientY)
    const pan = (e.shiftKey && !e.ctrlKey) || (!e.ctrlKey && c.padScroll === 'pan')
    if (opts.allow && !opts.allow({ kind: 'wheel', action: pan ? 'pan' : 'zoom', pointerIds: [], pointerType: 'mouse', button: -1, x, y, native: e })) return
    e.preventDefault()
    coast = null
    // Each wheel event is a gesture of its own: onStart then onEnd (the app may stop its own animations).
    const kind = { kind: 'wheel' as const, action: pan ? 'pan' as const : 'zoom' as const }
    opts.onStart?.(kind)
    opts.onEnd?.(kind)
    const v = plane.get()
    if (e.shiftKey && !e.ctrlKey) {
      // Shift + wheel: sideways (the browser often turns a Shift wheel into deltaX).
      const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * px
      put({ ...v, x: v.x - d })
      return
    }
    if (pan) { put({ ...v, x: v.x - e.deltaX * px, y: v.y - e.deltaY * px }); return }
    if (e.ctrlKey) { wheelLeft = 0; zoomAt(x, y, v.k * stepFactor(e.deltaY * px * c.pinchGain, c)); return }
    const main = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * px
    if (c.wheelMs > 0 && (e.deltaMode !== 0 || Math.abs(main) >= 50)) {
      if (wheelLeft && Math.hypot(x - wheelAt[0], y - wheelAt[1]) > 2) wheelLeft = 0
      wheelAt = [x, y]
      wheelLeft += main
      schedule()
    } else {
      wheelLeft = 0
      zoomAt(x, y, v.k * stepFactor(main, c))
    }
  }
  // Safari's trackpad gesture events: the pinch also comes as a ctrlKey wheel; keep the page from zooming.
  const onGesture = (e: Event) => e.preventDefault()

  function cancel(pointerId?: number) {
    if (pointerId === undefined) {
      stopAnim()
      if (g?.kind === 'pinch') endPinch()
      else endDrag(false)
      for (const p of ptrs.values()) p.refused = true
      return
    }
    const p = ptrs.get(pointerId)
    if (p) p.refused = true
    if (g?.kind === 'drag' && g.id === pointerId) endDrag(false)
    else if (g?.kind === 'pinch' && g.ids.includes(pointerId)) endPinch()
  }

  const menu = menuGuard(el, win, { prevent: opts.preventContextMenu ?? true, ms: opts.menuGuardMs ?? MENU_GUARD_MS, now, held: () => ptrs.size > 0 })
  const cap = opts.listenCapture ?? false
  const moveTarget: EventTarget = win ?? el
  const bindings: [EventTarget, string, (ev: never) => void, AddEventListenerOptions][] = [
    [el, 'pointerdown', onDown, { capture: cap }],
    [el, 'wheel', onWheel, { capture: cap, passive: false }],
    [el, 'gesturestart', onGesture, {}],
    [el, 'gesturechange', onGesture, {}],
    [moveTarget, 'pointermove', onMove, {}],
    [moveTarget, 'pointerup', onUp, { capture: true }],
    [moveTarget, 'pointercancel', onUp, { capture: true }],
  ]
  bindings.push(...menu.bindings)
  if (win) bindings.push([win, 'blur', () => cancel(), {}])
  for (const [t, type, fn, o] of bindings) t.addEventListener(type, fn as EventListener, o)

  return {
    cancel,
    stop: stopAnim,
    busy: () => (!!g && (g.kind === 'drag' || g.started)) || !!coast || !!wheelLeft,
    active: () => (g && (g.kind === 'drag' || g.started) ? { kind: g.kind, pointerIds: g.kind === 'drag' ? [g.id] : [...g.ids] } : null),
    zoomBy(factor, x, y) { stopAnim(); zoomAt(x, y, plane.get().k * factor) },
    destroy() {
      stopAnim()
      for (const [t, type, fn, o] of bindings) t.removeEventListener(type, fn as EventListener, o)
      ptrs.clear()
      g = null
    },
  }
}
