// The layout core: from a spec and the app's state to what a renderer shows (`view()`), the triggers items emit
// (`<item>:<gesture>`), the focus navigation, the zones floating panels keep out of, and a small serializable state.
// No DOM, no framework; the clock and the timer are injectable.
import { evalWhen, normalizeTrigger, resolveBindings } from '../bindings.ts'
import type { BindingsLayer } from '../bindings.ts'
import { createCommands } from '../commands.ts'
import type { CommandHandler, CommandSource, Commands, ContinuousCommand, TriggerInput } from '../commands.ts'
import type { Box, Rect } from '../panels/geometry.ts'
import type { Mods } from '../types.ts'
import { entriesUnder } from './entries.ts'
import { formatKey, targetOfEvent } from './menu.ts'
import type { MenuTarget } from './menu.ts'
import { LAYOUT_BINDINGS, layoutCommands } from './navigation.ts'
import { ACCEPT_KINDS,
  DEFAULT_DETENT_MAX, DEFAULT_INSETS, DEFAULT_KEEP_OUT, DEFAULT_SIDE, FIT_KINDS, idsOf, isPlural, MAX_ZONE_MARKS, parseLayout, PLACE_KINDS, placedIds, SEPARATOR, SPACER, WINDOW_KINDS, zoneItemsOf, zoneKindOf,
} from './spec.ts'
import type { MenuSpec, Condition, Detent, ItemRef, ItemSpec, ItemTint, ItemType, LayoutLabel, LayoutMark, LayoutSpec, LayoutText, Side, ZoneKind, ZonePlace } from './spec.ts'

// ---------------------------------------------------------------------------------------------------------------------
// Public types

/**
 * Pointer gestures of an item (`drag` is continuous and only for items with `drag: true`), then the ones of a floating
 * window (panel items only).
 */
export type LayoutGesture = 'tap' | 'hold' | 'doubleTap' | 'drag' | 'open' | 'close' | 'collapse' | 'pin' | 'opacity' | 'move'
export const POINTER_GESTURES: readonly LayoutGesture[] = ['tap', 'hold', 'doubleTap']
/** Phases of the continuous gestures (`drag`). */
export type LayoutPhase = 'start' | 'move' | 'end'
export const WINDOW_GESTURES: readonly LayoutGesture[] = ['open', 'close', 'collapse', 'pin', 'opacity', 'move']

/** What a renderer needs of one item. Everything is plain data. */
export interface ItemView {
  id: string
  type: ItemType
  icon: string                   // `activeIcon` while active, when the spec has one
  label: string                  // `activeLabel` while active, when the spec has one
  short: string | null           // the item's `short` name, for places with little room; null: none
  ariaLabel: string | null       // the spoken name when it differs from `label` (`activeAriaLabel` while active or armed); null: say `label`
  title: string | null           // `activeTitle` while active or armed, when the spec has one
  key: string | null             // canonical shortcut (`Mod+D`): the item's `key`; in a menu, else the first key bound to its command
  keyLabel: string | null        // `key` written for the platform (`⌘D` on macOS, `Ctrl+D` elsewhere), for display
  enabled: boolean               // false: draw it greyed; it emits nothing
  active: boolean
  modified: boolean              // the "setting changed" dot
  armed: boolean                 // a confirm action waiting for its second tap
  focused: boolean               // the navigation's focus
  badge: string | number | null
  badgeColor: string | null      // colour name of the badge (like `color`); null: the renderer's own
  drag: boolean                  // the item is a handle: a press that moves emits the `drag` stream (see `emit`)
  expands: boolean               // says "expanded" (aria-expanded) instead of "pressed": it opens a strip or a band
  strip: string | null           // tools: the strip zone they own
  panel: string | null           // panel items: the panel id
  value: string | null           // value items: the commands value (the renderer may draw a slider)
  color: string | null
  swatch: string | null          // a CSS colour for a dot (the item's `swatch`: a literal, or read from the state); null: none, or the state value is no colour
  input: 'color' | 'swatches' | null   // the item asks for a colour (draw a picker) or a choice among `swatches`: `menu.activate(id, { value })` with it
  swatches: { value: string; label: string | null }[] | null   // input `swatches`: the colours to draw as a row (`swatch` is the current one, to ring); null otherwise
  tint: ItemTint                 // `always`: `color` tints the item at rest too, not only while active
  compact: boolean
}
/**
 * An entry of a zone or of a menu. In a zone, `at` is its index in the zone's own list of refs (the one the indexes of
 * `moveItem` and `moveMark` count in, which also holds what is not shown now), and `placed` says that a separator or a
 * spacer is not one the spec's list has there: the person put it. A menu's entries have neither, and no spacer.
 * A separator is the line inside a block of items; a spacer is the break that sets what follows apart from what precedes.
 */
export type EntryView =
  | { type: 'item'; item: ItemView; at?: number }
  | { type: 'separator'; at?: number; placed?: true }
  | { type: 'spacer'; at?: number; placed?: true }
  | { type: 'group'; items: ItemView[]; at?: number }
/** An entry of a context menu: an ordinary entry, or a submenu (`entries` only while it is `open`). */
export type MenuEntry =
  | Exclude<EntryView, { type: 'spacer' }>
  | { type: 'header'; id: string; label: string }
  | { type: 'note'; id: string; label: string; icon: string | null }   // an info line: never focused, never trimmed away
  | { type: 'submenu'; item: ItemView; mode: 'side' | 'inline'; open: boolean; entries: MenuEntry[] | null }   // `inline`: the entries unfold under the row
/** An open context menu, as a renderer draws it (`layout.menu.view()`). Plain data. */
export interface MenuView {
  swatch: string | null          // a colour dot before the title (the menu's `swatch`); null: none
  title: string | null           // the resolved `label` of the menu of that target (null: none, or none in this language, or an item's menu)
  icon: string | null            // the menu's `icon`; for an item's menu, the item's `icon`; null: none
  item: string | null            // the `menu` item it was opened from; null for the menu of a target
  zone: string | null            // the zone it was opened from; null: none was said
  anchor: Rect | null            // the rectangle of the element that opened it (client px); null: none was given
  target: MenuTarget | null      // what the menu is about (null: nothing under the pointer: the `"*"` menu)
  at: { x: number; y: number }   // where it was asked (client px)
  source?: string                // what opened it (`mouse`, `touch`, `key`...)
  entries: MenuEntry[]           // hidden items are gone, separators never lead, trail or double up, disabled ones stay with `enabled: false`
  path: string[]                 // the ids of the open submenus, outermost first
  focus: string | null           // the id of the focused entry in the innermost open level (keyboard); null: none
  focusSwatch: number | null     // the focused entry is a `swatches` row: the index of the focused colour (ArrowLeft/Right move it); null otherwise
}
/** An entry a provider lists (the items of a `provider` submenu): the same fields as an item, minimal. */
export interface MenuProviderEntry {
  id: string
  label: LayoutText
  icon?: string
  command?: string               // default: the id
  args?: Record<string, unknown>
  enabled?: boolean              // default true
  active?: boolean               // a checked entry
  key?: string                   // canonical shortcut to show
  kind?: 'item' | 'header' | 'note' | 'separator'   // default 'item'; a header only needs `id` and `label`, a note too (and may have an `icon`), a separator nothing
  color?: string                 // colour name (like an item's `color`)
  swatch?: string                // a CSS colour for a dot (a literal, or a state key)
  keepOpen?: boolean             // the menu stays open after the command
  confirm?: boolean              // a second activation is needed
}
/** Lists the entries of a `provider` submenu for the target (sync). */
export type MenuProvider = (target: MenuTarget | null) => MenuProviderEntry[]
export interface MenuOpenInput {
  /** Where it was asked (client px). Required for the menu of a target; with `item` it defaults to `{ x: 0, y: 0 }`. */
  at?: { x: number; y: number }
  /** A `menu` item of the spec, placed or not (not an `inline` one): its entries are the menu. */
  item?: string
  /** With `item`: the zone it was opened from. */
  zone?: string
  /** With `item`: the rectangle of the element that opened it (client px), for a renderer to place the menu against. */
  anchor?: Rect
  /** What the menu is about. Absent: `LayoutCoreOptions.target`, then the nearest `[data-gos-target]` of `native.target`; none: the `"*"` menu. */
  target?: MenuTarget | null
  source?: string
  native?: unknown
}
export interface LayoutMenu {
  /**
   * Opens the menu of the target's type (else `"*"`) at a point, or with `item` the entries of that `menu` item (its own
   * `show` and `when` must hold). False when there is none or nothing in it is visible. A menu already open is replaced.
   */
  open(input: MenuOpenInput): boolean
  /** Closes it (and drops the pending confirmations). False when none was open. */
  close(): boolean
  view(): MenuView | null
  /** Called after any change of `view()`, never twice for the same view; the argument is null when it closed. Returns unsubscribe. */
  subscribe(fn: (view: MenuView | null) => void): () => void
  /**
   * Uses an entry of the open levels: runs its command with `{ ...args, target, at, source: 'menu' }` then closes (unless `keepOpen`: it then
   * stays, and the target is read again); opens a submenu; arms a `confirm` one. An `input: 'color'` entry needs `input.value` (`#rrggbb`),
   * which goes to the command as `value`: without a valid one it is false. Same for `input: 'swatches'`, where `value` must be one of the row's colours
   * (case-insensitive). False too when the entry is not there or disabled.
   */
  activate(id: string, input?: { value?: unknown }): boolean
  /** Opens a submenu (and closes the ones that are not on its way). An `open: 'inline'` one (accordion) is toggled in place instead. */
  openSubmenu(id: string): boolean
  /**
   * The keyboard: ArrowUp/Down (skip disabled, wrap), Home/End, ArrowRight, ArrowLeft, Enter/Space, Escape. On a `swatches` row
   * ArrowLeft/Right pick the colour. In the menu of an item of a `menubar`, ArrowRight (not on a closed side submenu) and
   * ArrowLeft (with no side submenu open) open the next or previous menu of the bar. True when it was used.
   */
  key(key: string): boolean
}

export interface ZoneView {
  id: string
  kind: ZoneKind                 // after `narrow`
  side: Side | null
  label: string | null
  visible: boolean               // hidden zones are listed too, so a renderer can animate them away
  collapsible: boolean
  collapsed: boolean
  keepOut: boolean
  place: ZonePlace | null        // the zone may leave its window (`place` of the spec, for a dock, rail, strip or launcher after `narrow`); null: it may not
  out: boolean                   // ... and it is out now (`setZoneOut`)
  modified: boolean              // any shown item of the zone is modified, or the zone's own `modified` condition holds
  badge: number | null           // the shown items' badges summed (a text badge counts 1); null when none
  detents: Detent[]              // sheets: the stops (shares of the host's height, `'header'`, `'content'`); [] = one free height
  detentMax: number              // sheets: the most a `'content'` stop may take (share of the host's height)
  detent: number                 // sheets: the index of the stop the sheet is at
  owner: string | null           // strip zones: the active tool that shows it
  focused: boolean               // the navigation is in this zone
  toggleFocused: boolean         // ... and on its collapse toggle (a collapsed zone counts as its toggle)
  accepts: boolean               // the user may put items into this zone here (`accepts` in the spec, on a kind that takes it)
  entries: EntryView[]
}
/** Something over the view that is not a layout zone (an app's own sheet, a band): see `setObstacle`. */
export interface ObstacleOptions {
  /**
   * The host edge it covers. **Give it whenever the element is not flush against a host edge** (a band floating above a
   * bottom bar, a card inset from the side, a wrapper whose box is taller than what it draws): the default only sees the
   * box, and "the nearer edge" is the half of the host its centre is in, so a box that reaches far above what it shows
   * is taken for a top one and a rail then keeps almost no room. `layout.trackObstacle('band', el, { edge: 'bottom' })`.
   * Default: the edge it sits against: a rectangle that spans the host's width (and not its
   * height) covers the top or the bottom (the nearer), one that spans its height the left or the right, any other
   * the pair its longer side says (a wider-than-tall one: top or bottom).
   */
  edge?: Side
  /** Keep it out of `insets()` / `subscribeInsets` (it still counts in `room()` and `hideBelow`). Default true. */
  insets?: boolean
}
/**
 * What the renderer measured of a zone with `fit`, along its axis (px). Every field is optional and keeps its last value.
 * `padding` is everything the zone needs along the axis besides its entries: its own padding and border, and its
 * margins to the host's edges (the room is counted from the host's edges, not from the zone's box).
 */
export interface FitMetrics {
  gap?: number                   // between two entries
  groupGap?: number              // between two items of a group
  groupPadding?: number          // a group's own padding and border along the axis, on top of its items
  separator?: number             // a separator entry's own length (the gaps around it come on top)
  spacer?: number                // a spacer's own length, for a renderer that draws a fixed break (no gap around it); one that only stretches leaves 0
  padding?: number
}

/** How far each edge of the host is covered by the zones that count (`insets`), in px. */
export interface Insets { top: number; right: number; bottom: number; left: number }
export const NO_INSETS: Readonly<Insets> = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 })

export interface LayoutView {
  mode: string | null
  narrow: boolean
  lang: string | null
  navigating: boolean
  focus: { zone: string; item: string } | null   // item is `ZONE_TOGGLE` on a zone's collapse toggle
  zones: ZoneView[]              // spec order
}

/** The `focus.item` of a collapsed zone: its toggle. Not a valid item id. */
export const ZONE_TOGGLE = '@toggle'

export interface EmitInput {
  source?: CommandSource         // default 'layout'
  at?: { x: number; y: number }
  mods?: Partial<Mods>
  zone?: string                  // the zone the item was used in (default: the first visible zone that holds it)
  anchor?: Rect                  // the rectangle of the item's element (client px): where a `menu` item's menu is placed
  native?: unknown
  actor?: string
  /** `drag` only: the phase (required), the travel since the start, a stream id (two pointers: one each) and `end`'s flag. */
  phase?: LayoutPhase
  dx?: number
  dy?: number
  id?: string | number           // default '': one stream per item
  cancelled?: boolean
}
export interface LayoutEvent {
  item: string
  gesture: LayoutGesture
  trigger: string                // `<item>:<gesture>`, never the zone
  zone: string
  mode: string | null
  source: CommandSource
  at?: { x: number; y: number }
  mods: Mods
  native?: unknown
  actor?: string
  /** `drag` only: `phase` always, `dx` / `dy` (travel since the start, 0 at it), `cancelled` on `end`, the stream `id`. */
  phase?: LayoutPhase
  dx?: number
  dy?: number
  cancelled?: boolean
  id?: string | number
}
export type LayoutHandler = (e: LayoutEvent) => boolean | void   // false = not taken
export interface LayoutHandlerOptions {
  priority?: number              // higher first; default 0
  when?: Condition | ((e: LayoutEvent) => boolean)
  id?: string
}

/** The part of `createPanels()`'s result the layout uses (the real object fits). */
export interface LayoutPanels {
  get(id: string): {
    readonly state: { readonly visible: boolean }
    toggle(): void
    show(): void
    hide(): void
    bringToFront?(): void
  } | undefined
  relayout(): void
  on?(type: 'change', fn: (payload: { ids: string[] }) => void): () => void
}

