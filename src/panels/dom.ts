// DOM controller of the panels layer: createPanels wraps the state core and wires real elements to it.
// Nothing here touches the DOM at import time; every access happens in mount() / setHost().
import { attach } from '../dom.ts'
import { capturePointer } from '../air.ts'
import { DEFAULT_PRESS } from '../config.ts'
import { createGestures, type Gestures } from '../gestures.ts'
import { isEditable } from '../keys.ts'
import type { GestureEvent, PressConfig } from '../types.ts'
import {
  createPanelsCore,
  panelZone,
  type PanelCore,
  type PanelDef,
  type DismissOptions,
  type HideReopenableOptions,
  type PanelObstacleOptions,
  type PanelsCore,
  type PanelsCoreOptions,
} from './store.ts'
import type { Box } from './geometry.ts'

// ---------------------------------------------------------------------------------------------------------------------
// Public types

/**
 * The place of a zone of a page, by its name: the shape of `AppPlace` of `gesture-os/apps` (pass `ctx.place`), declared here
 * so that the panels import nothing of the applications. A panel with `def.place` is the zone `panelZone(id)`.
 */
export interface PanelPlace {
  readonly zone: string
  /** The element of the page the panel is drawn in while it is out; null while it is in its host. */
  readonly el: HTMLElement | null
  /** `el !== null`. */
  readonly out: boolean
  /** The page would take the panel out now. */
  can(): boolean
  /** Hands a drag to the page (points and rectangle in client px). Null: refused. */
  grab(o: {
    at: { x: number; y: number }
    rect: { x: number; y: number; width: number; height: number }
    pointer?: string
    pointerId?: number
    layer?: 'page' | 'view'
  }): { move(p: { x: number; y: number }): void; drop(): boolean; cancel(): void } | null
  /** Asks the page to put the panel back in its window. */
  home(): boolean
  /** Called when `el`, `out` or `can()` may have changed. Returns the function that stops. */
  on(fn: () => void): () => void
}

export interface PanelsOptions extends PanelsCoreOptions {
  /** Press tolerances of the private Gestures instance. Ignored when `gestures` is given. */
  press?: PressConfig | (() => PressConfig)
  /** Share the app's Gestures instance instead of creating a private one (its press config is then used as is). */
  gestures?: Gestures
  /** Stop `pointerdown` at the panel root so gestures of the underlying surface (a map...) do not fire. Default true. */
  isolate?: boolean
  /** Window used for keyboard/blur tracking by `attach`. Default: the global window. */
  window?: Window
  /** One-shot next-frame scheduler returning a cancel function. Default: requestAnimationFrame, else a 16 ms timeout. */
  frame?: (cb: () => void) => () => void
  /**
   * The Escape ladder, on the window: Escape pressed twice within the config's `escapeMs` collapses every panel
   * (`collapseAll`), a third time closes those the app can open again (`hideReopenable`). The first press is left to the
   * app (it cancels a drag, closes a menu...). Only bare presses count: no modifier, no auto-repeat, not typed in a field.
   * `false`: off for this controller; a function: only the presses it accepts count (not while a dialog is open...).
   * Default true; the config's `escapeMs: null` turns it off everywhere.
   */
  escape?: boolean | ((ev: KeyboardEvent) => boolean)
  /** `ctx.place` of `gesture-os/apps`: the place of a zone by its name. Without it no panel leaves its host (see `def.place`). */
  place?: (zone: string) => PanelPlace | null
}

export interface PanelMountParts {
  /** The element that gets position, size, z-index, opacity and the data-gos-* attributes. */
  root: HTMLElement
  /** Title bar: drag handle, double tap = collapse, arrow keys move. */
  bar?: HTMLElement
  /** Resize handle: drag, double tap = reset size, arrow keys resize. */
  resize?: HTMLElement
  /** Scrolling content element; only used to measure the 'content' minimum width. */
  content?: HTMLElement
  /**
   * A panel that leaves its host (`def.place`): the controller moves `root` into `outEl` while the panel is out and puts it back
   * in its own parent when it comes in. `false`: the renderer does it (Vue: a `<Teleport>`). Default true.
   */
  reparent?: boolean
}

export interface UnmountOptions {
  /**
   * Leave the inline styles and data-gos-* attributes on the root (only the interaction flags are cleared). For a root
   * that is about to leave the page with a leave transition: clearing them would send it back to (0, 0) first.
   */
  keepStyles?: boolean
}

/** Returned by `mount`: call it to unmount. `update` swaps bar / resize / content without remounting the root. */
export interface PanelMount {
  (options?: UnmountOptions): void
  update(parts: Partial<Omit<PanelMountParts, 'root'>>): void
}

export interface Panel extends PanelCore {
  mount(parts: PanelMountParts): PanelMount
  /** Asks the page to put the panel back in its window (`place.home()`). False when it is not out or the page refuses. */
  home(): boolean
  /** The element of the page the root is drawn in while the panel is out (`place.el`); null otherwise. */
  readonly outEl: HTMLElement | null
}

export interface Panels {
  define(def: PanelDef): Panel
  get(id: string): Panel | undefined
  list(): Panel[]
  /** Forgets a panel (definition, draft, measured size); unmounts it. Its saved layout is kept. */
  remove(id: string): void
  /** The host zone (positioned parent that bounds the panels). Default: parent of the first mounted root. */
  setHost(el: HTMLElement | null): void
  readonly config: PanelsCore['config']
  readonly dirty: boolean
  readonly canRearrange: boolean
  readonly ready: Promise<void>
  save: PanelsCore['save']
  /** The whole arrangement (draft), positions also as shares of the host. See PanelsCore. */
  snapshot: PanelsCore['snapshot']
  /** Applies a snapshot, even before the host is measured (shares wait for it). See PanelsCore. */
  restore: PanelsCore['restore']
  revert(): void
  rearrange(): void
  /**
   * Re-measures the panels, the host and the tracked obstacles, re-reads `keepOut`, and places the automatic panels
   * again. See PanelsCore. Call it when an obstacle moves without changing size and without a transition of its own.
   */
  relayout(): void
  /** An obstacle in host coordinates (`null` removes it). See PanelsCore. */
  setObstacle: PanelsCore['setObstacle']
  readonly obstacles: PanelsCore['obstacles']
  /**
   * Follows an element of the app as an obstacle no panel of this controller covers (see `setObstacle`): measured
   * against the host now, when it changes size, style or class, every frame while it (or something inside it)
   * transitions or animates, when the window is resized and at `relayout()`. Not shown (no box), it stops counting
   * until it shows again. Returns the function that stops following it. The same id again replaces the element.
   * To mark an element for every controller at once, see `markObstacle`.
   */
  trackObstacle(id: string, el: HTMLElement, options?: PanelObstacleOptions): () => void
  /** Collapses every mounted, shown, expanded panel but those defined `collapsible: false`. See PanelsCore. */
  collapseAll(o?: DismissOptions): string[]
  /** Closes every mounted, shown panel the app can open again (`reopenable`). See PanelsCore. */
  hideReopenable(o?: HideReopenableOptions): string[]
  /** Can the app open this panel again once closed: `def.reopenable`, or an element marked with `markOpener` for it. */
  reopenable(id: string): boolean
  on: PanelsCore['on']
  destroy(): void
}

// ---------------------------------------------------------------------------------------------------------------------
// contentMinWidth

