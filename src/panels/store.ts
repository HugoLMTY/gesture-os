// DOM-free state core of the panels layer: registry, draft vs saved, stacking order, automatic placement,
// dirty tracking, persistence and events. The DOM controller (createPanels) is layered on top of it:
// it reports measured sizes (reportGeometry / setHostBox) and drives the interaction flags (setStatus).
import {
  anchoredPosition,
  arrangePanels,
  avoidZones,
  clampPosition,
  obstacleBounds,
  passThrough,
  snapToEdges,
  snapToObstacles,
  type Anchor,
  type Box,
  type ObstacleZone,
  type Point,
  type Rect,
} from './geometry.ts'
import { DEFAULT_PANELS, type PanelsConfig } from './config.ts'
import {
  clampHeight,
  clampOpacity,
  clampWidth,
  defaultLayout,
  pickLayout,
  sameLayout,
  sanitizeLayout,
  type PanelLayout,
} from './layout.ts'
import type { PanelStore } from './stores.ts'

export interface PanelDef {
  id: string
  /** Default position, measured from an anchor corner of the host. Default: top-left, 8, 8. */
  defaultPosition?: { anchor: Anchor; x: number; y: number }
  /** Smaller = placed first, so it keeps its preferred place (most important first). */
  arrangeOrder?: number
  /** Default width (px). */
  width?: number
  /** Size to content; `{ max }` caps it. Used by the DOM controller. */
  fit?: boolean | { max: number }
  /** Resize handle behaviour. Used by the DOM controller. */
  resize?: 'none' | 'x' | 'xy'
  /** Minimum width: a number, 'content' (measured by the DOM controller) or a function of the root element. */
  minWidth?: number | 'content' | ((root: HTMLElement) => number)
  /** 'full': the whole panel stays in the host. `{ grip }`: at least `grip` px of it stay in the host. */
  clamp?: 'full' | { grip: number }
  /**
   * `false`: a double tap or Enter on the title bar and `collapseAll` (two quick Escape presses) leave it as it is;
   * `collapse()` still works. Default true.
   */
  collapsible?: boolean
  /**
   * The app can open it again once it is closed (a button of a toolbar or a menu), so `hideReopenable` (three quick
   * Escape presses) may close it. The DOM controller also counts an element marked with `markOpener`. Default false.
   */
  reopenable?: boolean
  /** Starting layout of a panel that was never saved. */
  initial?: Partial<PanelLayout>
  /**
   * The panel may leave its host (a window of a page): the layer it takes once out. Needs `createPanels({ place })`.
   * Without it, or without a place for the panel, nothing changes.
   */
  place?: 'page' | 'view'
  meta?: Record<string, unknown>
}

/** The name of the zone of a panel in the page: what `createPanels({ place })` is asked for. */
export const panelZone = (id: string): string => `panel:${id}`

/**
 * `out`: the panel is drawn outside its host (an element of the page). Never saved: not in the layout, the store or `snapshot()`.
 * While it is out the host no longer holds it (clamp, obstacles) and it takes no part in the automatic placement.
 */
export interface PanelStatus { dragging: boolean; resizing: boolean; ready: boolean; out: boolean }

/** Can the panel still get bigger in this direction (host edge, `maxSize`)? Geometry only: pinned / collapsed do not count. */
export interface PanelCanGrow { right: boolean; bottom: boolean }

export type PanelState = Readonly<PanelLayout & PanelStatus & { order: number; auto: boolean; canGrow: PanelCanGrow }>

/** What was asked: a position (`move`), a size (`resize`, absolute) or a size step (`grow`, relative: `panel.grow`, keys). */
export type PanelRefusalKind = 'move' | 'resize' | 'grow'
export type PanelEdge = 'top' | 'right' | 'bottom' | 'left'
/**
 * `edge`: the host's edge (margin included); `max`: `maxSize`; `min`: the smallest size (config, `minWidth`, content);
 * `obstacle`: a zone no panel may cover (`setObstacle`, `trackObstacle`), its gap included.
 */
export type PanelRefusalReason = 'edge' | 'max' | 'min' | 'obstacle'
/** Who asked: a held pointer drag, a keyboard step, or a direct call. */
export type PanelRefusalSource = 'pointer' | 'key' | 'api'

/**
 * A request the engine did not (fully) grant. Nothing changes in what the engine allows: this only reports it.
 * `edge` is the side that was pushed: `left` / `top` for a move towards it, `right` / `bottom` for a move towards it
 * or for the panel's own right / bottom side being pushed (a resize or a grow, bigger or smaller).
 */
export interface PanelRefusal {
  id: string
  kind: PanelRefusalKind
  edge: PanelEdge
  reason: PanelRefusalReason
  source: PanelRefusalSource
  /** Distance asked along that axis, in px (> 0), measured from the displayed position / size. */
  requested: number
  /** Distance given, in px (0 .. requested). */
  granted: number
  /** First refusal of a contact: a pointer drag held against the same edge reports `false` until it leaves it. Always `true` for keys and calls. */
  fresh: boolean
}

export interface StepOptions { source?: PanelRefusalSource }
export interface ResizeOptions extends StepOptions {
  /** A minimum width of the caller (measured content), on top of the config's and the definition's. */
  minWidth?: number
  /** Reported as `grow` instead of `resize` (a relative step). Used by `grow()`. */
  kind?: 'resize' | 'grow'
}

export type PanelEventType = 'change' | 'move' | 'resize' | 'show' | 'hide'

export type SaveOutcome = 'saved' | 'offline' | 'nothing'

/** Who folded or closed the panels: the Escape ladder of the DOM controller, or a call. */
export type PanelDismissSource = 'escape' | 'api'
export interface DismissOptions {
  source?: PanelDismissSource
  /** Only the panels it accepts (the DOM controller: the mounted ones, those on screen). */
  only?: (id: string) => boolean
}
export interface HideReopenableOptions extends DismissOptions {
  /** More panels the app can open again, on top of `def.reopenable` (the DOM controller adds the marked openers). */
  reopenable?: (id: string) => boolean
}
/** What `collapseAll` or `hideReopenable` changed in one go: `ids` are the panels collapsed or closed. */
export interface PanelsDismissal {
  action: 'collapse' | 'hide'
  ids: string[]
  source: PanelDismissSource
}