export interface LayoutSnapshot {
  v: 1
  mode: string | null
  collapsed: Record<string, boolean>
  tools: Record<string, string>
  /** Chosen stop of the sheets (index of `detents`), by zone. Absent in older snapshots. */
  detents?: Record<string, number>
  /** The user's moves: `<mode or *>[@narrow]` -> zone -> items. */
  overrides: Record<string, Record<string, ItemRef[]>>
}

export interface LayoutCoreOptions {
  /** The app's state, for `show`, `when`, `active`, `modified`, `badge`. Read at each use. */
  state?: () => Record<string, unknown>
  /** Where a context menu was asked: the thing under the point. Absent or null: the nearest `[data-gos-target]` of the native event, else none. */
  target?: (at: { x: number; y: number }, native?: Event) => MenuTarget | null | undefined
  /** The lists of the `provider` submenus, by name (sync). */
  providers?: Record<string, MenuProvider>
  /** The app's commands instance. Default: the core makes its own (`layout.commands`). */
  commands?: Commands
  /** Registered with `commands.command(name, fn)`: the same as `os.command(name, fn)`. */
  actions?: Record<string, CommandHandler | ContinuousCommand>
  /** Bindings layered over the defaults, for the core's own commands. With your own `commands`, merge it yourself. */
  bindings?: BindingsLayer
  panels?: LayoutPanels
  mode?: string | null
  lang?: string | null
  narrow?: boolean
  now?: () => number
  /** How long a confirm action stays armed (ms). Default 3000. */
  confirmMs?: number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

export interface LayoutCore {
  readonly spec: LayoutSpec
  /** The commands instance: the app's, or the one the core made. */
  readonly commands: Commands
  readonly mode: string | null
  readonly narrow: boolean
  readonly lang: string | null
  readonly navigating: boolean

  /** The one render model. The same object is returned until something visible changes. */
  view(): LayoutView
  /** Called after any change of the view, never twice for the same view. Returns unsubscribe. */
  subscribe(fn: (view: LayoutView) => void): () => void
  /**
   * The view of any item of the spec against the current state, placed in a zone or not (`key` falls back to the first key
   * bound to its command). Null for an unknown id, a header, a note, or an item whose `show` does not hold.
   */
  item(id: string): ItemView | null
  /** The app's state changed: read it again. */
  refresh(): void
  setMode(mode: string | null): void
  setNarrow(narrow: boolean): void
  setLang(lang: string | null): void
  setCollapsed(zone: string, collapsed: boolean): void
  toggleCollapsed(zone: string): void
  /** Sets (or with null clears) the active tool of a zone, the one a tap on a tool toggles. */
  setTool(zone: string, item: string | null): void
  /** Moves a sheet to one of its stops (an index of its `detents`). Ignored for another zone or an index out of range. */
  setDetent(zone: string, index: number): void
  /**
   * The size of the host (what `hideBelow` and `insets` are measured against). `createLayout` measures it for you (or
   * takes its `hostSize` option). An item with `hideBelow` is left out while the room its zone has along its axis is
   * shorter than that: the host's length minus what the other zones cover of that axis where they overlap this zone.
   */
  setHostSize(width: number, height: number): void
  /**
   * What `hideBelow` and `fit` compare with: the room `zone` has along its axis, in px (see `setHostSize`); null when it
   * is unknown (no host size yet, a zone with no axis, an unknown zone). Obstacles count like zones.
   */
  room(zone: string): number | null
  /**
   * Something over the view that is not a zone (the app's own sheet, a band at the bottom): `rect` is in host
   * coordinates, like `setZoneRect`; `null` removes it. It covers the edge it sits against (see `ObstacleOptions`)
   * exactly as a zone's cover does: it takes room from the zones that overlap it across their axis (`hideBelow`, `fit`,
   * `room()`) and counts in `insets()`, unless `insets: false`. Nothing is told when nothing changed; non-finite
   * values are ignored. A rect with no size covers nothing.
   */
  setObstacle(id: string, rect: Rect | null, options?: ObstacleOptions): void
  /**
   * The renderer's measure of the items of a zone with `fit: "end"`: the length of each item along the zone's axis in
   * px (`{ [itemId]: px }`; the ones not listed keep their last value, so an item that was left out stays known) and
   * the zone's `metrics`. `null` forgets them all (the zone then shows everything). Without a measure of any item
   * nothing is left out; an item never measured counts as the average of the others.
   */
  setItemExtents(zone: string, extents: Record<string, number> | null, metrics?: FitMetrics): void

  /** Context menus declared in the spec's `menus`. */
  readonly menu: LayoutMenu

  /** Handles `<item>:<gesture>`; patterns `wire:tap`, `*:tap`, `wire:*`, `*`. One taker; returning false passes. */
  on(pattern: string, handler: LayoutHandler, opts?: LayoutHandlerOptions): () => void
  /** An item was used. Returns true when something took it. See docs/layout.md (Triggers and the order of emit) for the order. */
  emit(item: string, gesture: LayoutGesture, input?: EmitInput): boolean

  /**
   * `{ <item>: ['key:<key>'] }` for the items that are shown and enabled now, and for the options of the menus of the `menu`
   * items shown in a zone. Read it at each dispatch.
   */
  bindings(): BindingsLayer
  /** `layout.navigating`, `layout.mode`, `layout.narrow`: merge into the `state` of your own commands. */
  layoutState(): Record<string, unknown>

  /** Links floating panels: panel items light up when visible and toggle them. Returns detach. */
  attachPanels(panels: LayoutPanels): () => void
  /**
   * The zone left its window (true) or is back in it (false): only a zone with a `place` key. An out zone no longer counts in
   * `insets()` or `keepOut()`, its `setZoneRect` / `setZoneCover` are ignored, `room(zone)` is null and `fit` leaves none of
   * its items out. Nothing is told when the value is the same or the zone has no `place`. Not part of `snapshot()`.
   */
  setZoneOut(zone: string, out: boolean): void
  /** The renderer's measure of a zone, relative to the host (null: none). */
  setZoneRect(zone: string, rect: Rect | null): void
  /** Rects of the visible zones that keep panels away, for `createPanels({ keepOut })`. */
  keepOut(host: Box): Rect[]
  /**
   * What the zone covers of the host *now*, when that differs from its `setZoneRect` box (a block that opens or is
   * dragged: its size and place move while the zone's own box does not). `null` forgets it. A rect with no size
   * covers nothing.
   */
  setZoneCover(zone: string, rect: Rect | null): void
  /**
   * How far each edge of the host is covered by the visible zones that count (`insets` of the zone: docks, rails,
   * strips and sheets by default): the distance from the edge to the far side of the zone's box, so a bottom dock and
   * the sheet over it are the sheet's top. Keep a 3D model centred in `host - insets`. Zero until the host is measured.
   */
  insets(): Insets
  /** Called after any change of `insets()`, never twice for the same values (rounded to 0.1 px). Returns unsubscribe. */
  subscribeInsets(fn: (insets: Insets) => void): () => void

  focusStart(zone?: string): boolean
  next(): boolean
  prev(): boolean
  nextZone(): boolean
  prevZone(): boolean
  activate(input?: EmitInput): boolean
  exit(): boolean

