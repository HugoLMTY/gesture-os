// The controller of a free page: holds a page, a view and a profile, computes the rectangles, keeps the windows as embeds of
// gesture-os/apps under the ceilings of the profile, and turns grabs (move, resize) and intentions (raise, maximise, pin, open,
// close, detach...) into proposals of a new page. Controlled, like gesture-os/home: the host owns the page (`setPage`), the
// controller proposes (`commit`). No DOM, no timer, no clock; nothing throws. EXPERIMENTAL: see src/space/index.ts.
import type { AppEmbed, Apps } from '../apps/core.ts'
import { clampPosition } from '../panels/geometry.ts'
import type { Box, Point, Rect } from '../panels/geometry.ts'
import { anchorRect, detachAt, magnet, nearestAnchor, resolve, separate } from './geometry.ts'
import type { SpaceResolved, SpacePlaced } from './geometry.ts'
import {
  movedElement, newWindow, raised, reordered, resizedElement, spaceBudget, withAutoLayout, withElement, withMax, withOwnLayout, withPin,
  withoutElement,
} from './ops.ts'
import type { SpaceBudget } from './ops.ts'
import {
  MAX_SPACE_LAYOUTS, MAX_SPACE_SIZE, SPACE_PROFILES, clampWindowSize, closesLoop, finite, hasOwnLayout, isElementId, isRecord, layoutOf, parseAnchor,
  resolveSpaceProfile, sanitizeInsets, sameElements, sameSpace, sanitizeSpace, sizesOf,
} from './model.ts'
import type { SpaceAnchor, SpaceElement, SpaceInsets, SpaceLayer, SpacePage, SpaceProfile, SpaceRules, SpaceZone } from './model.ts'

export type SpaceEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export type SpaceMount = 'animated' | 'frozen' | 'unmounted'
export type SpaceRefusal = 'unknown' | 'hidden' | 'edit' | 'profile' | 'max' | 'busy' | 'full' | 'invalid' | 'destroyed'
export type SpaceCommitReason = 'move' | 'resize' | 'reorder' | 'raise' | 'max' | 'pin' | 'open' | 'close' | 'detach' | 'attach' | 'layout' | 'api'

export interface SpaceOptions {
  /** The page. It is still cleaned (`sanitizeSpace`), so a stored or received one is safe. For stored JSON typed `unknown`,
   *  `sanitizeSpace(stored, rules)` (exported by `gesture-os/space`) gives a `SpacePage`. Absent: an empty page. */
  page?: SpacePage
  rules?: SpaceRules
  /** Default: `rules.profile`, else `SPACE_PROFILES.desktop`. */
  profile?: SpaceProfile | keyof typeof SPACE_PROFILES
  /** The box of the view. Default 0 x 0 (nothing is placed until `setView`). */
  view?: Box
  /** Bands of the view kept by the host (a control bar, a drawer handle): the automatic layouts and a maximised window do not use them. Default none. */
  insets?: Partial<SpaceInsets>
  /** The applications: windows are embeds of them (role `window`). Can be given later (`setApps`). */
  apps?: Apps<any> | null
  /** Prefix of the embed keys, so that two pages never share a run: the key of a window is `<key>.<element id>`. `[A-Za-z0-9._:-]{1,31}`, default `space`. */
  key?: string
  /** The page is the one shown. Default true. Inactive: no window is animated. */
  active?: boolean
  /** States kept by `snapshot()`, by element id: the `ctx.state` of the windows when they first mount. */
  states?: Readonly<Record<string, unknown>>
}

export interface SpaceGrabState {
  pointer: string
  /** The element held; for a `detach` grab, the id the zone will have once out (reserved when the grab starts). */
  id: string
  kind: 'move' | 'resize' | 'detach'
  /** Where the element would go if it were dropped now. */
  rect: Rect
  /** Where the element would be anchored if it were dropped now (`at` of the element the drop proposes); `null` when a drop would not write an anchor (a reorder in a tiled layout, a `detach` grab, a zone that would go back into its window, a move that has not moved). */
  anchor: SpaceAnchor | null
  /** Its size if it were dropped now, for an element that has one (a window, a sized zone or control); else `null`. The same as `anchor`: what the proposed page would hold. */
  size: Box | null
  /** The last point given to the grab (`grab()`, then each `move()`), in the view's frame. For the three kinds. */
  point: Point
  /** `profile.resize` for a resize, `live` for a move. `ghost`: the element itself does not move until the drop (the rectangle is only here). `frozen`: the rectangle follows the pointer as in `live`, and the renderer does not redraw the application until the end. */
  mode: 'live' | 'frozen' | 'ghost'
  /** What the magnet holds: element ids, `view` for an edge of the view. */
  to: readonly string[]
  /** Tiled layout: the place the window would take. */
  index?: number
  /** A `detach` grab, or the move of a zone that is already out: the window the zone belongs to and its name. */
  owner?: string
  zone?: string
  /** A `detach` grab: the zone is out of its window now (it is in `space.resolved`). */
  detached?: boolean
  /** Dropping now would put the zone back into its window (`to` is `[owner]`). */
  attach?: boolean
}
/** An element held from elsewhere (another screen): shown where that screen says, not grabbable here. */
export interface SpaceHold {
  /** Who holds it (a participant id): 1 to 100 characters. */
  by: string
  /** Where it would be anchored if it were dropped now. */
  at: SpaceAnchor
  /** Its size, for an element that has one; absent: the size it has. */
  size?: Box
}
export interface SpaceHoldState { id: string; by: string; rect: Rect }
export interface SpaceGrab {
  readonly id: string
  readonly kind: 'move' | 'resize' | 'detach'
  /** The pointer is there now. `free: true` skips the magnet (Alt). */
  move(point: Point, o?: { free?: boolean }): void
  /** Proposes the change (`commit`) and ends the grab. `false`: nothing was proposed (it did not move, or the page refused). */
  drop(): boolean
  cancel(): void
}

export interface SpaceGrabEnd { id: string; pointer: string; kind: 'move' | 'resize' | 'detach'; dropped: boolean; cancelled: boolean }

export interface SpaceEvents {
  /** `setPage` replaced the page (not sent when the cleaned page is the same). */
  page: { page: SpacePage; previous: SpacePage }
  /** The host is asked to apply this (cleaned) page, or to send it to its server. Nothing changed here. */
  commit: { page: SpacePage; reason: SpaceCommitReason; id: string | null }
  /** The rectangles changed: page, view, profile, a measured size, a grab that moves or ends. */
  layout: { resolved: SpaceResolved }
  /** What may run changed. */
  budget: { budget: SpaceBudget }
  /** An embed was made or stopped, or the registry was replaced: read `embedOf()` again. Once per change, after it is whole. */
  embeds: { apps: Apps<any> | null }
  /** A thumbnail of a window changed. */
  thumbnail: { id: string; thumbnail: string | null }
  /**
   * A grab started, moved or ended. `grabs` are the ones that go on. `ended` are the ones that ended with this event: `dropped` is
   * true when `drop()` proposed a change (a `commit` follows this event, after `layout` and this one). `cancelled` is false when the grab
   * ended by `drop()`, whether it proposed something or not (a window already against the edge, dragged further: `dropped: false,
   * cancelled: false`), and true when it ended without a drop (`cancel()` of the grab or the scene, a new grab of the same pointer, an
   * element removed or hidden by `setPage`, a new profile, `destroy()`). Always there, empty when nothing ended.
   */
  grab: { grabs: readonly SpaceGrabState[]; ended: readonly SpaceGrabEnd[] }
  /** The elements held from elsewhere (`hold`) changed: one is held, or released, or its rectangle changed. */
  hold: { holds: readonly SpaceHoldState[] }
  refused: { what: string; id: string; reason: SpaceRefusal }
}
export type SpaceEventType = keyof SpaceEvents

export type SpaceHit = { id: string; part: 'bar' | 'body' | SpaceEdge }

export interface Space {
  readonly page: SpacePage
  /** Replaces the page (cleaned, as `options.page`). Also forgets the rectangles kept since a drop (see below), even when the page is the same. */
  setPage(page: SpacePage): void
  /** Cleans the page and emits `commit` (reason `api`); nothing else changes. */
  propose(page: SpacePage): void
  readonly profile: SpaceProfile
  setProfile(profile: SpaceProfile | keyof typeof SPACE_PROFILES): void
  readonly view: Box
  setView(view: Box): void
  /** The reserved margins as the controller holds them (cleaned, the four sides, frozen). */
  readonly insets: Readonly<SpaceInsets>
  /** Nothing when they are the same; else the layout is computed again and `layout` is emitted, as for `setView` (a grab in progress goes on). Not part of `snapshot()`. */
  setInsets(insets: Partial<SpaceInsets>): void
  readonly active: boolean
  setActive(on: boolean): void
  readonly apps: Apps<any> | null
  setApps(apps: Apps<any> | null): void
  /** The measured size of an element whose size is its own (`null`: forget it). */
  measure(id: string, box: Box | null): void