export interface PanelsEvents {
  /** Something visible changed (layout, order, measured geometry, auto position...). `ids` = affected panels. */
  change: { ids: string[] }
  /** The draft differs from the saved layout (true) or matches it again (false). */
  dirty: boolean
  /** A save finished. */
  saved: 'saved' | 'offline'
  /** A move, resize or grow was refused or cut short (host edge, maximum, minimum). See `PanelRefusal`. */
  refused: PanelRefusal
  /** rearrange() cleared every chosen position. */
  arranged: undefined
  /**
   * `collapseAll` collapsed panels, or `hideReopenable` closed some (never emitted when nothing changed). A skin listens
   * to it to say so in its own words: Mastok's MFloat emits `close` for each closed panel, as its own close button does.
   */
  dismissed: PanelsDismissal
}
export type PanelsEventType = keyof PanelsEvents

export interface PanelSnapshotEntry extends PanelLayout {
  /** Stacking order, 1 = bottom. */
  order: number
  /**
   * Position as a share (0..1) of the travel the panel has in its host: 0 = flush left / top, 1 = flush right / bottom.
   * null when x / y are null (automatic), or when the host or the panel's size is not known.
   */
  fx: number | null
  fy: number | null
}

/** The whole arrangement, plain JSON: what `panels.snapshot()` returns and `panels.restore()` takes. */
export interface PanelsSnapshot {
  v: 1
  /** Size of the host zone the snapshot was taken in (null = unknown). */
  host: { width: number; height: number } | null
  panels: Record<string, PanelSnapshotEntry>
}

/** The DOM-independent part of a panel. The DOM controller adds `mount` on top. */
export interface PanelCore {
  readonly id: string
  readonly def: PanelDef
  readonly state: PanelState
  /** Displayed position (clamped, or automatic) and size (measured, else chosen, else def.width). */
  readonly rect: Rect
  /**
   * `snap`: the end of a drag (sticks to an obstacle or the host's edge near it). `behind`: left behind the obstacles it
   * covers (true) or kept out of them (false); by default a pointer drag may push past an obstacle's pass distance, a key
   * or a call keeps the panel as it is (out of the obstacles, or behind them if it was left there).
   */
  moveTo(x: number, y: number, o?: StepOptions & { snap?: boolean; behind?: boolean }): void
  moveBy(dx: number, dy: number, o?: StepOptions): void
  resizeTo(width: number, height?: number, o?: ResizeOptions): void
  /** Relative size step from the size already chosen (negative shrinks). A refused step is reported as kind `grow`. */
  grow(dw: number, dh?: number, o?: Omit<ResizeOptions, 'kind'>): void
  resetSize(): void
  resetPosition(): void
  collapse(v?: boolean): void
  pin(v?: boolean): void
  show(): void
  hide(): void
  toggle(): void
  setOpacity(v: number): void
  bringToFront(): void
  update(patch: Partial<PanelDef>): void
  on(type: PanelEventType, fn: (state: PanelState) => void): () => void
  /** Clamps a top-left position into the host for this panel (identity while host or size are unknown). */
  clamp(p: Point): Point
  /** Clamps then snaps to the host edges (snapPx). */
  snap(p: Point): Point
  /** For the DOM controller: sets the interaction flags. */
  setStatus(patch: Partial<PanelStatus>): void
}

/** How a panel treats an obstacle: see `setObstacle`. */
export interface PanelObstacleOptions {
  /** Room kept between a panel and the obstacle (px). Default: the config's `gap` (8). */
  gap?: number
  /** At the end of a drag, a panel within `snapPx` of it sticks to it and lines up with its edges. Default true. */
  snap?: boolean
  /**
   * How far a drag pushes into it (its gap included, px) before the panel goes behind it: up to there the panel is held
   * against its side, past it the panel follows the pointer under it, its title bar kept in sight, and is left there at the
   * drop without sticking to anything. `false`: never, a wall. Default: the config's `obstaclePassPx` (48).
   */
  pass?: number | false
}

export interface PanelsCoreOptions {
  config?: PanelsConfig | (() => PanelsConfig)
  store?: PanelStore
  /** Layout scope handed to the store. Default 'default'. */
  scope?: string
  /** Save the draft automatically (debounced) after a change. Default true. */
  autosave?: boolean
  /** Debounce of the autosave. Default 300 ms. */
  autosaveMs?: number
  /** Zones automatic placement avoids (a panel the user placed may still cover them: see `setObstacle`). Default: none. */
  keepOut?: Rect[] | ((host: Box) => Rect[])
  setTimeout?: (fn: () => void, ms: number) => unknown
  clearTimeout?: (handle: any) => void
}

export interface PanelsCore {
  define(def: PanelDef): PanelCore
  get(id: string): PanelCore | undefined
  list(): PanelCore[]
  /** Forgets a panel (definition, draft, measured size). Its saved layout is kept. */
  remove(id: string): void
  /** Size of the host zone (null = unknown); automatic placement and clamping need it. */
  setHostBox(box: Box | null): void
  readonly hostBox: Box | null
  /** A panel announces its measured size (and optionally the host's). No recompute when nothing changed. */
  reportGeometry(id: string, size: Box, host?: Box): void
  /** Panel closed or unmounted: it frees its place, the others may slide in. */
  forgetGeometry(id: string): void
  /**
   * An element of the app no panel may cover (a toolbar, a list of avatars…), in host coordinates; `null` removes it.
   * Unlike `keepOut`, every panel keeps clear of it, placed automatically or by hand: a panel that would cover it (moved,
   * expanded, grown by its content, or the obstacle appearing under it) is shown at the nearest free place, `gap` px
   * away; while dragged it slides around it; a resize stops at it; at the end of a drag it sticks to it and lines up
   * with its edges (`snap`). The place the user chose is kept: the panel goes back to it once the obstacle is gone.
   * A drag that pushes further into it than `pass` px (gap included) goes behind it instead, its title bar kept in sight;
   * dropped there, the panel stays behind (`state.behind`) and sticks to nothing, until it is moved out of it.
   */
  setObstacle(id: string, rect: Rect | null, options?: PanelObstacleOptions): void
  /** The obstacles, as set (host coordinates, gap and snap resolved). */
  readonly obstacles: ReadonlyMap<string, Readonly<ObstacleZone>>
  readonly config: PanelsConfig
  readonly dirty: boolean
  readonly canRearrange: boolean
  /** Resolves once the store answered (or failed). */
  readonly ready: Promise<void>
  /**
   * The draft of every defined panel as displayed now (positions clamped), with the stacking order and the position
   * as a share of the host travel. Plain JSON; it does not touch the saved layout.
   */
  snapshot(): PanelsSnapshot
  /**
   * Applies a snapshot like a change made by a person (draft, events, autosave, never `refused`). Lenient: an unknown
   * version or garbage does nothing. A panel not defined yet gets its entry when it is defined (until the next
   * restore or destroy); a defined panel the snapshot does not list is left alone. Shares become positions in the
   * current host once the host and the panel's size are known (the panel keeps its place until then).
   */
  restore(snapshot: unknown): void
  /** Asks the store again (e.g. after a failed first load). */
  reload(): Promise<void>
  save(): Promise<SaveOutcome>
  /** Drops the draft: every panel goes back to the saved layout. */
  revert(): void
  /** Clears every chosen position: automatic placement again (a draft, like the rest). */
  rearrange(): void
  /**
   * Collapses every shown, expanded panel, pinned ones too, except those defined `collapsible: false` (and those `o.only`
   * refuses). Returns their ids (top of the stack first) and emits `dismissed` when there is any. Two quick Escape
   * presses call it (DOM controller).
   */
  collapseAll(o?: DismissOptions): string[]
  /**
   * Closes (hides) every shown panel the app can open again: `def.reopenable`, or `o.reopenable(id)`. Returns their ids
   * (top of the stack first) and emits `dismissed` when there is any. A third quick Escape press calls it (DOM controller).
   */
  hideReopenable(o?: HideReopenableOptions): string[]
  /**
   * Re-reads what automatic placement depends on (`keepOut`, the config, the host box if the DOM controller reports
   * it) and places the automatically placed panels again. A panel the user placed is not moved (it is only clamped
   * into the host, as always). Nothing is written to the draft: a no-op when nothing changed.
   */
  relayout(): void
  on<T extends PanelsEventType>(type: T, fn: (payload: PanelsEvents[T]) => void): () => void
  destroy(): void
}