export interface ContentMinWidthOptions {
  /** Scrolling content element (or a selector inside root). Default '[data-gos-content]'. */
  content?: HTMLElement | string | null
  /** Elements whose clipped text counts as overflow: a selector inside root, or a function. Default: everything in
   *  '[data-gos-bar]' and '[data-gos-content]'. */
  scan?: string | ((root: HTMLElement) => Iterable<HTMLElement>)
  /** Floor of the result. Default 0 (the caller applies the config minWidth). */
  floor?: number
}

const DEFAULT_SCAN = '[data-gos-bar] *, [data-gos-content] *'

function computedStyleOf(el: HTMLElement): CSSStyleDeclaration | undefined {
  const view = el.ownerDocument?.defaultView ?? (globalThis as { window?: Window }).window
  const fn = view?.getComputedStyle ?? (globalThis as { getComputedStyle?: typeof getComputedStyle }).getComputedStyle
  return typeof fn === 'function' ? fn.call(view, el) : undefined
}

/** Does something overflow: sideways scrolling content, or text that is cut ("..." or clipped on a single line)? */
function hasOverflow(root: HTMLElement, content: HTMLElement | null, nodes: Iterable<HTMLElement>): boolean {
  if (content && content.scrollWidth > content.clientWidth + 1) return true
  for (const node of nodes) {
    if (typeof node.clientWidth !== 'number' || node.clientWidth === 0 || node.scrollWidth <= node.clientWidth + 1) continue
    const style = computedStyleOf(node)
    if (!style) continue
    if (style.textOverflow === 'ellipsis') return true
    if (style.overflowX !== 'visible' && style.whiteSpace === 'nowrap' && node.textContent?.trim()) return true
  }
  return false
}

/**
 * The smallest width at which nothing overflows. Between the 'min-content' width (narrower always scrolls sideways) and
 * the 'max-content' width (no wrapping at all) it bisects: about ten measurements, made by setting widths on the root and
 * restoring its own, in one frame (nothing is painted). Ported from Connect's measureMinWidth / hasOverflow.
 */
