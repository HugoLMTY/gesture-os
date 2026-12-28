// DOM layer of the layout: the core, plus the measuring of the zones a renderer registers and the pointer gestures on its
// items. Nothing touches the DOM at import time; every access happens in createLayout() and the registrations.
//
// A renderer (Mastok's MLayout, or your own) draws `layout.view()`, then calls `layout.zone(el, id)` for each zone
// element and `layout.item(el, id, zoneId)` for each item element. The item's pointer gestures (tap, hold, doubleTap, and drag for a handle) are
// read here, so the native `click` of a mouse or a finger must NOT also call `emit`: it would fire twice. Keyboard
// activation of a native button is the renderer's: call `layout.emit(item, 'tap', { source: 'key' })` on a `click` whose
// `detail === 0`.
import { attach } from '../dom.ts'
import type { AttachOptions } from '../dom.ts'
import { createGestures } from '../gestures.ts'
import type { GestureEvent, PressConfig } from '../types.ts'
import { createLayoutCore } from './core.ts'
import type { ItemView, LayoutCore, LayoutCoreOptions, LayoutGesture, ObstacleOptions } from './core.ts'

export interface HostSize { width: number; height: number }

/**
 * Where a zone is drawn while it is out of its window, and how to take it out and bring it back. The shape of `AppPlace`
 * of `gesture-os/apps` (pass `ctx.place`), declared here so that the layout imports nothing of the applications.
 */
export interface LayoutPlace {
  /** The element of the host the zone is drawn in while it is out; null while it is in the application's own element. */
  readonly el: HTMLElement | null
  /** `el !== null`. */
  readonly out: boolean
  /** The host would take this zone out now. */
  can(): boolean
  /** Hands a drag of the zone to the host (points and rectangle in client px). Null: refused. */
  grab(o: { at: { x: number; y: number }; rect: { x: number; y: number; width: number; height: number }; pointer?: string; pointerId?: number; layer?: 'page' | 'view' }): unknown
  /** Asks the host to put the zone back in its window. */
  home(): boolean
  /** Called when `el`, `out` or `can()` may have changed. Returns the function that stops. */
  on(fn: () => void): () => void
}

export interface LayoutOptions extends Omit<LayoutCoreOptions, 'narrow'> {
  /** Fixed narrow flag. Default: measured from the host's width against the spec's `narrow`. */
  narrow?: boolean
  /**
   * The size `hideBelow`, `insets` and the narrow flag are measured against, for an app whose host is not the box that
   * matters (a host taller than the screen, a canvas inside it): a size, or a function read at each measure (null: the
   * host's own). Zone boxes stay relative to the host's top left. Call `layout.measure()` when it changes.
   */
  hostSize?: HostSize | (() => HostSize | null | undefined)
  /**
   * The place of a zone that has a `place` key (a function of the zone id: pass `ctx.place`). The layout then follows
   * `place.out` (`setZoneOut`) and offers `placeOf`, `grabZone` and `homeZone`. Without it nothing changes.
   */
  place?: (zone: string) => LayoutPlace
  /** Press tolerances of the items' gestures. */
  press?: PressConfig | (() => PressConfig)
  /** Options of `attach` for the item elements. */
  attach?: AttachOptions
  /** Window used for `resize`, and by `attach` for keys and blur. Default: the global window. */
  window?: Window
  /** One-shot next-frame scheduler returning a cancel function. Default: requestAnimationFrame, else a 16 ms timeout. */
  frame?: (cb: () => void) => () => void
}

export interface Layout extends LayoutCore {
  /**
   * Registers the element of a zone: its rectangle (relative to the host) is measured for `keepOut`. Returns cleanup.
   * What the zone covers (`insets()`) is that rectangle, or the one of its nearest ancestor marked `data-gos-cover` (the
   * box that opens, closes or is dragged, when it is not the zone's own element). While a CSS transition or animation
   * runs in the zone, and when a `style` or `class` attribute changes in it, it is measured again every frame.
   */
  zone(el: HTMLElement, zoneId: string): () => void
  /** With an id instead of an element: the view of that item, as `LayoutCore.item`. */
  item(id: string): ItemView | null
  /**
   * Registers the element of an item: tap, hold and doubleTap on it are emitted, and drag when the item has `drag: true`. Returns cleanup.
   * Declared last on purpose: `Parameters<Layout['item']>` and a test spy read the last overload, which stays the one they knew.
   */
  item(el: HTMLElement, itemId: string, zoneId?: string): () => void
  /**
   * Follows an element of the app that is not a zone (its own sheet, a band at the bottom) as an obstacle (`setObstacle`):
   * its box relative to the host is measured when it resizes, when its style or class changes, and every frame while a
   * transition or animation runs in it. It is removed when the element leaves the document. Tracking the same id again
   * replaces the element. Returns the function that stops tracking and removes the obstacle.
   */
  trackObstacle(id: string, el: HTMLElement, options?: ObstacleOptions): () => void
  /** The place of a zone with a `place` key (null without the `place` option or the key). A renderer draws the zone in `placeOf(id).el` while it is not null. */
  placeOf(zoneId: string): LayoutPlace | null
  /**
   * Starts taking a zone out of its window, from a press at a client point (a handle's `pointerdown`): the zone must be at home
   * and its element registered (`layout.zone`). True when the host took it (`pointerId` is handed on, so the host follows
   * that pointer); false when not (already out, no place, refused).
   */
  grabZone(zoneId: string, e: { clientX: number; clientY: number; pointerId?: number }): boolean
  /** Asks the host to bring a zone back into its window. False when it is not out or no place takes it. */
  homeZone(zoneId: string): boolean
  /** Measures the host and the zones now (it also runs, once per frame, when they resize). */
  measure(): void
  readonly host: HTMLElement
}

