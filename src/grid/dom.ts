// DOM controller of the grid layer: createGrid wraps the pure geometry and wires real elements to a Gestures instance.
// Controlled: the app owns the plan (the tiles). The controller turns pointer and key input into `preview` / `track`
// (what the plan would be, where the dragged tile is), `commit` (the app applies it), `refused`, `select`, `cell`, `cancel`.
// Nothing here touches the DOM at import time; every access happens in setHost() / mount() / beginPlace().
import { attach } from '../dom.ts'
import { capturePointer, releasePointer } from '../air.ts'
import { DEFAULT_PRESS } from '../config.ts'
import { createGestures, type Gestures } from '../gestures.ts'
import type { GestureEvent, PressConfig } from '../types.ts'
import { DEFAULT_GRID, type GridConfig } from './config.ts'
import {
  cellAt, clampTile, edgeScrollSpeed, gridMetrics, maxHeightFor, moveTile, placeTile, positionRefusals, resizeTile,
  sameLayout, sizeRefusals, snapOrigin, snapSize, tileAtCell, tileBounds, tileBox,
  type GridEdge, type GridLimits, type GridMetrics, type GridRefusalReason, type GridTile, type TileBox,
} from './geometry.ts'

// ---------------------------------------------------------------------------------------------------------------------
// Public types

export type GridKind = 'move' | 'resize' | 'place'
/** Who asked: a pointer drag, a keyboard step, or a direct call (`moveTo`, `resizeTo`, `placeAt`). */
export type GridSource = 'pointer' | 'key' | 'api'

/** The app applies this: `tiles` is the whole new plan (the pushed tiles included). */
export interface GridCommit { kind: GridKind; id: string; tile: GridTile; tiles: GridTile[]; source: GridSource }

/**
 * A request the grid did not (fully) grant. Nothing changes in what it allows: this only reports it.
 * `edge` is the side that was pushed (for a size, the tile's own right / bottom side; for `push`, `bottom`).
 * `requested` / `granted`: the cell (a position) or the size (a resize) asked and given along that axis.
 */
export interface GridRefusal {
  id: string
  kind: GridKind
  reason: GridRefusalReason
  edge: GridEdge
  source: GridSource
  requested: number
  granted: number
  /** First refusal of a contact: a pointer drag held against the same edge reports `false` until it leaves it. Always `true` for keys and calls. */
  fresh: boolean
}

/** Where the dragged tile is while a pointer gesture runs (pixels from the host's top left), and where it would land. */
export interface GridTrack {
  kind: GridKind
  id: string
  /** Follows the pointer, kept inside the host (a resize: kept between the tile's smallest and largest size). */
  box: TileBox
  /** The cells it would take now: the last valid spot. */
  col: number
  row: number
  width: number
  height: number
  /** The pointer is over a spot that fits (false: `col` / `row` are the last valid ones, `refused` was reported). */
  valid: boolean
  /** `place` only: the pointer is over the grid (false: releasing cancels). Always true for a move or a resize. */
  inside: boolean
}

export interface GridHoldProgress { id: string; phase: 'start' | 'move' | 'end'; progress: number; x: number; y: number; endReason?: GestureEvent['endReason'] }

export interface GridEvents {
  /** The plan as it would be when the gesture ends. `null`: nothing differs from the app's tiles (the gesture ended, or the pointer is back at the start). */
  preview: GridTile[] | null
  /** The dragged tile follows the pointer; `null` when the gesture ends. */
  track: GridTrack | null
  commit: GridCommit
  refused: GridRefusal
  /** A tap (or a held finger released) on a tile, its grip or its resize handle. `double`: it was the second tap of a double tap. */
  select: { id: string; double: boolean }
  /** A tap on an empty cell of the host. */
  cell: { col: number; row: number; double: boolean }
  /** A move, resize or place that was cancelled (Escape, blur, a lost pointer, a tile that left). */
  cancel: { kind: GridKind; id: string }
  /** `setTiles` gave a plan that differs from the one before it (a tile added, gone, moved or resized; not their order alone). */
  tiles: readonly GridTile[]
  /** The cell size changed (host resized, limits or gap changed); `null` while the host has no size. */
  metrics: GridMetrics | null
  /** A finger waits on a tile body for its hold (a ring can follow it). Registering for it makes the Gestures instance tick. */
  holdProgress: GridHoldProgress
}
export type GridEventType = keyof GridEvents

export interface GridOptions {
  limits: GridLimits
  tiles?: readonly GridTile[]
  /** The resolved `grid` config (`resolveGridConfig`), or a function read at each use. */
  config?: GridConfig | (() => GridConfig)
  /** Share the app's Gestures instance instead of creating a private one (its press config is then used as is). */
  gestures?: Gestures
  /** Press tolerances of the private Gestures instance. Ignored when `gestures` is given. */
  press?: PressConfig | (() => PressConfig)
  /** `fill` (default): the cells fill the host's width and height (`limits.rows` rows). `square`: the cell's height is its width (rows grow). */
  cells?: 'fill' | 'square'
  /** Arrow keys on a focused tile move it, on its resize handle resize it. Default false: the grid reads no key. */
  keys?: boolean
  /** Lock text selection and show a cursor on `<body>` while a drag runs. Default true. */
  lockBody?: boolean
  /** Window used for key / blur / click tracking. Default: the global window. */
  window?: Window
  /** One-shot next-frame scheduler returning a cancel function. Default: requestAnimationFrame, else a 16 ms timeout. */
  frame?: (cb: () => void) => () => void
  now?: () => number
  setTimeout?: (fn: () => void, ms: number) => unknown
  clearTimeout?: (handle: any) => void
}