export function contentMinWidth(root: HTMLElement, o: ContentMinWidthOptions = {}): number {
  const floor = o.floor ?? 0
  const content =
    typeof o.content === 'string' ? root.querySelector<HTMLElement>(o.content)
    : (o.content ?? root.querySelector<HTMLElement>('[data-gos-content]'))
  const nodes = (): Iterable<HTMLElement> =>
    typeof o.scan === 'function' ? o.scan(root) : Array.from(root.querySelectorAll<HTMLElement>(o.scan ?? DEFAULT_SCAN))
  const style = root.style
  const previous = { width: style.width, minWidth: style.minWidth, maxWidth: style.maxWidth, height: style.height }
  style.minWidth = '0'
  style.maxWidth = 'none'
  style.height = 'auto'
  const widthAt = (value: string) => {
    style.width = value
    return Math.ceil(root.getBoundingClientRect().width)
  }
  const fits = (width: number) => {
    style.width = `${width}px`
    return !hasOverflow(root, content, nodes())
  }
  try {
    let low = Math.max(floor, widthAt('min-content'))
    let high = Math.max(low, widthAt('max-content'))
    if (fits(low)) return low
    // `low` overflows, `high` (no wrapping) does not: the limit lies between them.
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2)
      if (fits(mid)) high = mid
      else low = mid
    }
    return high
  } finally {
    style.width = previous.width
    style.minWidth = previous.minWidth
    style.maxWidth = previous.maxWidth
    style.height = previous.height
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Marked obstacles: elements no panel of any controller covers

interface Mark { readonly id: string; readonly el: HTMLElement; readonly options: PanelObstacleOptions | undefined }
const marks = new Map<HTMLElement, Mark>()
const markListeners = new Set<(mark: Mark, on: boolean) => void>()
let markSeq = 0

/** Follows the marks: called now for every element already marked, then at each mark and unmark. Returns unsubscribe. */
function onMarks(fn: (mark: Mark, on: boolean) => void): () => void {
  markListeners.add(fn)
  for (const mark of [...marks.values()]) fn(mark, true)
  return () => { markListeners.delete(fn) }
}

/**
 * Marks an element of the app as an obstacle for every panels controller, those that exist and those created later
 * (each one follows it with `trackObstacle`, against its own host): no panel covers it, a drag slides around it and
 * sticks to it. Marking it again changes its options. Returns the function that unmarks it.
 *
 * ```ts
 * const unmark = markObstacle(document.querySelector('.toolbar')!, { gap: 12 })
 * ```
 */
export function markObstacle(el: HTMLElement, options?: PanelObstacleOptions): () => void {
  if (!el) return () => {}
  const old = marks.get(el)
  if (old) {
    marks.delete(el)
    for (const fn of [...markListeners]) fn(old, false)
  }
  const mark: Mark = { id: `gos-mark-${++markSeq}`, el, options: options ? { ...options } : undefined }
  marks.set(el, mark)
  for (const fn of [...markListeners]) fn(mark, true)
  return () => {
    if (marks.get(el) !== mark) return
    marks.delete(el)
    for (const fn of [...markListeners]) fn(mark, false)
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Openers: elements that open a panel again (a button of a toolbar or a menu)

const openers = new Map<HTMLElement, string>()

/**
 * Marks an element of the app as what opens the panel `id` again (its button in a toolbar or a menu), for every panels
 * controller: while it is in the document, the panel counts as `reopenable`, so three quick Escape presses may close
 * it. It does not wire the click: the app's button does that. Marking it again changes the panel. Returns the function
 * that unmarks it.
 *
 * ```ts
 * const unmark = markOpener(document.querySelector('.layers-button')!, 'layers')
 * ```
 */
export function markOpener(el: HTMLElement, id: string): () => void {
  if (!el || typeof id !== 'string' || id === '') return () => {}
  openers.set(el, id)
  return () => {
    if (openers.get(el) === id) openers.delete(el)
  }
}

/** Is an element in the document marked as an opener of `id`? */
export function hasOpener(id: string): boolean {
  for (const [el, of] of openers) if (of === id && el.isConnected !== false) return true
  return false
}

// ---------------------------------------------------------------------------------------------------------------------
// Controller

const NO_DRAG_SELECTOR = 'button, a, input, select, textarea, [data-gos-no-drag]'
const ARROWS: Record<string, [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
const ARIA_KEYS = 'ArrowLeft ArrowRight ArrowUp ArrowDown'
const OWNER = '__gosPanel'

interface MoveData { x: number; y: number; auto: boolean; behind: boolean }

interface Ctx {
  panel: Panel
  root: HTMLElement
  bar: HTMLElement | null
  handle: HTMLElement | null
  content: HTMLElement | null
  alive: boolean
  animate: boolean
  written: Map<string, string | null>
  /** The definition's `width` is wider than the area: capped with a `max-width`. */
  wide: boolean
  /** The root's own min-content width exceeds the area: min-width is released so it can never overflow. */
  capMin: boolean
  /**
   * The root's min-content width, kept between measures (null: to measure). It only changes when the content does, so
   * it is dropped by a mutation of the root, a `load` inside it, `update()` with another bar or content, the end of a
   * gesture and `relayout()`. Dropping is lazy: nothing is measured because of it, the next measure is the one of the
   * next ResizeObserver callback, gesture end, `relayout()` or `minWidthOf`, as before the cache existed.
   * Never kept when the environment has no MutationObserver (nothing would tell that the content changed).
   */
  intrinsic: number | null
  /** The same for `contentMinWidth`, when the definition asks for `minWidth: 'content'` (before the config floor). */
  contentMin: number | null
  /** A MutationObserver watches the root: the two cached widths above can be trusted until it says otherwise. */
  watching: boolean
  /** The content changed during a move or a resize: the cached widths are kept until it ends, then dropped. */
  stale: boolean
  /** The content changed: forgets the cached widths (at the end of the gesture, if one is going on). Measures nothing. */
  invalidate: () => void
  barTeardown: (() => void) | null
  handleTeardown: (() => void) | null
  rootTeardown: (() => void) | null
  /** The place of the panel in the page (`def.place` with `options.place`), else null. */
  place: PanelPlace | null
  /** The controller moves the root into the page's element while the panel is out (the mount's `reparent`). */
  reparent: boolean
  /** Where the root was before the controller moved it into `into`. */
  origin: { parent: Node; next: Node | null } | null
  /** The element of the page the controller put the root in. */
  into: HTMLElement | null
  /**
   * The parent the root has when it is not in an element of the page: the panel's host, whoever moves the root (the controller
   * or the renderer). Null until the root has been seen there (a panel mounted already out, by a renderer that moved it first).
   */
  home: HTMLElement | null
  /** The last element of the page the place gave: a root still inside it is not at home (a renderer puts it back a tick late). */
  lastOut: HTMLElement | null
  /** Where the panel was when it left its host: where it comes back to when the page gives it back outside its own drag. */
  leftAt: MoveData | null
  /** The host the ResizeObserver of the mount watches. */
  watchedHost: HTMLElement | null
  /** The bar / the resize handle had `data-gos-handle` / were in a `data-gos-no-grab` before the controller wrote them. */
  ownHandle: boolean
  ownNoGrab: boolean
  /** The grab of the page held by the drag in progress. */
  grab: { move(p: { x: number; y: number }): void; drop(): boolean; cancel(): void } | null
  /** The pointer of the drag in progress. */
  pointerId: number | null
  /** Where a cancelled drag puts the panel back, once the page lets it come in (the place was still out when it was cancelled). */
  restore: MoveData | null
  /** Reads the place: out or not, in which element. */
  sync: () => void
  offPlace: (() => void) | null
  observe: () => void
  measure: () => void
  apply: () => void
}
type Part = 'bar' | 'handle'
interface Owner { ctx: Ctx; part: Part }

const defaultFrame = (cb: () => void): (() => void) => {
  const g = globalThis as { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (h: number) => void }
  if (typeof g.requestAnimationFrame === 'function') {
    const h = g.requestAnimationFrame(cb)
    return () => g.cancelAnimationFrame?.(h)
  }
  const h = setTimeout(cb, 16)
  return () => clearTimeout(h)
}

const within = (el: HTMLElement | null, target: unknown): boolean =>
  !!el && (el === target || (typeof el.contains === 'function' && !!target && el.contains(target as Node)))

export function createPanels(options: PanelsOptions = {}): Panels {
  const core = createPanelsCore(options)
  const isolate = options.isolate ?? true
  const frame = options.frame ?? defaultFrame
  const win = options.window
  const mounts = new Map<string, Ctx>()
  const wrappers = new WeakMap<PanelCore, Panel>()
  let hostEl: HTMLElement | null = null
  let destroyed = false

  // Obstacles: elements measured against the host, by id.
  interface Tracked { el: HTMLElement; options: PanelObstacleOptions | undefined; off: () => void }
  const tracked = new Map<string, Tracked>()
  let cancelObstacles: (() => void) | null = null
  let obstacleObserver: ResizeObserver | null = null
  const following = new Set<HTMLElement>()

  // One Gestures per panels (or the app's): a press config whose tap tolerance is the drag threshold.
  const pressConfig = (): PressConfig => {
    const p = typeof options.press === 'function' ? options.press() : (options.press ?? DEFAULT_PRESS)
    const d = core.config.dragPx
    return d === null ? p : { ...p, tapPx: d }
  }
  const ownGestures = options.gestures === undefined
  const g: Gestures = options.gestures ?? createGestures({ config: pressConfig })

  const resolveHost = (): HTMLElement | null => {
    if (hostEl) return hostEl
    // A root that is out is in the page's element, wherever it was put (by the controller or by the renderer): the host is
    // where it comes from, and never follows it. Until a root has been seen at home, the host stays the one of before.
    for (const ctx of mounts.values()) {
      const home = homeOfCtx(ctx)
      if (home) return home
    }
    return mounts.size > 0 ? observedHost : null
  }
  /** Is the element in (or is it) the page's element the panel is drawn in while it is out? */
  const inPage = (ctx: Ctx, el: HTMLElement): boolean => {
    let current: HTMLElement | null = null
    try { current = ctx.place?.el ?? null } catch { current = null }
    for (const page of [current, ctx.lastOut]) {
      if (page && (page === el || (typeof page.contains === 'function' && page.contains(el)))) return true
    }
    return false
  }
  /** The parent of the panel's root when it is at home; remembered while it is in the page's element. */
  const homeOfCtx = (ctx: Ctx): HTMLElement | null => {
    const parent = ctx.root.parentElement
    if (!ctx.place) return parent
    if (parent && !inPage(ctx, parent)) ctx.home = parent
    return ctx.home ?? (ctx.origin?.parent as HTMLElement | undefined) ?? null
  }

  /** `visibility: hidden` (on it or an ancestor): it keeps its box but is not there for the eye, so no obstacle. */
  const invisible = (el: HTMLElement) => {
    const view = el.ownerDocument?.defaultView
    return typeof view?.getComputedStyle === 'function' && view.getComputedStyle(el).visibility === 'hidden'
  }
  /** Reads where the tracked obstacles are, in host coordinates (inside its border: where a panel's 0, 0 is). */
  const measureObstacles = () => {
    if (destroyed || !tracked.size) return
    const host = resolveHost()
    if (!host) return // no host yet: measured when the first panel mounts or `setHost` is called
    const h = host.getBoundingClientRect()
    const ox = h.left + (host.clientLeft || 0)
    const oy = h.top + (host.clientTop || 0)
    for (const [id, o] of tracked) {
      const r = o.el.isConnected === false || invisible(o.el) ? null : o.el.getBoundingClientRect()
      core.setObstacle(id, r && r.width > 0 && r.height > 0 ? { x: r.left - ox, y: r.top - oy, width: r.width, height: r.height } : null, o.options)
    }
  }
  const scheduleObstacles = () => {
    if (destroyed || cancelObstacles || !tracked.size) return
    cancelObstacles = frame(() => {
      cancelObstacles = null
      measureObstacles()
    })
  }
  /** Measures every frame while a tracked element (or something inside it) transitions or animates. */
  const running = (el: HTMLElement) =>
    typeof el.getAnimations === 'function' ? el.getAnimations({ subtree: true }).some((a) => a.playState === 'running') : false
  const follow = (el: HTMLElement) => {
    if (destroyed) return
    const idle = following.size === 0
    following.add(el)
    if (!idle) return // one loop follows every element that moves
    const tick = () => {
      if (destroyed) { following.clear(); return }
      measureObstacles()
      for (const m of [...following]) if (!running(m)) following.delete(m)
      if (following.size > 0) frame(tick)
    }
    frame(tick)
  }
  const view = (win ?? (globalThis as { window?: Window }).window) as Window | undefined
  /** The host is observed too: a host that changes size moves what is measured against it. */
  let observedHost: HTMLElement | null = null
  const observeHost = () => {
    const host = resolveHost()
    if (!obstacleObserver || host === observedHost) return
    if (observedHost) (obstacleObserver as { unobserve?: (el: Element) => void }).unobserve?.(observedHost)
    observedHost = host
    if (host) obstacleObserver.observe(host)
  }
  const onWindowResize = () => scheduleObstacles()

  const trackObstacle = (id: string, el: HTMLElement, options?: PanelObstacleOptions): (() => void) => {
    if (destroyed || typeof id !== 'string' || id === '' || !el) return () => {}
    tracked.get(id)?.off()
    if (!obstacleObserver) {
      const RO = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
      if (typeof RO !== 'undefined') obstacleObserver = new RO(scheduleObstacles)
    }
    observeHost()
    if (!tracked.size) view?.addEventListener?.('resize', onWindowResize)
    obstacleObserver?.observe(el)
    const onMotion = () => follow(el)
    el.addEventListener('transitionrun', onMotion)
    el.addEventListener('animationstart', onMotion)
    const MO = (globalThis as { MutationObserver?: new (cb: () => void) => { observe(el: Node, o: object): void; disconnect(): void } }).MutationObserver
    const mo = typeof MO === 'function' ? new MO(scheduleObstacles) : null
    mo?.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] })
    const entry: Tracked = {
      el,
      options,
      off: () => {
        if (tracked.get(id) !== entry) return
        tracked.delete(id)
        el.removeEventListener('transitionrun', onMotion)
        el.removeEventListener('animationstart', onMotion)
        mo?.disconnect()
        following.delete(el)
        if (![...tracked.values()].some((t) => t.el === el)) (obstacleObserver as { unobserve?: (el: Element) => void } | null)?.unobserve?.(el)
        if (!tracked.size) view?.removeEventListener?.('resize', onWindowResize)
        core.setObstacle(id, null)
      },
    }
    tracked.set(id, entry)
    measureObstacles()
    return entry.off
  }

  // Elements marked for every controller (`markObstacle`).
  const offMarks = onMarks((mark, on) => {
    if (on) trackObstacle(mark.id, mark.el, mark.options)
    else tracked.get(mark.id)?.off()
  })

  // The Escape ladder: twice collapses every panel, a third time closes those the app can open again.
  // Only what is on screen: a panel defined but not mounted (its page does not show it) keeps its state.
  const reopenable = (id: string): boolean => core.get(id)?.def.reopenable === true || hasOpener(id)
  const onScreen = (o: DismissOptions) => (id: string) => mounts.has(id) && (!o.only || o.only(id))
  const collapseAll = (o: DismissOptions = {}): string[] => core.collapseAll({ ...o, only: onScreen(o) })
  const hideReopenable = (o: HideReopenableOptions = {}): string[] => {
    const ids = core.hideReopenable({ ...o, only: onScreen(o), reopenable: (id) => hasOpener(id) || !!o.reopenable?.(id) })
    for (const id of ids) homeOf(id)   // a panel that was out goes home (the page may refuse: it is closed all the same)
    return ids
  }
  const escape = options.escape ?? true
  let escapes = 0
  let lastEscape = -Infinity
  const clock = () => (typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now())
  const onEscape = (ev: KeyboardEvent) => {
    const ms = core.config.escapeMs
    if (destroyed || ms === null || ev.key !== 'Escape' || ev.repeat || ev.isComposing) return
    if (ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey || isEditable(ev.target)) return
    if (typeof escape === 'function' && !escape(ev)) return
    const at = typeof ev.timeStamp === 'number' && ev.timeStamp > 0 ? ev.timeStamp : clock()
    escapes = at - lastEscape <= ms ? escapes + 1 : 1
    lastEscape = at
    if (escapes === 2) collapseAll({ source: 'escape' })
    else if (escapes === 3) hideReopenable({ source: 'escape' })
  }
  // On the window while a panel is mounted, in the capture phase: a component that stops its own Escape (a menu
  // closing) still counts as a press.
  let listening = false
  const syncEscape = () => {
    const want = escape !== false && !destroyed && mounts.size > 0
    if (want === listening || !view?.addEventListener) return
    listening = want
    if (want) view.addEventListener('keydown', onEscape as EventListener, true)
    else view.removeEventListener('keydown', onEscape as EventListener, true)
  }

  const find = (target: unknown): Owner | null => {
    for (const ctx of mounts.values()) {
      if (within(ctx.bar, target)) return { ctx, part: 'bar' }
      if (within(ctx.handle, target)) return { ctx, part: 'handle' }
    }
    return null
  }
  const ownerOf = (e: GestureEvent, part: Part): Ctx | null => {
    const o = e.data[OWNER] as Owner | undefined
    return o && o.part === part && o.ctx.alive ? o.ctx : null
  }

  /** The smallest width the panel may take, from the config floor and def.minWidth ('content' is measured now). */
  const minWidthOf = (ctx: Ctx): number => {
    const raw = rawMinWidthOf(ctx)
    const host = resolveHost()
    // A minimum larger than the area would make the panel wider than the screen.
    return host && host.clientWidth > 0 ? Math.min(raw, Math.max(1, host.clientWidth - core.config.margin * 2)) : raw
  }
  const rawMinWidthOf = (ctx: Ctx): number => {
    const { def } = ctx.panel
    const floor = core.config.minWidth
    const m = def.minWidth
    if (typeof m === 'number') return Math.max(floor, m)
    if (typeof m === 'function') return Math.max(floor, m(ctx.root))
    if (m === 'content') {
      const bar = ctx.bar
      const content = ctx.content
      const scan = (root: HTMLElement): HTMLElement[] => {
        const out: HTMLElement[] = []
        for (const part of [bar, content]) if (part && root.contains(part)) out.push(...Array.from(part.querySelectorAll<HTMLElement>('*')))
        return out
      }
      // A bisection of about ten layouts: kept until the content changes (see Ctx.contentMin).
      let measured = ctx.contentMin
      if (measured === null) {
        measured = contentMinWidth(ctx.root, { content, scan })
        if (ctx.watching && measured > 0) ctx.contentMin = measured // 0: not shown, nothing worth keeping
      }
      return Math.max(floor, measured)
    }
    return floor
  }

  // Gesture handlers (registered once per panels; each press is matched to its panel by its target).

  /** The client rectangle of the host's box (its inside), for a panel whose rectangle is in host coordinates. */
  const hostClientOrigin = (): { x: number; y: number } => {
    const host = resolveHost()
    const r = host?.getBoundingClientRect?.() as { left?: number; top?: number } | undefined
    return { x: (r?.left ?? 0) + (host?.clientLeft || 0), y: (r?.top ?? 0) + (host?.clientTop || 0) }
  }
  /** Does the rectangle the pointer asks for (host coordinates, not held back) stick out of the host's box? */
  const wantedSticksOut = (ctx: Ctx, x: number, y: number): boolean => {
    const host = resolveHost()
    if (!host || !(host.clientWidth > 0) || !(host.clientHeight > 0)) return false
    const size = ctx.panel.rect
    return x < 0 || y < 0 || x + size.width > host.clientWidth || y + size.height > host.clientHeight
  }
  /** Asks the page to take the panel: the wanted rectangle and the pointer in client px, and no `pointerId` (the panel keeps the pointer). */
  const grabFor = (ctx: Ctx, e: GestureEvent, x: number, y: number): Ctx['grab'] => {
    const o = hostClientOrigin()
    const { width, height } = ctx.panel.rect
    try {
      const g = ctx.place!.grab({
        at: { x: e.x, y: e.y },
        rect: { x: o.x + x, y: o.y + y, width, height },
        pointer: `panel:${e.pointerId}`,
        layer: ctx.panel.def.place as 'page' | 'view',
      })
      return g && typeof g === 'object' ? g : null
    } catch { return null }
  }

  const offs: (() => void)[] = []
  const HANDLER = { priority: 10 }
  offs.push(
    g.on(
      'press',
      (e) => {
        const o = find(e.target)
        if (!o) return
        e.data[OWNER] = o
        return { holdMs: null } // no long press on a title bar or a handle
      },
      { ...HANDLER, id: 'panel.press', label: 'Panel bar or handle pressed' },
    ),
  )

  const MOVE = '__gosMove'
  offs.push(
    g.on(
      'drag',
      (e) => {
        const ctx = ownerOf(e, 'bar')
        if (!ctx) return false
        const { panel } = ctx
        if (e.phase === 'start') {
          // Pinned, or out (then the page's stage moves it, by the bar's `data-gos-handle`): not here.
          if (panel.state.pinned || panel.state.out) return false
          const r = panel.rect
          e.data[MOVE] = { x: panel.state.x ?? r.x, y: panel.state.y ?? r.y, auto: panel.state.auto, behind: !!panel.state.behind } satisfies MoveData
          e.data[MOVE + 'Start'] = { x: r.x, y: r.y }
          e.data[MOVE + 'Tried'] = false
          ctx.pointerId = e.pointerId
          ctx.restore = null
          panel.setStatus({ dragging: true })
        }
        const start = e.data[MOVE + 'Start'] as { x: number; y: number }
        const origin = e.data[MOVE] as MoveData
        // The move that crosses the threshold only starts the drag: apply it right away.
        if (e.phase === 'move' || e.phase === 'start') {
          let grabbed = false
          // A panel that may leave its host: the first move whose wanted rectangle sticks out of the host hands the drag to the page.
          if (ctx.place && !ctx.grab && e.data[MOVE + 'Tried'] !== true) {
            if (wantedSticksOut(ctx, start.x + e.dx, start.y + e.dy)) {
              e.data[MOVE + 'Tried'] = true   // asked once: refused (or not allowed) once, refused for this drag
              let can = false
              try { can = ctx.place.can() === true } catch { can = false }
              if (can) ctx.grab = grabFor(ctx, e, start.x + e.dx, start.y + e.dy)
              grabbed = ctx.grab !== null
            }
          }
          if (ctx.grab && !grabbed) { try { ctx.grab.move({ x: e.x, y: e.y }) } catch { /* the page's problem */ } }
          // Not clamped here: moveTo clamps (same result) and reports what the edge refused. Out, the page carries it.
          if (!panel.state.out) panel.moveTo(start.x + e.dx, start.y + e.dy, { source: 'pointer' })
        } else if (e.cancelled) {
          // Escape, blur or a lost pointer: the panel goes back where it was.
          if (ctx.grab) {
            const grab = ctx.grab
            ctx.grab = null
            try { grab.cancel() } catch { /* the page's problem */ }
            ctx.sync()
          }
          if (panel.state.out) ctx.restore = origin   // the page has not given it back yet: it will be put there as it comes in
          else if (origin.auto) panel.resetPosition()
          else panel.moveTo(origin.x, origin.y, { behind: origin.behind })
        } else {
          if (ctx.grab) {
            const grab = ctx.grab
            ctx.grab = null
            try { grab.drop() } catch { /* the page's problem */ }
            ctx.sync()
          }
          if (!panel.state.out) {
            const r = panel.rect
            panel.moveTo(r.x, r.y, { snap: true })
          }
        }
        if (e.phase === 'end') { ctx.pointerId = null; panel.setStatus({ dragging: false }) }
        return true
      },
      { ...HANDLER, id: 'panel.move', label: 'Move a panel by its title bar', when: { button: 'left' } },
    ),
  )

  interface ResizeData {
    startW: number
    startH: number
    minW: number
    touched: boolean
    orig: { x: number | null; y: number | null; width: number | null; height: number | null }
  }
  const RESIZE = '__gosResize'
  offs.push(
    g.on(
      'drag',
      (e) => {
        const ctx = ownerOf(e, 'handle')
        if (!ctx) return false
        const { panel } = ctx
        if (e.phase === 'start') {
          const s = panel.state
          if (s.pinned || (panel.def.resize ?? 'x') === 'none') return false
          const r = panel.rect
          e.data[RESIZE] = {
            startW: r.width,
            startH: r.height,
            minW: minWidthOf(ctx),
            touched: false,
            orig: { x: s.x, y: s.y, width: s.width, height: s.height },
          } satisfies ResizeData
          panel.setStatus({ resizing: true })
        }
        const d = e.data[RESIZE] as ResizeData
        if (e.phase === 'move' || e.phase === 'start') {
          // Height follows only once the pointer really left the horizontal, and only for 'xy' panels.
          // A collapsed panel (its title bar alone) is resized in width only: its stored height is left as it is.
          if (panel.def.resize === 'xy' && !panel.state.collapsed && Math.abs(e.dy) >= core.config.resizeHeightPx) d.touched = true
          panel.resizeTo(d.startW + e.dx, d.touched ? d.startH + e.dy : undefined, { source: 'pointer', minWidth: d.minW })
        } else if (e.cancelled) {
          panel.resetSize()
          if (d.orig.width !== null) panel.resizeTo(d.orig.width, d.orig.height ?? undefined)
          if (d.orig.x === null && d.orig.y === null) panel.resetPosition()
          else if (d.orig.x !== null && d.orig.y !== null) panel.moveTo(d.orig.x, d.orig.y)
        }
        if (e.phase === 'end') panel.setStatus({ resizing: false })
        return true
      },
      { ...HANDLER, id: 'panel.resize', label: 'Resize a panel by its handle', when: { button: 'left' } },
    ),
  )

  offs.push(
    g.on(
      'doubleTap',
      (e) => {
        const ctx = ownerOf(e, 'bar')
        if (!ctx || ctx.panel.def.collapsible === false) return false
        ctx.panel.collapse()
        return true
      },
      { ...HANDLER, id: 'panel.collapse', label: 'Collapse or expand a panel', when: { button: 'left' } },
    ),
    g.on(
      'doubleTap',
      (e) => {
        const ctx = ownerOf(e, 'handle')
        if (!ctx) return false
        ctx.panel.resetSize()
        return true
      },
      { ...HANDLER, id: 'panel.resetSize', label: 'Reset a panel to its original size', when: { button: 'left' } },
    ),
  )

  // Mounting

  const mountPanel = (panel: Panel, parts: PanelMountParts): PanelMount => {
    const id = panel.id
    mounts.get(id)?.rootTeardown?.()
    const root = parts.root
    const cancels = new Set<() => void>()
    let observer: ResizeObserver | null = null
    let mutations: MutationObserver | null = null
    const ctx: Ctx = {
      panel,
      root,
      bar: null,
      handle: null,
      content: parts.content ?? null,
      alive: true,
      animate: false,
      wide: false, capMin: false,
      intrinsic: null,
      contentMin: null,
      watching: false,
      stale: false,
      invalidate: () => undefined,
      written: new Map(),
      barTeardown: null,
      handleTeardown: null,
      rootTeardown: null,
      ownHandle: false,
      ownNoGrab: false,
      place: null,
      reparent: parts.reparent !== false,
      origin: null,
      into: null,
      home: null,
      lastOut: null,
      leftAt: null,
      watchedHost: null,
      grab: null,
      pointerId: null,
      restore: null,
      sync: () => undefined,
      offPlace: null,
      observe: () => undefined,
      measure: () => undefined,
      apply: () => undefined,
    }
    mounts.set(id, ctx)
    syncEscape()
    // A panel that may leave its host: its place in the page, by its zone name. Without `options.place`, `def.place` or an answer, nothing changes.
    if (typeof options.place === 'function' && (panel.def.place === 'page' || panel.def.place === 'view')) {
      try {
        const p = options.place(panelZone(id))
        if (p && typeof p === 'object') ctx.place = p
      } catch { /* a place that throws is not there */ }
    }

    const setAttr = (el: HTMLElement, name: string, value: string | null, key = `a:${name}`) => {
      if (ctx.written.get(key) === value) return
      ctx.written.set(key, value)
      if (value === null) el.removeAttribute(name)
      else el.setAttribute(name, value)
    }
    const flag = (name: string, on: boolean) => setAttr(root, `data-gos-${name}`, on ? '' : null)
    const setStyle = (prop: 'transform' | 'width' | 'minWidth' | 'maxWidth' | 'height' | 'zIndex' | 'opacity', value: string) => {
      const key = `s:${prop}`
      if (ctx.written.get(key) === value) return
      ctx.written.set(key, value)
      root.style[prop] = value
    }

    ctx.apply = () => {
      if (!ctx.alive) return
      const s = panel.state
      const r = panel.rect
      const { def } = panel
      // A hidden panel keeps its last place: its root may still be fading out (an automatic panel has no place any more).
      // Out, the page places it: no transform, no z-index (the page's element stacks it).
      if (s.out) setStyle('transform', '')
      else if (s.visible || !ctx.written.has('s:transform')) setStyle('transform', `translate3d(${r.x}px, ${r.y}px, 0)`)
      if (s.width !== null) {
        // A width saved elsewhere (other font, grown content) never makes the content scroll sideways.
        // Never wider than the area, even when its content would like to be: `min-width` beats `max-width`, so the
        // min-content floor is released (capMin, measured) when it would not fit.
        setStyle('width', `${s.width}px`)
        setStyle('minWidth', ctx.capMin ? '0' : 'min-content')
        setStyle('maxWidth', s.out ? '' : `calc(100% - ${core.config.margin * 2}px)`)
      } else if (def.fit) {
        const max = typeof def.fit === 'object' ? def.fit.max : 720
        setStyle('width', 'max-content')
        setStyle('minWidth', def.width !== undefined ? `${def.width}px` : '')
        setStyle('maxWidth', s.out ? `${max}px` : `min(${max}px, calc(100% - ${core.config.margin * 2}px))`)
      } else {
        setStyle('width', def.width !== undefined ? `${def.width}px` : '')
        setStyle('minWidth', '')
        setStyle('maxWidth', ctx.wide && !s.out ? `calc(100% - ${core.config.margin * 2}px)` : '')
      }
      setStyle('height', s.height !== null && !s.collapsed ? `${s.height}px` : '')
      setStyle('zIndex', s.out ? '' : String(core.config.zBase + s.order))
      setStyle('opacity', String(s.opacity))
      flag('ready', s.ready)
      flag('animate', ctx.animate)
      flag('dragging', s.dragging)
      flag('resizing', s.resizing)
      flag('collapsed', s.collapsed)
      flag('pinned', s.pinned)
      flag('visible', s.visible)
      flag('out', s.out)
      // Out, the stage of the page moves it by its bar; its resize handle must not (a press in the bar would move the zone).
      if (ctx.bar && !ctx.ownHandle) setAttr(ctx.bar, 'data-gos-handle', s.out ? '' : null, 'a:handle')
      if (ctx.handle && ctx.bar && !ctx.ownNoGrab && ctx.handle !== ctx.bar && ctx.bar.contains(ctx.handle)) setAttr(ctx.handle, 'data-gos-no-grab', s.out ? '' : null, 'a:nograb')
      if (ctx.bar && ctx.written.has('own:aria')) setAttr(ctx.bar, 'aria-keyshortcuts', s.pinned ? null : ARIA_KEYS, 'a:aria')
    }

    ctx.measure = () => {
      if (!ctx.alive) return
      const host = resolveHost()
      if (observer && host && host !== ctx.watchedHost) {   // the host became known (a root that came home late)
        if (ctx.watchedHost) (observer as { unobserve?: (el: Element) => void }).unobserve?.(ctx.watchedHost)
        ctx.watchedHost = host
        observer.observe(host)
      }
      const box: Box | undefined = host ? { width: host.clientWidth, height: host.clientHeight } : undefined
      // Does the content's own minimum fit in the area? Measured with the floor released, then put back. The width
      // only changes with the content, so it is kept (ctx.intrinsic) and a resize of the root or the host only compares
      // it. Dropped by a content change (not during a gesture: at its end), measured again here, at the next callback.
      if (host && panel.state.width !== null && host.clientWidth > 0) {
        let intrinsic = ctx.intrinsic
        if (intrinsic === null) {
          const st = root.style
          const prev = { w: st.width, min: st.minWidth, max: st.maxWidth }
          st.minWidth = '0'
          st.maxWidth = 'none'
          st.width = 'min-content'
          intrinsic = Math.ceil(root.getBoundingClientRect().width)
          st.width = prev.w
          st.minWidth = prev.min
          st.maxWidth = prev.max
          if (ctx.watching && intrinsic > 0) ctx.intrinsic = intrinsic // 0: not shown, measured again when it is
        }
        if (intrinsic !== null) {
          const cap = intrinsic > host.clientWidth - core.config.margin * 2
          if (cap !== ctx.capMin) {
            ctx.capMin = cap
            ctx.apply()
          }
        }
      }
      // A default width the area cannot hold is capped (only then: the app's own `max-width` rules the rest of the time).
      const { width: asked, fit } = panel.def
      const wide = !fit && asked !== undefined && !!host && host.clientWidth > 0 && asked > host.clientWidth - core.config.margin * 2
      if (wide !== ctx.wide) {
        ctx.wide = wide
        ctx.apply()
      }
      core.reportGeometry(id, { width: root.offsetWidth, height: root.offsetHeight }, box)
      if (!panel.state.ready) {
        panel.setStatus({ ready: true })
        // Two frames later: the starting position is placed without a transition, the next moves glide.
        const cancelOuter = frame(() => {
          cancels.delete(cancelOuter)
          const cancelInner = frame(() => {
            cancels.delete(cancelInner)
            ctx.animate = true
            ctx.apply()
          })
          cancels.add(cancelInner)
        })
        cancels.add(cancelOuter)
      }
    }

    ctx.invalidate = () => {
      if (panel.state.dragging || panel.state.resizing) {
        ctx.stale = true // kept until the gesture ends, so a label updated every frame does not cost a measure per frame
        return
      }
      ctx.intrinsic = null
      ctx.contentMin = null
    }

    /** The content changed: forget the widths, measure nothing (the next ResizeObserver callback or gesture end does). */
    const contentChanged = () => {
      if (ctx.alive) ctx.invalidate()
    }
    const onLoad = () => contentChanged() // an image arriving inside the root (load does not bubble: captured)
    const watch = () => {
      if (!ctx.alive || mutations) return
      const MO = (globalThis as { MutationObserver?: typeof MutationObserver }).MutationObserver
      if (typeof MO === 'undefined') return // nothing can tell: measured at every callback, as it always was
      mutations = new MO(contentChanged)
      mutations.observe(root, { childList: true, subtree: true, characterData: true })
      root.addEventListener('load', onLoad, true)
      ctx.watching = true
    }
    const unwatch = () => {
      mutations?.disconnect()
      mutations = null
      root.removeEventListener('load', onLoad, true)
      ctx.watching = false
      ctx.intrinsic = null
      ctx.contentMin = null
      ctx.stale = false
    }

    ctx.observe = () => {
      watch()
      observer?.disconnect()
      observer = null
      const RO = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
      if (typeof RO === 'undefined') return
      observer = new RO(() => ctx.measure())
      observer.observe(root)
      const host = resolveHost()
      ctx.watchedHost = host
      if (host) observer.observe(host)
    }

    const setBar = (el: HTMLElement | null) => {
      ctx.barTeardown?.()
      ctx.barTeardown = null
      ctx.written.delete('a:aria')
      ctx.written.delete('own:aria')
      ctx.written.delete('a:handle')
      ctx.bar = el
      ctx.ownHandle = !!el && el.hasAttribute('data-gos-handle')
      if (!el) return
      const detach = attach(el, g, {
        window: win,
        // A panel that may leave its host follows its pointer on the window: once out, the page's stage takes the pointer.
        ...(ctx.place ? { track: 'window' as const } : {}),
        filter: (ev) => {
          const t = ev.target as Element | null
          const hit = t && typeof t.closest === 'function' ? t.closest(NO_DRAG_SELECTOR) : null
          return !(hit && hit !== el && el.contains(hit))
        },
      })
      const onKey = (ev: KeyboardEvent) => {
        if (ev.target !== el) return // the buttons of the bar handle their own keys
        const cfg = core.config
        if (ev.key === 'Enter') {
          if (panel.def.collapsible === false) return
          ev.preventDefault()
          panel.collapse()
          return
        }
        const delta = ARROWS[ev.key]
        if (!delta || panel.state.pinned || panel.state.out) return
        ev.preventDefault()
        const step = cfg.keyStep * (ev.shiftKey ? cfg.keyFastFactor : 1)
        panel.moveBy(delta[0] * step, delta[1] * step, { source: 'key' })
      }
      el.addEventListener('keydown', onKey as EventListener)
      const prev = { touchAction: el.style.touchAction, userSelect: el.style.userSelect }
      el.style.touchAction = 'none'
      el.style.userSelect = 'none'
      let addedTab = false
      if (!el.hasAttribute('tabindex')) {
        el.setAttribute('tabindex', '0')
        addedTab = true
      }
      let addedAria = false
      if (!el.hasAttribute('aria-keyshortcuts')) {
        addedAria = true
        ctx.written.set('own:aria', null)
      }
      ctx.apply()
      ctx.barTeardown = () => {
        detach()
        if (!ctx.ownHandle && ctx.written.get('a:handle') === '') el.removeAttribute('data-gos-handle')
        ctx.written.delete('a:handle')
        el.removeEventListener('keydown', onKey as EventListener)
        el.style.touchAction = prev.touchAction
        el.style.userSelect = prev.userSelect
        if (addedTab) el.removeAttribute('tabindex')
        if (addedAria) {
          el.removeAttribute('aria-keyshortcuts')
          ctx.written.delete('own:aria')
          ctx.written.delete('a:aria')
        }
      }
    }

    const setHandle = (el: HTMLElement | null) => {
      ctx.handleTeardown?.()
      ctx.handleTeardown = null
      ctx.handle = el
      ctx.ownNoGrab = !!el && (typeof el.closest === 'function' ? el.closest('[data-gos-no-grab]') !== null : el.hasAttribute('data-gos-no-grab'))
      if (!el) return
      const detach = attach(el, g, { window: win })
      const onKey = (ev: KeyboardEvent) => {
        const delta = ARROWS[ev.key]
        const s = panel.state
        // Collapsed: the width only (the stored height stays, the title bar has no height to give).
        const xy = panel.def.resize === 'xy' && !s.collapsed
        if (!delta || s.pinned || (panel.def.resize ?? 'x') === 'none') return
        ev.preventDefault()
        // Left/right change the width; up/down the height, for 'xy' panels only.
        if (!delta[0] && !xy) return
        const cfg = core.config
        const step = cfg.keyStep * (ev.shiftKey ? cfg.keyFastFactor : 1)
        // The size already chosen rather than the measure: a held key repeats faster than the measure follows.
        panel.grow(delta[0] * step, delta[1] && xy ? delta[1] * step : 0, { source: 'key', minWidth: minWidthOf(ctx) })
      }
      el.addEventListener('keydown', onKey as EventListener)
      const prev = { touchAction: el.style.touchAction, userSelect: el.style.userSelect }
      el.style.touchAction = 'none'
      el.style.userSelect = 'none'
      ctx.handleTeardown = () => {
        detach()
        if (!ctx.ownNoGrab && ctx.written.get('a:nograb') === '') el.removeAttribute('data-gos-no-grab')
        ctx.written.delete('a:nograb')
        el.removeEventListener('keydown', onKey as EventListener)
        el.style.touchAction = prev.touchAction
        el.style.userSelect = prev.userSelect
      }
    }

    const onRootDown = (ev: Event) => {
      panel.bringToFront()
      // Out, the press must reach the stage of the page (the bar is a handle of its zone).
      if (isolate && !panel.state.out) ev.stopPropagation()
    }
    root.addEventListener('pointerdown', onRootDown)
    // The end of a gesture measures once (nothing is during it); a panel that collapses or shows again changes what
    // its content needs.
    let wasBusy = false
    let wasCollapsed = panel.state.collapsed
    let wasVisible = panel.state.visible
    const offChange = panel.on('change', () => {
      ctx.apply()
      const s = panel.state
      const busy = s.dragging || s.resizing
      const shapeChanged = s.collapsed !== wasCollapsed || s.visible !== wasVisible
      const gestureEnded = wasBusy && !busy
      wasBusy = busy
      wasCollapsed = s.collapsed
      wasVisible = s.visible
      if (shapeChanged) ctx.invalidate()
      if (gestureEnded) {
        ctx.intrinsic = null
        if (ctx.stale) {
          ctx.contentMin = null // the content changed during the gesture: the 'content' minimum (ten layouts) goes too
          ctx.stale = false
        }
        ctx.measure()
      }
    })

    /** Follows the place: out or not, and in which element; moves the root there (and back) unless the renderer does. */
    ctx.sync = () => {
      const place = ctx.place
      if (!ctx.alive || !place) return
      let out = false
      let el: HTMLElement | null = null
      try { out = place.out === true; el = place.el ?? null } catch { out = false }
      const was = panel.state.out
      homeOfCtx(ctx)   // the root is at home or about to leave: remember where, before anything moves it
      if (el) ctx.lastOut = el
      if (!was && out) {
        const r = panel.rect
        ctx.leftAt = { x: panel.state.x ?? r.x, y: panel.state.y ?? r.y, auto: panel.state.auto, behind: !!panel.state.behind }
      }
      if (out !== was) panel.setStatus({ out })
      if (ctx.reparent) {
        if (out && el) {
          if (root.parentNode !== el) {
            if (!ctx.origin) ctx.origin = { parent: root.parentNode as Node, next: root.nextSibling }
            el.appendChild(root)
            ctx.into = el
            // A browser lets go of the pointer an element held when it is moved: the bar takes it again.
            if (ctx.pointerId !== null && ctx.bar) capturePointer(ctx.bar, ctx.pointerId)
          }
        } else if (!out) putBack()
      }
      if (was && !out) {
        const back = ctx.restore
        ctx.restore = null
        // Given back by the page outside this panel's own drag: where it was when it left, kept inside its host. In its own
        // drag it follows the pointer again, held by the host.
        const left = ctx.leftAt
        ctx.leftAt = null
        const target = back ?? (ctx.pointerId === null ? left : null)
        const place = () => {
          if (!target) return
          if (target.auto) panel.resetPosition()
          else panel.moveTo(target.x, target.y, { behind: target.behind })
        }
        observeHost()
        ctx.measure()   // its size is the one of its host again
        place()
        // A renderer may put the root back a tick after the place said so: measured again once it is there.
        const late = root.parentElement
        if (late && ctx.place && inPage(ctx, late)) {
          const cancel = frame(() => {
            cancels.delete(cancel)
            if (!ctx.alive || panel.state.out) return
            observeHost()
            ctx.measure()
            place()
          })
          cancels.add(cancel)
        }
      }
    }
    /** The root goes back to its own parent, before the sibling it had (if that is still there), else at the end. */
    const putBack = () => {
      const o = ctx.origin
      const into = ctx.into
      ctx.origin = null
      ctx.into = null
      if (!o || !into || root.parentNode !== into) return
      const next = o.next
      if (next && next.parentNode === o.parent) o.parent.insertBefore(root, next)
      else o.parent.appendChild(root)
    }
    if (ctx.place) {
      try {
        const off = ctx.place.on(() => ctx.sync())
        if (typeof off === 'function') ctx.offPlace = off
      } catch { /* no subscription: the place is read at mount and at the end of a drag */ }
    }

    setBar(parts.bar ?? null)
    setHandle(parts.resize ?? null)
    ctx.sync()   // a page that kept its zone (a reload): the panel is out from the start
    // The first panel may be what makes the host known: the obstacles are measured against it before the panel is placed.
    if (tracked.size) {
      observeHost()
      measureObstacles()
    }
    ctx.apply()
    watch() // before the first measure, which is the one that is kept
    ctx.measure()
    ctx.observe()

    const unmount = ((o?: UnmountOptions) => {
      if (!ctx.alive) return
      ctx.alive = false
      ctx.offPlace?.()
      ctx.offPlace = null
      if (ctx.grab) { try { ctx.grab.cancel() } catch { /* the page's problem */ } ctx.grab = null }
      for (const c of [...cancels]) c()
      cancels.clear()
      observer?.disconnect()
      observer = null
      unwatch()
      ctx.barTeardown?.()
      ctx.handleTeardown?.()
      root.removeEventListener('pointerdown', onRootDown)
      offChange()
      // Back in its own parent (the page keeps its zone: no `home()`), unless it is leaving with a transition of its own.
      if (!o?.keepStyles) putBack()
      if (mounts.get(id) === ctx) {
        mounts.delete(id)
        syncEscape()
        panel.setStatus({ ready: false, dragging: false, resizing: false, out: false })
        core.forgetGeometry(id)
      }
      if (o?.keepStyles) {
        // The root is leaving with a transition: it stays where and as it is; only what is interactive stops.
        root.removeAttribute('data-gos-dragging')
        root.removeAttribute('data-gos-resizing')
        return
      }
      for (const name of ['ready', 'animate', 'dragging', 'resizing', 'collapsed', 'pinned', 'visible', 'out']) {
        root.removeAttribute(`data-gos-${name}`)
      }
      for (const prop of ['transform', 'width', 'minWidth', 'maxWidth', 'height', 'zIndex', 'opacity'] as const) {
        root.style[prop] = ''
      }
    }) as PanelMount
    ctx.rootTeardown = unmount
    unmount.update = (next) => {
      if (!ctx.alive) return
      let changed = false
      if ('content' in next) {
        if ((next.content ?? null) !== ctx.content) changed = true
        ctx.content = next.content ?? null
      }
      if ('bar' in next && (next.bar ?? null) !== ctx.bar) {
        setBar(next.bar ?? null)
        changed = true
      }
      if ('resize' in next && (next.resize ?? null) !== ctx.handle) setHandle(next.resize ?? null)
      if (changed) contentChanged() // the parts the minimum is read from changed
    }
    return unmount
  }

  /** Asks the page to put a panel that is out back in its window. */
  const homeOf = (id: string): boolean => {
    const ctx = mounts.get(id)
    if (!ctx?.place || !ctx.panel.state.out) return false
    let ok = false
    try { ok = ctx.place.home() === true } catch { ok = false }
    ctx.sync()
    return ok
  }
  const outElOf = (id: string): HTMLElement | null => {
    const ctx = mounts.get(id)
    if (!ctx?.place || !ctx.panel.state.out) return null
    try { return ctx.place.el ?? null } catch { return null }
  }

  const wrap = (api: PanelCore): Panel => {
    let w = wrappers.get(api)
    if (!w) {
      const created = Object.create(api, {
        mount: { value: (parts: PanelMountParts) => mountPanel(created as Panel, parts), enumerable: true },
        home: { value: () => homeOf(api.id), enumerable: true },
        outEl: { get: () => outElOf(api.id), enumerable: true },
        // A panel that is out goes home first (the page may refuse: it is closed all the same).
        hide: { value: () => { homeOf(api.id); api.hide() }, enumerable: true },
        toggle: { value: () => { if (api.state.visible) created.hide(); else api.show() }, enumerable: true },
      }) as Panel
      wrappers.set(api, (w = created))
    }
    return w
  }

  return {
    define: (def) => wrap(core.define(def)),
    get: (id) => {
      const api = core.get(id)
      return api ? wrap(api) : undefined
    },
    list: () => core.list().map(wrap),
    remove(id) {
      mounts.get(id)?.rootTeardown?.()
      core.remove(id)
    },
    setHost(el) {
      hostEl = el
      observeHost()
      measureObstacles()
      for (const ctx of mounts.values()) {
        ctx.observe()
        ctx.measure()
      }
    },
    get config() { return core.config },
    get dirty() { return core.dirty },
    get canRearrange() { return core.canRearrange },
    get ready() { return core.ready },
    save: () => core.save(),
    snapshot: () => core.snapshot(),
    restore: (snapshot) => core.restore(snapshot),
    revert: () => core.revert(),
    rearrange: () => core.rearrange(),
    relayout() {
      observeHost()
      measureObstacles()
      for (const ctx of mounts.values()) {
        ctx.intrinsic = null // the one way for the app to say "measure again" (a font, a stylesheet: nothing else tells)
        ctx.contentMin = null
        ctx.stale = false
        ctx.measure()
      }
      core.relayout()
    },
    setObstacle: (id, rect, o) => core.setObstacle(id, rect, o),
    get obstacles() { return core.obstacles },
    trackObstacle,
    collapseAll,
    hideReopenable,
    reopenable,
    on: (type, fn) => core.on(type, fn),
    destroy() {
      if (destroyed) return
      for (const t of [...tracked.values()]) t.off()
      offMarks()
      destroyed = true
      cancelObstacles?.()
      cancelObstacles = null
      obstacleObserver?.disconnect()
      obstacleObserver = null
      following.clear()
      for (const ctx of [...mounts.values()]) ctx.rootTeardown?.()
      syncEscape()
      for (const off of offs) off()
      if (ownGestures) g.destroy()
      core.destroy()
    },
  }
}