const defaultFrame = (cb: () => void): (() => void) => {
  const g = globalThis as { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (h: number) => void }
  if (typeof g.requestAnimationFrame === 'function') {
    const h = g.requestAnimationFrame(cb)
    return () => g.cancelAnimationFrame?.(h)
  }
  const h = setTimeout(cb, 16)
  return () => clearTimeout(h)
}

export function createLayout(host: HTMLElement, spec: unknown, opts: LayoutOptions = {}): Layout {
  const { press, attach: attachOpts, window: win, frame = defaultFrame, narrow: fixedNarrow, hostSize, place, ...coreOpts } = opts
  const core = createLayoutCore(spec, { ...coreOpts, ...(fixedNarrow !== undefined ? { narrow: fixedNarrow } : {}) })
  const zoneEls = new Map<string, HTMLElement>()
  const cleanups = new Set<() => void>()
  let observer: { observe(el: Element): void; unobserve?(el: Element): void; disconnect(): void } | null = null
  let cancelFrame: (() => void) | null = null
  let destroyed = false
  const coverEls = new Map<string, HTMLElement>()
  const places = new Map<string, LayoutPlace>()
  const placeOffs: (() => void)[] = []
  const syncOut = (id: string, p: LayoutPlace) => { try { core.setZoneOut(id, p.out === true) } catch { /* a place that throws is not out */ } }
  if (typeof place === 'function') {
    for (const id of Object.keys(core.spec.zones)) {
      if (core.spec.zones[id].place === undefined) continue
      let p: LayoutPlace | null = null
      try { p = place(id) } catch { p = null }
      if (!p || typeof p !== 'object') continue
      const own = p
      places.set(id, own)
      syncOut(id, own)
      try {
        const off = own.on(() => {
          if (destroyed) return
          const was = core.view().zones.find((z) => z.id === id)?.out === true
          syncOut(id, own)
          if (was && !own.out) measure()   // back in its window: its box is measured again
        })
        if (typeof off === 'function') placeOffs.push(off)
      } catch { /* no subscription */ }
    }
  }
  const obstacleEls = new Map<string, { el: HTMLElement; options: ObstacleOptions | undefined }>()
  const relative = (el: Element, h: DOMRect) => {
    const r = el.getBoundingClientRect()
    return { x: r.left - h.left, y: r.top - h.top, width: r.width, height: r.height }
  }

  const measure = () => {
    if (destroyed) return
    const given = typeof hostSize === 'function' ? hostSize() : hostSize
    const h = host.getBoundingClientRect()
    const w = given ? given.width : host.clientWidth || h.width
    if (fixedNarrow === undefined && w > 0) core.setNarrow(w < core.spec.narrow)
    core.setHostSize(w, given ? given.height : host.clientHeight || h.height)
    for (const [id, p] of places) syncOut(id, p)   // `narrow` may have changed what the zone can do
    for (const [id, el] of zoneEls) {
      const r = relative(el, h)
      core.setZoneRect(id, r.width > 0 && r.height > 0 ? r : null)
      const cover = coverEls.get(id)
      core.setZoneCover(id, cover ? relative(cover, h) : null)
    }
    for (const [id, o] of obstacleEls) {
      const r = o.el.isConnected ? relative(o.el, h) : null
      core.setObstacle(id, r && r.width > 0 && r.height > 0 ? r : null, o.options)
    }
  }
  const schedule = () => {
    if (destroyed || cancelFrame) return
    cancelFrame = frame(() => { cancelFrame = null; measure() })
  }

  /** Measures every frame while something moves in a zone (a transition, an animation, a changed style). */
  const moving = new Set<HTMLElement>()
  const running = (el: HTMLElement) =>
    typeof el.getAnimations === 'function' ? el.getAnimations({ subtree: true }).some((a) => a.playState === 'running') : false
  const follow = (el: HTMLElement) => {
    if (destroyed) return
    const idle = moving.size === 0
    moving.add(el)
    if (!idle) return   // one loop follows every zone that moves: a zone that starts while another moves joins it
    const tick = () => {
      if (destroyed) { moving.clear(); return }
      measure()
      for (const m of [...moving]) if (!running(m)) moving.delete(m)
      if (moving.size > 0) frame(tick)
    }
    frame(tick)
  }

  const RO = (globalThis as { ResizeObserver?: new (cb: () => void) => NonNullable<typeof observer> }).ResizeObserver
  if (typeof RO === 'function') {
    observer = new RO(schedule)
    observer.observe(host)
  }
  const view = win ?? (globalThis as { window?: Window }).window
  view?.addEventListener('resize', schedule)
  measure()

  const layout = Object.create(core) as Layout
  Object.defineProperty(layout, 'host', { value: host, enumerable: true })
  layout.measure = measure

  layout.zone = (el, zoneId) => {
    if (destroyed || !core.spec.zones[zoneId]) return () => {}
    const old = zoneEls.get(zoneId)
    if (old && old !== el) {
      observer?.unobserve?.(old)
      const oc = coverEls.get(zoneId)
      if (oc) { observer?.unobserve?.(oc); coverEls.delete(zoneId) }
    }
    zoneEls.set(zoneId, el)
    observer?.observe(el)
    const cover = typeof el.closest === 'function' ? (el.closest('[data-gos-cover]') as HTMLElement | null) : null
    if (cover) { coverEls.set(zoneId, cover); observer?.observe(cover) }
    const watched = cover ?? el
    const onMotion = () => follow(watched)
    watched.addEventListener('transitionrun', onMotion)
    watched.addEventListener('animationstart', onMotion)
    const MO = (globalThis as { MutationObserver?: new (cb: () => void) => { observe(el: Node, o: object): void; disconnect(): void } }).MutationObserver
    const mo = typeof MO === 'function' ? new MO(schedule) : null
    mo?.observe(watched, { attributes: true, attributeFilter: ['style', 'class'], subtree: true })
    schedule()
    const off = () => {
      cleanups.delete(off)
      watched.removeEventListener('transitionrun', onMotion)
      watched.removeEventListener('animationstart', onMotion)
      mo?.disconnect()
      if (zoneEls.get(zoneId) !== el) return
      zoneEls.delete(zoneId)
      observer?.unobserve?.(el)
      const c = coverEls.get(zoneId)
      if (c) { observer?.unobserve?.(c); coverEls.delete(zoneId) }
      core.setZoneRect(zoneId, null)
      core.setZoneCover(zoneId, null)
    }
    cleanups.add(off)
    return off
  }

  layout.placeOf = (zoneId) => places.get(zoneId) ?? null
  layout.grabZone = (zoneId, e) => {
    if (destroyed) return false
    const p = places.get(zoneId)
    const el = zoneEls.get(zoneId)
    const z = core.view().zones.find((v) => v.id === zoneId)
    if (!p || !el || !z || z.place === null || z.out || !e || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return false
    try {
      const r = el.getBoundingClientRect()
      const o: Parameters<LayoutPlace['grab']>[0] = {
        at: { x: e.clientX, y: e.clientY },
        rect: { x: r.left, y: r.top, width: r.width, height: r.height },
        layer: z.place,
        ...(e.pointerId !== undefined ? { pointer: String(e.pointerId), pointerId: e.pointerId } : {}),
      }
      const g = p.grab(o)
      return g !== null && g !== undefined && g !== false
    } catch { return false }
  }
  layout.homeZone = (zoneId) => {
    if (destroyed) return false
    try { return places.get(zoneId)?.home() === true } catch { return false }
  }

  layout.trackObstacle = (id, el, options) => {
    if (destroyed || typeof id !== 'string' || id === '') return () => {}
    const old = obstacleEls.get(id)
    if (old && old.el !== el) observer?.unobserve?.(old.el)
    obstacleEls.set(id, { el, options })
    observer?.observe(el)
    const onMotion = () => follow(el)
    el.addEventListener('transitionrun', onMotion)
    el.addEventListener('animationstart', onMotion)
    const MO = (globalThis as { MutationObserver?: new (cb: () => void) => { observe(el: Node, o: object): void; disconnect(): void } }).MutationObserver
    const mo = typeof MO === 'function' ? new MO(schedule) : null
    mo?.observe(el, { attributes: true, attributeFilter: ['style', 'class'], subtree: true })
    // A removed element sends no event of its own: the ResizeObserver reports it (its box goes to nothing) and `measure` sees `isConnected`.
    measure()
    const off = () => {
      cleanups.delete(off)
      el.removeEventListener('transitionrun', onMotion)
      el.removeEventListener('animationstart', onMotion)
      mo?.disconnect()
      if (obstacleEls.get(id)?.el !== el) return
      obstacleEls.delete(id)
      observer?.unobserve?.(el)
      core.setObstacle(id, null)
    }
    cleanups.add(off)
    return off
  }

  const register = (el: HTMLElement, itemId: string, zoneId?: string): (() => void) => {
    if (destroyed || !core.spec.items[itemId]) return () => {}
    const g = createGestures({ config: press })
    const emit = (gesture: LayoutGesture, e: GestureEvent): boolean => {
      const input: Parameters<LayoutCore['emit']>[2] = {
        source: e.kind === 'mouse' ? 'mouse' : 'touch', at: { x: e.x, y: e.y }, mods: e.mods, native: e.native,
      }
      if (zoneId !== undefined) input.zone = zoneId
      // the menu of a menu item is placed against the item's element
      if (core.spec.items[itemId].type === 'menu') {
        const r = el.getBoundingClientRect()
        input.anchor = { x: r.left, y: r.top, width: r.width, height: r.height }
      }
      return core.emit(itemId, gesture, input)
    }
    g.on('tap', (e) => emit('tap', e), { id: 'layout.tap' })
    g.on('hold', (e) => emit('hold', e), { id: 'layout.hold' })
    // a double tap that nothing takes is two taps, as for the commands
    g.on('doubleTap', (e) => emit('doubleTap', e) || emit('tap', e), { id: 'layout.doubleTap' })
    // Only a handle listens to the drag: any other item keeps the engine exactly as it was. The engine starts a drag once
    // the pointer left the tap tolerance (and a held press, `holdDrag`, the same way); its start is offered here, and
    // only a taker of `start` gets `move` and `end` (Escape, pointercancel, a second finger: `end` with `cancelled`).
    let dragging: { e: GestureEvent } | null = null
    if (core.spec.items[itemId].drag === true) {
      const drag = (type: 'drag' | 'holdDrag') => (e: GestureEvent): boolean | void => {
        if (e.phase === undefined) return
        const input: Parameters<LayoutCore['emit']>[2] = {
          source: e.kind === 'mouse' ? 'mouse' : 'touch', at: { x: e.x, y: e.y }, mods: e.mods, native: e.native,
          phase: e.phase, dx: e.dx, dy: e.dy, id: e.pointerId,
        }
        if (zoneId !== undefined) input.zone = zoneId
        if (e.phase === 'end') input.cancelled = e.cancelled === true
        const taken = core.emit(itemId, 'drag', input)
        if (e.phase === 'start') { dragging = taken ? { e } : null; return taken }
        if (e.phase === 'end') dragging = null
        return taken
      }
      g.on('drag', drag('drag'), { id: 'layout.drag' })
      g.on('holdDrag', drag('holdDrag'), { id: 'layout.holdDrag' })
    }
    const detach = attach(el, g, { ...attachOpts, ...(win ? { window: win } : {}) })
    const off = () => {
      if (!cleanups.delete(off)) return
      detach()
      // the element goes away mid-drag: the taker is told, it does not wait for an end that cannot come
      if (dragging) {
        const e = dragging.e
        dragging = null
        core.emit(itemId, 'drag', { phase: 'end', cancelled: true, id: e.pointerId, ...(zoneId !== undefined ? { zone: zoneId } : {}) })
      }
      g.destroy()
    }
    cleanups.add(off)
    return off
  }
  // one name, two uses: an element registers, an id reads the item's view
  layout.item = ((first: HTMLElement | string, itemId: string, zoneId?: string) =>
    typeof first === 'string' ? core.item(first) : register(first, itemId, zoneId)) as Layout['item']

  layout.destroy = () => {
    if (destroyed) return
    destroyed = true
    for (const off of [...cleanups]) off()
    for (const off of placeOffs.splice(0)) { try { off() } catch { /* ignore */ } }
    places.clear()
    cleanups.clear()
    zoneEls.clear()
    coverEls.clear()
    obstacleEls.clear()
    observer?.disconnect()
    observer = null
    cancelFrame?.()
    cancelFrame = null
    view?.removeEventListener('resize', schedule)
    core.destroy()
  }
  return layout
}