export interface GridMountParts {
  id: string
  /** The tile's element: a tap selects, a mouse drag moves, a finger moves it after a short hold. Gets the `data-gos-*` attributes. */
  root: HTMLElement
  /** Moves at once (a finger too). Usually inside `root`. */
  grip?: HTMLElement
  /** Resizes at once. Usually inside `root`. */
  resize?: HTMLElement
}

/** Returned by `mount`: call it to unmount. `update` swaps grip / resize without remounting the root. */
export interface GridMount {
  (): void
  update(parts: Partial<Pick<GridMountParts, 'grip' | 'resize'>>): void
}

export interface Grid {
  /** The element whose box is the grid. Default: the parent of the first mounted root. */
  setHost(el: HTMLElement | null): void
  /** The app's plan. A gesture in progress follows it; one whose tile left is cancelled. */
  setTiles(tiles: readonly GridTile[]): void
  setLimits(limits: GridLimits): void
  /** Overrides `config.gap` (an app that derives it from its own unit); `null` goes back to the config. */
  setGap(px: number | null): void
  mount(parts: GridMountParts): GridMount
  /**
   * A drag that starts outside the grid (a tray): pass the `pointerdown` of the source element. A ghost follows the
   * pointer (`track`), the plan is previewed where it would land, releasing over the grid commits `place`, elsewhere
   * cancels. Returns false when it cannot start (not the primary button, no host size yet).
   */
  beginPlace(id: string, size: { width: number; height: number }, event: PointerEvent): boolean
  /** Programmatic requests: same rules, `commit` / `refused` with source `api`. Return whether a commit was emitted. */
  moveTo(id: string, col: number, row: number): boolean
  resizeTo(id: string, width: number, height: number): boolean
  placeAt(tile: GridTile): boolean
  /** Cancels the gesture in progress (no commit). */
  cancel(): void
  /** Where a tile (or a tile id of the plan) is drawn, in pixels from the host's top left; `null` before the host is measured. */
  box(tile: string | Pick<GridTile, 'col' | 'row' | 'width' | 'height'>): TileBox | null
  readonly tiles: readonly GridTile[]
  readonly limits: GridLimits
  readonly config: GridConfig
  readonly metrics: GridMetrics | null
  /** The last emitted preview plan (`null`: none). */
  readonly preview: GridTile[] | null
  readonly track: GridTrack | null
  /** A pointer gesture (move, resize, place) is running. */
  readonly busy: boolean
  /** A drag ended a moment ago: the click that follows it is swallowed; this says so for what is not a click. */
  recentlyDragged(): boolean
  on<K extends GridEventType>(type: K, fn: (value: GridEvents[K]) => void): () => void
  destroy(): void
}

// ---------------------------------------------------------------------------------------------------------------------
// Implementation

const NO_DRAG_SELECTOR = 'button, a, input, select, textarea, [data-gos-no-drag]'
const ARROWS: Record<string, [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
const OWNER = '__gosGrid'

/** A part of a tile that keeps its own gestures: a button, a field, a link or `data-gos-no-drag` inside the root. */
function leftAlone(root: HTMLElement, target: unknown): boolean {
  const t = target as Element | null
  const hit = t && typeof t.closest === 'function' ? t.closest(NO_DRAG_SELECTOR) : null
  return !!hit && hit !== root && root.contains(hit)
}
const FLAGS = ['tile', 'lifted', 'dragging', 'resizing']

type Found = { edge: GridEdge; reason: GridRefusalReason; requested: number; granted: number }
type Part = 'body' | 'grip' | 'handle' | 'cell'
interface Owner { ctx: Ctx | null; part: Part }

interface Ctx {
  id: string
  root: HTMLElement
  grip: HTMLElement | null
  handle: HTMLElement | null
  alive: boolean
  written: Map<string, string | null>
  gripTeardown: (() => void) | null
  handleTeardown: (() => void) | null
  rootTeardown: () => void
  teardown: (() => void) | null
}

interface Session {
  kind: GridKind
  id: string
  /** The tile as it was (a place: the new tile at 0, 0, normalised). */
  tile: GridTile
  ctx: Ctx | null
  /** The last valid plan that differs from the app's; null while nothing differs. */
  plan: GridTile[] | null
  col: number
  row: number
  width: number
  height: number
  spot: { a: number; b: number } | null
  spotOk: boolean
  /** The `push` refusal of the current spot, reported again while the pointer stays on it. */
  pushFound: Found | null
  inside: boolean
  pointer: { x: number; y: number }
  grab: { x: number; y: number }
  box0: TileBox
  contacts: Set<string>
  pointerKind: string
  frameCancel: (() => void) | null
  scroller: HTMLElement | Window | null
  cleanup: (() => void)[]
  /** The pointer left its starting point by more than the drag threshold (a press that did not move is a tap: no click guard). */
  moved: boolean
  origin: { x: number; y: number }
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

const within = (el: HTMLElement | null, target: unknown): boolean =>
  !!el && (el === target || (typeof el.contains === 'function' && !!target && el.contains(target as Node)))

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max))

const sameTrack = (a: GridTrack | null, b: GridTrack): boolean =>
  !!a && a.kind === b.kind && a.id === b.id && a.col === b.col && a.row === b.row && a.width === b.width && a.height === b.height
  && a.valid === b.valid && a.inside === b.inside && a.box.x === b.box.x && a.box.y === b.box.y
  && a.box.width === b.box.width && a.box.height === b.box.height