  /** The same object until something changes. Follows the grabs (except a `ghost` resize). */
  readonly resolved: SpaceResolved
  readonly budget: SpaceBudget
  rectOf(id: string): Rect | null
  /** `null`: not a window of this page. */
  mountOf(id: string): SpaceMount | null
  /** The embed of a window (`null`: no registry, application unknown, never mounted). */
  embedOf(id: string): AppEmbed | null
  thumbnailOf(id: string): string | null
  /**
   * A fresh thumbnail of a window (`AppEmbed.capture`): asked of the application now, else the one kept. `null` for an unknown
   * window or one without an embed. A change is told by the `thumbnail` event. Never rejects.
   */
  captureThumbnail(id: string): Promise<string | null>
  /** The element at this point, the front one first (the `view` layer is above the `page` layer); `part`: an edge or corner within `edge` px (default 10) of the border of a window that can be resized, `bar` within `bar` px (default 36) of its top, else `body`. */
  hit(point: Point, o?: { bar?: number; edge?: number }): SpaceHit | null

  grab(id: string, o: { at: Point; pointer?: string; kind?: 'move' | 'resize'; edge?: SpaceEdge }): SpaceGrab | null
  grabs(): readonly SpaceGrabState[]
  /**
   * Shows the element `id` as held from elsewhere (another screen), or updates the hold; `null` ends it. `false`, with nothing changed
   * and no `refused` event (it is not a gesture of the person here), when `id` is not an element of the layout in use, `by`, `at` or
   * `size` are not valid (read as `sanitizeSpace` reads them: an element anchor must aim at another element of the layout, without a
   * loop; a size is brought between the sizes of the application or the profile), or the element is held by a grab here (the grab here wins).
   * `null` answers whether there was a hold to end.
   *
   * While it is held: in a free layout (the profile's `free` windows, or a layout of its own) `resolved` gives it the rectangle that `at`
   * and `size` give in THIS view (the same computation as if the page held them: margins, bounds, what is anchored to it follows),
   * and `page` does not change; in an automatic layout (`tiled`, `stack`) its rectangle does not change, only the hold is known.
   * `grab` answers `null` with `refused` (`busy`), `can('move' | 'resize' | 'max' | 'detach', id)` is false, and `max`, `close`,
   * `moveTo`, `resizeTo`, `pin`, `attach` and `detach` refuse (`busy`); `raise` stays allowed. `hold` is emitted at every start, change
   * of rectangle and end.
   *
   * The end: `hold(id, null)` gives the element the rectangle of the page at once; `{ keep: true }` keeps the last held rectangle until
   * the next `setPage` (as a rectangle dropped here waits for the host's answer; the element can be grabbed again). `setPage` and
   * `setProfile` drop the holds of elements that are no longer in the layout; `setView`, `setInsets` and `measure` compute them again;
   * `destroy` drops them all. `snapshot()` says nothing of them.
   */
  hold(id: string, hold: SpaceHold | null, o?: { keep?: boolean }): boolean
  holds(): readonly SpaceHoldState[]
  /** Cancels the grab of this pointer, or every grab. */
  cancel(pointer?: string): void

  /**
   * What a press may do now, without emitting `refused` and without changing anything. `move` and `resize` answer what
   * `grab(id, { kind })` would say (for `resize`, any edge), `raise` what `raise(id)` would say and that it would change
   * something (false when the element is already in front), `max` what `max(id)` would say. `detach` (`id` is a window) what
   * `grabZone` would say about the window alone: the profile edits fully, the window is in the layout, shown, and there is room
   * for one more element. Unknown id: false.
   */
  can(what: 'move' | 'resize' | 'raise' | 'max' | 'detach', id: string): boolean

  raise(id: string): boolean
  /** `on` absent: toggles. */
  max(id: string, on?: boolean): boolean
  pin(id: string, to: SpaceLayer): boolean
  moveTo(id: string, point: Point): boolean
  resizeTo(id: string, size: Box): boolean
  /**
   * Opens a window. `state` is given to the application when the window mounts (its `ctx.state`, like a state of `createSpace({ states })`):
   * it is kept under the new id before `commit`, so, the page being controlled, it lives until the host's `setPage`: a page that holds the
   * window mounts it with the state, one that does not (the proposal was refused) lets it go at the next clean-up. `undefined`: nothing.
   */
  open(app: string, o?: { id?: string; at?: Point; size?: Box; options?: Record<string, unknown>; state?: unknown }): string | null
  close(id: string): boolean
  /** A zone of a window becomes an element of the page, at this rectangle. */
  detach(owner: string, zone: string, rect: Rect): string | null
  /** A detached zone goes back into its window. */
  attach(id: string): boolean
  /**
   * Starts carrying a zone that is still in its window (points and rectangles in px of the page, as `grab`). It stays in its
   * window, held inside it, until the rectangle goes more than `profile.pass` px past it; then it is out (`detached`, an element
   * of `resolved`, not of `page`) and follows the pointer like any element, the magnet included, until it comes back within
   * `profile.snap` px of its window (and the move is not `free`). `drop()` proposes the page with the zone (reason `detach`) when it is
   * out, and nothing when it is not. `null` with a `refused` event: `destroyed`, `invalid`, `edit`, `unknown`, `hidden`, `busy`, `full`.
   */
  grabZone(owner: string, zone: string, o: { at: Point; rect: Rect; pointer?: string; layer?: SpaceLayer }): SpaceGrab | null
  /** The layout of this profile becomes its own (what is on screen now) / automatic again. */
  ownLayout(): boolean
  autoLayout(): boolean

  /** The states of the windows, to give back as `states`. */
  snapshot(): { v: 1; states: Record<string, unknown> }
  on<T extends SpaceEventType>(type: T, fn: (e: SpaceEvents[T]) => void): () => void
  destroy(): void
}

// ---- helpers

const EDGES: readonly SpaceEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const KEY = /^[A-Za-z0-9._:-]{1,31}$/
const DEFAULT_BAR = 36
const DEFAULT_EDGE = 10
const ZERO_VIEW: Box = Object.freeze({ width: 0, height: 0 })

const isPoint = (p: unknown): p is Point => isRecord(p) && finite(p.x) && finite(p.y)
const isBox = (b: unknown): b is Box => isRecord(b) && finite(b.width) && finite(b.height)
const isZoneName = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 64
const isRect = (r: unknown): r is Rect => isRecord(r) && finite(r.x) && finite(r.y) && finite(r.width) && finite(r.height)
const round = (n: number) => Math.round(n) + 0
const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i])
const bag = <T>(): Record<string, T> => Object.create(null) as Record<string, T>

function deepFreeze<T>(v: T): T {
  if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const k of Object.keys(v)) deepFreeze((v as Record<string, unknown>)[k])
  }
  return v
}

const sameElement = (a: SpaceElement, b: SpaceElement): boolean => a === b || sameElements([a], [b])
function sameResolved(a: SpaceResolved, b: SpaceResolved): boolean {
  if (a === b) return true
  if (a.auto !== b.auto || a.elements.length !== b.elements.length) return false
  for (let i = 0; i < a.elements.length; i++) {
    const x = a.elements[i]!
    const y = b.elements[i]!
    if (x.id !== y.id || x.shown !== y.shown || x.hidden !== y.hidden || x.layer !== y.layer || x.order !== y.order || x.unsized !== y.unsized) return false
    if (!sameRect(x.rect, y.rect) || !sameElement(x.element, y.element)) return false
  }
  return true
}
const sameBudget = (a: SpaceBudget, b: SpaceBudget) => sameList(a.animated, b.animated) && sameList(a.frozen, b.frozen) && sameList(a.unmounted, b.unmounted)

const freezeResolved = (r: SpaceResolved): SpaceResolved => {
  for (const p of r.elements) { Object.freeze(p.rect); Object.freeze(p) }
  Object.freeze(r.elements)
  return Object.freeze(r)
}
const freezeBudget = (b: SpaceBudget): SpaceBudget => {
  Object.freeze(b.animated); Object.freeze(b.frozen); Object.freeze(b.unmounted)
  return Object.freeze(b)
}
const freezeProfile = (p: SpaceProfile): SpaceProfile => {
  Object.freeze(p.sizes.min); Object.freeze(p.sizes.initial)
  if (p.sizes.max) Object.freeze(p.sizes.max)
  Object.freeze(p.sizes)
  return Object.freeze(p)
}
const profileOf = (p: unknown, fallback?: unknown): SpaceProfile =>
  freezeProfile(typeof p === 'string' ? resolveSpaceProfile(p as keyof typeof SPACE_PROFILES) : resolveSpaceProfile(isRecord(p) ? (p as Partial<SpaceProfile>) : isRecord(fallback) ? (fallback as Partial<SpaceProfile>) : null))

/** The element has a size of its own that a resize may change. */
const sized = (e: SpaceElement): boolean => e.kind === 'window' || (e.width !== null && e.height !== null)

/** The rectangle of `rect` resized from `edge` by (dx, dy), the opposite edge staying where it is, within the bounds. */
function resizedRect(rect: Rect, edge: SpaceEdge, dx: number, dy: number, view: Box, margin: number, sizes: ReturnType<typeof sizesOf> | null): Rect {
  const west = edge.includes('w')
  const east = edge.includes('e')
  const north = edge.includes('n')
  const south = edge.includes('s')
  let width = rect.width + (east ? dx : west ? -dx : 0)
  let height = rect.height + (south ? dy : north ? -dy : 0)
  // The view minus the margins, and the moved edge stays inside it (an element already out keeps what it has).
  const room = (viewSize: number, start: number, size: number, plus: boolean, minus: boolean): number => {
    const all = Math.max(viewSize - 2 * margin, 1)
    if (plus) return Math.max(Math.min(all, viewSize - margin - start), 1)
    if (minus) return Math.max(Math.min(all, start + size - margin), 1)
    return all
  }
  width = Math.max(1, Math.min(width, room(view.width, rect.x, rect.width, east, west)))
  height = Math.max(1, Math.min(height, room(view.height, rect.y, rect.height, south, north)))
  if (sizes) {
    const s = clampWindowSize({ width, height }, sizes)
    width = s.width
    height = s.height
  }
  width = round(width)
  height = round(height)
  return {
    x: west ? round(rect.x + rect.width - width) : rect.x,
    y: north ? round(rect.y + rect.height - height) : rect.y,
    width,
    height,
  }
}