interface Entry {
  def: PanelDef
  layout: PanelLayout
  order: number
  status: PanelStatus
  api: PanelCore
  listeners: Map<PanelEventType, Set<(s: PanelState) => void>>
  /** Edges a pointer gesture is currently held against, per kind (so a contact is reported once). */
  contacts: Record<PanelRefusalKind, Set<string>>
  last: { view: string; move: string; size: string; visible: boolean } | null
  lastLayout: PanelLayout
}

/** A snapshot entry waiting to be applied (panel not defined yet, or position waiting for the host and the size). */
interface Staged {
  layout: Partial<PanelLayout>
  fx: number | null
  fy: number | null
  fieldsDone: boolean
}

const isThenable = (v: unknown): v is PromiseLike<unknown> =>
  typeof v === 'object' && v !== null && typeof (v as { then?: unknown }).then === 'function'
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function createPanelsCore(options: PanelsCoreOptions = {}): PanelsCore {
  const scope = options.scope ?? 'default'
  const store = options.store
  const autosave = options.autosave ?? true
  const autosaveMs = options.autosaveMs ?? 300
  const setT = options.setTimeout ?? ((fn, ms) => globalThis.setTimeout(fn, ms))
  const clearT = options.clearTimeout ?? ((h) => globalThis.clearTimeout(h))
  const getConfig = (): PanelsConfig => {
    const c = typeof options.config === 'function' ? options.config() : options.config
    return c ?? DEFAULT_PANELS
  }

  const entries = new Map<string, Entry>()
  /** Saved layouts: partial entries (from the store), complete ones (after a save). Panels may not be defined yet. */
  const savedMap = new Map<string, Partial<PanelLayout>>()
  /** Saved here and not yet confirmed by the store. */
  const pending = new Set<string>()
  const sizes = new Map<string, Box>()
  /** Obstacles as given (gap null = the config's, read when used). */
  const obstacles = new Map<string, { rect: Rect; gap: number | null; snap: boolean; pass: number | false | null }>()
  /** Entries of the last restore not applied yet, and the stacking order it asked for (kept for late definitions). */
  const staged = new Map<string, Staged>()
  const restoredOrder = new Map<string, number>()
  let host: Box | null = null
  let autoCache: Map<string, Point> | null = null
  let lastDirty = false
  let lastInteracting = false
  let autosaveTimer: unknown
  let destroyed = false
  let syncing = false
  let again = false
  const listeners = new Map<PanelsEventType, Set<(p: any) => void>>()

  const emit = <T extends PanelsEventType>(type: T, payload: PanelsEvents[T]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) fn(payload)
  }

  const baseOf = (id: string): PanelLayout => ({ ...defaultLayout(), ...entries.get(id)?.def.initial })
  const savedOf = (id: string): PanelLayout => ({ ...baseOf(id), ...savedMap.get(id) })

  const hostKnown = () => !!host && host.width > 0 && host.height > 0
  const measured = (id: string): Box | undefined => {
    const s = sizes.get(id)
    return s && s.width > 0 && s.height > 0 ? s : undefined
  }
  const sizeOf = (e: Entry): Box => {
    const m = sizes.get(e.def.id)
    return {
      width: m?.width ?? e.layout.width ?? e.def.width ?? 0,
      height: m?.height ?? e.layout.height ?? 0,
    }
  }
  const isAuto = (e: Entry) => e.layout.x === null && e.layout.y === null

  const clampFor = (e: Entry, p: Point, size: Box = sizeOf(e)): Point => {
    if (!hostKnown()) return p
    const grip = e.def.clamp && e.def.clamp !== 'full' ? e.def.clamp.grip : null
    if (grip === null) return clampPosition(p, host!, size, getConfig().margin)
    const range = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
    return {
      x: range(p.x, grip - size.width, host!.width - grip),
      y: range(p.y, 0, host!.height - grip),
    }
  }

  const keepOutZones = (): Rect[] => {
    const k = options.keepOut
    if (!k) return []
    return typeof k === 'function' ? k(host!) : k
  }

  const obstacleList = (): ObstacleZone[] => {
    const { gap, obstaclePassPx } = getConfig()
    return [...obstacles.values()].map((o) => ({ rect: o.rect, gap: o.gap ?? gap, snap: o.snap, pass: o.pass === false ? null : (o.pass ?? obstaclePassPx) }))
  }
  /** The obstacles grown by their gap: what a panel's rectangle must not overlap. */
  const obstacleZones = (): Rect[] => obstacleList().map(obstacleBounds)
  /** The place where the panel covers no obstacle, from a place already clamped into the host. */
  const avoidFor = (e: Entry, p: Point, size: Box = sizeOf(e)): Point => {
    if (!obstacles.size || !hostKnown() || size.width <= 0 || size.height <= 0) return p
    return avoidZones(p, size, obstacleZones(), (q) => clampFor(e, q, size))
  }
  /**
   * Where a drag shows the panel: held against an obstacle within its pass distance, behind it past that. Once behind,
   * the snap zone is behind it: the panel stays behind (every obstacle it may pass is passed at once, so the far side and
   * the obstacles stacked next to it hold nothing) until it covers none, and only then is held again on the way in.
   */
  const passFor = (e: Entry, p: Point, size: Box = sizeOf(e)): { position: Point; behind: boolean } => {
    if (!obstacles.size || !hostKnown() || size.width <= 0 || size.height <= 0) return { position: p, behind: false }
    const list = e.layout.behind ? obstacleList().map((o) => (o.pass == null ? o : { ...o, pass: 0 })) : obstacleList()
    return passThrough(p, size, list, (q) => clampFor(e, q, size))
  }
  /** Whether the panel at `p` covers an obstacle (its gap included). */
  const coversObstacle = (p: Point, size: Box): boolean =>
    obstacleZones().some((z) => z.x < p.x + size.width && z.x + z.width > p.x && z.y < p.y + size.height && z.y + z.height > p.y)

  const defaultPositionOf = (e: Entry) => e.def.defaultPosition ?? { anchor: 'top-left' as Anchor, x: 8, y: 8 }

  const autoPositions = (): Map<string, Point> => {
    if (autoCache) return autoCache
    const out = new Map<string, Point>()
    if (hostKnown()) {
      const cfg = getConfig()
      const order = [...entries.values()]
      const requests = order
        .filter((e) => e.layout.visible && !e.status.out && isAuto(e) && measured(e.def.id))
        .map((e, i) => ({ e, i }))
        .sort((a, b) => (a.e.def.arrangeOrder ?? 0) - (b.e.def.arrangeOrder ?? 0) || a.i - b.i)
        .map(({ e }) => {
          const size = measured(e.def.id)!
          return { id: e.def.id, size, preferred: anchoredPosition(defaultPositionOf(e), host!, size, cfg.margin) }
        })
      const placed = arrangePanels(requests, host!, {
        margin: cfg.margin,
        gap: cfg.gap,
        cascadePx: cfg.cascadePx,
        keepOut: keepOutZones(),
        obstacles: obstacleZones(),
      })
      for (const [id, p] of Object.entries(placed)) out.set(id, p)
    }
    autoCache = out
    return out
  }

  const rectOf = (e: Entry): Rect => {
    const size = sizeOf(e)
    let pos: Point
    // Out of its host: the place it has there is kept as it is (the host holds nothing of it), for its return.
    if (e.status.out) pos = { x: e.layout.x ?? 0, y: e.layout.y ?? 0 }
    else if (!isAuto(e) && e.layout.x !== null && e.layout.y !== null) {
      // The chosen place, clamped into the host and out of the obstacles (only as displayed: the draft keeps the place);
      // left behind obstacles by a drag, it stays there.
      const chosen = clampFor(e, { x: e.layout.x, y: e.layout.y }, size)
      pos = e.layout.behind ? chosen : avoidFor(e, chosen, size)
    } else {
      const auto = autoPositions().get(e.def.id)
      // Crowded host: the arrangement may give up and cover a zone; an obstacle still wins over another panel.
      if (auto) pos = avoidFor(e, auto, size)
      else {
        const d = defaultPositionOf(e)
        const margin = getConfig().margin
        pos = hostKnown() && measured(e.def.id)
          ? anchoredPosition(d, host!, size, margin)
          : { x: d.anchor.endsWith('left') ? d.x : margin, y: d.anchor.startsWith('top') ? d.y : margin }
      }
    }
    return { x: pos.x, y: pos.y, width: size.width, height: size.height }
  }

  /**
   * Room the obstacles leave a panel at `r` to grow: the first one to its right (over the height it will have) and the
   * first one below it (over the width it will have). An obstacle it already covers does not stop it.
   */
  const obstacleRoom = (r: Rect, height = r.height, width = r.width): { width: number; height: number } => {
    let w = Infinity
    let h = Infinity
    for (const z of obstacleZones()) {
      const covers = z.x < r.x + r.width && z.x + z.width > r.x && z.y < r.y + r.height && z.y + z.height > r.y
      if (covers) continue
      if (z.x >= r.x + r.width - 0.5 && z.y < r.y + height && z.y + z.height > r.y) w = Math.min(w, Math.floor(z.x - r.x))
      if (z.y >= r.y + r.height - 0.5 && z.x < r.x + width && z.x + z.width > r.x) h = Math.min(h, Math.floor(z.y - r.y))
    }
    return { width: w, height: h }
  }

  /** Largest width / height the panel may get at its place (the limits `resizeTo` applies). */
  const maxSizeAt = (r: Rect, out = false): Box => {
    const c = getConfig()
    if (out) return { width: c.maxSize, height: c.maxSize }   // the host and the obstacles do not hold a panel that is out
    const room = obstacleRoom(r)
    return {
      width: Math.min(room.width, hostKnown() ? Math.min(c.maxSize, Math.round(host!.width - r.x - c.margin), Math.max(1, Math.round(host!.width - c.margin * 2))) : c.maxSize),
      height: Math.min(room.height, hostKnown() ? Math.min(c.maxSize, Math.round(host!.height - r.y - c.margin)) : c.maxSize),
    }
  }

  const stateOf = (e: Entry): PanelState => {
    const r = rectOf(e)
    const max = maxSizeAt(r, e.status.out)
    return {
      ...pickLayout(e.layout),
      ...e.status,
      order: e.order,
      auto: isAuto(e),
      canGrow: { right: r.width < max.width, bottom: r.height < max.height },
    }
  }

  const isDirty = () => {
    for (const [id, e] of entries) if (!sameLayout(pickLayout(e.layout), savedOf(id))) return true
    return false
  }
  const interacting = () => [...entries.values()].some((e) => e.status.dragging || e.status.resizing)

  const clearAutosave = () => {
    if (autosaveTimer !== undefined) {
      clearT(autosaveTimer)
      autosaveTimer = undefined
    }
  }

  /** Recomputes what changed since the last call and tells the listeners; schedules the autosave. Re-entrancy safe. */
  const sync = () => {
    if (destroyed) return
    if (syncing) {
      again = true
      return
    }
    syncing = true
    try {
      do {
        again = false
        const changedIds: string[] = []
        let layoutChanged = false
        const fire: [Entry, PanelEventType[]][] = []
        for (const e of entries.values()) {
          const r = rectOf(e)
          const st = stateOf(e)
          const view = JSON.stringify([st, r.x, r.y, r.width, r.height])
          const move = `${r.x},${r.y}`
          const size = `${r.width},${r.height}`
          const prev = e.last
          const types: PanelEventType[] = []
          if (!prev || prev.view !== view) {
            types.push('change')
            changedIds.push(e.def.id)
            if (prev) {
              if (prev.move !== move) types.push('move')
              if (prev.size !== size) types.push('resize')
              if (prev.visible !== st.visible) types.push(st.visible ? 'show' : 'hide')
            }
          }
          e.last = { view, move, size, visible: st.visible }
          if (!sameLayout(pickLayout(e.layout), e.lastLayout)) {
            layoutChanged = true
            e.lastLayout = pickLayout(e.layout)
          }
          if (types.length) fire.push([e, types])
        }
        for (const [e, types] of fire) {
          const st = stateOf(e)
          for (const t of types) for (const fn of [...(e.listeners.get(t) ?? [])]) fn(st)
        }
        if (changedIds.length) emit('change', { ids: changedIds })
        const dirty = isDirty()
        if (dirty !== lastDirty) {
          lastDirty = dirty
          emit('dirty', dirty)
        }
        const busy = interacting()
        if (autosave && store !== undefined && dirty && !busy && (layoutChanged || lastInteracting)) {
          clearAutosave()
          autosaveTimer = setT(() => {
            autosaveTimer = undefined
            void save()
          }, autosaveMs)
        }
        lastInteracting = busy
      } while (again)
    } finally {
      syncing = false
    }
  }

  /** Any mutation: invalidate the automatic placement, then notify. */
  const touch = () => {
    autoCache = null
    if (staged.size) applyStaged()
    sync()
  }

  // Snapshot

  /** Places panels in the slots the listed panels occupy, in the order of the snapshot; the others do not move. */
  const applyOrders = () => {
    const all = [...entries.values()].sort((a, b) => a.order - b.order)
    const listed = all.filter((e) => restoredOrder.has(e.def.id))
    if (listed.length < 2) return
    const wanted = [...listed].sort((a, b) => restoredOrder.get(a.def.id)! - restoredOrder.get(b.def.id)! || a.order - b.order)
    const slots = listed.map((e) => e.order)
    wanted.forEach((e, i) => { e.order = slots[i]! })
  }

  /** Applies what can be applied now; true when the entry is fully done. Writes the draft directly: no refusal. */
  const applyOne = (e: Entry, s: Staged): boolean => {
    const c = getConfig()
    const lay = s.layout
    const patch: Partial<PanelLayout> = {}
    if (!s.fieldsDone) {
      for (const k of ['pinned', 'collapsed', 'visible', 'opacity'] as const) {
        if (lay[k] !== undefined) (patch as Record<string, unknown>)[k] = lay[k]
      }
      // Sizes stay within the bounds (sanitized) and the host, like resizeTo.
      if (lay.width !== undefined) {
        patch.width = lay.width === null || !hostKnown() ? lay.width : Math.min(lay.width, Math.max(1, Math.round(host!.width - c.margin * 2)))
      }
      if (lay.height !== undefined) {
        patch.height = lay.height === null || !hostKnown() ? lay.height : Math.max(c.minHeight, Math.min(lay.height, Math.round(host!.height - c.margin * 2)))
      }
      s.fieldsDone = true
    }
    let done = true
    if (lay.x === null || lay.x === undefined) {
      if (lay.x === null) { patch.x = null; patch.y = null }
    } else if (s.fx === null && s.fy === null) {
      const p = clampFor(e, { x: lay.x, y: lay.y! }, sizeWith(e, patch))
      patch.x = Math.round(p.x)
      patch.y = Math.round(p.y)
    } else if (!hostKnown()) {
      done = false
    } else {
      const size = sizeWith(e, patch)
      const lo = clampFor(e, { x: -1e9, y: -1e9 }, size)
      const hi = clampFor(e, { x: 1e9, y: 1e9 }, size)
      const axis = (share: number | null, abs: number, len: number, a: number, b: number): number | null => {
        if (share === null) return abs
        if (len <= 0) return null // size not measured yet: wait
        return a + share * Math.max(0, b - a)
      }
      const x = axis(s.fx, lay.x, size.width, lo.x, hi.x)
      const y = axis(s.fy, lay.y!, size.height, lo.y, hi.y)
      if (x === null || y === null) done = false
      else {
        const p = clampFor(e, { x, y }, size)
        patch.x = Math.round(p.x)
        patch.y = Math.round(p.y)
      }
    }
    // The panel may not stick out of the host at its final place.
    const px = patch.x ?? e.layout.x
    if (done && hostKnown() && patch.width != null && px !== null) {
      patch.width = Math.max(Math.min(c.minWidth, patch.width), Math.min(patch.width, Math.round(host!.width - px - c.margin)))
    }
    Object.assign(e.layout, patch)
    return done
  }

  /** Size the panel will have once `patch` is applied (the measure may lag behind a size just chosen). */
  const sizeWith = (e: Entry, patch: Partial<PanelLayout>): Box => {
    const cur = sizeOf(e)
    return { width: patch.width ?? cur.width, height: patch.height ?? cur.height }
  }

  const applyStaged = () => {
    for (const [id, s] of [...staged]) {
      const e = entries.get(id)
      if (e && applyOne(e, s)) staged.delete(id)
    }
  }

  // Persistence

  const applyLoaded = (raw: unknown) => {
    if (!isRecord(raw)) return
    const cfg = getConfig()
    for (const [id, entry] of Object.entries(raw)) {
      // A save made here and not yet confirmed is newer than the store's answer.
      if (pending.has(id)) continue
      const clean = sanitizeLayout(entry, cfg)
      if (!Object.keys(clean).length) continue
      const before = savedOf(id)
      const next = { ...before, ...clean }
      const e = entries.get(id)
      // A draft edited before the answer is kept; otherwise the panel follows the saved layout.
      const edited = e ? !sameLayout(pickLayout(e.layout), before) : false
      savedMap.set(id, next)
      if (e && !edited) Object.assign(e.layout, next)
    }
    touch()
  }

  const runLoad = (): Promise<void> => {
    if (!store) return Promise.resolve()
    const attempt = (get: () => unknown): PromiseLike<unknown> | null => {
      try {
        const v = get()
        if (isThenable(v)) return v.then(applyLoaded, () => undefined)
        applyLoaded(v)
      } catch {
        /* store unavailable: keep what we have */
      }
      return null
    }
    const first = store.loadCached ? attempt(() => store.loadCached!(scope)) : null
    const second = first ? first.then(() => attempt(() => store.load(scope))) : attempt(() => store.load(scope))
    return Promise.resolve(second).then(() => undefined)
  }

  let sending: Promise<unknown> = Promise.resolve()

  const save = async (): Promise<SaveOutcome> => {
    clearAutosave()
    for (const [id, e] of entries) {
      const draft = pickLayout(e.layout)
      if (sameLayout(draft, savedOf(id))) continue
      savedMap.set(id, draft)
      pending.add(id)
    }
    touch() // dirty is now false
    if (!pending.size) return 'nothing'
    if (!store) {
      pending.clear()
      emit('saved', 'saved')
      return 'saved'
    }
    const run = sending.then(async (): Promise<'saved' | 'offline'> => {
      if (!pending.size) return 'saved'
      const ids = [...pending]
      const changed: Record<string, PanelLayout> = {}
      for (const id of ids) changed[id] = pickLayout(savedOf(id))
      let result: 'saved' | 'offline'
      try {
        result = await store.save(scope, changed)
      } catch {
        result = 'offline'
      }
      if (result === 'saved') for (const id of ids) pending.delete(id)
      return result
    })
    sending = run.catch(() => undefined)
    const result = await run
    emit('saved', result)
    return result
  }

  const unsubscribeSynced = store?.onSynced?.((s, ids) => {
    if (s !== scope) return
    for (const id of ids) pending.delete(id)
  })

  // Panels

  const mutate = (e: Entry, patch: Partial<PanelLayout>) => {
    Object.assign(e.layout, patch)
    touch()
  }

  /** Collapses or hides, in one change, the shown panels `pick` accepts; top of the stack first. */
  const dismiss = (action: PanelsDismissal['action'], o: DismissOptions, pick: (e: Entry) => boolean): string[] => {
    if (destroyed) return []
    const chosen = [...entries.values()]
      .filter((e) => e.layout.visible && (!o.only || o.only(e.def.id)) && pick(e))
      .sort((a, b) => b.order - a.order)
    if (!chosen.length) return []
    for (const e of chosen) {
      if (action === 'collapse') e.layout.collapsed = true
      else e.layout.visible = false
    }
    touch()
    const ids = chosen.map((e) => e.def.id)
    emit('dismissed', { action, ids, source: o.source === 'escape' ? 'escape' : 'api' })
    return ids
  }

  /** Reports refusals of one request. A pointer gesture is `fresh` once per contact with an edge. */
  const report = (e: Entry, kind: PanelRefusalKind, source: PanelRefusalSource, found: Omit<PanelRefusal, 'id' | 'kind' | 'source' | 'fresh'>[]) => {
    const previous = e.contacts[kind]
    const now = new Set<string>()
    const out: PanelRefusal[] = []
    for (const f of found) {
      const key = `${f.edge}:${f.reason}`
      now.add(key)
      out.push({ id: e.def.id, kind, source, fresh: source !== 'pointer' || !previous.has(key), ...f })
    }
    if (source === 'pointer') e.contacts[kind] = now
    for (const r of out) emit('refused', r)
  }

  /** One axis of a position: asked `want`, allowed `limit`, displayed `at`. */
  const axisRefusal = (
    at: number,
    want: number,
    limit: number,
    low: PanelEdge,
    high: PanelEdge,
  ): Omit<PanelRefusal, 'id' | 'kind' | 'source' | 'fresh'> | null => {
    const toward = want < limit ? low : want > limit ? high : null
    if (!toward) return null
    const requested = toward === low ? at - want : want - at
    const granted = Math.max(0, toward === low ? at - limit : limit - at)
    if (requested <= 0 || granted >= requested) return null
    return { edge: toward, reason: 'edge', requested, granted }
  }

  /**
   * The end of a drag, from a place already clamped and out of the obstacles: it sticks to an obstacle near it (and lines
   * up with its edges), else to the host's edges near it, axis by axis; a snap that would cover an obstacle is dropped.
   */
  const snapFree = (e: Entry, p: Point): Point => {
    if (!hostKnown()) return p
    if (e.def.clamp && e.def.clamp !== 'full') return p
    const c = getConfig()
    const size = sizeOf(e)
    const edges = snapToEdges(p, host!, size, c.margin, c.snapPx)
    if (!obstacles.size) return edges
    const near = snapToObstacles(p, size, obstacleList(), c.snapPx)
    const zones = obstacleZones()
    const free = (q: Point) => {
      const fitted = clampFor(e, q, size)
      if (fitted.x !== q.x || fitted.y !== q.y) return false
      return !zones.some((z) => z.x < q.x + size.width && z.x + z.width > q.x && z.y < q.y + size.height && z.y + z.height > q.y)
    }
    const tries: Point[] = [
      { x: near.x ?? edges.x, y: near.y ?? edges.y },
      { x: near.x ?? p.x, y: near.y ?? p.y },
      { x: near.x ?? edges.x, y: p.y },
      { x: p.x, y: near.y ?? edges.y },
      edges,
    ]
    return tries.find(free) ?? p
  }

  const makeApi = (e: Entry): PanelCore => {
    const cfg = getConfig
    const api: PanelCore = {
      get id() { return e.def.id },
      get def() { return e.def },
      get state() { return stateOf(e) },
      get rect() { return rectOf(e) },
      moveTo(x, y, o) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return
        if (e.status.out) return   // out, the page places it: the place kept here is for its return
        const at = rectOf(e)
        const limit = api.clamp({ x, y })
        const size = sizeOf(e)
        // Out of the obstacles: the place stored is the place shown (a drag slides around them, a key stops at them). A
        // drag pushed past an obstacle's pass distance goes behind it; a panel left behind moves freely until it is out.
        let free: Point
        let behind: boolean
        if (o?.behind === true) { free = limit; behind = coversObstacle(limit, size) }
        else if (o?.behind === false) { free = avoidFor(e, limit, size); behind = false }
        else if (o?.source === 'pointer') ({ position: free, behind } = passFor(e, limit, size))
        else if (e.layout.behind) { free = limit; behind = coversObstacle(limit, size) }
        else { free = avoidFor(e, limit, size); behind = false }
        // Left behind an obstacle, the drop sticks to nothing.
        const p = o?.snap && !behind ? snapFree(e, free) : free
        const found = [axisRefusal(at.x, x, limit.x, 'left', 'right'), axisRefusal(at.y, y, limit.y, 'top', 'bottom')]
        const blocked = [axisRefusal(at.x, limit.x, free.x, 'left', 'right'), axisRefusal(at.y, limit.y, free.y, 'top', 'bottom')]
        for (const b of blocked) if (b) found.push({ ...b, reason: 'obstacle' })
        mutate(e, { x: Math.round(p.x), y: Math.round(p.y), behind })
        report(e, 'move', o?.source ?? 'api', found.filter((f) => f !== null))
      },
      moveBy(dx, dy, o) {
        const r = rectOf(e)
        api.moveTo(r.x + dx, r.y + dy, o)
      },
      grow(dw, dh = 0, o) {
        if (!Number.isFinite(dw) || !Number.isFinite(dh)) return
        // The size already chosen rather than the measure: a held key repeats faster than the measure follows.
        const r = rectOf(e)
        api.resizeTo((e.layout.width ?? r.width) + dw, dh ? (e.layout.height ?? r.height) + dh : undefined, { ...o, kind: 'grow' })
      },
      resizeTo(width, height, o) {
        if (!Number.isFinite(width) || (height !== undefined && !Number.isFinite(height))) return
        const c = cfg()
        const r = rectOf(e)
        const out = e.status.out   // out: only the definition's and the config's sizes hold it (no host, no obstacle, no freezing of its place)
        const found: Omit<PanelRefusal, 'id' | 'kind' | 'source' | 'fresh'>[] = []
        const sizeRefusal = (edge: PanelEdge, current: number, asked: number, final: number, stopped = false) => {
          const wanted = Math.round(asked)
          if (wanted === final) return
          const reason: PanelRefusalReason = final > wanted ? 'min' : final >= c.maxSize ? 'max' : stopped ? 'obstacle' : 'edge'
          const requested = reason === 'min' ? current - wanted : wanted - current
          const granted = Math.max(0, reason === 'min' ? current - final : final - current)
          if (requested > 0 && granted < requested) found.push({ edge, reason, requested, granted })
        }
        const patch: Partial<PanelLayout> = {}
        // An automatically placed panel is frozen where it is displayed before it is resized.
        if (!out && isAuto(e) && measured(e.def.id)) {
          patch.x = Math.round(r.x)
          patch.y = Math.round(r.y)
        }
        const px = patch.x ?? r.x
        const py = patch.y ?? r.y
        const minW = Math.max(c.minWidth, typeof e.def.minWidth === 'number' ? e.def.minWidth : 0, o?.minWidth ?? 0)
        let w = clampWidth(width, { minWidth: minW, maxSize: c.maxSize })
        if (hostKnown() && !out) {
          w = Math.max(minW, Math.min(w, Math.round(host!.width - px - c.margin)))
          // Never wider than the area itself (a measured 'content' minimum may be larger than a small screen).
          w = Math.min(w, Math.max(1, Math.round(host!.width - c.margin * 2)))
        }
        // An obstacle to the right or below stops the panel's side, as the host's edge does (never under the minimum).
        const at = { x: px, y: py, width: r.width, height: r.height }
        const roomX = out ? Infinity : obstacleRoom(at, height === undefined ? r.height : Math.max(r.height, Math.round(height))).width
        const stoppedX = w > roomX && roomX >= minW
        if (stoppedX) w = roomX
        patch.width = w
        sizeRefusal('right', e.layout.width ?? r.width, width, w, stoppedX)
        if (height !== undefined) {
          let h = clampHeight(height, c)
          if (hostKnown() && !out) h = Math.max(c.minHeight, Math.min(h, Math.round(host!.height - py - c.margin)))
          const roomY = out ? Infinity : obstacleRoom(at, r.height, Math.max(r.width, w)).height
          const stoppedY = h > roomY && roomY >= c.minHeight
          if (stoppedY) h = roomY
          patch.height = h
          sizeRefusal('bottom', e.layout.height ?? r.height, height, h, stoppedY)
        }
        mutate(e, patch)
        report(e, o?.kind ?? 'resize', o?.source ?? 'api', found)
      },
      resetSize() { mutate(e, { width: null, height: null }) },
      resetPosition() { mutate(e, { x: null, y: null, behind: false }) },
      collapse(v) { mutate(e, { collapsed: v ?? !e.layout.collapsed }) },
      pin(v) { mutate(e, { pinned: v ?? !e.layout.pinned }) },
      show() {
        const wasHidden = !e.layout.visible
        e.layout.visible = true
        if (wasHidden) bringTop(e)
        touch()
      },
      hide() { mutate(e, { visible: false }) },
      toggle() {
        if (e.layout.visible) api.hide()
        else api.show()
      },
      setOpacity(v) {
        if (!Number.isFinite(v)) return
        mutate(e, { opacity: clampOpacity(v, cfg()) })
      },
      bringToFront() {
        if (e.order === entries.size) return
        bringTop(e)
        touch()
      },
      update(patch) {
        const { id: _id, ...rest } = patch
        Object.assign(e.def, rest)
        touch()
      },
      on(type, fn) {
        let set = e.listeners.get(type)
        if (!set) e.listeners.set(type, (set = new Set()))
        set.add(fn)
        return () => { set!.delete(fn) }
      },
      clamp: (p) => clampFor(e, p),
      snap(p) {
        if (!hostKnown()) return p
        return snapFree(e, avoidFor(e, clampFor(e, p)))
      },
      setStatus(patch) {
        let changed = false
        for (const k of Object.keys(patch) as (keyof PanelStatus)[]) {
          const v = patch[k]
          if (v !== undefined && e.status[k] !== v) {
            e.status[k] = v
            changed = true
            // A new gesture starts a new contact with the edges.
            if (k !== 'ready') for (const set of Object.values(e.contacts)) set.clear()
          }
        }
        if (changed) touch()
      },
    }
    return api
  }

  /** Orders stay 1..n (no gaps, no growth): the DOM controller adds `config.zBase` to make a z-index. */
  const compactOrders = (top?: Entry) => {
    const sorted = [...entries.values()].filter((x) => x !== top).sort((a, b) => a.order - b.order)
    if (top) sorted.push(top)
    sorted.forEach((x, i) => { x.order = i + 1 })
  }
  const bringTop = (e: Entry) => compactOrders(e)

  const ready = runLoad()

  const core: PanelsCore = {
    define(def) {
      if (!def || typeof def.id !== 'string' || !def.id) throw new TypeError('panel id must be a non-empty string')
      const existing = entries.get(def.id)
      if (existing) {
        existing.api.update(def)
        return existing.api
      }
      const e = { def: { ...def }, order: entries.size + 1, status: { dragging: false, resizing: false, ready: false, out: false }, listeners: new Map(), contacts: { move: new Set(), resize: new Set(), grow: new Set() }, last: null } as unknown as Entry
      // Never saved: default < def.initial; a saved entry (possibly loaded before the definition) wins.
      e.layout = { ...defaultLayout(), ...def.initial, ...savedMap.get(def.id) }
      e.lastLayout = pickLayout(e.layout)
      e.api = makeApi(e)
      entries.set(def.id, e)
      if (restoredOrder.has(def.id)) applyOrders()
      touch()
      return e.api
    },
    get: (id) => entries.get(id)?.api,
    list: () => [...entries.values()].map((e) => e.api),
    remove(id) {
      if (!entries.delete(id)) return
      sizes.delete(id)
      staged.delete(id)
      compactOrders()
      touch()
    },
    setHostBox(box) {
      const next = box && box.width > 0 && box.height > 0 ? { width: box.width, height: box.height } : null
      if (next?.width === host?.width && next?.height === host?.height) return
      host = next
      touch()
    },
    get hostBox() { return host ? { ...host } : null },
    reportGeometry(id, size, hostSize) {
      let changed = false
      if (hostSize) {
        const h = hostSize.width > 0 && hostSize.height > 0 ? hostSize : null
        if (h?.width !== host?.width || h?.height !== host?.height) {
          host = h ? { width: h.width, height: h.height } : null
          changed = true
        }
      }
      const cur = sizes.get(id)
      if (!cur || cur.width !== size.width || cur.height !== size.height) {
        sizes.set(id, { width: size.width, height: size.height })
        changed = true
      }
      if (changed) touch()
    },
    forgetGeometry(id) {
      if (sizes.delete(id)) touch()
    },
    setObstacle(id, rect, o = {}) {
      if (typeof id !== 'string' || id === '') return
      const valid = rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) && rect.width > 0 && rect.height > 0
      if (!valid) {
        if (obstacles.delete(id)) touch()
        return
      }
      // Whole pixels, grown outwards: a panel placed against it at a whole pixel never covers a fraction of it.
      const x = Math.floor(rect.x)
      const y = Math.floor(rect.y)
      const next = {
        rect: { x, y, width: Math.ceil(rect.x + rect.width) - x, height: Math.ceil(rect.y + rect.height) - y },
        gap: typeof o.gap === 'number' && Number.isFinite(o.gap) && o.gap >= 0 ? o.gap : null,
        snap: o.snap ?? true,
        pass: o.pass === false ? (false as const) : typeof o.pass === 'number' && Number.isFinite(o.pass) && o.pass >= 0 ? o.pass : null,
      }
      const old = obstacles.get(id)
      if (old && JSON.stringify(old) === JSON.stringify(next)) return
      obstacles.set(id, next)
      touch()
    },
    get obstacles() {
      const { gap, obstaclePassPx } = getConfig()
      return new Map([...obstacles].map(([id, o]) => [id, { rect: { ...o.rect }, gap: o.gap ?? gap, snap: o.snap, pass: o.pass === false ? null : (o.pass ?? obstaclePassPx) }]))
    },
    get config() { return getConfig() },
    get dirty() { return isDirty() },
    get canRearrange() {
      for (const e of entries.values()) if (!e.status.out && (e.layout.x !== null || e.layout.y !== null)) return true
      return false
    },
    ready,
    reload: runLoad,
    save,
    revert() {
      clearAutosave()
      for (const [id, e] of entries) Object.assign(e.layout, savedOf(id))
      touch()
    },
    relayout() {
      touch()
    },
    snapshot() {
      const known = hostKnown()
      const out: Record<string, PanelSnapshotEntry> = {}
      for (const [id, e] of entries) {
        const r = rectOf(e)
        const auto = isAuto(e)
        let fx: number | null = null
        let fy: number | null = null
        if (!auto && known) {
          const size = sizeOf(e)
          const lo = clampFor(e, { x: -1e9, y: -1e9 })
          const hi = clampFor(e, { x: 1e9, y: 1e9 })
          const share = (v: number, a: number, b: number, len: number) =>
            len > 0 && b > a ? Math.min(1, Math.max(0, (v - a) / (b - a))) : null
          fx = share(r.x, lo.x, hi.x, size.width)
          fy = share(r.y, lo.y, hi.y, size.height)
        }
        out[id] = { ...pickLayout(e.layout), x: auto ? null : Math.round(r.x), y: auto ? null : Math.round(r.y), order: e.order, fx, fy }
      }
      return { v: 1, host: known ? { width: host!.width, height: host!.height } : null, panels: out }
    },
    restore(raw) {
      if (destroyed || !isRecord(raw) || raw.v !== 1 || !isRecord(raw.panels)) return
      const cfg = getConfig()
      const next = new Map<string, Staged>()
      const orders = new Map<string, number>()
      const share = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null)
      for (const [id, entry] of Object.entries(raw.panels)) {
        if (!id || !isRecord(entry)) continue
        const layout = sanitizeLayout(entry, cfg)
        const order = typeof entry.order === 'number' && Number.isFinite(entry.order) ? entry.order : null
        if (!Object.keys(layout).length && order === null) continue
        const positioned = layout.x !== undefined && layout.x !== null
        next.set(id, { layout, fx: positioned ? share(entry.fx) : null, fy: positioned ? share(entry.fy) : null, fieldsDone: false })
        if (order !== null) orders.set(id, order)
      }
      staged.clear()
      restoredOrder.clear()
      for (const [id, s] of next) staged.set(id, s)
      for (const [id, o] of orders) restoredOrder.set(id, o)
      applyOrders()
      compactOrders()
      touch()
    },
    rearrange() {
      for (const e of entries.values()) {
        if (e.status.out) continue   // out, it keeps the place it will come back to
        e.layout.x = null
        e.layout.y = null
      }
      touch()
      emit('arranged', undefined)
    },
    collapseAll(o = {}) {
      return dismiss('collapse', o, (e) => !e.layout.collapsed && e.def.collapsible !== false)
    },
    hideReopenable(o = {}) {
      return dismiss('hide', o, (e) => e.def.reopenable === true || !!o.reopenable?.(e.def.id))
    },
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn)
      return () => { set!.delete(fn) }
    },
    destroy() {
      destroyed = true
      clearAutosave()
      obstacles.clear()
      unsubscribeSynced?.()
      listeners.clear()
      for (const e of entries.values()) e.listeners.clear()
    },
  }
  return core
}