function scrollParentOf(el: HTMLElement): HTMLElement | null {
  const view = el.ownerDocument?.defaultView ?? (globalThis as { window?: Window }).window
  const style = view?.getComputedStyle
  if (typeof style !== 'function') return null
  for (let p = el.parentElement; p; p = p.parentElement) {
    const overflow = style.call(view, p).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

export function createGrid(options: GridOptions): Grid {
  const win = options.window ?? (globalThis as { window?: Window }).window
  const frame = options.frame ?? defaultFrame
  const now = options.now ?? (() => performance.now())
  const setT = options.setTimeout ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearT = options.clearTimeout ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const keysOn = options.keys ?? false
  const lockBody = options.lockBody ?? true
  const square = options.cells === 'square'
  let limits: GridLimits = options.limits
  let tiles: readonly GridTile[] = options.tiles ?? []
  // A copy of the plan last announced: an array edited in place and given back is still seen as changed.
  const copyOf = (list: readonly GridTile[]) => list.map((t) => ({ id: t.id, col: t.col, row: t.row, width: t.width, height: t.height }))
  let announced = copyOf(tiles)
  let gapOverride: number | null = null
  let hostEl: HTMLElement | null = null
  let hostDetach: (() => void) | null = null
  let observer: ResizeObserver | null = null
  let metrics: GridMetrics | null = null
  let session: Session | null = null
  let previewOut: GridTile[] | null = null
  let trackOut: GridTrack | null = null
  let lastDragEnd = -Infinity
  let guardOff: (() => void) | null = null
  let destroyed = false
  const mounts = new Map<string, Ctx>()
  const listeners = new Map<GridEventType, Set<(v: never) => void>>()

  const config = (): GridConfig => (typeof options.config === 'function' ? options.config() : (options.config ?? DEFAULT_GRID))
  const gap = (): number => gapOverride ?? config().gap

  // One Gestures per grid (or the app's): a press config whose tap tolerance is the drag threshold.
  const pressConfig = (): PressConfig => {
    const p = typeof options.press === 'function' ? options.press() : (options.press ?? DEFAULT_PRESS)
    const d = config().dragPx
    return d === null ? p : { ...p, tapPx: d }
  }
  const ownGestures = options.gestures === undefined
  const g: Gestures = options.gestures ?? createGestures({ config: pressConfig })

  // ---- events

  const emit = <K extends GridEventType>(type: K, value: GridEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) {
      try { (fn as (v: GridEvents[K]) => void)(value) } catch (err) { console.error(err) }
    }
  }
  const setPreview = (plan: GridTile[] | null) => {
    if (plan === previewOut) return
    previewOut = plan
    emit('preview', plan)
  }
  const setTrack = (t: GridTrack | null) => {
    if (t === null ? trackOut === null : sameTrack(trackOut, t)) return
    trackOut = t
    emit('track', t)
  }

  // ---- host and metrics

  const resolveHost = (): HTMLElement | null => {
    if (hostEl) return hostEl
    for (const ctx of mounts.values()) return ctx.root.parentElement
    return null
  }
  const measure = (): GridMetrics | null => {
    const host = resolveHost()
    if (!host) return null
    const w = host.clientWidth
    const h = host.clientHeight
    if (!(w > 0) || (!square && !(h > 0))) return null
    return gridMetrics(w, square ? null : h, limits, gap())
  }
  const sameMetrics = (a: GridMetrics | null, b: GridMetrics | null) =>
    a === b || (!!a && !!b && a.cellW === b.cellW && a.cellH === b.cellH && a.gap === b.gap)
  const refresh = () => {
    const next = measure()
    if (sameMetrics(metrics, next)) return
    metrics = next
    emit('metrics', next)
  }
  const observe = () => {
    observer?.disconnect()
    observer = null
    const RO = (win as { ResizeObserver?: typeof ResizeObserver } | undefined)?.ResizeObserver
      ?? (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
    const host = resolveHost()
    if (typeof RO === 'undefined' || !host) return
    observer = new RO(() => refresh())
    observer.observe(host)
  }

  // ---- lookups

  const find = (target: unknown): Owner | null => {
    for (const ctx of mounts.values()) {
      if (within(ctx.grip, target)) return { ctx, part: 'grip' }
      if (within(ctx.handle, target)) return { ctx, part: 'handle' }
    }
    for (const ctx of mounts.values()) {
      if (!within(ctx.root, target)) continue
      if (leftAlone(ctx.root, target)) return null
      return { ctx, part: 'body' }
    }
    return within(resolveHost(), target) ? { ctx: null, part: 'cell' } : null
  }
  const ownerOf = (e: GestureEvent, ...parts: Part[]): Owner | null => {
    const o = e.data[OWNER] as Owner | undefined
    return o && parts.includes(o.part) && (!o.ctx || o.ctx.alive) ? o : null
  }
  const tileOf = (id: string): GridTile | undefined => tiles.find((t) => t.id === id)

  // ---- attributes

  const setAttr = (ctx: Ctx, name: string, value: string | null) => {
    const key = `a:${name}`
    if (ctx.written.get(key) === value) return
    ctx.written.set(key, value)
    if (value === null) ctx.root.removeAttribute(name)
    else ctx.root.setAttribute(name, value)
  }
  const flag = (ctx: Ctx, name: string, on: boolean) => setAttr(ctx, `data-gos-${name}`, on ? '' : null)
  let activeHost: string | null = null
  const setActive = (kind: GridKind | null) => {
    const host = resolveHost()
    if (kind === activeHost) return
    activeHost = kind
    if (!host) return
    if (kind) host.setAttribute('data-gos-active', kind)
    else host.removeAttribute('data-gos-active')
  }

  // ---- refusals

  /** Reports the refusals of one request. A pointer gesture is `fresh` once per contact. */
  const report = (kind: GridKind, id: string, source: GridSource, found: Found[], s?: Session) => {
    const out: GridRefusal[] = []
    const now_ = new Set<string>()
    for (const f of found) {
      const key = `${f.edge}:${f.reason}`
      now_.add(key)
      out.push({ id, kind, source, fresh: source !== 'pointer' || !s || !s.contacts.has(key), ...f })
    }
    if (source === 'pointer' && s) s.contacts = now_
    for (const r of out) emit('refused', r)
  }
  const edgesOf = (tile: GridTile, asked: { col: number; row: number }): Found[] =>
    positionRefusals(tile, asked, limits).map((r) => ({ edge: r.edge, reason: 'edge' as const, requested: r.asked, granted: r.granted }))
  const sizesOf = (id: string, at: { col: number; row: number }, asked: { width: number; height: number }) => {
    const r = sizeRefusals(id, limits, at, asked)
    const found: Found[] = r.refusals.map((f) => ({
      edge: f.axis === 'width' ? 'right' : 'bottom', reason: f.reason, requested: f.asked, granted: f.granted,
    }))
    return { size: { width: r.width, height: r.height }, found }
  }

  // ---- planning (shared by pointer gestures, keys and calls)

  interface Planned { tile: GridTile; plan: GridTile[] | null; found: Found[] }
  const planMove = (id: string, col: number, row: number): Planned | null => {
    const tile = tileOf(id)
    if (!tile) return null
    const found = edgesOf(tile, { col, row })
    const plan = moveTile(tiles, id, col, row, limits)
    if (!plan) found.push({ edge: 'bottom', reason: 'push', requested: Math.round(row), granted: tile.row })
    return { tile, plan, found }
  }
  const planResize = (id: string, width: number, height: number): Planned | null => {
    const tile = tileOf(id)
    if (!tile) return null
    const { size, found } = sizesOf(id, tile, { width, height })
    const plan = resizeTile(tiles, id, size.width, size.height, limits)
    if (!plan) found.push({ edge: 'bottom', reason: 'push', requested: Math.round(height), granted: tile.height })
    return { tile, plan, found }
  }
  const planPlace = (tile: GridTile): Planned => {
    const found = edgesOf(clampTile(tile, limits), { col: tile.col, row: tile.row })
    const plan = placeTile(tiles, tile, limits)
    if (!plan) found.push({ edge: 'bottom', reason: 'push', requested: Math.round(tile.row), granted: Math.round(tile.row) })
    return { tile: clampTile(tile, limits), plan, found }
  }

  /** The request of a key or a call: report what was refused, commit a plan that changes something. */
  const request = (kind: GridKind, id: string, planned: Planned | null, source: GridSource): boolean => {
    if (!planned) return false
    report(kind, id, source, planned.found)
    if (!planned.plan) return false
    if (kind !== 'place' && sameLayout(planned.plan, tiles)) return false
    const tile = planned.plan.find((t) => t.id === id)
    if (!tile) return false
    emit('commit', { kind, id, tile, tiles: planned.plan, source })
    return true
  }

  // ---- pointer sessions

  const guardClick = () => {
    guardOff?.()
    if (!win) return
    const onClick = (ev: Event) => {
      ev.stopPropagation()
      ev.preventDefault()
      off()
    }
    const timer = setT(() => off(), config().clickGuardMs)
    const off = () => {
      clearT(timer)
      win.removeEventListener('click', onClick, true)
      if (guardOff === off) guardOff = null
    }
    win.addEventListener('click', onClick, true)
    guardOff = off
  }

  const startSession = (s: Session) => {
    session = s
    const host = resolveHost()
    setActive(s.kind)
    if (s.ctx) { flag(s.ctx, 'lifted', true); flag(s.ctx, s.kind === 'resize' ? 'resizing' : 'dragging', true) }
    if (host) s.scroller = scrollParentOf(host) ?? win ?? null
    const body = (host?.ownerDocument ?? (globalThis as { document?: Document }).document)?.body
    if (lockBody && body) {
      const before = { userSelect: body.style.userSelect, cursor: body.style.cursor }
      body.style.userSelect = 'none'
      body.style.cursor = s.kind === 'resize' ? 'nwse-resize' : 'grabbing'
      s.cleanup.push(() => { body.style.userSelect = before.userSelect; body.style.cursor = before.cursor })
    }
    if (win) {
      // A finger that drags a tile must not also scroll the page, and a long press must not open a menu.
      const block = (ev: Event) => { if (ev.cancelable) ev.preventDefault() }
      win.addEventListener('touchmove', block, { passive: false } as AddEventListenerOptions)
      if (s.pointerKind === 'touch') win.addEventListener('contextmenu', block)
      s.cleanup.push(() => {
        win.removeEventListener('touchmove', block)
        win.removeEventListener('contextmenu', block)
      })
    }
    const tick = () => {
      s.frameCancel = null
      if (session !== s) return
      if (scrollStep(s)) update(s, s.pointer)
      s.frameCancel = frame(tick)
    }
    s.frameCancel = frame(tick)
  }

  /** Scrolls the nearest scroller while the pointer is near its top or bottom edge; true when it moved. */
  const scrollStep = (s: Session): boolean => {
    const sc = s.scroller
    if (!sc) return false
    const area = sc === win || typeof (sc as HTMLElement).getBoundingClientRect !== 'function'
      ? { top: 0, bottom: win?.innerHeight ?? 0 }
      : (sc as HTMLElement).getBoundingClientRect() as { top: number; bottom: number }
    if (!(area.bottom > area.top)) return false
    const c = config()
    const speed = edgeScrollSpeed(s.pointer.y, area.top, area.bottom, c.edgeScrollZone, c.edgeScrollSpeed)
    if (speed === 0) return false
    if (sc === win) { if (typeof win?.scrollBy !== 'function') return false; win.scrollBy(0, speed) }
    else (sc as HTMLElement).scrollTop += speed
    return true
  }

  const hostRect = () => {
    const r = resolveHost()?.getBoundingClientRect()
    return r ? { left: r.left ?? 0, top: r.top ?? 0, width: r.width ?? 0, height: r.height ?? 0 } : null
  }

  /** Takes the plan of a spot that was just evaluated (`planned`; null: the spot did not change). */
  const settleSpot = (s: Session, a: number, b: number, planned: Planned | null, found: Found[]) => {
    if (planned) {
      s.spot = { a, b }
      s.spotOk = !!planned.plan
      s.pushFound = planned.found.find((f) => f.reason === 'push') ?? null
      if (planned.plan) {
        s.plan = s.kind !== 'place' && sameLayout(planned.plan, tiles) ? null : planned.plan
        if (s.kind === 'resize') { s.width = a; s.height = b } else { s.col = a; s.row = b }
      }
    }
    if (s.pushFound) found.push(s.pushFound)
    if (s.kind !== 'place' || s.inside) setPreview(s.plan)
  }

  const update = (s: Session, pointer: { x: number; y: number }) => {
    if (session !== s) return
    s.pointer = { x: pointer.x, y: pointer.y }
    if (!s.moved && Math.hypot(pointer.x - s.origin.x, pointer.y - s.origin.y) > (config().dragPx ?? DEFAULT_PRESS.tapPx)) s.moved = true
    const m = measure()
    const rect = hostRect()
    if (!m || !rect) return
    if (!sameMetrics(metrics, m)) { metrics = m; emit('metrics', m) }
    const pitchW = m.cellW + m.gap
    const pitchH = m.cellH + m.gap
    const found: Found[] = []
    let box: TileBox

    if (s.kind === 'resize') {
      const tile = tileOf(s.id)
      if (!tile) return
      const right = pointer.x - rect.left - s.grab.x
      const bottom = pointer.y - rect.top - s.grab.y
      const asked = {
        width: Math.round((right - s.box0.x + m.gap) / pitchW),
        height: Math.round((bottom - s.box0.y + m.gap) / pitchH),
      }
      const next = snapSize(right, bottom, tile, m, limits)
      const { found: sizeFound } = sizesOf(s.id, tile, asked)
      found.push(...sizeFound.filter((f) => f.reason !== 'push'))
      const b = tileBounds(s.id, limits)
      const smallest = tileBox({ ...tile, width: b.minW, height: b.minH }, m)
      const largest = tileBox({
        ...tile,
        width: Math.min(b.maxW, limits.columns - tile.col),
        height: Math.min(maxHeightFor(s.id, limits, next.width), limits.rows - tile.row),
      }, m)
      box = {
        x: s.box0.x, y: s.box0.y,
        width: clamp(right - s.box0.x, smallest.width, largest.width),
        height: clamp(bottom - s.box0.y, smallest.height, largest.height),
      }
      const changed = !s.spot || s.spot.a !== next.width || s.spot.b !== next.height
      settleSpot(s, next.width, next.height, changed ? planResize(s.id, next.width, next.height) : null, found)
    } else {
      const base = s.tile
      const rawX = pointer.x - rect.left - s.grab.x
      const rawY = pointer.y - rect.top - s.grab.y
      const w = s.kind === 'place' ? s.tile.width : (tileOf(s.id)?.width ?? s.tile.width)
      const h = s.kind === 'place' ? s.tile.height : (tileOf(s.id)?.height ?? s.tile.height)
      const cur: GridTile = { ...base, width: w, height: h }
      // A tile follows the pointer inside the host; the ghost of a tray drag follows it anywhere.
      const x = s.kind === 'place' ? rawX : clamp(rawX, 0, rect.width - s.box0.width)
      const y = s.kind === 'place' ? rawY : clamp(rawY, 0, rect.height - s.box0.height)
      box = { x, y, width: s.box0.width, height: s.box0.height }
      if (s.kind === 'place') {
        const c = config()
        s.inside = pointer.x >= rect.left - c.placeMargin && pointer.x <= rect.left + rect.width + c.placeMargin
          && pointer.y >= rect.top - c.placeMargin && pointer.y <= rect.top + rect.height + c.placeMargin
        if (!s.inside) {
          s.spot = null
          s.plan = null
          setPreview(null)
          report('place', s.id, 'pointer', [], s)
          emitTrack(s, box, false)
          return
        }
      }
      found.push(...edgesOf(cur, { col: Math.round(rawX / pitchW), row: Math.round(rawY / pitchH) }))
      const target = snapOrigin(x, y, cur, m, limits)
      const changed = !s.spot || s.spot.a !== target.col || s.spot.b !== target.row
      const planned = changed
        ? (s.kind === 'place' ? planPlace({ ...cur, col: target.col, row: target.row }) : planMove(s.id, target.col, target.row))
        : null
      settleSpot(s, target.col, target.row, planned, found)
    }
    report(s.kind, s.id, 'pointer', found, s)
    emitTrack(s, box, true)
  }

  const emitTrack = (s: Session, box: TileBox, inside: boolean) => {
    const t: GridTrack = {
      kind: s.kind, id: s.id, box, col: s.col, row: s.row, width: s.width, height: s.height,
      valid: s.spotOk || s.spot === null, inside: s.kind === 'place' ? inside : true,
    }
    setTrack(t)
  }

  /** Ends the session: commits (unless cancelled), clears every trace. */
  const finish = (s: Session, cancelled: boolean) => {
    if (session !== s) return
    if (!cancelled) update(s, s.pointer)
    session = null
    s.frameCancel?.()
    s.frameCancel = null
    for (const fn of s.cleanup.splice(0)) fn()
    if (s.ctx) { flag(s.ctx, 'lifted', false); flag(s.ctx, 'dragging', false); flag(s.ctx, 'resizing', false) }
    setActive(null)
    disarmTouch()
    const plan = s.plan
    const commit = !cancelled && !!plan && (s.kind !== 'place' || s.inside)
    setPreview(null)
    setTrack(null)
    if (s.moved) { lastDragEnd = now(); guardClick() }
    if (commit) {
      const tile = plan.find((t) => t.id === s.id)
      if (tile) emit('commit', { kind: s.kind, id: s.id, tile, tiles: plan, source: 'pointer' })
    } else if (s.moved || (cancelled && s.kind !== 'place')) {
      emit('cancel', { kind: s.kind, id: s.id })
    }
  }

  const newSession = (kind: GridKind, id: string, tile: GridTile, ctx: Ctx | null, box0: TileBox, grab: { x: number; y: number }, pointer: { x: number; y: number }, pointerKind: string): Session => ({
    kind, id, tile, ctx, plan: null, col: tile.col, row: tile.row, width: tile.width, height: tile.height,
    spot: null, spotOk: true, pushFound: null, inside: kind !== 'place', pointer, grab, box0, contacts: new Set(), pointerKind,
    frameCancel: null, scroller: null, cleanup: [], moved: kind !== 'place', origin: { x: pointer.x, y: pointer.y },
  })

  // A finger that holds a tile must not then scroll the page. The browser decides at the start of the touch whether a
  // non-passive `touchmove` listener exists, so it is registered at the press (not when the hold is reached) and only
  // prevents the scroll once the tile is held or being moved.
  let touchOff: (() => void) | null = null
  let touchHeld = false
  const disarmTouch = () => { touchOff?.(); touchOff = null; touchHeld = false }
  const armTouch = () => {
    disarmTouch()
    if (!win) return
    const block = (ev: Event) => { if ((touchHeld || session) && ev.cancelable) ev.preventDefault() }
    const menu = (ev: Event) => ev.preventDefault()
    const end = () => disarmTouch()
    win.addEventListener('touchmove', block, { passive: false } as AddEventListenerOptions)
    win.addEventListener('contextmenu', menu)
    win.addEventListener('pointerup', end)
    win.addEventListener('pointercancel', end)
    touchOff = () => {
      win.removeEventListener('touchmove', block)
      win.removeEventListener('contextmenu', menu)
      win.removeEventListener('pointerup', end)
      win.removeEventListener('pointercancel', end)
    }
  }

  // ---- gesture handlers (registered once per grid; each press is matched to its tile by its target)

  const offs: (() => void)[] = []
  const HANDLER = { priority: 10 }
  offs.push(
    g.on('press', (e) => {
      const o = find(e.target)
      if (!o) return
      e.data[OWNER] = o
      // A finger on a tile body waits for its hold (else the page scrolls); everything else acts at once.
      if (o.part === 'body' && e.kind === 'touch') { armTouch(); return { holdMs: config().touchHoldMs } }
      return { holdMs: null }
    }, { ...HANDLER, id: 'grid.press', label: 'Grid tile pressed' }),
  )

  const beginMove = (o: Owner, e: GestureEvent): boolean => {
    const ctx = o.ctx
    const rect = hostRect()
    const m = measure()
    const tile = ctx && tileOf(ctx.id)
    if (!ctx || !tile || !rect || !m) return false
    if (session) return false
    const box0 = tileBox(tile, m)
    const s = newSession('move', tile.id, tile, ctx, box0, { x: e.x0 - rect.left - box0.x, y: e.y0 - rect.top - box0.y }, { x: e.x, y: e.y }, e.kind)
    startSession(s)
    update(s, s.pointer)
    return true
  }
  const beginResize = (o: Owner, e: GestureEvent): boolean => {
    const ctx = o.ctx
    const rect = hostRect()
    const m = measure()
    const tile = ctx && tileOf(ctx.id)
    if (!ctx || !tile || !rect || !m || session) return false
    const box0 = tileBox(tile, m)
    const s = newSession('resize', tile.id, tile, ctx, box0,
      { x: e.x0 - (rect.left + box0.x + box0.width), y: e.y0 - (rect.top + box0.y + box0.height) }, { x: e.x, y: e.y }, e.kind)
    startSession(s)
    update(s, s.pointer)
    return true
  }

  const dragHandler = (e: GestureEvent): boolean => {
    const o = ownerOf(e, 'body', 'grip', 'handle')
    if (!o) return false
    // A finger on a body that moved before its hold is a page scroll, not ours.
    if (o.part === 'body' && e.kind === 'touch' && e.type === 'drag') return false
    if (e.phase === 'start') return o.part === 'handle' ? beginResize(o, e) : beginMove(o, e)
    const s = session
    if (!s || s.ctx !== o.ctx) return true
    s.pointer = { x: e.x, y: e.y }
    if (e.phase === 'move') update(s, s.pointer)
    else if (e.phase === 'end') finish(s, !!e.cancelled)
    return true
  }
  offs.push(
    g.on('drag', dragHandler, { ...HANDLER, id: 'grid.drag', label: 'Move or resize a grid tile', when: { button: 'left' } }),
    g.on('holdDrag', dragHandler, { ...HANDLER, id: 'grid.holdDrag', label: 'Move a grid tile after a hold', when: { button: 'left' } }),
  )

  const tapHandler = (double: boolean) => (e: GestureEvent): boolean => {
    const o = ownerOf(e, 'body', 'grip', 'handle', 'cell')
    if (!o) return false
    if (o.part === 'cell') {
      const m = measure()
      const rect = hostRect()
      if (!m || !rect) return true
      const c = cellAt(e.x - rect.left, e.y - rect.top, m, limits)
      if (c && !tileAtCell(tiles, c.col, c.row)) emit('cell', { ...c, double })
      return true
    }
    if (o.ctx) emit('select', { id: o.ctx.id, double })
    return true
  }
  offs.push(
    g.on('tap', tapHandler(false), { ...HANDLER, id: 'grid.tap', label: 'Select a grid tile or an empty cell', when: { button: 'left' } }),
    g.on('doubleTap', tapHandler(true), { ...HANDLER, id: 'grid.doubleTap', label: 'Select a grid tile (second tap)', when: { button: 'left' } }),
    g.on('held', (e) => {
      const o = ownerOf(e, 'body')
      if (o?.ctx) { touchHeld = !!touchOff; flag(o.ctx, 'lifted', true) }
    }, { ...HANDLER, id: 'grid.held', label: 'A finger held a grid tile' }),
    g.on('hold', (e) => {
      const o = ownerOf(e, 'body')
      if (!o?.ctx) return false
      flag(o.ctx, 'lifted', false)
      disarmTouch()
      emit('select', { id: o.ctx.id, double: false })
      return true
    }, { ...HANDLER, id: 'grid.hold', label: 'A held finger released on a grid tile', when: { button: 'left' } }),
    g.on('cancel', (e) => {
      const o = e.data[OWNER] as Owner | undefined
      if (o?.ctx && !(session && session.ctx === o.ctx)) { flag(o.ctx, 'lifted', false); disarmTouch() }
    }, { ...HANDLER, id: 'grid.cancel', label: 'A press on a grid tile was cancelled' }),
  )

  let offProgress: (() => void) | null = null
  const watchProgress = () => {
    if (offProgress) return
    offProgress = g.on('holdProgress', (e) => {
      const o = ownerOf(e, 'body')
      if (!o?.ctx || !e.phase) return
      emit('holdProgress', { id: o.ctx.id, phase: e.phase, progress: e.progress ?? 0, x: e.x, y: e.y, ...(e.endReason ? { endReason: e.endReason } : {}) })
    }, { ...HANDLER, id: 'grid.holdProgress', label: 'Hold progress on a grid tile' })
  }

  // ---- host (taps on empty cells)

  const setHostEl = (el: HTMLElement | null) => {
    hostDetach?.()
    hostDetach = null
    if (hostEl && hostEl !== el) hostEl.removeAttribute('data-gos-active')
    hostEl = el
    activeHost = null
    if (el) hostDetach = attach(el, g, { window: win, track: 'window', filter: (ev) => !tileTargeted(ev.target) })
    observe()
    refresh()
  }
  /** Is the press inside a mounted tile (its own listeners handle it)? */
  const tileTargeted = (target: unknown): boolean => {
    for (const ctx of mounts.values()) if (within(ctx.root, target) || within(ctx.grip, target) || within(ctx.handle, target)) return true
    return false
  }

  // ---- mounting

  const keyStep = (ev: KeyboardEvent, ctx: Ctx, part: 'root' | 'handle') => {
    if (part === 'root' && ev.target !== ctx.root) return
    if (part === 'handle' && ev.target !== ctx.handle) return
    if (session) return
    if (part === 'root' && ev.key === 'Enter') {
      ev.preventDefault()
      emit('select', { id: ctx.id, double: false })
      return
    }
    const delta = ARROWS[ev.key]
    const tile = tileOf(ctx.id)
    if (!delta || !tile) return
    ev.preventDefault()
    if (part === 'root') request('move', ctx.id, planMove(ctx.id, tile.col + delta[0], tile.row + delta[1]), 'key')
    else request('resize', ctx.id, planResize(ctx.id, tile.width + delta[0], tile.height + delta[1]), 'key')
  }

  const mountTile = (parts: GridMountParts): GridMount => {
    const id = parts.id
    mounts.get(id)?.rootTeardown()
    const ctx: Ctx = {
      id, root: parts.root, grip: null, handle: null, alive: true, written: new Map(),
      gripTeardown: null, handleTeardown: null, rootTeardown: () => undefined, teardown: null,
    }
    mounts.set(id, ctx)
    const root = parts.root

    const handleParts = (el: HTMLElement, kind: 'grip' | 'handle'): (() => void) => {
      const detach = attach(el, g, { window: win, track: 'window' })
      const prev = { touchAction: el.style.touchAction, userSelect: el.style.userSelect }
      el.style.touchAction = 'none'
      el.style.userSelect = 'none'
      const onKey = (ev: KeyboardEvent) => keyStep(ev, ctx, 'handle')
      if (kind === 'handle' && keysOn) el.addEventListener('keydown', onKey as EventListener)
      return () => {
        detach()
        if (kind === 'handle' && keysOn) el.removeEventListener('keydown', onKey as EventListener)
        el.style.touchAction = prev.touchAction
        el.style.userSelect = prev.userSelect
      }
    }
    const setGrip = (el: HTMLElement | null) => {
      ctx.gripTeardown?.(); ctx.gripTeardown = null
      ctx.grip = el
      if (el) ctx.gripTeardown = handleParts(el, 'grip')
    }
    const setHandle = (el: HTMLElement | null) => {
      ctx.handleTeardown?.(); ctx.handleTeardown = null
      ctx.handle = el
      if (el) ctx.handleTeardown = handleParts(el, 'handle')
    }

    // A press on a button, a field or a `data-gos-no-drag` part is not the grid's: filtered before `attach` captures the
    // pointer, or the click that follows would land on the root instead of the button.
    const detachRoot = attach(root, g, {
      window: win,
      track: 'window',
      filter: (ev) => !within(ctx.grip, ev.target) && !within(ctx.handle, ev.target) && !leftAlone(root, ev.target),
    })
    const onRootKey = (ev: KeyboardEvent) => keyStep(ev, ctx, 'root')
    let addedTab = false
    if (keysOn) {
      root.addEventListener('keydown', onRootKey as EventListener)
      if (!root.hasAttribute('tabindex')) { root.setAttribute('tabindex', '0'); addedTab = true }
    }
    setAttr(ctx, 'data-gos-tile', id)
    setGrip(parts.grip ?? null)
    setHandle(parts.resize ?? null)
    if (!hostEl && root.parentElement) setHostEl(root.parentElement)

    const unmount = (() => {
      if (!ctx.alive) return
      ctx.alive = false
      if (session?.ctx === ctx) finish(session, true)
      ctx.gripTeardown?.()
      ctx.handleTeardown?.()
      detachRoot()
      if (keysOn) root.removeEventListener('keydown', onRootKey as EventListener)
      if (addedTab) root.removeAttribute('tabindex')
      if (mounts.get(id) === ctx) mounts.delete(id)
      for (const name of FLAGS) root.removeAttribute(`data-gos-${name}`)
    }) as GridMount
    ctx.rootTeardown = unmount
    unmount.update = (next) => {
      if (!ctx.alive) return
      if ('grip' in next && (next.grip ?? null) !== ctx.grip) setGrip(next.grip ?? null)
      if ('resize' in next && (next.resize ?? null) !== ctx.handle) setHandle(next.resize ?? null)
    }
    return unmount
  }

  /** Ends a session from outside the gesture (a call, a tile that left): the press behind it is cancelled too. */
  const abort = (s: Session) => {
    if (s.ctx) g.cancel('api')
    finish(s, true)
  }

  // ---- a drag that starts outside the grid

  const beginPlaceFrom = (id: string, size: { width: number; height: number }, event: PointerEvent): boolean => {
    if (destroyed || session || !win) return false
    if (event.button !== 0 || event.isPrimary === false) return false
    const m = measure()
    if (!m || !hostRect()) return false
    const tile = clampTile({ id, col: 0, row: 0, width: size.width, height: size.height }, limits)
    const box0 = tileBox(tile, m)
    // The ghost is held by its centre.
    const s = newSession('place', id, tile, null, box0, { x: box0.width / 2, y: box0.height / 2 }, { x: event.clientX, y: event.clientY }, event.pointerType)
    s.inside = false
    s.spotOk = true
    const target = event.currentTarget as HTMLElement | null
    if (target) capturePointer(target, event.pointerId)   // if it cannot, the window still follows it
    const mine = (ev: PointerEvent) => ev.pointerId === event.pointerId
    const onMove = (ev: PointerEvent) => { if (mine(ev)) update(s, { x: ev.clientX, y: ev.clientY }) }
    const onUp = (ev: PointerEvent) => { if (mine(ev)) { s.pointer = { x: ev.clientX, y: ev.clientY }; finish(s, false) } }
    const onCancel = (ev: PointerEvent) => { if (mine(ev)) finish(s, true) }
    const onBlur = () => finish(s, true)
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') finish(s, true) }
    win.addEventListener('pointermove', onMove as EventListener)
    win.addEventListener('pointerup', onUp as EventListener)
    win.addEventListener('pointercancel', onCancel as EventListener)
    win.addEventListener('blur', onBlur)
    win.addEventListener('keydown', onKey as EventListener)
    s.cleanup.push(() => {
      win.removeEventListener('pointermove', onMove as EventListener)
      win.removeEventListener('pointerup', onUp as EventListener)
      win.removeEventListener('pointercancel', onCancel as EventListener)
      win.removeEventListener('blur', onBlur)
      win.removeEventListener('keydown', onKey as EventListener)
      if (target) releasePointer(target, event.pointerId)
    })
    startSession(s)
    update(s, s.pointer)
    return true
  }

  // ---- the object

  return {
    setHost: setHostEl,
    setTiles(next) {
      tiles = next
      const changed = !sameLayout(announced, next)
      announced = copyOf(next)
      if (session && session.kind !== 'place' && !tileOf(session.id)) abort(session)
      if (changed) emit('tiles', tiles)
    },
    setLimits(next) {
      limits = next
      refresh()
    },
    setGap(px) {
      gapOverride = px === null || !Number.isFinite(px) || px < 0 ? null : px
      refresh()
    },
    mount: mountTile,
    beginPlace: beginPlaceFrom,
    moveTo: (id, col, row) => request('move', id, planMove(id, col, row), 'api'),
    resizeTo: (id, width, height) => request('resize', id, planResize(id, width, height), 'api'),
    placeAt: (tile) => request('place', tile.id, planPlace(tile), 'api'),
    cancel() {
      if (session) abort(session)
    },
    box(tile) {
      const m = metrics ?? measure()
      if (!m) return null
      const t = typeof tile === 'string' ? tileOf(tile) : tile
      return t ? tileBox(t, m) : null
    },
    get tiles() { return tiles },
    get limits() { return limits },
    get config() { return config() },
    get metrics() { return metrics },
    get preview() { return previewOut },
    get track() { return trackOut },
    get busy() { return session !== null },
    recentlyDragged: () => now() - lastDragEnd < config().clickGuardMs,
    on(type, fn) {
      if (type === 'holdProgress') watchProgress()
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (v: never) => void)
      return () => { set!.delete(fn as (v: never) => void) }
    },
    destroy() {
      if (destroyed) return
      if (session) finish(session, true)
      destroyed = true
      for (const ctx of [...mounts.values()]) ctx.rootTeardown()
      hostDetach?.()
      hostDetach = null
      hostEl?.removeAttribute('data-gos-active')
      observer?.disconnect()
      observer = null
      guardOff?.()
      disarmTouch()
      offProgress?.()
      for (const off of offs) off()
      if (ownGestures) g.destroy()
      listeners.clear()
    },
  }
}
