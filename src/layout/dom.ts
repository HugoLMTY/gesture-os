// DOM layer of the layout: the core, plus the measuring of the zones a renderer registers and the pointer gestures on its
// items. Nothing touches the DOM at import time; every access happens in createLayout() and the registrations.
//
// A renderer (Mastok's MLayout, or your own) draws `layout.view()`, then calls `layout.zone(el, id)` for each zone
// element and `layout.item(el, id, zoneId)` for each item element. The item's pointer gestures (tap, hold, doubleTap) are
// read here, so the native `click` of a mouse or a finger must NOT also call `emit`: it would fire twice. Keyboard
// activation of a native button is the renderer's: call `layout.emit(item, 'tap', { source: 'key' })` on a `click` whose
// `detail === 0`.
import { attach } from '../dom.ts'
import type { AttachOptions } from '../dom.ts'
import { createGestures } from '../gestures.ts'
import type { GestureEvent, PressConfig } from '../types.ts'
import { createLayoutCore } from './core.ts'
import type { LayoutCore, LayoutCoreOptions, LayoutGesture } from './core.ts'

export interface LayoutOptions extends Omit<LayoutCoreOptions, 'narrow'> {
  /** Fixed narrow flag. Default: measured from the host's width against the spec's `narrow`. */
  narrow?: boolean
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
  /** Registers the element of a zone: its rectangle (relative to the host) is measured for `keepOut`. Returns cleanup. */
  zone(el: HTMLElement, zoneId: string): () => void
  /** Registers the element of an item: tap, hold and doubleTap on it are emitted. Returns cleanup. */
  item(el: HTMLElement, itemId: string, zoneId?: string): () => void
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
  const { press, attach: attachOpts, window: win, frame = defaultFrame, narrow: fixedNarrow, ...coreOpts } = opts
  const core = createLayoutCore(spec, { ...coreOpts, ...(fixedNarrow !== undefined ? { narrow: fixedNarrow } : {}) })
  const zoneEls = new Map<string, HTMLElement>()
  const cleanups = new Set<() => void>()
  let observer: { observe(el: Element): void; unobserve?(el: Element): void; disconnect(): void } | null = null
  let cancelFrame: (() => void) | null = null
  let destroyed = false

  const measure = () => {
    if (destroyed) return
    if (fixedNarrow === undefined) {
      const w = host.clientWidth || host.getBoundingClientRect().width
      if (w > 0) core.setNarrow(w < core.spec.narrow)
    }
    const h = host.getBoundingClientRect()
    for (const [id, el] of zoneEls) {
      const r = el.getBoundingClientRect()
      core.setZoneRect(id, r.width > 0 && r.height > 0 ? { x: r.left - h.left, y: r.top - h.top, width: r.width, height: r.height } : null)
    }
  }
  const schedule = () => {
    if (destroyed || cancelFrame) return
    cancelFrame = frame(() => { cancelFrame = null; measure() })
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
    if (old && old !== el) observer?.unobserve?.(old)
    zoneEls.set(zoneId, el)
    observer?.observe(el)
    schedule()
    const off = () => {
      cleanups.delete(off)
      if (zoneEls.get(zoneId) !== el) return
      zoneEls.delete(zoneId)
      observer?.unobserve?.(el)
      core.setZoneRect(zoneId, null)
    }
    cleanups.add(off)
    return off
  }

  layout.item = (el, itemId, zoneId) => {
    if (destroyed || !core.spec.items[itemId]) return () => {}
    const g = createGestures({ config: press })
    const emit = (gesture: LayoutGesture, e: GestureEvent): boolean => {
      const input: Parameters<LayoutCore['emit']>[2] = {
        source: e.kind === 'mouse' ? 'mouse' : 'touch', at: { x: e.x, y: e.y }, mods: e.mods, native: e.native,
      }
      if (zoneId !== undefined) input.zone = zoneId
      return core.emit(itemId, gesture, input)
    }
    g.on('tap', (e) => emit('tap', e), { id: 'layout.tap' })
    g.on('hold', (e) => emit('hold', e), { id: 'layout.hold' })
    // a double tap that nothing takes is two taps, as for the commands
    g.on('doubleTap', (e) => emit('doubleTap', e) || emit('tap', e), { id: 'layout.doubleTap' })
    const detach = attach(el, g, { ...attachOpts, ...(win ? { window: win } : {}) })
    const off = () => {
      if (!cleanups.delete(off)) return
      detach()
      g.destroy()
    }
    cleanups.add(off)
    return off
  }

  layout.destroy = () => {
    if (destroyed) return
    destroyed = true
    for (const off of [...cleanups]) off()
    cleanups.clear()
    zoneEls.clear()
    observer?.disconnect()
    observer = null
    cancelFrame?.()
    cancelFrame = null
    view?.removeEventListener('resize', schedule)
    core.destroy()
  }
  return layout
}