  snapshot(): LayoutSnapshot
  restore(snapshot: unknown): void
  /** Moves an item to a zone, at `index` among that zone's entries (separators and groups count, the item itself does not). */
  moveItem(item: string, zone: string, index: number): boolean
  /** Gives back the placement of the spec: of one zone (and the items that moved in or out of it), or of all. */
  resetItems(zone?: string): boolean
  /**
   * Places an item that is in no button zone here (no window zone either, for a window) into `zone`, at `index` among its
   * entries (at the end without one). False, and nothing changes, when it cannot be: see docs/layout.md.
   */
  addItem(item: string, zone: string, index?: number): boolean
  /** Takes an item out of `zone`, or without one out of the button zone that holds it, in this mode and width. */
  removeItem(item: string, zone?: string): boolean
  /** The button zone that holds the item in this mode and width (a hidden zone too); null when none does. */
  zoneOf(item: string): string | null
  /** May the user drop this item into this zone? (the zone has `accepts` for its type and can draw it) */
  canPlace(item: string, zone: string): boolean
  /**
   * Puts a separator or a spacer into a zone that accepts items, at `index` in its list (at the end without one). False,
   * and nothing changes, when it would stand next to one of its kind, or the zone already holds `MAX_ZONE_MARKS` marks.
   */
  addMark(mark: LayoutMark, zone: string, index?: number): boolean
  /**
   * Moves the separator or spacer at `at` of `zone` (the entry's `at`) to `index` of `toZone`, which may be the same: the
   * index counts with the mark taken out, as `moveItem`. Both zones must accept items.
   */
  moveMark(zone: string, at: number, toZone: string, index: number): boolean
  /** Takes out the separator or spacer at `at` of a zone that accepts items, the spec's own included. */
  removeMark(zone: string, at: number): boolean
  /** May the user drop this mark into this zone? (it accepts items, and has room for one more mark) */
  canPlaceMark(mark: LayoutMark, zone: string): boolean
  /** The user's own moves: what `snapshot().overrides` holds, as a copy. */
  items(): LayoutSnapshot['overrides']
  /** Replaces the user's moves, cleaned as `restore` cleans them; nothing else of the snapshot is touched. */
  setItems(overrides: unknown): void
  /** `overrides` as `setItems` would keep them; applies nothing. */
  cleanItems(overrides: unknown): LayoutSnapshot['overrides']
  /** Called after the user's moves changed, even when nothing on screen did. Returns unsubscribe. */
  subscribeItems(fn: () => void): () => void
  /** A label of the layout in its language, `{key}` filled from the state. */
  label(label: LayoutLabel): string
  destroy(): void
}

/** `keepOut` for `createPanels` that works whatever is created first: `keepOut: layoutKeepOut(() => layout)`. */
export const layoutKeepOut = (get: () => Pick<LayoutCore, 'keepOut'> | null | undefined | void) =>
  (host: Box): Rect[] => get()?.keepOut(host) ?? []

// ---------------------------------------------------------------------------------------------------------------------
// Internals

const NO_MODS: Mods = { shift: false, ctrl: false, alt: false, meta: false }
const DEFAULT_CONFIRM_MS = 3000
const FALLBACK_PRIORITY = -1000
const NARROW_SUFFIX = '@narrow'
/** An item left out by `fit` comes back only when it fits with this much to spare (px): no flicker at the limit. */
export const FIT_SPARE = 6
const NO_FIT_METRICS: Required<FitMetrics> = { gap: 0, groupGap: 0, groupPadding: 0, separator: 0, spacer: 0, padding: 0 }
const SIDE_LIST: readonly Side[] = ['top', 'bottom', 'left', 'right']
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const sameRect = (a: Rect | undefined, b: Rect | undefined) =>
  !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

const safe = <T>(fn: () => T, fallback: T): T => {
  try { return fn() } catch (err) { console.error(err); return fallback }
}

interface HandlerReg { parts: [string, string]; spec: number; handler: LayoutHandler; opts: LayoutHandlerOptions; seq: number }

function parsePattern(pattern: string): [string, string] | null {
  if (pattern === '*') return ['*', '*']
  const i = pattern.indexOf(':')
  if (i <= 0 || i === pattern.length - 1) return null
  return [pattern.slice(0, i), pattern.slice(i + 1)]
}

/** A CSS colour as a dot may show it: hex, a colour function or a plain name (nothing that could carry more than a colour). */
const isCssColor = (v: string): boolean =>
  /^#[0-9a-f]{3,8}$/i.test(v) || /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\([\w\s.,%/+-]*\)$/i.test(v) || /^[a-z]{3,30}$/i.test(v)

/**
 * Separators never lead, trail or double up. A spacer may lead or trail (the break stands at that end), two in a
 * row are one, and a separator beside one stays. Spacers around nothing show nothing.
 */
function trimSeparators<T extends { type: string }>(list: T[]): T[] {
  let cur = list
  for (;;) {
    const out: T[] = []
    for (const e of cur) {
      if (e.type === 'separator' && (out.length === 0 || out[out.length - 1].type === 'separator')) continue
      if (e.type === 'spacer' && out.length > 0 && out[out.length - 1].type === 'spacer') continue
      out.push(e)
    }
    while (out.length > 0 && out[out.length - 1].type === 'separator') out.pop()
    // a header with nothing under it (a separator, another header, the end) goes, and the separators around may then be too many
    const next = out.filter((e, i) => !(e.type === 'header' && (i === out.length - 1 || out[i + 1].type === 'separator' || out[i + 1].type === 'header')))
    if (next.length === out.length) return out.every((e) => e.type === 'spacer' || e.type === 'separator') ? [] : out
    cur = next
  }
}

const rectOf = (v: unknown): Rect | null =>
  isRecord(v) && finite(v.x) && finite(v.y) && finite(v.width) && finite(v.height) ? { x: v.x, y: v.y, width: v.width, height: v.height } : null

/** The command a menu entry runs and its arguments: `command`, else a toggle's choice or setting, else the id. */
const entryAct = (id: string, def: ItemSpec): { command: string; args: Record<string, unknown> } => ({
  command: def.command ?? (def.type === 'toggle' ? def.choice ?? def.setting : undefined) ?? id,
  args: { ...(def.command === undefined && def.type === 'toggle' && def.choice !== undefined ? { to: def.option } : {}), ...(def.args ?? {}) },
})

const isMarkRef = (ref: ItemRef): boolean => ref === SEPARATOR || ref === SPACER
const markRef = (mark: LayoutMark): string => (mark === 'spacer' ? SPACER : SEPARATOR)
const marksIn = (refs: readonly ItemRef[]): number => refs.filter(isMarkRef).length

/**
 * The marks of `refs` that are not the spec's (`base`), by index. Marks have no identity, so one is the spec's when the
 * spec has one of its kind between the same two items, or else beside one of them; each of the spec's counts once.
 */
function placedMarks(refs: readonly ItemRef[], base: readonly ItemRef[]): Set<number> {
  const marks = (list: readonly ItemRef[]) => {
    const out: { at: number; ref: ItemRef; before: string | null; after: string | null }[] = []
    let before: string | null = null
    let open = 0   // the first mark still waiting for the item after it
    list.forEach((ref, at) => {
      if (isMarkRef(ref)) { out.push({ at, ref, before, after: null }); return }
      const ids = idsOf([ref])
      for (; open < out.length; open++) out[open].after = ids[0] ?? null
      before = ids[ids.length - 1] ?? before
    })
    return out
  }
  let left = marks(refs)
  const spare = marks(base)
  type Mark = (typeof spare)[number]
  const passes: ((a: Mark, b: Mark) => boolean)[] = [
    (a, b) => a.before === b.before && a.after === b.after,
    (a, b) => (a.before !== null && a.before === b.before) || (a.after !== null && a.after === b.after),
  ]
  for (const same of passes) {
    left = left.filter((a) => {
      const i = spare.findIndex((b) => a.ref === b.ref && same(a, b))
      if (i >= 0) spare.splice(i, 1)
      return i < 0
    })
  }
  return new Set(left.map((m) => m.at))
}

const entryItems = (e: EntryView): ItemView[] => (e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : [])

/** Removes an item id from a list of refs (and from its group; an emptied group goes). */
function without(refs: readonly ItemRef[], ids: ReadonlySet<string>): ItemRef[] {
  const out: ItemRef[] = []
  for (const r of refs) {
    if (Array.isArray(r)) { const g = r.filter((id) => !ids.has(id)); if (g.length > 0) out.push(g) }
    else if (isMarkRef(r) || !ids.has(r)) out.push(r)
  }
  return out
}

const cloneRefs = (refs: readonly ItemRef[]): ItemRef[] => refs.map((r) => (Array.isArray(r) ? [...r] : r))
const sameRefs = (a: readonly ItemRef[], b: readonly ItemRef[]) => JSON.stringify(a) === JSON.stringify(b)

export function createLayoutCore(specOrJson: unknown, opts: LayoutCoreOptions = {}): LayoutCore {
  const spec = parseLayout(specOrJson)
  const clock = opts.now ?? (() => performance.now())
  const setT = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearT = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const confirmMs = finite(opts.confirmMs) && opts.confirmMs >= 0 ? opts.confirmMs : DEFAULT_CONFIRM_MS
  const zoneIds = Object.keys(spec.zones)

  let mode: string | null = opts.mode ?? null
  let narrow = !!opts.narrow
  let lang: string | null = opts.lang ?? null
  let panels: LayoutPanels | null = null
  let offPanels: (() => void) | null = null
  let nav: { zone: string; item: string; index: number } | null = null
  let destroyed = false
  // set while `keepOut` builds: reading a window's state places the windows, which asks `keepOut` again
  let skipPanels = false
  const collapsed: Record<string, boolean> = {}
  for (const id of zoneIds) collapsed[id] = spec.zones[id].collapsed === true
  const tools: Record<string, string> = {}
  const detentAt: Record<string, number> = {}
  let hostW = 0
  let hostH = 0
  const overrides: Record<string, Record<string, ItemRef[]>> = {}
  const rects = new Map<string, Rect>()
  const covers = new Map<string, Rect>()
  const outs = new Set<string>()   // zones that left their window (`setZoneOut`)
  /** The layer a zone takes when it leaves its window; null when it cannot (no `place` key, or a sheet / panels after `narrow`). */
  const placeKeyOf = (id: string): ZonePlace | null => {
    const z = spec.zones[id]
    return z && z.place !== undefined && PLACE_KINDS.includes(zoneKindOf(spec, id, narrow)) ? z.place : null
  }
  const isOut = (id: string): boolean => outs.has(id) && placeKeyOf(id) !== null
  const obstacles = new Map<string, { rect: Rect; edge: Side | null; insets: boolean }>()
  const extents = new Map<string, Map<string, number>>()
  const fitMetrics = new Map<string, Required<FitMetrics>>()
  const droppedBy = new Map<string, number>()   // zone -> how many items `fit` left out at the last build
  const insetSubs = new Set<(i: Insets) => void>()
  let insetsNow: Insets = NO_INSETS
  const armed = new Map<string, number>()
  const armTimers = new Map<string, unknown>()
  const subs = new Set<(v: LayoutView) => void>()
  // the open context menu (see "context menus" below)
  interface MenuState { item: string | null; zone: string | null; anchor: Rect | null; target: MenuTarget | null; at: { x: number; y: number }; source?: string; native?: unknown; path: string[]; inline: string[]; focus: string | null; swatchAt: { id: string; i: number } | null }
  let menuState: MenuState | null = null
  const menuSubs = new Set<(v: MenuView | null) => void>()
  const menuArmed = new Set<string>()
  let menuCacheKey = 'null'
  let menuCache: MenuView | null = null
  let menuPublished = 'null'
  const handlers: HandlerReg[] = []
  const unregister: (() => void)[] = []
  let hseq = 0

  // zones that a tool owns (their strip): visible only while that tool is active
  const stripTargets = new Set<string>()
  for (const id of Object.keys(spec.items)) { const s = spec.items[id].strip; if (s) stripTargets.add(s) }

  // ---- state ----

  const layoutState = (): Record<string, unknown> => ({
    'layout.navigating': nav !== null,
    'layout.mode': mode ?? '',
    'layout.narrow': narrow,
  })
  const appState = (): Record<string, unknown> => safe(() => opts.state?.() ?? {}, {})
  const fullState = (): Record<string, unknown> => ({ ...appState(), ...layoutState() })

  /**
   * A label as shown: the plural form for the count (`st`), then the language, then `{key}` filled from `st` (a missing key gives '';
   * `{{` is a literal brace). Without `st` nothing is filled in.
   */
  const text = (label: LayoutLabel | undefined, st?: Record<string, unknown>): string | null => {
    if (label === undefined) return null
    let t: LayoutText | undefined = label as LayoutText
    if (isPlural(label)) {
      const n = Number(st?.[label.count])
      const count = Number.isFinite(n) ? n : NaN
      t = count === 0 && label.zero !== undefined ? label.zero : count === 1 ? label.one : label.other
    }
    let out: string | null
    if (typeof t === 'string') out = t
    else {
      out = null
      if (lang !== null) {
        if (typeof t[lang] === 'string') out = t[lang]
        else {
          const short = lang.split('-')[0]
          if (typeof t[short] === 'string') out = t[short]
        }
      }
      if (out === null) {
        const first = Object.keys(t)[0]
        out = first === undefined ? null : t[first]
      }
    }
    if (out === null || st === undefined) return out
    return out.replace(/\{\{|\{([A-Za-z_][\w.-]*)\}/g, (m, k: string | undefined) => {
      if (k === undefined) return '{'
      const v = st[k]
      return typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''
    })
  }
  /** A colour for a dot: `swatch` as a CSS colour (starts with `#`, or `rgb(`...), else the state key it names; null when that is no colour. */
  const swatchOf = (swatch: string | undefined, st: Record<string, unknown>): string | null => {
    if (swatch === undefined) return null
    const v = /^(#|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\()/i.test(swatch) ? swatch : st[swatch]
    return typeof v === 'string' && isCssColor(v.trim()) ? v.trim() : null
  }

  const ctxKey = (m: string | null = mode, n: boolean = narrow) => `${m ?? '*'}${n ? NARROW_SUFFIX : ''}`
  /** What a zone holds now: the user's moves, else the mode's list, else the narrow list, else the zone's. null = hidden. */
  const refsOf = (zone: string): ItemRef[] | null => {
    const base = zoneItemsOf(spec, zone, mode, narrow)
    if (base === null) return null
    return overrides[ctxKey()]?.[zone] ?? base
  }
  const baseLists = (): Record<string, ItemRef[] | null> => {
    const out: Record<string, ItemRef[] | null> = {}
    for (const z of zoneIds) out[z] = zoneItemsOf(spec, z, mode, narrow)
    return out
  }
  const currentLists = (): Record<string, ItemRef[] | null> => {
    const out: Record<string, ItemRef[] | null> = {}
    for (const z of zoneIds) out[z] = refsOf(z)
    return out
  }

  // ---- arming (confirm actions) ----

  const isArmed = (item: string) => (armed.get(item) ?? 0) > clock()
  const disarm = (item: string) => {
    armed.delete(item)
    const h = armTimers.get(item)
    if (h !== undefined) { clearT(h); armTimers.delete(item) }
  }
  const arm = (item: string) => {
    disarm(item)
    armed.set(item, clock() + confirmMs)
    armTimers.set(item, setT(() => { armTimers.delete(item); armed.delete(item); notify() }, confirmMs))
    notify()
  }

  /** Drops the confirmations asked in a menu. True when one was pending: the caller tells the subscribers. */
  const dropMenuArmed = (): boolean => {
    let dropped = false
    for (const id of menuArmed) { dropped ||= armed.has(id); disarm(id) }
    menuArmed.clear()
    return dropped
  }

  // ---- the view ----

  /** What a toggle item follows in the commands: its toggle (`setting`, default the id) or the choice option; undefined = nothing, the app state. */
  const settingOn = (id: string, def: ItemSpec): boolean | undefined => {
    if (def.choice !== undefined) {
      const v = safe(() => commands.get<string>(def.choice as string), undefined)
      return typeof v === 'string' ? v === def.option : undefined
    }
    const v = safe(() => commands.get<boolean>(def.setting ?? id), undefined)
    return typeof v === 'boolean' ? v : undefined
  }

  const activeOf = (id: string, zone: string | null, def: ItemSpec, st: Record<string, unknown>): boolean => {
    if (def.active !== undefined) return evalWhen(def.active, st)
    if (def.type === 'tool') return zone !== null && tools[zone] === id
    if (def.type === 'toggle') {
      const on = settingOn(id, def)
      return on === undefined ? !!st[id] : on
    }
    if (def.type === 'panel') return !skipPanels && safe(() => panels?.get(def.panel ?? id)?.state.visible === true, false)
    // a menu item in a zone is lit while its own menu is the open one
    if (def.type === 'menu') return zone !== null && menuState?.item === id && (menuState.zone === null || menuState.zone === zone)
    return false
  }

  const badgeOf = (def: ItemSpec, st: Record<string, unknown>): string | number | null => {
    if (!def.badge) return null
    const v = st[def.badge]
    if (typeof v === 'number') return Number.isFinite(v) && v !== 0 ? v : null
    return typeof v === 'string' && v !== '' ? v : null
  }

  /** The edge a zone is anchored to: docks, strips and sheets go along the top or the bottom, rails and launchers along a side. */
  const edgeOf = (kind: ZoneKind, side: Side | null): Side | null => {
    if (kind === 'dock' || kind === 'strip' || kind === 'sheet' || kind === 'menubar') return side === 'top' ? 'top' : 'bottom'
    if (kind === 'rail') return side === 'left' ? 'left' : 'right'
    if (kind === 'launcher') return side === 'right' ? 'right' : 'left'
    return null
  }
  const sideOf = (zone: string, kind: ZoneKind): Side | null => spec.zones[zone].side ?? DEFAULT_SIDE[kind]

  /**
   * The edge an obstacle covers: its own, else the one it sits against. A rectangle that spans (90 % of) the host's width
   * and not its height is a top or bottom one, the reverse a left or right one, any other the one its longer side says
   * (a square counts as wide); then the nearer of the two edges.
   */
  const obstacleEdge = (o: { rect: Rect; edge: Side | null }): Side => {
    if (o.edge) return o.edge
    const r = o.rect
    if (!(hostW > 0 && hostH > 0)) return r.width >= r.height ? 'top' : 'left'
    const spansW = r.width >= hostW * 0.9
    const spansH = r.height >= hostH * 0.9
    const wide = spansW !== spansH ? spansW : r.width >= r.height
    return wide
      ? (r.y <= hostH - (r.y + r.height) ? 'top' : 'bottom')
      : (r.x <= hostW - (r.x + r.width) ? 'left' : 'right')
  }

  /**
   * The room a zone has along its axis (the host's height for a zone on the left or the right, its width for one on
   * the top or the bottom): the host's length minus what the other zones that count in `insets` cover of that axis
   * (their live cover, else their measured box) where they overlap this zone's span across the axis (its measured box,
   * else the whole host). null = unknown (no host size yet, or a zone with no axis).
   */
  const roomOf = (zone: string): number | null => {
    if (!spec.zones[zone] || isOut(zone)) return null
    const side = sideOf(zone, zoneKindOf(spec, zone, narrow))
    if (side === null) return null
    const vertical = side === 'left' || side === 'right'
    const length = vertical ? hostH : hostW
    if (!(length > 0)) return null
    const own = rects.get(zone)
    const crossLo = own ? (vertical ? own.x : own.y) : -Infinity
    const crossHi = own ? (vertical ? own.x + own.width : own.y + own.height) : Infinity
    let before = 0   // covered at the start of the axis (top, or left)
    let after = 0    // ... at its end
    const take = (edge: Side, r: Rect) => {
      if ((edge === 'top' || edge === 'bottom') !== vertical) return
      if (!(r.width > 0 && r.height > 0)) return
      const lo = vertical ? r.x : r.y
      const hi = vertical ? r.x + r.width : r.y + r.height
      if (!(Math.min(hi, crossHi) - Math.max(lo, crossLo) > 0)) return
      if (edge === 'top') before = Math.max(before, r.y + r.height)
      else if (edge === 'left') before = Math.max(before, r.x + r.width)
      else if (edge === 'bottom') after = Math.max(after, hostH - r.y)
      else after = Math.max(after, hostW - r.x)
    }
    for (const other of zoneIds) {
      if (other === zone || isOut(other)) continue
      const kind = zoneKindOf(spec, other, narrow)
      if (!(spec.zones[other].insets ?? DEFAULT_INSETS[kind])) continue
      const edge = edgeOf(kind, sideOf(other, kind))
      const r = covers.get(other) ?? rects.get(other)
      if (edge !== null && r) take(edge, r)
    }
    for (const o of obstacles.values()) take(obstacleEdge(o), o.rect)
    return Math.max(0, length - Math.max(0, before) - Math.max(0, after))
  }

  // `keep`: a tile the user put in a zone stays, disabled, while its `show` does not hold
  const itemView = (id: string, zone: string | null, st: Record<string, unknown>, key: string | null = null, keep = false): ItemView | null => {
    const def = spec.items[id]
    if (!def || def.type === 'header' || def.type === 'note') return null
    const off = !evalWhen(def.show, st)
    if (off && !keep) return null
    if (zone !== null && def.hideBelow !== undefined) {
      const room = roomOf(zone)
      if (room !== null && room < def.hideBelow) return null
    }
    const active = !off && activeOf(id, zone, def, st)
    const armedNow = !off && isArmed(id)
    const lit = active || armedNow   // an armed confirm shows its active face
    return {
      id, type: def.type,
      icon: lit && def.activeIcon ? def.activeIcon : def.icon,
      label: (lit && def.activeLabel !== undefined ? text(def.activeLabel, st) : text(def.label, st)) ?? id,
      short: text(def.short, st) || null,
      ariaLabel: text(lit && def.activeAriaLabel !== undefined ? def.activeAriaLabel : def.ariaLabel, st),
      title: text(lit && def.activeTitle !== undefined ? def.activeTitle : def.title, st),
      key: def.key ?? key,
      keyLabel: (def.key ?? key) === null ? null : formatKey((def.key ?? key) as string),
      enabled: !off && evalWhen(def.when, st),
      active,
      modified: !off && def.modified !== undefined && evalWhen(def.modified, st),
      armed: armedNow,
      focused: false,
      badge: off ? null : badgeOf(def, st),
      badgeColor: def.badgeColor ?? null,
      expands: def.expands === true || (def.type === 'tool' && def.strip !== undefined) || (def.type === 'menu' && zone !== null),
      strip: def.strip ?? null,
      panel: def.type === 'panel' ? def.panel ?? id : null,
      value: def.type === 'value' ? def.value ?? id : null,
      color: def.color ?? null,
      swatch: swatchOf(def.swatch, st),
      input: def.input ?? null,
      swatches: null,
      tint: def.tint ?? 'active',
      compact: def.compact === true,
      drag: def.drag === true,
    }
  }

  /** The badges of a zone's items as one number: numbers add up, a text badge counts 1. */
  const badgeSum = (items: ItemView[]): number | null => {
    let n = 0
    for (const i of items) {
      if (typeof i.badge === 'number') n += i.badge
      else if (i.badge !== null) n += 1
    }
    return n === 0 ? null : n
  }

  /** May the user put items into this zone, shown as this kind? */
  const accepting = (zone: string, kind: ZoneKind): boolean => spec.zones[zone].accepts !== undefined && ACCEPT_KINDS.includes(kind)

  /**
   * Can this zone show this item? (A restored arrangement may hold what the format refuses.) An item without an icon
   * is drawn by its name: only a menu bar (menu items) and a zone that accepts items do that.
   */
  const drawable = (id: string, zone: string): boolean => {
    const def = spec.items[id]
    if (!def) return false
    const kind = zoneKindOf(spec, zone, narrow)
    if (def.type === 'menu') return def.inline !== true && (kind === 'menubar' || def.icon !== '' || accepting(zone, kind))
    return kind !== 'menubar' && (def.icon !== '' || def.type === 'header' || def.type === 'note' || accepting(zone, kind))
  }

  const entriesOf = (zone: string, refs: readonly ItemRef[], st: Record<string, unknown>): EntryView[] => {
    const out: EntryView[] = []
    const kind = zoneKindOf(spec, zone, narrow)
    const base = zoneItemsOf(spec, zone, mode, narrow) ?? []
    // in a zone the user fills, what its own list of the spec does not hold was put there by the user: it keeps its place
    const own = accepting(zone, kind) ? new Set(idsOf(base)) : null
    const view = (id: string) => itemView(id, zone, st, null, own !== null && !own.has(id))
    const placed = placedMarks(refs, base)
    refs.forEach((ref, at) => {
      if (Array.isArray(ref)) {
        if (kind === 'menubar') return
        const items = ref.filter((id) => drawable(id, zone)).map(view).filter((v): v is ItemView => v !== null)
        if (items.length > 0) out.push({ type: 'group', items, at })
      } else if (isMarkRef(ref)) {
        if (kind === 'menubar') return
        out.push({ type: ref === SPACER ? 'spacer' : 'separator', at, ...(placed.has(at) ? { placed: true as const } : {}) })
      } else {
        const item = drawable(ref, zone) ? view(ref) : null
        if (item) out.push({ type: 'item', item, at })
      }
    })
    return trimSeparators(out)
  }

  /** What the focus can land on in a zone: its toggle when collapsed, else its enabled items. */
  const targetsOf = (z: ZoneView): string[] => {
    if (!z.visible) return []
    if (z.collapsible && z.collapsed) return [ZONE_TOGGLE]
    return z.entries.flatMap(entryItems).filter((i) => i.enabled).map((i) => i.id)
  }

  /** Puts the focus on the nearest valid target when its own is gone, or ends the navigation. */
  const fixFocus = (zones: ZoneView[]) => {
    if (!nav) return
    const here = zones.find((z) => z.id === nav!.zone)
    const t = here ? targetsOf(here) : []
    const at = t.indexOf(nav.item)
    if (at >= 0) { nav.index = at; return }
    if (t.length > 0) {
      nav.index = Math.min(nav.index, t.length - 1)
      nav.item = t[nav.index]
      return
    }
    const live = zones.filter((z) => targetsOf(z).length > 0)
    if (live.length === 0) { nav = null; return }
    const from = zones.findIndex((z) => z.id === nav!.zone)
    const to = live.find((z) => zones.indexOf(z) > from) ?? live[0]
    nav = { zone: to.id, item: targetsOf(to)[0], index: 0 }
  }

  /**
   * `fit: "end"`: leaves out the last items (the ones that are not `keep`) until the entries fit the zone's room, from
   * the extents the renderer measured. It comes back by `FIT_SPARE` px of margin, so an item at the limit does not flicker.
   */
  const fitEntries = (zone: string, entries: EntryView[]): EntryView[] => {
    const ext = extents.get(zone)
    const room = roomOf(zone)
    const items = entries.flatMap(entryItems)
    if (!ext || room === null || items.length === 0) { droppedBy.delete(zone); return entries }
    const known = items.map((i) => ext.get(i.id)).filter(finite)
    if (known.length === 0) { droppedBy.delete(zone); return entries }
    const mean = known.reduce((a, b) => a + b, 0) / known.length
    const m = fitMetrics.get(zone) ?? NO_FIT_METRICS
    const avail = room - m.padding
    const lengthOf = (list: EntryView[]): number => {
      let total = 0
      let spacers = 0
      for (const e of list) {
        if (e.type === 'spacer') { spacers++; total += m.spacer }   // the break is the whole distance: no gap around it
        else if (e.type === 'separator') total += m.separator
        else if (e.type === 'item') total += ext.get(e.item.id) ?? mean
        else total += e.items.reduce((a, i) => a + (ext.get(i.id) ?? mean), 0) + m.groupGap * (e.items.length - 1) + m.groupPadding
      }
      return total + m.gap * Math.max(0, list.length - spacers - 1)
    }
    const droppable = items.filter((i) => !spec.items[i.id]?.keep).reverse()   // the last one first
    const without = (k: number): EntryView[] => {
      if (k === 0) return entries
      const gone = new Set(droppable.slice(0, k).map((i) => i.id))
      const out: EntryView[] = []
      for (const e of entries) {
        if (e.type === 'item') { if (!gone.has(e.item.id)) out.push(e) }
        else if (e.type === 'group') {
          const rest = e.items.filter((i) => !gone.has(i.id))
          if (rest.length > 0) out.push(rest.length === e.items.length ? e : { ...e, items: rest })
        } else out.push(e)
      }
      return trimSeparators(out)
    }
    let k = 0
    while (k < droppable.length && lengthOf(without(k)) > avail) k++
    const before = droppedBy.get(zone) ?? 0
    while (k < before && lengthOf(without(k)) > avail - FIT_SPARE) k++
    if (k === 0) droppedBy.delete(zone)
    else droppedBy.set(zone, k)
    return without(k)
  }

  const build = (): LayoutView => {
    const st = fullState()
    // a zone has no target, like a menu opened without one; a `target` of the app's own state stays readable, as before
    const inZone = Object.prototype.hasOwnProperty.call(st, 'target') ? st : { ...st, target: '' }
    const pre = zoneIds.map((id) => {
      const z = spec.zones[id]
      const kind = zoneKindOf(spec, id, narrow)
      const refs = refsOf(id)
      const shown = refs === null ? [] : entriesOf(id, refs, inZone)
      // a tool that is not shown any more is not the active tool any more (one that `fit` leaves out is still, for when it fits)
      const tool = tools[id]
      if (tool !== undefined && (!shown.flatMap(entryItems).some((i) => i.id === tool) || !evalWhen(spec.items[tool].show, inZone))) delete tools[id]
      const entries = refs !== null && spec.zones[id].fit === 'end' && FIT_KINDS.includes(kind) && !isOut(id) ? fitEntries(id, shown) : shown
      const here = entries.flatMap(entryItems)
      return { id, z, kind, hidden: refs === null, entries, here }
    })
    const owners = new Map<string, string>()
    for (const p of pre) for (const i of p.here) {
      if (i.type === 'tool' && i.strip && i.active && !owners.has(i.strip)) owners.set(i.strip, i.id)
    }
    const zones: ZoneView[] = pre.map((p) => {
      const gated = p.kind === 'strip' || stripTargets.has(p.id)
      const owner = gated ? owners.get(p.id) ?? null : null
      const collapsible = p.z.collapsible ?? p.kind === 'launcher'
      const stops = p.kind === 'sheet' && p.z.detents ? p.z.detents : []
      return {
        id: p.id,
        kind: p.kind,
        side: p.z.side ?? DEFAULT_SIDE[p.kind],
        label: text(p.z.label),
        visible: !p.hidden && (gated ? owner !== null : p.entries.length > 0),
        collapsible,
        collapsed: collapsible && collapsed[p.id] === true,
        keepOut: p.z.keepOut ?? DEFAULT_KEEP_OUT[p.kind],
        place: placeKeyOf(p.id),
        out: isOut(p.id),
        modified: p.here.some((i) => i.modified) || (p.z.modified !== undefined && evalWhen(p.z.modified, st)),
        badge: badgeSum(p.here),
        detents: stops.map((d) => (typeof d === 'object' ? { ...d } : d)),
        detentMax: p.z.detentMax ?? DEFAULT_DETENT_MAX,
        detent: stops.length === 0 ? 0 : Math.min(detentAt[p.id] ?? p.z.detent ?? 0, stops.length - 1),
        owner,
        focused: false,
        toggleFocused: false,
        accepts: accepting(p.id, p.kind),
        entries: p.entries,
      }
    })
    fixFocus(zones)
    if (nav) {
      for (const z of zones) {
        if (z.id !== nav.zone) continue
        z.focused = true
        z.toggleFocused = nav.item === ZONE_TOGGLE
        for (const i of z.entries.flatMap(entryItems)) i.focused = i.id === nav.item
      }
    }
    return {
      mode, narrow, lang,
      navigating: nav !== null,
      focus: nav ? { zone: nav.zone, item: nav.item } : null,
      zones,
    }
  }

  const itemSubs = new Set<() => void>()
  let movesKey = '{}'
  let cacheKey = ''
  let cache: LayoutView | null = null
  let publishedKey: string | null = null
  const viewOf = (): { view: LayoutView; key: string } => {
    const v = build()
    const key = JSON.stringify(v)
    if (key !== cacheKey || !cache) { cacheKey = key; cache = v }
    return { view: cache, key }
  }

  // ---- keep out (floating panels) ----

  let keepKey = ''
  let relayoutPending = false
  const scheduleRelayout = () => {
    if (!panels || relayoutPending) return
    relayoutPending = true
    queueMicrotask(() => {
      relayoutPending = false
      if (!destroyed && panels) safe(() => panels?.relayout(), undefined)
    })
  }
  const keepOutRects = (v: LayoutView): Rect[] => {
    const out: Rect[] = []
    for (const z of v.zones) {
      const r = rects.get(z.id)
      if (z.visible && z.keepOut && !z.out && r && r.width > 0 && r.height > 0) out.push({ ...r })
    }
    return out
  }
  const checkKeepOut = (v: LayoutView) => {
    const k = JSON.stringify(keepOutRects(v))
    if (k === keepKey) return
    keepKey = k
    scheduleRelayout()
  }

  // ---- insets (what the zones cover of the host) ----

  const round1 = (n: number) => Math.round(n * 10) / 10
  const computeInsets = (v: LayoutView): Insets => {
    const out: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
    for (const z of v.zones) {
      if (z.out || !(spec.zones[z.id].insets ?? DEFAULT_INSETS[z.kind])) continue
      const edge = edgeOf(z.kind, z.side)
      if (edge === null) continue
      // a measured cover counts whether or not the zone is visible: a block that closes keeps covering while it shrinks
      const cover = covers.get(z.id)
      const r = cover ?? (z.visible ? rects.get(z.id) : undefined)
      if (!r || !(r.width > 0 && r.height > 0)) continue
      const d = edge === 'top' ? r.y + r.height
        : edge === 'left' ? r.x + r.width
        : edge === 'bottom' ? hostH - r.y
        : hostW - r.x
      if ((edge === 'bottom' && hostH <= 0) || (edge === 'right' && hostW <= 0)) continue
      out[edge] = Math.max(out[edge], Math.max(0, round1(d)))
    }
    for (const o of obstacles.values()) {
      if (!o.insets || !(o.rect.width > 0 && o.rect.height > 0)) continue
      const edge = obstacleEdge(o)
      const r = o.rect
      const d = edge === 'top' ? r.y + r.height : edge === 'left' ? r.x + r.width : edge === 'bottom' ? hostH - r.y : hostW - r.x
      if ((edge === 'bottom' && hostH <= 0) || (edge === 'right' && hostW <= 0)) continue
      out[edge] = Math.max(out[edge], Math.max(0, round1(d)))
    }
    return out
  }
  const checkInsets = (v: LayoutView) => {
    const next = computeInsets(v)
    if (next.top === insetsNow.top && next.right === insetsNow.right && next.bottom === insetsNow.bottom && next.left === insetsNow.left) return
    insetsNow = next
    for (const fn of [...insetSubs]) safe(() => fn({ ...next }), undefined)
  }

  function notify() {
    if (destroyed) return
    // an item's menu with nothing left closes first, so that the view does not show its item still lit
    if (menuState && menuState.item !== null) buildMenu()
    const { view, key } = viewOf()
    if (key === publishedKey) { checkKeepOut(view); checkInsets(view) }
    else {
      publishedKey = key
      for (const fn of [...subs]) safe(() => fn(view), undefined)
      checkKeepOut(view)
      checkInsets(view)
    }
    notifyMenu()
    const moves = JSON.stringify(overrides)
    if (moves !== movesKey) {
      movesKey = moves
      for (const fn of [...itemSubs]) safe(() => fn(), undefined)
    }
  }

  // ---- triggers ----

  const locate = (id: string, zone: string | undefined): { zone: string; item: ItemView } | null => {
    const v = viewOf().view
    for (const z of v.zones) {
      if (!z.visible || (zone !== undefined && z.id !== zone)) continue
      const item = z.entries.flatMap(entryItems).find((i) => i.id === id)
      if (item) return { zone: z.id, item }
    }
    return null
  }

  const builtin = (id: string, zone: string, input: EmitInput): boolean => {
    const def = spec.items[id]
    if (def.type === 'menu') {
      // a second tap on the item whose menu is open closes it
      if (menuState?.item === id && buildMenu()) return menuApi.close()
      const open: MenuOpenInput = { item: id, zone, source: input.source ?? 'layout' }
      if (input.at) open.at = input.at
      if (input.anchor) open.anchor = input.anchor
      if (input.native !== undefined) open.native = input.native
      return menuApi.open(open)
    }
    if (def.type === 'tool') {
      if (tools[zone] === id) delete tools[zone]
      else tools[zone] = id
      notify()
      return true
    }
    if (def.type === 'panel') {
      const p = safe(() => panels?.get(def.panel ?? id), undefined)
      if (!p) return false
      safe(() => { p.toggle(); if (p.state.visible) p.bringToFront?.() }, undefined)
      notify()
      return true
    }
    if (def.type === 'toggle' && settingOn(id, def) !== undefined) {
      // an untaken tap: the setting itself changes, and its watchers refresh the view
      const src = { source: 'layout' }
      return def.choice !== undefined
        ? commands.run(def.choice, { ...src, to: def.option })
        : commands.run(def.setting ?? id, src)
    }
    return false
  }

  /**
   * A tap nothing took, on an item with no built-in behaviour: its `command` (or the choice or setting it names) runs with
   * its `args`, as the same entry does in a menu.
   */
  const runOwn = (id: string, zone: string, input: EmitInput): boolean => {
    const def = spec.items[id]
    if (def.type === 'menu' || def.input !== undefined) return false
    const named = def.command !== undefined || (def.type === 'toggle' && (def.choice !== undefined || def.setting !== undefined))
    // a toggle that follows a registered setting was handled by `builtin`: not twice
    if (!named || (def.type === 'toggle' && settingOn(id, def) !== undefined)) return false
    const { command, args } = entryAct(id, def)
    if (command === id || running.has(id)) return false
    const run: Record<string, unknown> = { ...args, target: null, source: input.source ?? 'layout', item: id, zone, mode }
    if (input.at) run.at = input.at
    if (input.actor !== undefined) run.actor = input.actor
    running.add(id)
    try { return commands.run(command, run) } finally { running.delete(id) }
  }

  const handlerMatches = (h: HandlerReg, e: LayoutEvent, st: Record<string, unknown>): boolean => {
    if (h.parts[0] !== '*' && h.parts[0] !== e.item) return false
    if (h.parts[1] !== '*' && h.parts[1] !== e.gesture) return false
    const w = h.opts.when
    if (w === undefined) return true
    return typeof w === 'function' ? safe(() => w(e) !== false, false) : evalWhen(w, st)
  }
  const takenBy = (e: LayoutEvent): HandlerReg | null => {
    const st = fullState()
    const list = handlers
      .filter((h) => handlerMatches(h, e, st))
      .sort((a, b) => (b.opts.priority ?? 0) - (a.opts.priority ?? 0) || b.spec - a.spec || a.seq - b.seq)
    for (const h of list) if (safe(() => h.handler(e), false) !== false) return h
    return null
  }
  const runHandlers = (e: LayoutEvent): boolean => takenBy(e) !== null

  /** Names of the commands the bindings give to this trigger. */
  const boundCommands = (trigger: string): string[] => {
    const canon = normalizeTrigger(trigger)
    if (canon === null) return []
    return safe(() => commands.describe(), []).filter((d) => d.triggers.includes(canon)).map((d) => d.name)
  }

  // ---- drag streams: the taker of `start` owns the stream, `move` and `end` go to it only ----

  interface DragStream { taker: HandlerReg | null; zone: string; last: EmitInput }
  const dragStreams = new Map<string, DragStream>()
  const dragKey = (item: string, id: string | number | undefined) => `${item}\u0000${id ?? ''}`

  const deliverDrag = (item: string, s: DragStream, input: EmitInput, phase: LayoutPhase) => {
    const trigger = `${item}:drag`
    const mods: Mods = { ...NO_MODS }
    for (const k of Object.keys(NO_MODS) as (keyof Mods)[]) if (input.mods?.[k]) mods[k] = true
    const dx = input.dx ?? 0, dy = input.dy ?? 0
    const source = input.source ?? 'layout'
    s.last = { ...input, phase }
    if (s.taker) {
      // a handler removed during the stream no longer hears it
      if (!handlers.includes(s.taker)) return
      const e: LayoutEvent = { item, gesture: 'drag', trigger, zone: s.zone, mode, source, mods, phase, dx, dy }
      if (input.at) e.at = { ...input.at }
      if (input.native !== undefined) e.native = input.native
      if (input.actor !== undefined) e.actor = input.actor
      if (input.id !== undefined) e.id = input.id
      if (phase === 'end') e.cancelled = input.cancelled === true
      const h = s.taker.handler
      safe(() => h(e), undefined)
      return
    }
    const ti: TriggerInput = { source, mods, phase, args: { item, zone: s.zone, mode, dx, dy } }
    if (input.id !== undefined) ti.id = input.id
    if (phase === 'end') ti.cancelled = input.cancelled === true
    if (input.at) ti.at = input.at
    if (input.native !== undefined) ti.native = input.native
    if (input.actor !== undefined) ti.actor = input.actor
    commands.trigger(trigger, ti)
  }
  const cancelDrag = (item: string, key: string, s: DragStream) => {
    dragStreams.delete(key)
    deliverDrag(item, s, { ...s.last, cancelled: true }, 'end')
  }

  const emitDrag = (item: string, input: EmitInput, viaCommands: boolean): boolean => {
    const phase = input.phase
    if (phase !== 'start' && phase !== 'move' && phase !== 'end') return false
    const key = dragKey(item, input.id)
    if (phase !== 'start') {
      // no check of `enabled` here: a stream that started must be able to end
      const s = dragStreams.get(key)
      if (!s) return false
      if (phase === 'end') dragStreams.delete(key)
      deliverDrag(item, s, input, phase)
      return true
    }
    const old = dragStreams.get(key)
    if (old) cancelDrag(item, key, old)
    const found = locate(item, input.zone)
    if (!found || !found.item.enabled) return false
    const source = input.source ?? 'layout'
    const mods: Mods = { ...NO_MODS }
    for (const k of Object.keys(NO_MODS) as (keyof Mods)[]) if (input.mods?.[k]) mods[k] = true
    const trigger = `${item}:drag`
    const e: LayoutEvent = {
      item, gesture: 'drag', trigger, zone: found.zone, mode, source, mods, phase, dx: input.dx ?? 0, dy: input.dy ?? 0,
    }
    if (input.at) e.at = { ...input.at }
    if (input.native !== undefined) e.native = input.native
    if (input.actor !== undefined) e.actor = input.actor
    if (input.id !== undefined) e.id = input.id
    const taker = takenBy(e)
    if (taker) { dragStreams.set(key, { taker, zone: found.zone, last: input }); return true }
    if (!viaCommands) return false
    const ti: TriggerInput = { source, mods, phase, args: { item, zone: found.zone, mode, dx: e.dx, dy: e.dy } }
    if (input.id !== undefined) ti.id = input.id
    if (input.at) ti.at = input.at
    if (input.native !== undefined) ti.native = input.native
    if (input.actor !== undefined) ti.actor = input.actor
    if (!commands.trigger(trigger, ti)) return false
    dragStreams.set(key, { taker: null, zone: found.zone, last: input })
    return true
  }

  const emitItem = (item: string, gesture: LayoutGesture, input: EmitInput, viaCommands: boolean): boolean => {
    if (destroyed) return false
    const def = spec.items[item]
    if (gesture === 'drag') return !!def && def.drag === true && emitDrag(item, input, viaCommands)
    if (!def || !(POINTER_GESTURES.includes(gesture) || WINDOW_GESTURES.includes(gesture))) return false
    if (WINDOW_GESTURES.includes(gesture) && def.type !== 'panel') return false
    const found = locate(item, input.zone)
    if (!found || !found.item.enabled) return false
    if (def.type === 'action' && def.confirm === true && gesture === 'tap') {
      if (!isArmed(item)) { arm(item); return true }
      disarm(item)
      notify()
    }
    const source = input.source ?? 'layout'
    const mods: Mods = { ...NO_MODS }
    for (const k of Object.keys(NO_MODS) as (keyof Mods)[]) if (input.mods?.[k]) mods[k] = true
    const trigger = `${item}:${gesture}`
    const e: LayoutEvent = { item, gesture, trigger, zone: found.zone, mode, source, mods }
    if (input.at) e.at = { ...input.at }
    if (input.native !== undefined) e.native = input.native
    if (input.actor !== undefined) e.actor = input.actor
    if (runHandlers(e)) return true
    if (viaCommands) {
      // the built-in behaviour of a menu item, reached through the commands, still needs the item's rectangle
      const extra = def.type === 'menu' && input.anchor ? { anchor: input.anchor } : {}
      const args = { item, zone: found.zone, mode, ...extra }
      const ti: TriggerInput = { source, mods, args }
      if (input.at) ti.at = input.at
      if (input.native !== undefined) ti.native = input.native
      if (input.actor !== undefined) ti.actor = input.actor
      if (commands.trigger(trigger, ti)) return true
      // The trigger already called the command named like the item when no binding lists this trigger.
      if (gesture === 'tap') {
        const bound = boundCommands(trigger)
        if (bound.length > 0 && !bound.includes(item)) {
          const run: Record<string, unknown> = { source, item, zone: found.zone, mode, ...extra }
          if (input.at) run.at = input.at
          if (input.actor !== undefined) run.actor = input.actor
          if (commands.run(item, run)) return true
        }
      }
    }
    if (gesture !== 'tap') return false
    const own = { ...input, source }
    return builtin(item, found.zone, own) || runOwn(item, found.zone, own)
  }

  // ---- commands ----

  const ownCommands = !opts.commands
  const commands: Commands = opts.commands ?? createCommands({
    state: fullState,
    bindings: () => resolveBindings(LAYOUT_BINDINGS, bindings(), opts.bindings),
    now: clock,
  })

  /** The options with a key that live in the menus of the `menu` items shown and enabled in these zones, as a menu without a target has them. */
  const menuOptions = (zones: ZoneView[]): string[] => {
    const st = { ...fullState(), target: '' }
    const open = (def: ItemSpec) => evalWhen(def.show, st) && evalWhen(def.when, st)
    return zones
      .filter((z) => z.visible)
      .flatMap((z) => z.entries.flatMap(entryItems))
      .filter((i) => i.type === 'menu' && i.enabled)
      .flatMap((i) => entriesUnder(spec.items, i.id, open))
      .filter((id) => spec.items[id].key !== undefined)
  }

  const bindings = (): BindingsLayer => {
    const out: BindingsLayer = {}
    const zones = build().zones
    for (const z of zones) {
      if (!z.visible) continue
      for (const i of z.entries.flatMap(entryItems)) {
        if (i.key !== null && i.enabled && !out[i.id]) out[i.id] = [`key:${i.key}`]
      }
    }
    for (const id of menuOptions(zones)) if (!out[id]) out[id] = [`key:${spec.items[id].key}`]
    return out
  }

  // what an option of a menu does when its item is in no zone; `running` stops two items that name each other
  const running = new Set<string>()
  const runMenuOption = (id: string, source: CommandSource): boolean => {
    const { command, args } = entryAct(id, spec.items[id])
    if (command === id || running.has(id) || !menuOptions(viewOf().view.zones).includes(id)) return false
    running.add(id)
    try { return commands.run(command, { ...args, target: null, source }) } finally { running.delete(id) }
  }

  for (const name of Object.keys(opts.actions ?? {})) {
    const fn = (opts.actions as Record<string, CommandHandler | ContinuousCommand>)[name]
    unregister.push(commands.command(name, fn))
  }
  // The built-in behaviour of every item, as a command named like it: a key bound to the item, or `os.run('views')`,
  // takes the same road as a tap. It yields to any command of the same name, made before or after, and comes back
  // when that command is removed.
  const fallbacks = new Set<string>()
  const addFallback = (id: string) => {
    if (fallbacks.has(id)) return
    fallbacks.add(id)
    const type = spec.items[id].type
    const label = text(spec.items[id].label) ?? id
    unregister.push(commands.command(id, (e) => {
      // from `emit`: the handlers and the bindings have been asked already (`emitItem` runs the item's own command)
      if (e.args.item === id && typeof e.args.zone === 'string') {
        const anchor = rectOf(e.args.anchor)
        return builtin(id, e.args.zone, { source: e.source, at: e.at, native: e.native, ...(anchor ? { anchor } : {}) })
      }
      if (type !== 'menu' && !locate(id, undefined)) return runMenuOption(id, e.source)
      const input: EmitInput = { source: e.source, mods: e.mods }
      if (e.at) input.at = e.at
      if (e.native !== undefined) input.native = e.native
      if (e.actor !== undefined) input.actor = e.actor
      return emitItem(id, 'tap', input, false)
    }, { label, priority: FALLBACK_PRIORITY, fallback: true }))
  }
  const placed = placedIds(spec)
  for (const id of Object.keys(spec.items)) {
    const type = spec.items[id].type
    if (type === 'header' || type === 'note' || (type === 'menu' && !placed.has(id))) continue   // a header, a note or a mere submenu is no command
    addFallback(id)
  }
  /** A menu the spec places nowhere gets its command once the user puts it in a zone (its key and `os.run` need it). */
  const followPlaced = () => {
    for (const zones of Object.values(overrides)) {
      for (const id of Object.values(zones).flatMap((l) => idsOf(l))) {
        const def = spec.items[id]
        if (def.type === 'menu' && def.inline !== true) addFallback(id)
      }
    }
  }

  // ---- context menus ----

  const cleanTarget = (v: unknown): MenuTarget | null => {
    if (!isRecord(v) || typeof v.type !== 'string' || v.type === '') return null
    const t: MenuTarget = { type: v.type }
    if (typeof v.id === 'string' && v.id !== '') t.id = v.id
    if (isRecord(v.data)) t.data = { ...v.data }
    return t
  }
  const menuOf = (t: MenuTarget | null): MenuSpec | null => {
    const menus = spec.menus
    if (!menus) return null
    const own = (k: string) => Object.prototype.hasOwnProperty.call(menus, k)
    if (t && own(t.type)) return menus[t.type]
    return own('*') ? menus['*'] : null
  }
  /** The state the conditions of a menu read: the app's, plus `target` (the type), `target.id` and `target.<key>` of its data. */
  const menuContext = (t: MenuTarget | null): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...fullState(), target: t ? t.type : '' }
    if (t?.data) for (const k of Object.keys(t.data)) out[`target.${k}`] = t.data[k]
    if (t?.id !== undefined) out['target.id'] = t.id
    return out
  }
  /** The first key each command is bound to now (`Mod+D`), for the shortcut shown next to an entry. */
  const boundKeys = (): Map<string, string> => {
    const out = new Map<string, string>()
    for (const d of safe(() => commands.describe(), [])) {
      const k = d.triggers.find((t) => t.startsWith('key:'))
      if (k && !out.has(d.name)) out.set(d.name, k.slice(4))
    }
    return out
  }

  type MenuAct = { kind: 'submenu' } | { kind: 'run'; command: string; args: Record<string, unknown>; confirm: boolean; keepOpen: boolean; input: boolean; swatches: string[] | null }
  interface MenuBuild { st: Record<string, unknown>; keys: Map<string, string>; target: MenuTarget | null; path: string[]; found: string[]; inline: string[]; foundInline: string[]; acts: Map<string, MenuAct> }

  const menuLeaf = (id: string, b: MenuBuild): ItemView | null => {
    const def = spec.items[id]
    if (!def) return null
    const item = itemView(id, null, b.st, b.keys.get(def.command ?? id) ?? null)
    if (!item) return null
    const { command, args } = entryAct(id, def)
    let swatches: { value: string; label: string | null }[] | null = null
    if (def.type === 'action' && def.input === 'swatches') {
      swatches = def.swatches ? def.swatches.map((value) => ({ value, label: null })) : def.swatchesFrom !== undefined ? swatchesOf(def.swatchesFrom, b) : []
      if (swatches.length === 0) return null   // nothing to choose from: the row is not shown
      item.swatches = swatches
    }
    b.acts.set(id, {
      kind: 'run', command, args, confirm: def.type === 'action' && def.confirm === true && def.input === undefined,
      keepOpen: def.keepOpen === true, input: def.input === 'color', swatches: swatches ? swatches.map((c) => c.value) : null,
    })
    return item
  }
  /** The colours a provider lists for a `swatches` row: each item entry's `swatch` (a colour, or a state key holding one), its label as the tooltip. */
  const swatchesOf = (name: string, b: MenuBuild): { value: string; label: string | null }[] => {
    const fn = opts.providers?.[name]
    const list = typeof fn === 'function' ? safe(() => fn(b.target ? { ...b.target } : null), []) : []
    const out: { value: string; label: string | null }[] = []
    const seen = new Set<string>()
    for (const e of Array.isArray(list) ? list : []) {
      if (!isRecord(e) || (e.kind !== undefined && e.kind !== 'item') || typeof e.id !== 'string' || e.id === '' || seen.has(e.id) || e.enabled === false) continue
      seen.add(e.id)
      const value = typeof e.swatch === 'string' ? swatchOf(e.swatch, b.st) : null
      if (value === null) continue
      out.push({ value, label: typeof e.label === 'string' || isRecord(e.label) ? text(e.label as LayoutLabel, b.st) : null })
    }
    return out
  }
  const providerEntries = (name: string, b: MenuBuild): MenuEntry[] => {
    const fn = opts.providers?.[name]
    const list = typeof fn === 'function' ? safe(() => fn(b.target ? { ...b.target } : null), []) : []
    const out: MenuEntry[] = []
    const seen = new Set<string>()
    for (const e of Array.isArray(list) ? list : []) {
      if (!isRecord(e)) continue
      const label = typeof e.label === 'string' || isRecord(e.label) ? text(e.label as LayoutLabel, b.st) : null
      if (e.kind === 'separator') { out.push({ type: 'separator' }); continue }
      if (typeof e.id !== 'string' || e.id === '' || seen.has(e.id) || b.acts.has(e.id)) continue   // the first of an id wins
      seen.add(e.id)
      if (e.kind === 'header') { out.push({ type: 'header', id: e.id, label: label ?? e.id }); continue }
      if (e.kind === 'note') { out.push({ type: 'note', id: e.id, label: label ?? e.id, icon: typeof e.icon === 'string' && e.icon !== '' ? e.icon : null }); continue }
      const key = typeof e.key === 'string' ? e.key : null
      const confirm = e.confirm === true
      out.push({
        type: 'item',
        item: {
          id: e.id, type: e.active === undefined ? 'action' : 'toggle', icon: typeof e.icon === 'string' ? e.icon : '', label: label ?? e.id, short: null,
          ariaLabel: null, title: null, key, keyLabel: key === null ? null : formatKey(key), enabled: e.enabled !== false, active: e.active === true,
          modified: false, armed: confirm && isArmed(e.id), focused: false, badge: null, badgeColor: null, drag: false, expands: false, strip: null, panel: null,
          value: null, color: typeof e.color === 'string' ? e.color : null, swatch: typeof e.swatch === 'string' ? swatchOf(e.swatch, b.st) : null, input: null, swatches: null,
          tint: 'active', compact: false,
        },
      })
      b.acts.set(e.id, {
        kind: 'run', command: typeof e.command === 'string' && e.command !== '' ? e.command : e.id, args: isRecord(e.args) ? { ...e.args } : {},
        confirm, keepOpen: e.keepOpen === true, input: false, swatches: null,
      })
    }
    return out
  }
  /** Greys every entry of a list (an inline menu whose `when` does not hold). */
  const disableAll = (list: MenuEntry[]) => {
    for (const e of list) {
      if (e.type === 'item') e.item.enabled = false
      else if (e.type === 'group') for (const i of e.items) i.enabled = false
      else if (e.type === 'submenu') { e.item.enabled = false; e.open = false; e.entries = null }
    }
  }
  const menuLevel = (refs: readonly ItemRef[], b: MenuBuild, depth: number, onPath: boolean, trail: string[]): MenuEntry[] => {
    const out: MenuEntry[] = []
    for (const ref of refs) {
      if (ref === SEPARATOR) { out.push({ type: 'separator' }); continue }
      if (Array.isArray(ref)) {
        const items = ref.filter((id) => spec.items[id]?.type !== 'menu').map((id) => menuLeaf(id, b)).filter((v): v is ItemView => v !== null)
        if (items.length > 0) out.push({ type: 'group', items })
        continue
      }
      const def = spec.items[ref]
      if (!def) continue
      if (def.type === 'header') {
        if (evalWhen(def.show, b.st)) out.push({ type: 'header', id: ref, label: text(def.label, b.st) ?? ref })
        continue
      }
      if (def.type === 'note') {
        if (evalWhen(def.show, b.st)) out.push({ type: 'note', id: ref, label: text(def.label, b.st) ?? ref, icon: def.icon === '' ? null : def.icon })
        continue
      }
      if (def.type !== 'menu') {
        const item = menuLeaf(ref, b)
        if (item) out.push({ type: 'item', item })
        continue
      }
      if (trail.includes(ref)) continue
      const item = itemView(ref, null, b.st)
      if (!item) continue
      if (def.inline === true) {
        // its entries stand in its place, at the same level
        const flat = def.items ? menuLevel(def.items, b, depth, onPath && item.enabled, [...trail, ref]) : def.provider !== undefined ? providerEntries(def.provider, b) : []
        if (!item.enabled) disableAll(flat)
        out.push(...flat)
        continue
      }
      const accordion = def.open === 'inline'
      const open = onPath && item.enabled && (accordion ? b.inline.includes(ref) : b.path[depth] === ref)
      if (open) { if (accordion) b.foundInline.push(ref); else b.found[depth] = ref }
      const inner = def.items
        ? menuLevel(def.items, b, accordion ? depth : depth + 1, open, [...trail, ref])   // an accordion's entries stay on its level
        : def.provider !== undefined ? trimSeparators(providerEntries(def.provider, b)) : []
      if (inner.length === 0) continue
      b.acts.set(ref, { kind: 'submenu' })
      out.push({ type: 'submenu', item, mode: accordion ? 'inline' : 'side', open, entries: open ? inner : null })
    }
    return trimSeparators(out)
  }
  /** A level's entries in the order the keyboard walks them: the entries of an open accordion follow its row (at any depth). */
  const flatOf = (level: MenuEntry[]): MenuEntry[] =>
    level.flatMap((e) => (e.type === 'submenu' && e.mode === 'inline' && e.open && e.entries ? [e, ...flatOf(e.entries)] : [e]))
  const levelsOf = (entries: MenuEntry[]): MenuEntry[][] => {
    const out = [entries]
    for (let cur = entries; ;) {
      const open = flatOf(cur).find((e) => e.type === 'submenu' && e.mode === 'side' && e.open)
      if (!open || open.type !== 'submenu' || !open.entries) break
      out.push(open.entries)
      cur = open.entries
    }
    return out
  }
  /** What the keyboard can land on in a level: its enabled items and submenus, in order (`inline`: an accordion). */
  const focusables = (level: MenuEntry[]): { id: string; sub: boolean; inline: boolean; item: ItemView }[] => {
    const out: { id: string; sub: boolean; inline: boolean; item: ItemView }[] = []
    for (const e of flatOf(level)) {
      if (e.type === 'item') { if (e.item.enabled) out.push({ id: e.item.id, sub: false, inline: false, item: e.item }) }
      else if (e.type === 'group') { for (const i of e.items) if (i.enabled) out.push({ id: i.id, sub: false, inline: false, item: i }) }
      else if (e.type === 'submenu' && e.item.enabled) out.push({ id: e.item.id, sub: true, inline: e.mode === 'inline', item: e.item })
    }
    return out
  }
  /** The list (a level, or the entries of an open accordion in it) that holds a submenu entry. */
  const listWith = (list: MenuEntry[], id: string): MenuEntry[] | null => {
    if (list.some((e) => e.type === 'submenu' && e.item.id === id)) return list
    for (const e of list) if (e.type === 'submenu' && e.entries) { const r = listWith(e.entries, id); if (r) return r }
    return null
  }
  const holds = (e: MenuEntry, id: string): boolean =>
    (e.type === 'item' && e.item.id === id) || (e.type === 'group' && e.items.some((i) => i.id === id)) || (e.type === 'submenu' && e.item.id === id)
  /** The open accordions that hold an entry, outermost first (the entry itself not counted). */
  const accordionsAbove = (list: MenuEntry[], id: string, trail: string[] = []): string[] | null => {
    for (const e of list) {
      if (e.type === 'submenu' && e.mode === 'inline' && e.open && e.entries) {
        if (e.item.id === id) return trail
        const r = accordionsAbove(e.entries, id, [...trail, e.item.id])
        if (r) return r
      } else if (holds(e, id)) return trail
    }
    return null
  }

  /** The menu as drawn now (and the way to use each entry), or null when none is open or nothing is left to show (it then closes). */
  const buildMenu = (): { view: MenuView; acts: Map<string, MenuAct> } | null => {
    const m = menuState
    if (!m) return null
    const from = m.item === null ? null : spec.items[m.item]
    const menu = from ? null : menuOf(m.target)
    const b: MenuBuild = { st: menuContext(m.target), keys: boundKeys(), target: m.target, path: m.path, found: [], inline: m.inline, foundInline: [], acts: new Map() }
    let entries: MenuEntry[] = []
    if (from) {
      // the item's own entries, as the content of a submenu
      if (evalWhen(from.show, b.st) && evalWhen(from.when, b.st)) {
        if (from.items) entries = menuLevel(from.items, b, 0, true, [m.item as string])
        else if (from.provider !== undefined) entries = trimSeparators(providerEntries(from.provider, b))
      }
    } else if (menu) entries = menuLevel(menu.items, b, 0, true, [])
    if (entries.length === 0) {
      menuState = null
      // not from here: `notify` builds the menu. An item's menu that goes also puts its item out in the view.
      if (dropMenuArmed() || from) queueMicrotask(notify)
      return null
    }
    m.path = b.found.filter((id) => id !== undefined)
    m.inline = b.foundInline   // an accordion that is no longer drawn is closed
    const levels = levelsOf(entries)
    const inner = focusables(levels[levels.length - 1])
    if (m.focus !== null && !inner.some((f) => f.id === m.focus)) m.focus = null
    for (const e of flatOf(levels[levels.length - 1])) {
      if (e.type === 'item') e.item.focused = e.item.id === m.focus
      else if (e.type === 'group') for (const i of e.items) i.focused = i.id === m.focus
      else if (e.type === 'submenu') e.item.focused = e.item.id === m.focus
    }
    // the colour a swatches row has under the keyboard: the one chosen with ArrowLeft/Right, else the current one, else the first
    let focusSwatch: number | null = null
    const fi = inner.find((f) => f.id === m.focus)
    if (fi && fi.item.swatches) {
      const list = fi.item.swatches
      const cur = fi.item.swatch === null ? -1 : list.findIndex((c) => c.value.toLowerCase() === (fi.item.swatch as string).toLowerCase())
      focusSwatch = Math.max(0, Math.min(list.length - 1, m.swatchAt && m.swatchAt.id === m.focus ? m.swatchAt.i : cur < 0 ? 0 : cur))
    }
    const view: MenuView = {
      swatch: menu ? swatchOf(menu.swatch, b.st) : null, title: menu ? text(menu.label, b.st) || null : null,
      icon: (from ? from.icon : menu?.icon) || null, item: m.item, zone: m.zone, anchor: m.anchor ? { ...m.anchor } : null, target: m.target ? { ...m.target } : null, at: { ...m.at }, entries, path: [...m.path], focus: m.focus, focusSwatch,
    }
    if (m.source !== undefined) view.source = m.source
    return { view, acts: b.acts }
  }
  const menuViewOf = (): { view: MenuView | null; key: string } => {
    const b = buildMenu()
    const key = JSON.stringify(b ? b.view : null)
    if (key !== menuCacheKey) { menuCacheKey = key; menuCache = b ? b.view : null }
    return { view: menuCache, key }
  }
  function notifyMenu() {
    if (destroyed) return
    if (!menuState && menuPublished === 'null') return
    const { view, key } = menuViewOf()
    if (key === menuPublished) return
    menuPublished = key
    for (const fn of [...menuSubs]) safe(() => fn(view), undefined)
  }
  const closeMenu = (): boolean => {
    if (!menuState) return false
    const fromItem = menuState.item !== null
    menuState = null
    if (dropMenuArmed() || fromItem) notify()
    else notifyMenu()
    return true
  }
  const focusFirstInner = () => {
    const b = buildMenu()
    if (!b || !menuState) return
    const levels = levelsOf(b.view.entries)
    menuState.focus = focusables(levels[levels.length - 1])[0]?.id ?? null
  }
  const openSub = (id: string, focusFirst: boolean): boolean => {
    const b = buildMenu()
    if (!b || !menuState) return false
    const levels = levelsOf(b.view.entries)
    for (let i = 0; i < levels.length; i++) {
      const e = flatOf(levels[i]).find((x) => x.type === 'submenu' && x.item.id === id)
      if (!e || e.type !== 'submenu') continue
      if (!e.item.enabled) return false
      menuState.swatchAt = null
      if (e.mode === 'inline') {
        // an accordion: toggled in place; opening one closes the others of its list
        if (e.open) menuState.inline = menuState.inline.filter((x) => x !== id)
        else {
          const sibs = (listWith(levels[i], id) ?? []).flatMap((x) => (x.type === 'submenu' && x.mode === 'inline' ? [x.item.id] : []))
          menuState.inline = [...menuState.inline.filter((x) => !sibs.includes(x)), id]
        }
        if (focusFirst) menuState.focus = id
        notifyMenu()
        return true
      }
      menuState.path = [...menuState.path.slice(0, i), id]
      menuState.focus = null
      if (focusFirst) focusFirstInner()
      notifyMenu()
      return true
    }
    return false
  }
  const menuActivate = (id: string, viaKey = false, input?: { value?: unknown }): boolean => {
    const b = buildMenu()
    if (!b || !menuState) return false
    const levels = levelsOf(b.view.entries)
    const here = levels.flatMap((l) => focusables(l)).find((f) => f.id === id)
    const act = b.acts.get(id)
    if (!here || !act) return false
    if (act.kind === 'submenu') return openSub(id, viaKey)
    let value: string | undefined
    if (act.input) {
      const v = input?.value
      if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return false
      value = v
    }
    if (act.swatches) {
      const v = input?.value
      const hit = typeof v === 'string' ? act.swatches.find((c) => c.toLowerCase() === v.toLowerCase()) : undefined
      if (hit === undefined) return false
      value = hit
    }
    if (act.confirm && !isArmed(id)) { menuArmed.add(id); arm(id); return true }
    const wasArmed = armed.has(id)
    disarm(id)
    menuArmed.delete(id)
    const m = menuState
    const args = { ...act.args, ...(value !== undefined ? { value } : {}), target: m.target ? { ...m.target } : null, at: { ...m.at }, source: 'menu' }
    safe(() => commands.run(act.command, args), false)
    if (!act.keepOpen) {
      closeMenu()
      if (wasArmed) notify()
      return true
    }
    // it stays open: the target is read again (the command may have changed what it holds)
    if (menuState === m && opts.target) {
      const t = cleanTarget(safe(() => opts.target?.(m.at, m.native as Event | undefined), null))
      if (t && m.target && t.type === m.target.type && t.id === m.target.id) m.target = t
    }
    if (wasArmed) notify()
    else notifyMenu()
    return true
  }
  /** From the menu of an item of a menu bar, opens the next (`by` 1) or previous (-1) menu of that bar. False when there is none. */
  const barStep = (by: number): boolean => {
    const m = menuState
    if (!m || m.item === null) return false
    const holdsIt = (z: ZoneView) => z.entries.flatMap(entryItems).some((i) => i.id === m.item)
    const bar = viewOf().view.zones.find((z) => z.visible && (m.zone === null ? holdsIt(z) : z.id === m.zone))
    if (!bar || bar.kind !== 'menubar') return false
    const all = bar.entries.flatMap(entryItems)
    const at = all.findIndex((i) => i.id === m.item)
    if (at < 0) return false
    for (let n = 1; n < all.length; n++) {
      const next = all[(((at + by * n) % all.length) + all.length) % all.length]
      // one with nothing to show does not open: on to the one after
      const input: MenuOpenInput = { item: next.id, zone: bar.id, at: m.at, target: m.target, source: 'key' }
      if (m.native !== undefined) input.native = m.native
      if (next.enabled && menuApi.open(input)) return true
    }
    return false
  }
  const menuApi: LayoutMenu = {
    open(input) {
      if (destroyed || !input) return false
      const item = input.item ?? null
      if (item !== null) {
        const def = Object.prototype.hasOwnProperty.call(spec.items, item) ? spec.items[item] : null
        if (!def || def.type !== 'menu' || def.inline === true) return false
      }
      const point = input.at ?? (item !== null ? { x: 0, y: 0 } : null)
      if (!point || !finite(point.x) || !finite(point.y)) return false
      const at = { x: point.x, y: point.y }
      let target: MenuTarget | null
      if (input.target !== undefined) target = cleanTarget(input.target)
      else {
        target = opts.target ? cleanTarget(safe(() => opts.target?.(at, input.native as Event | undefined), null)) : null
        if (target === null) target = targetOfEvent(input.native)
      }
      const prev = menuState
      const zone = item !== null && input.zone !== undefined && Object.prototype.hasOwnProperty.call(spec.zones, input.zone) ? input.zone : null
      const anchor = item !== null ? rectOf(input.anchor) : null
      const next: MenuState = { item, zone, anchor, target, at, path: [], inline: [], focus: null, swatchAt: null }
      if (input.source !== undefined) next.source = input.source
      if (input.native !== undefined) next.native = input.native
      menuState = next
      if (!buildMenu()) { menuState = prev; return false }
      const dropped = dropMenuArmed()
      if (input.source === 'key') focusFirstInner()
      // an item's menu that opens, or goes, changes what the view lights
      if (dropped || item !== null || (prev !== null && prev.item !== null)) notify()
      else notifyMenu()
      return true
    },
    close: closeMenu,
    view: () => menuViewOf().view,
    subscribe(fn) {
      menuSubs.add(fn)
      return () => { menuSubs.delete(fn) }
    },
    activate: (id, input) => menuActivate(id, false, input),
    openSubmenu: (id) => openSub(id, false),
    key(k) {
      const b = buildMenu()
      if (!b || !menuState) { notifyMenu(); return false }
      const m = menuState
      const levels = levelsOf(b.view.entries)
      const list = focusables(levels[levels.length - 1])
      const at = list.findIndex((f) => f.id === m.focus)
      const focusAt = (i: number) => {
        if (list.length > 0) { m.focus = list[(i + list.length) % list.length].id; m.swatchAt = null; notifyMenu() }
        return true
      }
      const isOpen = (id: string) => flatOf(levels[levels.length - 1]).some((e) => e.type === 'submenu' && e.item.id === id && e.open)
      // a swatches row keeps ArrowLeft/Right and Enter for its colours: they never open or close a level
      const row = at >= 0 && list[at].item.swatches ? list[at].item.swatches : null
      const sw = b.view.focusSwatch
      if (row && sw !== null) {
        if (k === 'ArrowLeft' || k === 'ArrowRight') {
          m.swatchAt = { id: list[at].id, i: Math.max(0, Math.min(row.length - 1, sw + (k === 'ArrowRight' ? 1 : -1))) }
          notifyMenu()
          return true
        }
        if (k === 'Enter' || k === ' ' || k === 'Space' || k === 'Spacebar') return menuActivate(list[at].id, true, { value: row[sw].value })
      }
      // in a menu bar, the arrows that open or close no side submenu go to the neighbouring menu
      const closedSide = at >= 0 && list[at].sub && !list[at].inline
      if (k === 'ArrowRight' && !closedSide && barStep(1)) return true
      if (k === 'ArrowLeft' && m.path.length === 0 && barStep(-1)) return true
      switch (k) {
        case 'ArrowDown': return focusAt(at < 0 ? 0 : at + 1)
        case 'ArrowUp': return focusAt(at < 0 ? -1 : at - 1)
        case 'Home': return focusAt(0)
        case 'End': return focusAt(-1)
        case 'ArrowRight': {
          if (at < 0 || !list[at].sub) return false
          if (list[at].inline && isOpen(list[at].id) && list[at + 1]) {
            m.focus = list[at + 1].id   // an open accordion: on to its first entry
            notifyMenu()
            return true
          }
          return openSub(list[at].id, true)
        }
        case 'ArrowLeft': {
          if (at >= 0) {
            // an accordion folds: the open one under the focus, else the one that holds it; the focus goes to its row
            const above = accordionsAbove(levels[levels.length - 1], list[at].id) ?? []
            const own = list[at].inline && isOpen(list[at].id)
            const target = own ? list[at].id : above[above.length - 1]
            if (target !== undefined) {
              m.inline = m.inline.filter((x) => x !== target)
              m.focus = target
              m.swatchAt = null
              notifyMenu()
              return true
            }
          }
          if (m.path.length === 0) return false
          m.focus = m.path[m.path.length - 1]
          m.path = m.path.slice(0, -1)
          notifyMenu()
          return true
        }
        case 'Enter': case ' ': case 'Space': case 'Spacebar':
          return at >= 0 ? menuActivate(list[at].id, true) : false
        case 'Escape': {
          if (m.path.length === 0) return closeMenu()
          m.focus = m.path[m.path.length - 1]
          m.path = m.path.slice(0, -1)
          notifyMenu()
          return true
        }
        default: return false
      }
    },
  }

  // `menu` (the default of right click, long press, Shift+F10) opens the context menu; an app's own `menu` command wins.
  if (spec.menus && Object.keys(spec.menus).length > 0) {
    unregister.push(commands.command('menu', (e) => {
      // Shift + right click is the browser's own menu (GestureOS lets it through): leave it alone. Shift+F10 still opens.
      if (e.trigger === 'mouse:rightClick' && e.mods?.shift) return false
      let at = e.at
      if (!at) {
        const r = (e.native as { target?: { getBoundingClientRect?: () => { left: number; bottom: number } } } | undefined)?.target?.getBoundingClientRect?.()
        at = r && finite(r.left) && finite(r.bottom) ? { x: r.left, y: r.bottom } : { x: 0, y: 0 }
      }
      const input: MenuOpenInput = { at, source: e.source }
      if (e.native !== undefined) input.native = e.native
      const t = cleanTarget(e.args.target)
      if (t) input.target = t
      return menuApi.open(input)
    }, { label: 'Open the menu', priority: FALLBACK_PRIORITY, fallback: true }))
  }

  // ---- navigation ----

  const liveZones = (): ZoneView[] => viewOf().view.zones.filter((z) => targetsOf(z).length > 0)
  const goTo = (z: ZoneView, index: number) => {
    const t = targetsOf(z)
    nav = { zone: z.id, item: t[index], index }
    notify()
  }
  const here = (): { z: ZoneView; t: string[]; at: number } | null => {
    if (!nav) return null
    const v = viewOf().view
    if (!nav) return null          // the view ended the navigation (nothing left to focus)
    const z = v.zones.find((x) => x.id === nav!.zone)
    if (!z) return null
    const t = targetsOf(z)
    return { z, t, at: t.indexOf(nav.item) }
  }
  const step = (by: number): boolean => {
    const h = here()
    if (!h) return false
    if (h.t.length > 1) goTo(h.z, (h.at + by + h.t.length) % h.t.length)
    return true
  }
  const stepZone = (by: number): boolean => {
    const h = here()
    if (!h) return false
    const live = liveZones()
    const at = live.findIndex((z) => z.id === h.z.id)
    if (live.length > 1) goTo(live[(at + by + live.length) % live.length], 0)
    return true
  }

  // ---- collapsing ----

  const collapsibleNow = (zone: string): boolean => {
    const z = spec.zones[zone]
    return !!z && (z.collapsible ?? zoneKindOf(spec, zone, narrow) === 'launcher')
  }
  const setCollapsed = (zone: string, value: boolean) => {
    if (!collapsibleNow(zone) || collapsed[zone] === value) return
    // a folded zone cannot be asked « Confirm? »: the pending confirmations of its items are dropped
    if (value) {
      const z = viewOf().view.zones.find((x) => x.id === zone)
      for (const i of z ? z.entries.flatMap(entryItems) : []) if (i.armed) disarm(i.id)
    }
    collapsed[zone] = value
    notify()
  }

  // ---- state: snapshot, restore, moves ----

  // `marks`: how many separators and spacers this list may keep (none in a menu bar)
  const cleanRefs = (v: unknown, buttons: Set<string>, windows: Set<string>, inWindow: boolean, marks: number): ItemRef[] => {
    if (!Array.isArray(v)) return []
    const out: ItemRef[] = []
    const known = (id: string) => Object.prototype.hasOwnProperty.call(spec.items, id)
    const seenBy = (id: string) => (inWindow && spec.items[id].type === 'panel' ? windows : buttons)
    let room = marks
    for (const r of v) {
      if (r === SEPARATOR || r === SPACER) { if (room > 0) { room--; out.push(r) } }
      else if (typeof r === 'string') {
        if (known(r) && !seenBy(r).has(r)) { seenBy(r).add(r); out.push(r) }
      } else if (Array.isArray(r)) {
        const g: string[] = []
        for (const id of r) {
          if (typeof id === 'string' && known(id) && !seenBy(id).has(id)) { seenBy(id).add(id); g.push(id) }
        }
        if (g.length > 0) out.push(g)
      }
    }
    return out
  }
  const overrideKeyOk = (key: string): boolean => {
    const base = key.endsWith(NARROW_SUFFIX) ? key.slice(0, -NARROW_SUFFIX.length) : key
    return base === '*' || Object.prototype.hasOwnProperty.call(spec.modes, base)
  }

  const dropIfBase = (key: string, from: LayoutSnapshot['overrides'] = overrides) => {
    const o = from[key]
    if (!o) return
    const [m, n] = key.endsWith(NARROW_SUFFIX) ? [key.slice(0, -NARROW_SUFFIX.length), true] : [key, false]
    const mm = m === '*' ? null : m
    for (const z of Object.keys(o)) {
      const base = zoneItemsOf(spec, z, mm, n)
      if (base === null || !sameRefs(o[z], base)) return
    }
    delete from[key]
  }

  /** The moves a stored or given value holds: known modes, zones and items, each item once (a panel: a button and a window). */
  const cleanOverrides = (value: Record<string, unknown>): LayoutSnapshot['overrides'] => {
    const out: LayoutSnapshot['overrides'] = {}
    for (const k of Object.keys(value)) {
      const raw = value[k]
      if (!overrideKeyOk(k) || !isRecord(raw)) continue
      const buttons = new Set<string>(), windows = new Set<string>()
      const zones: Record<string, ItemRef[]> = {}
      for (const z of Object.keys(raw)) {
        if (!Object.prototype.hasOwnProperty.call(spec.zones, z)) continue
        const n = k.endsWith(NARROW_SUFFIX)
        const kind = zoneKindOf(spec, z, n)
        const m = k.slice(0, n ? -NARROW_SUFFIX.length : undefined)
        // the cap never takes away marks the spec itself has there
        const cap = kind === 'menubar' ? 0 : Math.max(MAX_ZONE_MARKS, marksIn(zoneItemsOf(spec, z, m === '*' ? null : m, n) ?? []))
        zones[z] = cleanRefs(raw[z], buttons, windows, WINDOW_KINDS.includes(kind), cap)
      }
      if (Object.keys(zones).length > 0) out[k] = zones
    }
    return out
  }
  const cloneOverrides = (from: LayoutSnapshot['overrides']): LayoutSnapshot['overrides'] => {
    const out: LayoutSnapshot['overrides'] = {}
    for (const k of Object.keys(from)) {
      out[k] = {}
      for (const z of Object.keys(from[k])) out[k][z] = cloneRefs(from[k][z])
    }
    return out
  }
  const cleanItems = (value: unknown): LayoutSnapshot['overrides'] => {
    if (!isRecord(value)) return {}
    const out = cleanOverrides(value)
    for (const k of Object.keys(out)) dropIfBase(k, out)
    return out
  }
  const replaceOverrides = (next: LayoutSnapshot['overrides']) => {
    for (const k of Object.keys(overrides)) delete overrides[k]
    Object.assign(overrides, next)
    followPlaced()
  }

  const inWindowZone = (zone: string) => WINDOW_KINDS.includes(zoneKindOf(spec, zone, narrow))
  /** May an item of this definition be put in a zone by itself at all? */
  const placeable = (def: ItemSpec) =>
    def.type !== 'header' && def.type !== 'note' && !(def.type === 'menu' && def.inline === true) && def.input === undefined
  /** Writes the lists of this mode and width (hidden zones have none). */
  const writeLists = (lists: Record<string, ItemRef[] | null>) => {
    const next: Record<string, ItemRef[]> = {}
    for (const z of zoneIds) { const l = lists[z]; if (l) next[z] = l }
    const key = ctxKey()
    overrides[key] = next
    dropIfBase(key)
  }
  const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
  /** The list of a zone whose marks the user may change here and now; null when there is none. */
  const markList = (zone: string): ItemRef[] | null =>
    !destroyed && has(spec.zones, zone) && accepting(zone, zoneKindOf(spec, zone, narrow)) ? refsOf(zone) : null
  /** `list` with a mark put in at `index`, clamped; null when it would stand next to one of its kind. */
  const withMark = (list: readonly ItemRef[], ref: ItemRef, index: number): ItemRef[] | null => {
    const at = Math.min(Math.max(Math.trunc(index), 0), list.length)
    if (list[at - 1] === ref || list[at] === ref) return null
    const next = cloneRefs(list)
    next.splice(at, 0, ref)
    return next
  }
  const markAt = (list: readonly ItemRef[] | null, at: number): ItemRef | null =>
    list && Number.isInteger(at) && at >= 0 && at < list.length && isMarkRef(list[at]) ? list[at] : null
  const isMark = (v: unknown): v is LayoutMark => v === 'separator' || v === 'spacer'

  const api: LayoutCore = {
    spec,
    commands,
    get mode() { return mode },
    get narrow() { return narrow },
    get lang() { return lang },
    get navigating() { return nav !== null },

    menu: menuApi,
    view: () => viewOf().view,
    item(id) {
      if (!Object.prototype.hasOwnProperty.call(spec.items, id)) return null
      const def = spec.items[id]
      const view = itemView(id, null, fullState(), boundKeys().get(def.command ?? id) ?? null)
      // without a zone, a menu item still says it opens something, and whether its menu is the open one
      if (view && def.type === 'menu' && def.inline !== true) {
        view.expands = true
        if (def.active === undefined && menuState?.item === id) {
          view.active = true
          view.icon = def.activeIcon ?? view.icon
          view.label = (def.activeLabel !== undefined ? text(def.activeLabel, fullState()) : null) ?? view.label
        }
      }
      return view
    },
    subscribe(fn) {
      subs.add(fn)
      return () => { subs.delete(fn) }
    },
    refresh: notify,
    setMode(m) {
      if (m === mode) return
      mode = m
      notify()
    },
    setNarrow(n) {
      if (n === narrow) return
      narrow = n
      notify()
    },
    setLang(l) {
      if (l === lang) return
      lang = l
      notify()
    },
    setCollapsed,
    toggleCollapsed(zone) {
      if (spec.zones[zone]) setCollapsed(zone, !collapsed[zone])
    },
    setDetent(zone, index) {
      const stops = spec.zones[zone]?.detents
      if (destroyed || !stops || zoneKindOf(spec, zone, narrow) !== 'sheet') return
      if (!Number.isInteger(index) || index < 0 || index >= stops.length || detentAt[zone] === index) return
      detentAt[zone] = index
      notify()
    },
    setHostSize(width, height) {
      if (destroyed || !finite(width) || !finite(height) || width < 0 || height < 0) return
      if (width === hostW && height === hostH) return
      hostW = width
      hostH = height
      notify()
    },
    room: roomOf,
    setObstacle(id, rect, options = {}) {
      if (destroyed || typeof id !== 'string' || id === '') return
      if (rect === null) { if (!obstacles.delete(id)) return }
      else {
        const r: Rect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        if (!(finite(r.x) && finite(r.y) && finite(r.width) && finite(r.height))) return
        const edge = options.edge !== undefined && SIDE_LIST.includes(options.edge) ? options.edge : null
        const next = { rect: r, edge, insets: options.insets !== false }
        const old = obstacles.get(id)
        if (old && sameRect(old.rect, r) && old.edge === edge && old.insets === next.insets) return
        obstacles.set(id, next)
      }
      notify()
    },
    setItemExtents(zone, list, metrics = {}) {
      if (destroyed || !spec.zones[zone]) return
      if (list === null) {
        const had = extents.delete(zone)
        const hadMetrics = fitMetrics.delete(zone)
        if (had || hadMetrics) notify()
        return
      }
      let changed = false
      const known = extents.get(zone) ?? new Map<string, number>()
      for (const id of Object.keys(list)) {
        const v = list[id]
        if (!spec.items[id] || !finite(v) || v < 0) continue
        const r = round1(v)
        if (known.get(id) !== r) { known.set(id, r); changed = true }
      }
      extents.set(zone, known)
      const m = fitMetrics.get(zone) ?? NO_FIT_METRICS
      const next = { ...m }
      const KEYS = ['gap', 'groupGap', 'groupPadding', 'separator', 'spacer', 'padding'] as const
      for (const k of KEYS) {
        const v = metrics[k]
        if (finite(v) && v >= 0) next[k] = round1(v)
      }
      if (KEYS.some((k) => next[k] !== m[k])) {
        fitMetrics.set(zone, next)
        changed = true
      }
      if (changed) notify()
    },
    setTool(zone, item) {
      if (!spec.zones[zone]) return
      if (item === null) delete tools[zone]
      else if (spec.items[item]?.type === 'tool') tools[zone] = item
      else return
      notify()
    },

    on(pattern, handler, o = {}) {
      const parts = parsePattern(pattern)
      if (!parts) {
        console.warn(`gesture-os/layout: "${pattern}" is not a trigger pattern ("item:gesture", "*:gesture", "item:*", "*")`)
        return () => {}
      }
      const reg: HandlerReg = {
        parts, handler, opts: o, seq: hseq++,
        spec: parts[0] !== '*' && parts[1] !== '*' ? 3 : parts[0] !== '*' ? 2 : parts[1] !== '*' ? 1 : 0,
      }
      handlers.push(reg)
      return () => { const i = handlers.indexOf(reg); if (i >= 0) handlers.splice(i, 1) }
    },
    emit: (item, gesture, input = {}) => emitItem(item, gesture, input, true),

    bindings,
    layoutState,

    attachPanels(p) {
      offPanels?.()
      panels = p
      offPanels = p.on ? safe(() => p.on!('change', () => notify()), null) : null
      scheduleRelayout()
      notify()
      return () => {
        if (panels !== p) return
        offPanels?.()
        offPanels = null
        panels = null
        notify()
      }
    },
    setZoneOut(zone, out) {
      if (destroyed || placeKeyOf(zone) === null || typeof out !== 'boolean') return
      if (outs.has(zone) === out) return
      if (out) { outs.add(zone); rects.delete(zone); covers.delete(zone) } else outs.delete(zone)
      notify()
    },
    setZoneRect(zone, rect) {
      if (!spec.zones[zone] || isOut(zone)) return
      if (rect === null) { if (!rects.delete(zone)) return }
      else {
        const r: Rect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        if (!(finite(r.x) && finite(r.y) && finite(r.width) && finite(r.height))) return
        if (sameRect(rects.get(zone), r)) return
        rects.set(zone, r)
      }
      notify()   // `hideBelow` follows the zones' boxes, so the view may change too
    },
    setZoneCover(zone, rect) {
      if (!spec.zones[zone] || isOut(zone)) return
      if (rect === null) { if (!covers.delete(zone)) return }
      else {
        const r: Rect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        if (!(finite(r.x) && finite(r.y) && finite(r.width) && finite(r.height))) return
        if (sameRect(covers.get(zone), r)) return
        covers.set(zone, r)
      }
      notify()
    },
    insets: () => ({ ...insetsNow }),
    subscribeInsets(fn) {
      insetSubs.add(fn)
      return () => { insetSubs.delete(fn) }
    },
    keepOut: () => {
      // where the zones are does not depend on whether a window is shown: built aside, without reading the panels
      const was = skipPanels
      skipPanels = true
      try { return keepOutRects(build()) } finally { skipPanels = was }
    },

    focusStart(zone) {
      if (nav && zone === undefined) return true
      const live = liveZones()
      const z = (zone !== undefined ? live.find((x) => x.id === zone) : undefined) ?? live[0]
      if (!z) return false
      goTo(z, 0)
      return true
    },
    next: () => step(1),
    prev: () => step(-1),
    nextZone: () => stepZone(1),
    prevZone: () => stepZone(-1),
    activate(input = {}) {
      const h = here()
      if (!h || !nav) return false
      if (nav.item === ZONE_TOGGLE) { api.toggleCollapsed(nav.zone); return true }
      return emitItem(nav.item, 'tap', { ...input, zone: nav.zone }, true)
    },
    exit() {
      if (!nav) return false
      nav = null
      notify()
      return true
    },

    snapshot() {
      viewOf()   // drops the tools that are not shown
      return { v: 1, mode, collapsed: { ...collapsed }, tools: { ...tools }, detents: { ...detentAt }, overrides: cloneOverrides(overrides) }
    },
    restore(s) {
      if (destroyed || !isRecord(s)) return
      if (s.mode === null) mode = null
      else if (typeof s.mode === 'string' && Object.prototype.hasOwnProperty.call(spec.modes, s.mode)) mode = s.mode
      if (isRecord(s.collapsed)) {
        for (const z of Object.keys(s.collapsed)) if (spec.zones[z] && typeof s.collapsed[z] === 'boolean') collapsed[z] = s.collapsed[z] as boolean
      }
      if (isRecord(s.tools)) {
        for (const z of Object.keys(tools)) delete tools[z]
        for (const z of Object.keys(s.tools)) {
          const item = s.tools[z]
          if (spec.zones[z] && typeof item === 'string' && spec.items[item]?.type === 'tool') tools[z] = item
        }
      }
      if (isRecord(s.detents)) {
        for (const z of Object.keys(detentAt)) delete detentAt[z]
        for (const z of Object.keys(s.detents)) {
          const at = s.detents[z]
          const stops = spec.zones[z]?.detents
          if (stops && typeof at === 'number' && Number.isInteger(at) && at >= 0 && at < stops.length) detentAt[z] = at
        }
      }
      if (isRecord(s.overrides)) replaceOverrides(cleanOverrides(s.overrides))
      notify()
    },
    moveItem(item, zone, index) {
      if (destroyed || !spec.items[item] || !spec.zones[zone] || !finite(index)) return false
      const lists = currentLists()
      const target = lists[zone]
      if (!target) return false
      if (!Object.values(lists).some((l) => l !== null && idsOf(l).includes(item))) return false
      // a menu bar takes menu items only, and an item without an icon stays in one or in a zone that accepts items
      if (!drawable(item, zone)) return false
      const next: Record<string, ItemRef[]> = {}
      const gone = new Set([item])
      // A panel item can be a button and a window: moving one placement leaves the other (a window stays a window).
      const toWindow = WINDOW_KINDS.includes(zoneKindOf(spec, zone, narrow))
      const isWindow = (z: string) => WINDOW_KINDS.includes(zoneKindOf(spec, z, narrow))
      const heldHere = zoneIds.some((z) => lists[z] !== null && isWindow(z) === toWindow && idsOf(lists[z] as ItemRef[]).includes(item))
      const twin = spec.items[item].type === 'panel' && heldHere
      for (const z of zoneIds) {
        const l = lists[z]
        if (!l) continue
        next[z] = twin && isWindow(z) !== toWindow ? cloneRefs(l) : without(l, gone)
      }
      next[zone].splice(Math.min(Math.max(Math.trunc(index), 0), next[zone].length), 0, item)
      const key = ctxKey()
      overrides[key] = next
      dropIfBase(key)
      notify()
      return true
    },
    resetItems(zone) {
      const key = ctxKey()
      const o = overrides[key]
      if (!o) return false
      if (zone === undefined) { delete overrides[key]; notify(); return true }
      const base = baseLists()
      const b = base[zone]
      if (!spec.zones[zone] || !b || !o[zone]) return false
      const old = idsOf(o[zone])
      const baseIds = new Set(idsOf(b))
      o[zone] = cloneRefs(b)
      for (const z of Object.keys(o)) if (z !== zone) o[z] = without(o[z], baseIds)
      // what the user had put here goes back where the spec has it
      const placed = new Set(Object.values(o).flatMap((l) => idsOf(l)))
      for (const id of old) {
        if (baseIds.has(id) || placed.has(id)) continue
        const home = zoneIds.find((z) => base[z] && idsOf(base[z] as ItemRef[]).includes(id))
        if (!home || !o[home]) continue
        const at = (base[home] as ItemRef[]).findIndex((r) => (Array.isArray(r) ? r.includes(id) : r === id))
        o[home].splice(Math.min(at, o[home].length), 0, id)
        placed.add(id)
      }
      dropIfBase(key)
      notify()
      return true
    },

    addItem(item, zone, index) {
      if (destroyed || !Object.prototype.hasOwnProperty.call(spec.items, item) || !Object.prototype.hasOwnProperty.call(spec.zones, zone)) return false
      if (index !== undefined && !finite(index)) return false
      const def = spec.items[item]
      const lists = currentLists()
      const target = lists[zone]
      if (!target || !placeable(def) || !drawable(item, zone)) return false
      const toWindow = inWindowZone(zone)
      if (toWindow && def.type !== 'panel') return false
      // a panel item has two placements, its button and its window
      const held = zoneIds.some((z) => (def.type !== 'panel' || inWindowZone(z) === toWindow) && idsOf(lists[z] ?? []).includes(item))
      if (held) return false
      const next = cloneRefs(target)
      next.splice(index === undefined ? next.length : Math.min(Math.max(Math.trunc(index), 0), next.length), 0, item)
      lists[zone] = next
      writeLists(lists)
      followPlaced()
      notify()
      return true
    },
    removeItem(item, zone) {
      if (destroyed || !Object.prototype.hasOwnProperty.call(spec.items, item)) return false
      if (zone !== undefined && !Object.prototype.hasOwnProperty.call(spec.zones, zone)) return false
      const lists = currentLists()
      const from = (zone === undefined ? zoneIds.filter((z) => !inWindowZone(z)) : [zone])
        .filter((z) => idsOf(lists[z] ?? []).includes(item))
      if (from.length === 0) return false
      for (const z of from) lists[z] = without(lists[z] as ItemRef[], new Set([item]))
      writeLists(lists)
      disarm(item)
      // its menu goes with the button it was opened from
      if (menuState?.item === item && (menuState.zone === null || from.includes(menuState.zone))) closeMenu()
      notify()
      return true
    },
    zoneOf(item) {
      const buttons = zoneIds.filter((z) => !inWindowZone(z))
      const holds = (l: ItemRef[] | undefined) => !!l && idsOf(l).includes(item)
      const shown = buttons.find((z) => holds(refsOf(z) ?? undefined))
      if (shown !== undefined) return shown
      // a zone this mode or width hides still has its list
      return buttons.find((z) => {
        if (refsOf(z) !== null) return false
        const def = spec.zones[z]
        return holds(overrides[ctxKey()]?.[z] ?? (narrow && def.narrow && def.narrow.items ? def.narrow.items : def.items))
      }) ?? null
    },
    canPlace(item, zone) {
      if (destroyed || !Object.prototype.hasOwnProperty.call(spec.items, item) || !Object.prototype.hasOwnProperty.call(spec.zones, zone)) return false
      const def = spec.items[item]
      const refs = refsOf(zone)
      if (refs === null || !accepting(zone, zoneKindOf(spec, zone, narrow)) || !placeable(def) || !drawable(item, zone)) return false
      const accepts = spec.zones[zone].accepts
      // what the zone holds already may be reordered, whatever its type
      return accepts === true || idsOf(refs).includes(item) || (accepts as string[]).includes(def.type)
    },
    canPlaceMark(mark, zone) {
      const list = isMark(mark) ? markList(zone) : null
      return list !== null && marksIn(list) < MAX_ZONE_MARKS
    },
    addMark(mark, zone, index) {
      if (index !== undefined && !finite(index)) return false
      if (!api.canPlaceMark(mark, zone)) return false
      const lists = currentLists()
      const next = withMark(lists[zone] as ItemRef[], markRef(mark), index ?? Infinity)
      if (!next) return false
      lists[zone] = next
      writeLists(lists)
      notify()
      return true
    },
    moveMark(zone, at, toZone, index) {
      const ref = markAt(markList(zone), at)
      const target = markList(toZone)
      if (ref === null || !target || !finite(index)) return false
      const lists = currentLists()
      const source = cloneRefs(lists[zone] as ItemRef[])
      source.splice(at, 1)
      // put back where it was: nothing to check
      if (zone === toZone && Math.min(Math.max(Math.trunc(index), 0), source.length) === at) return true
      if (zone !== toZone && marksIn(target) >= MAX_ZONE_MARKS) return false
      const next = withMark(zone === toZone ? source : target, ref, index)
      if (!next) return false
      lists[zone] = source
      lists[toZone] = next
      writeLists(lists)
      notify()
      return true
    },
    removeMark(zone, at) {
      if (markAt(markList(zone), at) === null) return false
      const lists = currentLists()
      const next = cloneRefs(lists[zone] as ItemRef[])
      next.splice(at, 1)
      lists[zone] = next
      writeLists(lists)
      notify()
      return true
    },
    items: () => cloneOverrides(overrides),
    cleanItems,
    setItems(value) {
      if (destroyed || !isRecord(value)) return
      replaceOverrides(cleanItems(value))
      notify()
    },
    subscribeItems(fn) {
      itemSubs.add(fn)
      return () => { itemSubs.delete(fn) }
    },
    label: (label) => text(label, fullState()) ?? '',

    destroy() {
      if (destroyed) return
      itemSubs.clear()
      for (const [key, s] of [...dragStreams]) cancelDrag(key.slice(0, key.indexOf('\u0000')), key, s)
      menuState = null
      destroyed = true
      for (const u of unregister) u()
      unregister.length = 0
      for (const h of armTimers.values()) clearT(h)
      armTimers.clear(); armed.clear(); subs.clear(); menuSubs.clear(); menuArmed.clear(); insetSubs.clear(); handlers.length = 0; rects.clear(); covers.clear(); outs.clear(); obstacles.clear(); extents.clear(); fitMetrics.clear(); droppedBy.clear()
      offPanels?.()
      offPanels = null
      panels = null
      nav = null
    },
  }

  // a setting changed from anywhere, or one was registered or removed: the items that follow settings are read again
  unregister.push(commands.watch('*', () => notify()))
  unregister.push(commands.onSettings(() => notify()))
  if (ownCommands) unregister.push(layoutCommands(api, commands))
  if (opts.panels) api.attachPanels(opts.panels)
  publishedKey = viewOf().key
  return api
}