interface Grab {
  pointer: string
  id: string
  kind: 'move' | 'resize' | 'detach'
  edge: SpaceEdge | null
  layer: SpaceLayer
  at: Point
  /** The last point given (starts as `at`). */
  point: Point
  rect0: Rect
  rect: Rect
  mode: 'live' | 'frozen' | 'ghost'
  to: string[]
  anchor: ReturnType<typeof nearestAnchor> | null
  index?: number
  /** The window is placed in a tiled layout: the grab reorders. */
  tiled: boolean
  /** A zone: its window and its name (a `detach` grab, or the move of a zone that is out). */
  owner?: string
  zone?: string
  /** A `detach` grab: the zone is out of its window now. */
  detached: boolean
  /** Dropping now would put the zone back in its window. */
  attach: boolean
  /** A `move` grab: the point given to `move()` has differed from the grab's point at least once (it is magnetised only from then on). */
  travelled?: boolean
  api: SpaceGrab
}

interface Held { app: string; embed: AppEmbed }
/** An element held from elsewhere: the anchor and the size (`null`: its own) it is shown with. */
interface Hold { by: string; at: SpaceAnchor; size: Box | null }

export function createSpace(o: SpaceOptions = {}): Space {
  const opt: SpaceOptions = isRecord(o) ? o : {}
  const rules: SpaceRules = isRecord(opt.rules) ? opt.rules : {}
  const key = typeof opt.key === 'string' && KEY.test(opt.key) ? opt.key : 'space'

  let profile = profileOf(opt.profile ?? rules.profile)
  let view: Box = isBox(opt.view) ? Object.freeze({ width: Math.max(0, opt.view.width), height: Math.max(0, opt.view.height) }) : ZERO_VIEW
  let insetsRaw: SpaceInsets = Object.freeze(sanitizeInsets(opt.insets))
  let apps: Apps<any> | null = null
  let active = opt.active !== false
  let destroyed = false
  const measured = bag<Box>()
  /** The rectangles kept since a drop, until the host answers with `setPage`. */
  let kept = bag<Rect>()
  const grabsBy = new Map<string, Grab>()
  /** Zones dropped out of their window, proposed to the host and not yet answered by `setPage`: they stay in `resolved`. */
  const lingering = new Map<string, SpaceZone>()
  /** The measures given by the controller (not by the stage) to the zones it took out. */
  const seeded = new Set<string>()
  const states = new Map<string, unknown>()
  const held = new Map<string, Held>()
  /** The elements held from elsewhere (`hold`). */
  const holdsBy = new Map<string, Hold>()
  let holdsSig = ''

  const listeners: { [T in SpaceEventType]: Set<(e: never) => void> } = {
    page: new Set(), commit: new Set(), layout: new Set(), budget: new Set(), embeds: new Set(), thumbnail: new Set(), grab: new Set(), hold: new Set(), refused: new Set(),
  }
  const emit = <T extends SpaceEventType>(type: T, e: SpaceEvents[T]) => {
    for (const fn of [...listeners[type]]) { try { (fn as (e: SpaceEvents[T]) => void)(e) } catch { /* a listener never breaks the controller */ } }
  }
  const refuse = (what: string, id: string, reason: SpaceRefusal) => { emit('refused', { what, id: typeof id === 'string' ? id : String(id), reason }) }

  const rulesNow = (): SpaceRules => ({
    ...rules,
    profile,
    sizeOf: rules.sizeOf ?? ((app: string) => (apps ? apps.get(app)?.sizes : undefined)),
    glOf: rules.glOf ?? ((app: string) => (apps ? apps.get(app)?.gl === true : false)),
  })
  let eff = rulesNow()
  const clean = (raw: unknown): SpacePage => deepFreeze(sanitizeSpace(raw, eff))

  let page: SpacePage = clean(opt.page)
  if (isRecord(opt.states)) {
    for (const k of Object.keys(opt.states)) if (isElementId(k) && opt.states[k] !== undefined) states.set(k, opt.states[k])
  }

  // ---- layout and budget

  const liveRects = (): Record<string, Rect> => {
    const out = bag<Rect>()
    for (const k of Object.keys(kept)) out[k] = kept[k]!
    for (const g of grabsBy.values()) if (g.mode !== 'ghost') out[g.id] = g.rect
    return out
  }
  /** The zones taken out of their window and not on the page (yet): carried now, or dropped and not answered. */
  const provisional = (): SpaceZone[] => {
    const out = [...lingering.values()]
    for (const g of grabsBy.values()) {
      if (g.kind === 'detach' && g.detached) out.push({ id: g.id, kind: 'zone', owner: g.owner!, zone: g.zone!, width: null, height: null, at: nearestAnchor(g.rect, view, g.layer) })
    }
    return out
  }
  /** The page with the provisional zones added, as `resolved` shows it; `page` itself when there are none. */
  const shownPage = (): SpacePage => {
    const extra = provisional()
    let next = page
    for (const z of extra) next = withElement(next, z, { layout: profile.id, rules: eff })
    return withHolds(next)
  }
  /** The page as a free layout shows it while elements are held from elsewhere: those elements with the anchor and the size they are held with. */
  const withHolds = (base: SpacePage): SpacePage => {
    if (holdsBy.size === 0 || !free()) return base
    const list = layoutOf(base, profile.id).map((e) => {
      const h = holdsBy.get(e.id)
      if (!h) return e
      return (h.size && sized(e) ? { ...e, at: h.at, width: h.size.width, height: h.size.height } : { ...e, at: h.at }) as SpaceElement
    })
    return hasOwnLayout(base, profile.id) ? { ...base, layouts: { ...base.layouts, [profile.id]: list } } : { ...base, elements: list }
  }
  const holdStates = (): SpaceHoldState[] => {
    const out: SpaceHoldState[] = []
    for (const [id, h] of holdsBy) { const p = placed(id); if (p) out.push({ id, by: h.by, rect: { ...p.rect } }) }
    return out
  }
  /** Tells the holds when the list, a holder or a rectangle changed. */
  const tellHolds = (): void => {
    const list = holdStates()
    const sig = JSON.stringify(list)
    if (sig === holdsSig) return
    holdsSig = sig
    emit('hold', { holds: list })
  }
  /** The holds of elements that are no longer in the layout in use fall. */
  const pruneHolds = (): void => {
    if (holdsBy.size === 0) return
    const ids = new Set(layoutOf(page, profile.id).map((e) => e.id))
    for (const id of [...holdsBy.keys()]) if (!ids.has(id)) holdsBy.delete(id)
  }
  const seed = (id: string, rect: Rect): void => {
    if (id in measured) return
    measured[id] = { width: Math.max(1, round(rect.width)), height: Math.max(1, round(rect.height)) }
    seeded.add(id)
  }
  const unseed = (id: string): void => { if (seeded.delete(id)) delete measured[id] }
  const compute = (): SpaceResolved => freezeResolved(resolve(shownPage(), view, profile, { sizes: measured, rules: eff, rects: liveRects(), insets: insetsRaw }))
  const budgetOf = (r: SpaceResolved): SpaceBudget => freezeBudget(spaceBudget(r, profile, { gl: (app) => { try { return eff.glOf!(app) === true } catch { return false } } }))

  let resolved: SpaceResolved = compute()
  let budget: SpaceBudget = budgetOf(resolved)

  const placed = (id: string): SpacePlaced | undefined => resolved.elements.find((p) => p.id === id)
  const free = (): boolean => profile.windows === 'free' || hasOwnLayout(page, profile.id)

  /** The rectangle of the element as it is when nothing fills the view with it: its own, also for a window that is maximised
   *  or in front of a stack (which `resolved` shows as the whole view). */
  const restoredRect = (p: SpacePlaced): Rect => {
    if (p.element.kind !== 'window' || (p.element.max !== true && profile.windows !== 'stack')) return p.rect
    const restored = withMax(shownPage(), p.id, false, ownList())
    const r = resolve(restored, view, { ...profile, windows: 'free' }, { sizes: measured, rules: eff, rects: liveRects(), insets: insetsRaw })
    return r.elements.find((q) => q.id === p.id)?.rect ?? p.rect
  }

  /** Brings `resolved` and `budget` up to date; tells what changed; keeps the embeds in step. */
  function refresh(force = false): void {
    const next = compute()
    const layoutChanged = !sameResolved(resolved, next)
    if (layoutChanged) resolved = next
    const nextBudget = budgetOf(resolved)
    const budgetChanged = !sameBudget(budget, nextBudget)
    if (budgetChanged) budget = nextBudget
    if (layoutChanged || force) emit('layout', { resolved })
    if (budgetChanged) emit('budget', { budget })
    syncEmbeds()
    if (!destroyed) tellHolds()
  }

  // ---- embeds

  const windowsNow = (): { id: string; app: string }[] => {
    const out: { id: string; app: string }[] = []
    for (const p of resolved.elements) if (p.element.kind === 'window') out.push({ id: p.id, app: p.element.app })
    return out
  }
  const windowIdsOfPage = (): Set<string> => {
    const ids = new Set<string>()
    const lists: SpaceElement[][] = [page.elements, ...(isRecord(page.layouts) ? Object.values(page.layouts) : [])]
    for (const l of lists) for (const e of l) if (e.kind === 'window') ids.add(e.id)
    return ids
  }

  let syncing = false
  let again = false
  let dirty = false
  const lastThumb = new Map<string, string | null>()

  const stopHeld = (id: string, keepState: boolean): void => {
    const h = held.get(id)
    if (!h) return
    held.delete(id)
    lastThumb.delete(id)
    dirty = true
    try {
      if (keepState) { const s = h.embed.snapshot(); if (s !== undefined) states.set(id, s) }
      h.embed.stop()
    } catch { /* already gone */ }
  }

  function syncEmbeds(): void {
    if (syncing) { again = true; return }
    syncing = true
    try {
      do {
        again = false
        const reg = apps
        if (!reg || destroyed) { for (const id of [...held.keys()]) stopHeld(id, false); continue }
        const wins = windowsNow()
        const onPage = windowIdsOfPage()
        const running = new Set(reg.embeds().map((r) => r.run))
        const here = new Map(wins.map((w) => [w.id, w.app] as const))
        for (const [id, h] of [...held]) {
          if (!here.has(id) || here.get(id) !== h.app) {
            const moved = here.get(id) !== undefined
            stopHeld(id, onPage.has(id) && !moved)
            if (moved) states.delete(id)          // another application under the same id: the old state is not its own
          }
          else if (!running.has(h.embed.run)) stopHeld(id, false)      // dropped behind our back (the application was removed)
        }
        for (const id of [...states.keys()]) if (!onPage.has(id)) states.delete(id)
        for (const { id, app } of wins) {
          const slot = budget.animated.includes(id) ? 'animated' : budget.frozen.includes(id) ? 'frozen' : 'unmounted'
          let h = held.get(id)
          if (!h) {
            if (slot === 'unmounted' || !reg.get(app)) continue        // never made; or not registered yet (made when the list changes)
            const embed = reg.embed(app, `${key}.${id}`, { role: 'window', ...(states.has(id) ? { state: states.get(id) } : {}) })
            if (!reg.embeds().some((r) => r.run === embed.run)) continue   // refused
            h = { app, embed }
            held.set(id, h)
            dirty = true
          }
          try {
            if (slot === 'unmounted') { h.embed.setActive(false); h.embed.suspend() }
            else { h.embed.setActive(slot === 'animated' && active); h.embed.wake() }
          } catch { /* ignored */ }
        }
      } while (again)
    } finally { syncing = false }
    if (destroyed) return
    thumbnails()
    if (dirty) { dirty = false; emit('embeds', { apps }) }
  }

  function thumbnails(): void {
    for (const [id, h] of held) {
      let now: string | null = null
      try { now = h.embed.thumbnail() } catch { now = null }
      if ((lastThumb.get(id) ?? null) !== now) {
        lastThumb.set(id, now)
        emit('thumbnail', { id, thumbnail: now })
      }
    }
  }

  let appOffs: (() => void)[] = []
  const plug = (reg: Apps<any> | null): void => {
    for (const off of appOffs) off()
    appOffs = []
    for (const id of [...held.keys()]) stopHeld(id, true)
    if (apps !== reg) dirty = true
    apps = reg
    eff = rulesNow()
    if (reg) {
      appOffs = [
        reg.on('list', () => { eff = rulesNow(); refresh() }),
        reg.on('runs', () => { if (!syncing && !destroyed) syncEmbeds() }),
      ]
    }
    refresh()
  }

  // ---- grabs

  const grabStates = (): SpaceGrabState[] =>
    [...grabsBy.values()].map((g) => {
      const { anchor, size } = proposed(g)
      const s: SpaceGrabState = { pointer: g.pointer, id: g.id, kind: g.kind, rect: { ...g.rect }, anchor, size, point: { ...g.point }, mode: g.mode, to: [...g.to] }
      if (g.index !== undefined) s.index = g.index
      if (g.owner !== undefined) { s.owner = g.owner; s.zone = g.zone }
      if (g.kind === 'detach') s.detached = g.detached
      if (g.attach) s.attach = true
      return s
    })
  const endOf = (g: Grab, dropped: boolean, cancelled = true): SpaceGrabEnd => ({ id: g.id, pointer: g.pointer, kind: g.kind, dropped, cancelled })
  const tellGrabs = (ended: readonly SpaceGrabEnd[] = []) => emit('grab', { grabs: grabStates(), ended })

  const ownList = (): { layout: string } => ({ layout: profile.id })
  const rectsOfResolved = (): Record<string, Rect> => {
    const out = bag<Rect>()
    for (const p of resolved.elements) out[p.id] = p.rect
    return out
  }
  const heldByOther = (id: string, pointer?: string): boolean => { for (const g of grabsBy.values()) if (g.id === id && g.pointer !== pointer) return true; return false }

  /** Everything anchored to `id`, directly or not. */
  const dependents = (id: string): Set<string> => {
    const out = new Set<string>([id])
    let grew = true
    while (grew) {
      grew = false
      for (const p of resolved.elements) {
        const at = p.element.at
        if (!out.has(p.id) && at && at.to === 'element' && out.has(at.id)) { out.add(p.id); grew = true }
      }
    }
    out.delete(id)
    return out
  }

  /** Where the held rectangle goes: the pointer's travel, kept reachable in the view. */
  const carried = (g: Grab, point: Point): Rect => {
    const p = clampPosition({ x: g.rect0.x + (point.x - g.at.x), y: g.rect0.y + (point.y - g.at.y) }, view, g.rect0, profile.margin)
    return { x: round(p.x), y: round(p.y), width: g.rect0.width, height: g.rect0.height }
  }

  /** The place a tiled window would take: the window whose slot is under the centre of the rectangle. */
  const slotIndex = (g: Grab): number => {
    const wins = resolved.elements.filter((p) => p.element.kind === 'window' && p.shown)
    const own = wins.findIndex((p) => p.id === g.id)
    const cx = g.rect.x + g.rect.width / 2
    const cy = g.rect.y + g.rect.height / 2
    const at = wins.findIndex((p) => {
      const r = p.id === g.id ? g.rect0 : p.rect
      return cx >= r.x && cx < r.x + r.width && cy >= r.y && cy < r.y + r.height
    })
    return at >= 0 ? at : Math.max(own, 0)
  }

  /** The rectangle of the window a zone belongs to, as it is now (else the last one known). */
  const homeOf = (g: Grab, last: Rect): Rect => placed(g.owner!)?.rect ?? last

  /** A `detach` grab: held inside its window until it goes `profile.pass` px past it, then a free zone until it is back within `profile.snap`. */
  function moveDetach(g: Grab, point: Point, free_: boolean): void {
    const home = homeOf(g, g.rect0)
    const raw: Rect = { x: g.rect0.x + (point.x - g.at.x), y: g.rect0.y + (point.y - g.at.y), width: g.rect0.width, height: g.rect0.height }
    let justOut = false
    if (!g.detached) {
      const held = detachAt(raw, home, profile.pass)
      if (!held.detached) { g.rect = { x: round(held.rect.x), y: round(held.rect.y), width: held.rect.width, height: held.rect.height }; g.to = []; g.anchor = null; return }
      g.detached = true
      justOut = true
      seed(g.id, g.rect0)
    }
    const rect = carried(g, point)
    if (!justOut && !free_) {
      const back = detachAt(rect, home, profile.snap)
      if (!back.detached) {
        g.detached = false
        unseed(g.id)
        g.rect = { x: round(back.rect.x), y: round(back.rect.y), width: back.rect.width, height: back.rect.height }
        g.to = []
        g.anchor = null
        return
      }
    }
    placeFree(g, rect, free_)
  }

  /** The magnet (or the nearest anchor with `free`) for a rectangle carried by `g`. */
  function placeFree(g: Grab, rect: Rect, free_: boolean): void {
    if (!free_) {
      const skip = dependents(g.id)
      skip.add(g.id)
      for (const other of grabsBy.values()) skip.add(other.id)
      const targets = resolved.elements.filter((p) => p.shown && !skip.has(p.id) && p.rect.width > 0 && p.rect.height > 0).map((p) => ({ id: p.id, rect: p.rect }))
      const m = magnet(rect, targets, view, { layer: g.layer, snap: profile.snap, gap: profile.gap, margin: profile.margin })
      g.rect = m.rect
      g.to = m.to
      g.anchor = m.at
    } else {
      g.rect = rect
      g.to = []
      g.anchor = nearestAnchor(rect, view, g.layer)
    }
  }

  function moveGrab(g: Grab, point: Point, free_: boolean): void {
    g.point = { x: point.x, y: point.y }
    if (g.kind === 'detach') { moveDetach(g, point, free_); return }
    if (g.kind === 'move') {
      let rect = carried(g, point)
      if (point.x !== g.at.x || point.y !== g.at.y) g.travelled = true
      if (g.tiled) {
        g.rect = rect
        g.to = []
        g.index = slotIndex(g)
        return
      }
      // A zone that is out comes back when it is carried over its window (with `Alt`, never).
      if (g.owner !== undefined) {
        const own = placed(g.owner)
        g.attach = !free_ && profile.edit === 'full' && !!own && own.shown && !detachAt(rect, own.rect, profile.snap).detached
        if (g.attach) { g.rect = rect; g.to = [g.owner]; g.anchor = null; return }
      }
      if (!g.travelled) {
        // A grab that has not travelled is not magnetised: a press is only a raise.
        rect = g.rect0
        g.to = []
        g.anchor = null
      } else if (!free_) {
        const skip = dependents(g.id)
        skip.add(g.id)
        for (const other of grabsBy.values()) skip.add(other.id)
        const targets = resolved.elements.filter((p) => p.shown && !skip.has(p.id) && p.rect.width > 0 && p.rect.height > 0).map((p) => ({ id: p.id, rect: p.rect }))
        const m = magnet(rect, targets, view, { layer: g.layer, snap: profile.snap, gap: profile.gap, margin: profile.margin })
        rect = m.rect
        g.to = m.to
        g.anchor = m.at
      } else {
        g.to = []
        g.anchor = nearestAnchor(rect, view, g.layer)
      }
      g.rect = rect
      return
    }
    const placedNow = placed(g.id)
    const e = placedNow?.element
    const s = e && e.kind === 'window' ? sizesOf(e.app, eff) : null
    g.rect = resizedRect(g.rect0, g.edge!, point.x - g.at.x, point.y - g.at.y, view, profile.margin, s)
  }

  /** Where a move would put the element (rectangle and anchor) if dropped now: the magnet's anchor, and the separation of windows when the page does not let them overlap. */
  function movePlace(g: Grab): { rect: Rect; at: SpaceAnchor } {
    let rect = g.rect
    let at = g.anchor ?? nearestAnchor(rect, view, g.layer)
    const e = placed(g.id)?.element
    if (page.overlap === false && e && e.kind === 'window') {
      const others = resolved.elements.filter((p) => p.id !== g.id && p.element.kind === 'window' && p.shown).map((p) => p.rect)
      rect = separate(rect, others, view, { gap: profile.gap, margin: profile.margin })
      at = nearestAnchor(rect, view, g.layer)
    }
    return { rect, at }
  }

  /** The anchor and the size a drop of `g` would write for its element: those of the page it would propose (the same calculation as `dropPage`). */
  function proposed(g: Grab): { anchor: SpaceAnchor | null; size: Box | null } {
    const none = { anchor: null, size: null }
    try {
      if (g.kind === 'detach' || g.tiled || g.attach) return none
      let next: SpacePage
      if (g.kind === 'move') {
        if (g.rect.x === g.rect0.x && g.rect.y === g.rect0.y) return none
        next = movedElement(page, g.id, movePlace(g).at, ownList())
      } else {
        const r = resizeResult(g.id, g.rect, g.layer)
        if (!r) return none
        next = r.page
      }
      if (next === page) return none
      const e = layoutOf(next, profile.id).find((x) => x.id === g.id)
      if (!e) return none
      return { anchor: { ...e.at }, size: sized(e) ? { width: e.width as number, height: e.height as number } : null }
    } catch { return none }
  }

  /** The page as it would be with `g` dropped; `null` when it changes nothing. */
  function dropPage(g: Grab): { page: SpacePage; reason: SpaceCommitReason; rect: Rect; zone?: SpaceZone } | null {
    const edit = ownList()
    const moved = g.rect.x !== g.rect0.x || g.rect.y !== g.rect0.y
    if (g.kind === 'detach') {
      if (!g.detached) return null
      const at = g.anchor ?? nearestAnchor(g.rect, view, g.layer)
      const zone: SpaceZone = { id: g.id, kind: 'zone', owner: g.owner!, zone: g.zone!, width: null, height: null, at }
      const next = withElement(page, zone, { ...edit, rules: eff })
      return next === page ? null : { page: next, reason: 'detach', rect: g.rect, zone }
    }
    if (g.kind === 'move') {
      if (g.attach && g.owner !== undefined) {
        const next = withoutElement(page, g.id, { ...edit, rects: rectsOfResolved(), view })
        return next === page ? null : { page: next, reason: 'attach', rect: g.rect }
      }
      if (g.tiled) {
        const next = g.index === undefined ? page : reordered(page, g.id, g.index, edit)
        return next === page ? null : { page: next, reason: 'reorder', rect: g.rect }
      }
      if (!moved) {
        const next = raised(page, g.id, edit)
        return next === page ? null : { page: next, reason: 'raise', rect: g.rect0 }
      }
      const { rect, at } = movePlace(g)
      const next = raised(movedElement(page, g.id, at, edit), g.id, edit)
      return next === page ? null : { page: next, reason: 'move', rect }
    }
    return resizeResult(g.id, g.rect, g.layer)
  }

  /** `resizedElement` then, when the anchor no longer gives the rectangle, `movedElement`: one page. */
  function resizeResult(id: string, rect: Rect, layer: SpaceLayer): { page: SpacePage; reason: SpaceCommitReason; rect: Rect } | null {
    const edit = ownList()
    let next = resizedElement(page, id, { width: rect.width, height: rect.height }, { ...edit, rules: eff })
    const check = resolve(next, view, profile, { sizes: measured, rules: eff, insets: insetsRaw })
    const now = check.elements.find((p) => p.id === id)
    if (!now || !sameRect(now.rect, rect)) next = movedElement(next, id, nearestAnchor(rect, view, layer), edit)
    return next === page ? null : { page: next, reason: 'resize', rect }
  }

  function endGrab(g: Grab): void {
    if (grabsBy.get(g.pointer) !== g) return
    grabsBy.delete(g.pointer)
    if (g.kind === 'detach' && !lingering.has(g.id)) unseed(g.id)
  }

  function makeGrab(g: Grab): SpaceGrab {
    const api: SpaceGrab = {
      id: g.id,
      kind: g.kind,
      move(point, o2) {
        if (destroyed || grabsBy.get(g.pointer) !== g || !isPoint(point)) return
        moveGrab(g, point, isRecord(o2) && o2.free === true)
        refresh()
        tellGrabs()
      },
      drop() {
        if (destroyed || grabsBy.get(g.pointer) !== g) return false
        const result = dropPage(g)
        // A zone dropped out stays in `resolved` where it was dropped until the host answers with `setPage`.
        if (result && g.kind === 'detach' && result.zone) lingering.set(g.id, result.zone)
        endGrab(g)
        // A reorder in a tiled layout keeps nothing: the window goes back to its slot until the host answers with the new order.
        if (result && !g.tiled) kept[g.id] = result.rect
        refresh()
        tellGrabs([endOf(g, result !== null, false)])
        if (!result) return false
        commit(result.page, result.reason, g.id)
        return true
      },
      cancel() {
        if (destroyed || grabsBy.get(g.pointer) !== g) return
        endGrab(g)
        refresh()
        tellGrabs([endOf(g, false)])
      },
    }
    return api
  }

  function cancelAll(pointer?: string): void {
    const ended: SpaceGrabEnd[] = []
    for (const g of [...grabsBy.values()]) if (pointer === undefined || g.pointer === pointer) { endGrab(g); ended.push(endOf(g, false)) }
    if (ended.length > 0) { refresh(); tellGrabs(ended) }
  }

  // ---- proposals

  function commit(next: SpacePage, reason: SpaceCommitReason, id: string | null): void {
    emit('commit', { page: clean(next), reason, id })
  }

  /** Is this change allowed by `profile.edit`? `need`: `move` for what a `move` profile may do, `full` for the rest. */
  function allowed(what: string, id: string, need: 'move' | 'full'): boolean {
    if (destroyed) { refuse(what, id, 'destroyed'); return false }
    if (profile.edit === 'none' || (profile.edit === 'move' && need === 'full')) { refuse(what, id, 'edit'); return false }
    return true
  }
  const known = (what: string, id: string): SpacePlaced | null => {
    const p = typeof id === 'string' ? placed(id) : undefined
    if (!p) { refuse(what, id, 'unknown'); return null }
    return p
  }
  const settleHidden = (what: string, p: SpacePlaced): boolean => {
    if (!p.shown) { refuse(what, p.id, 'hidden'); return false }
    return true
  }

  // The rules of the intentions, once: each answers why it would refuse (`null`: it would not). The intention emits the
  // refusal, `can` does not.
  const grabRefusal = (id: string, kind: 'move' | 'resize', pointer: string | undefined, edge: SpaceEdge | undefined | 'any'): SpaceRefusal | null => {
    if (destroyed) return 'destroyed'
    const p = typeof id === 'string' ? placed(id) : undefined
    if (!p) return 'unknown'
    if (!p.shown) return 'hidden'
    if (profile.edit === 'none') return 'edit'
    const e = p.element
    if (e.kind === 'window' && e.max === true) return 'max'
    if (heldByOther(id, pointer) || holdsBy.has(id)) return 'busy'
    if (kind === 'move') {
      if (!free() && (profile.windows !== 'tiled' || e.kind !== 'window')) return 'profile'
    } else {
      if (!free()) return 'profile'
      if (!sized(e) || (edge !== 'any' && !EDGES.includes(edge as SpaceEdge))) return 'invalid'
    }
    return null
  }
  const raiseRefusal = (id: string): SpaceRefusal | null => {
    if (destroyed) return 'destroyed'
    const p = typeof id === 'string' ? placed(id) : undefined
    if (!p) return 'unknown'
    if (profile.edit === 'none' && profile.windows !== 'stack') return 'edit'
    if (p.hidden === 'max' || p.hidden === 'owner') return 'hidden'
    if (!hasOwnLayout(page, profile.id) && profile.windows === 'tiled') return 'profile'
    if (heldByOther(id)) return 'busy'
    return null
  }
  const maxRefusal = (id: string, on?: boolean): SpaceRefusal | null => {
    if (destroyed) return 'destroyed'
    if (profile.edit === 'none') return 'edit'
    const p = typeof id === 'string' ? placed(id) : undefined
    if (!p) return 'unknown'
    if (p.element.kind !== 'window' || (on !== undefined && typeof on !== 'boolean')) return 'invalid'
    if (holdsBy.has(id)) return 'busy'
    return null
  }

  /** Puts an element at a rectangle as a drop does (no magnet): the page proposed, or `null`. */
  function placeAt(p: SpacePlaced, rect: Rect): { page: SpacePage; rect: Rect } | null {
    const edit = ownList()
    let at = nearestAnchor(rect, view, p.layer)
    if (page.overlap === false && p.element.kind === 'window') {
      const others = resolved.elements.filter((q) => q.id !== p.id && q.element.kind === 'window' && q.shown).map((q) => q.rect)
      rect = separate(rect, others, view, { gap: profile.gap, margin: profile.margin })
      at = nearestAnchor(rect, view, p.layer)
    }
    const next = raised(movedElement(page, p.id, at, edit), p.id, edit)
    return next === page ? null : { page: next, rect }
  }

  // The rules of `detach` and `grabZone`, once.
  /** Why the window `owner` cannot give a zone (`null`: it can): the profile, the window in the layout, shown when `shown`. */
  const ownerRefusal = (owner: unknown, shown: boolean): SpaceRefusal | null => {
    if (destroyed) return 'destroyed'
    if (profile.edit !== 'full') return 'edit'
    const list = layoutOf(page, profile.id)
    if (typeof owner !== 'string' || !list.some((e) => e.kind === 'window' && e.id === owner)) return 'unknown'
    if (shown && placed(owner)?.shown !== true) return 'hidden'
    if (holdsBy.has(owner)) return 'busy'
    return null
  }
  /** This zone of this window is already out of it in the layout, or about to be (proposed, not answered). */
  const zoneOut = (owner: string, zone: string): boolean =>
    layoutOf(page, profile.id).some((e) => e.kind === 'zone' && e.owner === owner && e.zone === zone)
    || [...lingering.values()].some((e) => e.owner === owner && e.zone === zone)
  /** No room for one more element: the layout, the zones proposed, and the `detach` grabs of the other pointers count. `pointer`: the one that replaces its own. */
  const isFull = (pointer: string | 0): boolean => {
    const list = layoutOf(page, profile.id)
    const max = finite(eff.maxElements) && eff.maxElements >= 0 ? Math.min(Math.floor(eff.maxElements), 256) : 64
    const ids = new Set(list.map((e) => e.id))
    for (const id of lingering.keys()) ids.add(id)
    if (pointer !== 0) for (const g of grabsBy.values()) if (g.kind === 'detach' && g.pointer !== pointer) ids.add(g.id)
    return ids.size >= max
  }
  /** The first `z-n` that no element of the page, no zone proposed and none of `reserved` has. */
  const freeZoneId = (reserved: readonly string[]): string => {
    const taken = new Set<string>(reserved)
    for (const l of [page.elements, ...(isRecord(page.layouts) ? Object.values(page.layouts) : [])]) for (const e of l) taken.add(e.id)
    for (const id of lingering.keys()) taken.add(id)
    let id = ''
    for (let n = 1; !id; n++) if (!taken.has(`z-${n}`)) id = `z-${n}`
    return id
  }

  // ---- the api

  const api: Space = {
    get page() { return page },
    setPage(raw) {
      if (destroyed) return
      const next = clean(raw)
      const hadKept = Object.keys(kept).length > 0 || lingering.size > 0
      kept = bag<Rect>()
      const previous = page
      const changed = !sameSpace(page, next)
      if (changed) page = next
      // The zones proposed and not answered are on the page now, or gone: their measure stays only for the first.
      if (lingering.size > 0) {
        const there = new Set<string>()
        for (const l of [page.elements, ...(isRecord(page.layouts) ? Object.values(page.layouts) : [])]) for (const e of l) there.add(e.id)
        for (const id of [...lingering.keys()]) { lingering.delete(id); if (there.has(id)) seeded.delete(id); else unseed(id) }
      }
      // A grab whose element is gone, or no longer shown, ends; the others go on. A `detach` grab follows its window.
      const ended: SpaceGrabEnd[] = []
      if (changed || hadKept) {
        const after = compute()
        for (const g of [...grabsBy.values()]) {
          const p = after.elements.find((q) => q.id === (g.kind === 'detach' ? g.owner : g.id))
          if (!p || !p.shown) { endGrab(g); ended.push(endOf(g, false)) }
        }
      }
      pruneHolds()
      refresh()
      if (ended.length > 0) tellGrabs(ended)
      if (changed) emit('page', { page, previous })
    },
    propose(next) {
      if (destroyed) return
      commit(next, 'api', null)
    },
    get profile() { return profile },
    setProfile(p) {
      if (destroyed) return
      const before = profile
      profile = profileOf(p, profile)
      eff = rulesNow()
      kept = bag<Rect>()
      const ended = [...grabsBy.values()].map((g) => endOf(g, false))
      lingering.clear()
      grabsBy.clear()
      pruneHolds()
      for (const id of [...seeded]) unseed(id)
      // What a window may give or take (`can`) follows the profile's `edit`: `layout` is told even when the rectangles are the same, so a renderer asks again.
      refresh(before.id !== profile.id || before.edit !== profile.edit)
      if (ended.length > 0) tellGrabs(ended)
    },
    get view() { return view },
    setView(v) {
      if (destroyed || !isBox(v)) return
      const next = { width: Math.max(0, v.width), height: Math.max(0, v.height) }
      if (next.width === view.width && next.height === view.height) return
      view = Object.freeze(next)
      refresh()
    },
    get insets() { return insetsRaw },
    setInsets(v) {
      if (destroyed || !isRecord(v)) return
      const next = sanitizeInsets(v)
      if (next.top === insetsRaw.top && next.right === insetsRaw.right && next.bottom === insetsRaw.bottom && next.left === insetsRaw.left) return
      insetsRaw = Object.freeze(next)
      refresh()
    },
    get active() { return active },
    setActive(on) {
      if (destroyed || typeof on !== 'boolean' || on === active) return
      active = on
      syncEmbeds()
      emit('budget', { budget })
    },
    get apps() { return apps },
    setApps(reg) {
      if (destroyed) return
      const next = reg && typeof reg === 'object' ? reg : null
      if (next === apps) return      // the same registry (or none again): nothing to do, no window is remounted
      plug(next)
    },
    measure(id, box) {
      if (destroyed || typeof id !== 'string') return
      const before = placed(id)
      const hadSize = id in measured   // the first measure of an element is not a change of size
      if (box === null) {
        if (!(id in measured)) return
        delete measured[id]
      } else {
        if (!isBox(box)) return
        const next = { width: Math.max(0, round(box.width)), height: Math.max(0, round(box.height)) }
        const old = measured[id]
        if (old && old.width === next.width && old.height === next.height) return
        measured[id] = next
      }
      // A zone taken out of its window has the size of its content, as soon as it is known: carried, or dropped and not answered.
      const size = measured[id]
      if (size) {
        for (const g of grabsBy.values()) if (g.kind === 'detach' && g.id === id && g.detached) { g.rect = { ...g.rect, ...size }; g.rect0 = { ...g.rect0, ...size } }
        if (lingering.has(id) && kept[id]) kept[id] = { ...kept[id]!, ...size }
      }
      // A zone out of its window whose size changes keeps its top left corner on screen (its handle is there), not the edge of its
      // anchor: the anchor is worked out again for the rectangle that has the new size at the same corner, and proposed (not a gesture
      // of the user: no `kept`, so an application that refuses it leaves the layout as it is). Windows and controls keep their anchor.
      if (size && hadSize && before && before.element.kind === 'zone' && before.shown && !before.hidden && free()
        && (before.rect.width !== size.width || before.rect.height !== size.height)
        && !lingering.has(id) && ![...grabsBy.values()].some((g) => g.id === id)) {
        const q = clampPosition({ x: before.rect.x, y: before.rect.y }, view, size, profile.margin)
        const rect = { x: round(q.x), y: round(q.y), width: size.width, height: size.height }
        const next = movedElement(page, id, nearestAnchor(rect, view, before.layer), ownList())
        if (next !== page) { commit(next, 'resize', id); return refresh() }
      }
      refresh()
    },

    get resolved() { return resolved },
    get budget() { return budget },
    rectOf(id) {
      const p = typeof id === 'string' ? placed(id) : undefined
      return p ? { ...p.rect } : null
    },
    mountOf(id) {
      if (typeof id !== 'string') return null
      if (budget.animated.includes(id)) return active ? 'animated' : 'frozen'
      if (budget.frozen.includes(id)) return 'frozen'
      if (budget.unmounted.includes(id)) return 'unmounted'
      return null
    },
    embedOf(id) { return (typeof id === 'string' && held.get(id)?.embed) || null },
    thumbnailOf(id) {
      const h = typeof id === 'string' ? held.get(id) : undefined
      if (!h) return null
      try { return h.embed.thumbnail() } catch { return null }
    },
    captureThumbnail(id) {
      const h = typeof id === 'string' ? held.get(id) : undefined
      if (!h) return Promise.resolve(null)
      // The event follows from the registry's `runs`, through `syncEmbeds`.
      try { return h.embed.capture() } catch { return Promise.resolve(null) }
    },
    hit(point, o2) {
      if (destroyed || !isPoint(point)) return null
      const bar = isRecord(o2) && finite(o2.bar) && o2.bar >= 0 ? o2.bar : DEFAULT_BAR
      const edge = isRecord(o2) && finite(o2.edge) && o2.edge >= 0 ? o2.edge : DEFAULT_EDGE
      const front = [...resolved.elements].filter((p) => p.shown).sort((a, b) => (a.layer === b.layer ? b.order - a.order : a.layer === 'view' ? -1 : 1))
      for (const p of front) {
        const r = p.rect
        if (!(point.x >= r.x && point.x < r.x + r.width && point.y >= r.y && point.y < r.y + r.height)) continue
        const e = p.element
        const resizable = profile.edit !== 'none' && free() && sized(e) && !(e.kind === 'window' && e.max === true)
        if (resizable) {
          const w = point.x - r.x < edge ? 'w' : r.x + r.width - point.x <= edge ? 'e' : ''
          const n = point.y - r.y < edge ? 'n' : r.y + r.height - point.y <= edge ? 's' : ''
          if (n || w) return { id: p.id, part: `${n}${w}` as SpaceEdge }
        }
        return { id: p.id, part: point.y - r.y < bar ? 'bar' : 'body' }
      }
      return null
    },

    grab(id, g) {
      const what = 'grab'
      if (destroyed) { refuse(what, id, 'destroyed'); return null }
      if (!isRecord(g) || !isPoint(g.at)) { refuse(what, id, 'invalid'); return null }
      const pointer = g.pointer === undefined ? 'mouse' : g.pointer
      const kind = g.kind === undefined ? 'move' : g.kind
      if (typeof pointer !== 'string' || pointer === '' || (kind !== 'move' && kind !== 'resize')) { refuse(what, id, 'invalid'); return null }
      const why = grabRefusal(id, kind, pointer, g.edge)
      if (why) { refuse(what, id, why); return null }
      const p = placed(id) as SpacePlaced
      const edge: SpaceEdge | null = kind === 'resize' ? g.edge as SpaceEdge : null
      const tiled = kind === 'move' && !free()
      // A new grab of this pointer replaces its previous one: that one's live rectangle must not be where this one starts.
      const prior = grabsBy.get(pointer)
      if (prior) { endGrab(prior); refresh() }
      const rect0 = { ...(placed(id) ?? p).rect }
      const grab: Grab = {
        pointer, id, kind, edge, layer: p.layer, at: { x: g.at.x, y: g.at.y }, point: { x: g.at.x, y: g.at.y }, rect0, rect: { ...rect0 },
        mode: kind === 'resize' ? profile.resize : 'live', to: [], anchor: null, tiled, detached: false, attach: false, api: undefined as never,
      }
      if (p.element.kind === 'zone') { grab.owner = p.element.owner; grab.zone = p.element.zone }
      if (tiled) grab.index = slotIndex(grab)
      grab.api = makeGrab(grab)
      grabsBy.set(pointer, grab)
      refresh()
      tellGrabs(prior ? [endOf(prior, false)] : [])
      return grab.api
    },
    grabZone(owner, zone, o2) {
      const what = 'detach'
      const name = typeof owner === 'string' ? owner : String(owner)
      if (destroyed) { refuse(what, name, 'destroyed'); return null }
      const layer = isRecord(o2) && o2.layer !== undefined ? o2.layer : 'page'
      const pointer = isRecord(o2) && o2.pointer !== undefined ? o2.pointer : 'mouse'
      if (!isRecord(o2) || typeof owner !== 'string' || !isZoneName(zone) || !isPoint(o2.at) || !isRect(o2.rect)
        || (layer !== 'page' && layer !== 'view') || typeof pointer !== 'string' || pointer === '') { refuse(what, name, 'invalid'); return null }
      const why = ownerRefusal(owner, true)
      if (why) { refuse(what, owner, why); return null }
      if (zoneOut(owner, zone)) { refuse(what, owner, 'invalid'); return null }
      for (const g of grabsBy.values()) if (g.kind === 'detach' && g.owner === owner && g.zone === zone && g.pointer !== pointer) { refuse(what, owner, 'busy'); return null }
      if (isFull(pointer)) { refuse(what, owner, 'full'); return null }
      // A new grab of this pointer replaces its previous one.
      const prior = grabsBy.get(pointer)
      if (prior) { endGrab(prior); refresh() }
      const rect0: Rect = { x: round(o2.rect.x), y: round(o2.rect.y), width: Math.max(1, round(o2.rect.width)), height: Math.max(1, round(o2.rect.height)) }
      const id = freeZoneId([...grabsBy.values()].filter((g) => g.kind === 'detach').map((g) => g.id))
      const grab: Grab = {
        pointer, id, kind: 'detach', edge: null, layer, at: { x: o2.at.x, y: o2.at.y }, point: { x: o2.at.x, y: o2.at.y }, rect0, rect: { ...rect0 }, mode: 'live', to: [], anchor: null,
        tiled: false, owner, zone, detached: false, attach: false, api: undefined as never,
      }
      grab.api = makeGrab(grab)
      grabsBy.set(pointer, grab)
      refresh()
      tellGrabs(prior ? [endOf(prior, false)] : [])
      return grab.api
    },
    grabs() { return grabStates() },
    hold(id, h, o2) {
      if (destroyed || typeof id !== 'string') return false
      if (h === null) {
        const was = holdsBy.get(id)
        if (!was) return false
        // `keep`: the last held rectangle stays (as a dropped one) until the next `setPage`; only in a layout that gives rectangles.
        const last = isRecord(o2) && o2.keep === true && free() ? placed(id)?.rect : undefined
        holdsBy.delete(id)
        if (last) kept[id] = { ...last }
        refresh()
        return true
      }
      if (!isRecord(h) || typeof h.by !== 'string' || h.by.length < 1 || h.by.length > 100) return false
      const at = parseAnchor(h.at)
      if (!at) return false
      const list = layoutOf(page, profile.id)
      const e = list.find((x) => x.id === id)
      if (!e) return false
      for (const g of grabsBy.values()) if (g.id === id) return false
      if (at.to === 'element') {
        const others = list.map((x) => { const o3 = holdsBy.get(x.id); return o3 && x.id !== id ? ({ ...x, at: o3.at } as SpaceElement) : x })
        if (!others.some((x) => x.id === at.id) || closesLoop(others, id, at.id)) return false
      }
      let size: Box | null = null
      if (h.size !== undefined) {
        if (!isBox(h.size) || !(h.size.width > 0) || !(h.size.height > 0)) return false
        if (sized(e)) {
          size = e.kind === 'window'
            ? clampWindowSize(h.size, sizesOf(e.app, eff))
            : { width: Math.min(Math.max(Math.round(h.size.width), 1), MAX_SPACE_SIZE), height: Math.min(Math.max(Math.round(h.size.height), 1), MAX_SPACE_SIZE) }
        }
      }
      holdsBy.set(id, { by: h.by, at, size })
      delete kept[id]
      refresh()
      return true
    },
    holds() { return holdStates() },
    cancel(pointer) {
      if (destroyed) return
      cancelAll(typeof pointer === 'string' ? pointer : undefined)
    },

    can(what, id) {
      try {
        if (what === 'move' || what === 'resize') return grabRefusal(id, what, undefined, 'any') === null
        if (what === 'detach') return ownerRefusal(id, true) === null && !isFull(0)
        if (what === 'raise') return raiseRefusal(id) === null && raised(page, id, ownList()) !== page
        if (what === 'max') {
          if (maxRefusal(id) !== null) return false
          return withMax(page, id, ((placed(id) as SpacePlaced).element as { max?: boolean }).max !== true, ownList()) !== page
        }
      } catch { /* wrong arguments */ }
      return false
    },
    raise(id) {
      const what = 'raise'
      const why = raiseRefusal(id)
      if (why) { refuse(what, id, why); return false }
      const next = raised(page, id, ownList())
      if (next === page) return false
      commit(next, 'raise', id)
      return true
    },
    max(id, on) {
      const what = 'max'
      const why = maxRefusal(id, on)
      if (why) { refuse(what, id, why); return false }
      const p = placed(id) as SpacePlaced
      const want = on === undefined ? (p.element as { max?: boolean }).max !== true : on
      const next = withMax(page, id, want, ownList())
      if (next === page) return false
      commit(next, 'max', id)
      return true
    },
    pin(id, to) {
      const what = 'pin'
      if (!allowed(what, id, 'move')) return false
      const p = known(what, id)
      if (!p) return false
      if (to !== 'page' && to !== 'view') { refuse(what, id, 'invalid'); return false }
      if (!settleHidden(what, p)) return false
      if (!free()) { refuse(what, id, 'profile'); return false }
      if (holdsBy.has(id)) { refuse(what, id, 'busy'); return false }
      const next = withPin(page, id, to, restoredRect(p), view, ownList())
      if (next === page) return false
      commit(next, 'pin', id)
      return true
    },
    moveTo(id, point) {
      const what = 'moveTo'
      if (!allowed(what, id, 'move')) return false
      const p = known(what, id)
      if (!p) return false
      if (!isPoint(point)) { refuse(what, id, 'invalid'); return false }
      if (!settleHidden(what, p)) return false
      if (p.element.kind === 'window' && p.element.max === true) { refuse(what, id, 'max'); return false }
      if (!free()) { refuse(what, id, 'profile'); return false }
      if (heldByOther(id) || holdsBy.has(id)) { refuse(what, id, 'busy'); return false }
      const q = clampPosition(point, view, p.rect, profile.margin)
      const result = placeAt(p, { x: round(q.x), y: round(q.y), width: p.rect.width, height: p.rect.height })
      if (!result) return false
      kept[id] = result.rect
      refresh()
      commit(result.page, 'move', id)
      return true
    },
    resizeTo(id, size) {
      const what = 'resizeTo'
      if (!allowed(what, id, 'move')) return false
      const p = known(what, id)
      if (!p) return false
      if (!isBox(size)) { refuse(what, id, 'invalid'); return false }
      if (!settleHidden(what, p)) return false
      if (p.element.kind === 'window' && p.element.max === true) { refuse(what, id, 'max'); return false }
      if (!free()) { refuse(what, id, 'profile'); return false }
      if (!sized(p.element)) { refuse(what, id, 'invalid'); return false }
      if (heldByOther(id) || holdsBy.has(id)) { refuse(what, id, 'busy'); return false }
      const e = p.element
      const rect = resizedRect(p.rect, 'se', size.width - p.rect.width, size.height - p.rect.height, view, profile.margin, e.kind === 'window' ? sizesOf(e.app, eff) : null)
      const result = resizeResult(id, rect, p.layer)
      if (!result) return false
      kept[id] = result.rect
      refresh()
      commit(result.page, 'resize', id)
      return true
    },
    open(app, o2) {
      const what = 'open'
      if (!allowed(what, String(app), 'full')) return null
      if (typeof app !== 'string' || app.length < 1 || app.length > 64) { refuse(what, String(app), 'invalid'); return null }
      if (apps && !apps.get(app)) { refuse(what, app, 'unknown'); return null }
      const o3 = isRecord(o2) ? o2 : {}
      const edit = ownList()
      const w = newWindow(page, app, { id: typeof o3.id === 'string' ? o3.id : undefined, size: isBox(o3.size) ? o3.size : undefined, options: isRecord(o3.options) ? o3.options : undefined, rules: eff, ...edit })
      if (!w) { refuse(what, app, 'full'); return null }
      let win = w
      if (isPoint(o3.at)) win = { ...w, at: nearestAnchor({ x: round(o3.at.x), y: round(o3.at.y), width: w.width, height: w.height }, view, 'page') }
      let next = withElement(page, win, { ...edit, rules: eff })
      if (next === page) { refuse(what, win.id, 'invalid'); return null }
      if (page.overlap === false) {
        const after = resolve(next, view, profile, { sizes: measured, rules: eff, rects: liveRects() })
        const mine = after.elements.find((p) => p.id === win.id)
        if (mine) {
          const others = after.elements.filter((p) => p.id !== win.id && p.element.kind === 'window' && p.shown).map((p) => p.rect)
          const rect = separate(mine.rect, others, view, { gap: profile.gap, margin: profile.margin })
          next = movedElement(next, win.id, nearestAnchor(rect, view, 'page'), edit)
        }
      }
      next = raised(next, win.id, edit)
      if (!layoutOf(sanitizeSpace(next, eff), profile.id).some((e) => e.id === win.id)) { refuse(what, win.id, 'invalid'); return null }
      // A state left under this id by a proposal that was never applied is not this window's.
      if (o3.state !== undefined) states.set(win.id, o3.state)
      else states.delete(win.id)
      commit(next, 'open', win.id)
      return win.id
    },
    close(id) {
      const what = 'close'
      if (!allowed(what, id, 'full')) return false
      const inPage = typeof id === 'string' && [page.elements, ...(isRecord(page.layouts) ? Object.values(page.layouts) : [])].some((l) => l.some((e) => e.id === id))
      if (!inPage) { refuse(what, id, 'unknown'); return false }
      if (heldByOther(id) || holdsBy.has(id)) { refuse(what, id, 'busy'); return false }
      const rects = rectsOfResolved()
      let next = withoutElement(page, id, { rects, view })
      if (next.layouts) for (const k of Object.keys(next.layouts)) next = withoutElement(next, id, { layout: k, rects, view })
      if (next === page) return false
      commit(next, 'close', id)
      return true
    },
    detach(owner, zone, rect) {
      const what = 'detach'
      const why = ownerRefusal(owner, false)
      if (why) { refuse(what, String(owner), why); return null }
      if (!isZoneName(zone) || !isRect(rect)) { refuse(what, String(owner), 'invalid'); return null }
      if (zoneOut(owner, zone)) { refuse(what, owner, 'invalid'); return null }
      if (isFull(0)) { refuse(what, owner, 'full'); return null }
      const id = freeZoneId([])
      const box = { x: round(rect.x), y: round(rect.y), width: Math.max(1, round(rect.width)), height: Math.max(1, round(rect.height)) }
      const next = withElement(page, { id, kind: 'zone', owner, zone, width: box.width, height: box.height, at: nearestAnchor(box, view, 'page') }, { ...ownList(), rules: eff })
      if (next === page) { refuse(what, owner, 'invalid'); return null }
      commit(next, 'detach', id)
      return id
    },
    attach(id) {
      const what = 'attach'
      if (!allowed(what, String(id), 'full')) return false
      const e = typeof id === 'string' ? layoutOf(page, profile.id).find((x) => x.id === id) : undefined
      if (!e) { refuse(what, String(id), 'unknown'); return false }
      if (e.kind !== 'zone') { refuse(what, id, 'invalid'); return false }
      if (holdsBy.has(id)) { refuse(what, id, 'busy'); return false }
      const next = withoutElement(page, id, { ...ownList(), rects: rectsOfResolved(), view })
      if (next === page) return false
      commit(next, 'attach', id)
      return true
    },
    ownLayout() {
      const what = 'ownLayout'
      if (!allowed(what, profile.id, 'full')) return false
      if (!hasOwnLayout(page, profile.id) && page.layouts && Object.keys(page.layouts).length >= MAX_SPACE_LAYOUTS) { refuse(what, profile.id, 'full'); return false }
      const rects = rectsOfResolved()
      const list: SpaceElement[] = resolved.elements.map((p) => {
        const e = p.element
        if (e.kind === 'window' && e.max === true) return e
        const size: Box = { width: p.rect.width, height: p.rect.height }
        const sizedE: SpaceElement = e.kind === 'window'
          ? { ...e, width: size.width, height: size.height }
          : e.width !== null && e.height !== null ? ({ ...e, width: size.width, height: size.height } as SpaceElement) : e
        const own = anchorRect(sizedE.at, size, view, (other) => rects[other])
        const same = own !== null && sameRect({ x: round(own.x), y: round(own.y), width: round(own.width), height: round(own.height) }, p.rect)
        return same ? sizedE : ({ ...sizedE, at: nearestAnchor(p.rect, view, p.layer) } as SpaceElement)
      })
      const next = withOwnLayout(page, profile.id, list, { rules: eff })
      if (next === page) return false
      commit(next, 'layout', null)
      return true
    },
    autoLayout() {
      const what = 'autoLayout'
      if (!allowed(what, profile.id, 'full')) return false
      const next = withAutoLayout(page, profile.id)
      if (next === page) return false
      commit(next, 'layout', null)
      return true
    },

    snapshot() {
      const out: Record<string, unknown> = {}
      const set = (id: string, v: unknown) => { Object.defineProperty(out, id, { value: v, enumerable: true, writable: true, configurable: true }) }
      for (const id of windowIdsOfPage()) {
        const h = held.get(id)
        let v: unknown
        if (h) { try { v = h.embed.snapshot() } catch { v = undefined } }
        if (v === undefined) v = states.get(id)
        if (v !== undefined) set(id, v)
      }
      return { v: 1, states: out }
    },
    on(type, fn) {
      const set = listeners[type] as Set<unknown> | undefined
      if (!set || typeof fn !== 'function' || (destroyed && type !== 'refused')) return () => undefined
      set.add(fn)
      return () => { set.delete(fn) }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      for (const off of appOffs) off()
      appOffs = []
      for (const id of [...held.keys()]) stopHeld(id, false)
      grabsBy.clear()
      holdsBy.clear()
      lingering.clear()
      seeded.clear()
      for (const [type, set] of Object.entries(listeners)) if (type !== 'refused') set.clear()
      apps = null
    },
  }

  refresh()
  if (opt.apps) plug(opt.apps)
  return api
}
