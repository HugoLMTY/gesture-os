// The layout format: types, reading, checking. Pure (no DOM, no clock). An app describes its menus in JSON, GestureOS
// reads and checks it here; `core.ts` turns the spec into what to show.
import { normalizeTrigger, parseTrigger, RESERVED_ORIGINS, resolveBindings } from '../bindings.ts'
import type { BindingsLayer } from '../bindings.ts'
import { entriesUnder } from './entries.ts'

export type ZoneKind = 'dock' | 'rail' | 'panels' | 'strip' | 'launcher' | 'sheet' | 'menubar'
export type Side = 'top' | 'bottom' | 'left' | 'right'
export type ItemType = 'tool' | 'toggle' | 'action' | 'panel' | 'value' | 'menu' | 'header' | 'note'
/** A label: one string, or one string per language (`{ fr: 'Calques', en: 'Layers' }`). */
export type LayoutText = string | Record<string, string>
/** A label that follows a count of the state: `{ count: 'target.bridges', one: 'Retirer le pont', other: 'Retirer les {target.bridges} ponts' }`. `zero` is for 0. */
export interface LayoutPlural { count: string; one: LayoutText; other: LayoutText; zero?: LayoutText }
/** A label of an item or of a menu: a text, or a plural (recognized by `count` and `other`). `{key}` in it is filled from the state. */
export type LayoutLabel = LayoutText | LayoutPlural
/** A condition in `evalWhen` syntax (`name`, `!name`, `name:value`; a list: all must hold) against the app state. */
export type Condition = string | string[]
/** An item id, `"|"` (a separator), `"~"` (a spacer, in a zone only) or a group of item ids (drawn together). Groups are one level deep. */
export type ItemRef = string | string[]

export const ZONE_KINDS: readonly ZoneKind[] = ['dock', 'rail', 'panels', 'strip', 'launcher', 'sheet', 'menubar']
export const SIDES: readonly Side[] = ['top', 'bottom', 'left', 'right']
export const ITEM_TYPES: readonly ItemType[] = ['tool', 'toggle', 'action', 'panel', 'value', 'menu', 'header', 'note']
/** A line between two items of the same block. */
export const separator = '|'
/** @deprecated use `separator` */
export const SEPARATOR = separator
/**
 * A break in a zone that sets what follows apart from what precedes, where a separator is a line within a block. A
 * renderer may draw it as a fixed gap or let it stretch to push the rest to the far end. A menu has none.
 */
export const spacer = '~'
/** What a person may put between the items of a zone. */
export type LayoutMark = 'separator' | 'spacer'
/** At most this many marks in a zone, so that a stored arrangement cannot grow without bound. */
export const maxZoneMarks = 24
const isMarkRef = (ref: ItemRef): boolean => ref === separator || ref === spacer
export const DEFAULT_NARROW = 600
export const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]*$/
export const ICON_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Default side of a kind (panels have none: they float). */
export const DEFAULT_SIDE: Readonly<Record<ZoneKind, Side | null>> = {
  dock: 'bottom', rail: 'right', strip: 'bottom', launcher: 'left', sheet: 'bottom', panels: null, menubar: 'top',
}
/** Does a zone of this kind keep floating panels away by default? */
export const DEFAULT_KEEP_OUT: Readonly<Record<ZoneKind, boolean>> = {
  dock: true, rail: true, strip: true, launcher: true, panels: false, sheet: false, menubar: true,
}
/** Does a zone of this kind count in `layout.insets()` (the screen it covers) by default? */
export const DEFAULT_INSETS: Readonly<Record<ZoneKind, boolean>> = {
  dock: true, rail: true, strip: true, sheet: true, launcher: false, panels: false, menubar: true,
}
/** Kinds that draw a panel item as a window (the item's button is drawn by the other kinds). */
export const WINDOW_KINDS: readonly ZoneKind[] = ['panels', 'sheet']
/** At most this many stops. */
export const MAX_DETENTS = 4
/**
 * A stop that is the larger of several measures, for a sheet that must show its header and a little more on a small
 * screen but a share of the height on a big one: `{ share: 0.52, header: 90 }` is `max(52 % of the height, the header
 * stop's height + 90 px)`. At least one field; the renderer computes it.
 */
export interface DetentLargestOf {
  share?: number                 // (0, 1]: a share of the host's height, counted like a plain number stop
  header?: number                // px above 0: added to the height of the `'header'` stop
  px?: number                    // px above 0: a fixed height
}
export const DETENT_FIELDS: readonly (keyof DetentLargestOf)[] = ['share', 'header', 'px']
/** A sheet stop: a share (0-1] of the host's height, `'header'` (the header and grab bar only), `'content'` (the content's natural height) or the larger of several measures. */
export type Detent = number | 'header' | 'content' | DetentLargestOf
export const isDetentLargestOf = (d: Detent): d is DetentLargestOf => typeof d === 'object'
/** The cap of a `'content'` stop when the zone gives no `detentMax`: a share of the host's height. */
export const DEFAULT_DETENT_MAX = 0.92

export interface ZoneNarrow { kind?: ZoneKind; items?: ItemRef[] }
export interface ZoneSpec {
  kind: ZoneKind
  items: ItemRef[]
  label?: LayoutText
  side?: Side                    // default by kind
  collapsible?: boolean          // default true for a launcher
  collapsed?: boolean            // initial state
  keepOut?: boolean              // default by kind
  narrow?: false | ZoneNarrow    // false hides the zone when narrow
  insets?: boolean               // the zone counts in `layout.insets()`; default by kind
  detents?: Detent[]             // sheets: stops: shares (0-1] of the host's height, ascending, with `'header'` first and `'content'` last (`{ share, header, px }` between)
  detent?: number                // sheets: index of the stop it opens at (default 0)
  detentMax?: number             // sheets: the most a `'content'` stop may take, as a share (0-1] of the host's height (default 0.92)
  modified?: Condition           // the zone's `modified` is on while it holds (besides any of its items being modified)
  fit?: ZoneFit                  // rails, docks, strips, launchers: leave out the last items that do not fit the room along the axis
  place?: ZonePlace              // rails, docks, strips, launchers: the zone may leave its window; the layer it takes once out
  accepts?: true | ItemType[]    // rails, docks, strips, launchers: the user may put items into the zone (any it can draw, or these types)
}
/** The layer an out zone takes: `page` (under the view layer) or `view` (over it). */
export type ZonePlace = 'page' | 'view'
export const ZONE_PLACES: readonly ZonePlace[] = ['page', 'view']
/** Kinds that can leave their window (a sheet and floating panels are drawn by the layout's own rules). */
export const PLACE_KINDS: readonly ZoneKind[] = ['dock', 'rail', 'strip', 'launcher']
/** `end`: when the items do not fit, the last ones in order are left out until the rest fits (`hideBelow` applies first, `keep` items stay). */
export type ZoneFit = 'end'
export const ZONE_FITS: readonly ZoneFit[] = ['end']
/** Kinds where `fit` means something: they lay their items along an axis (a sheet and floating panels do not). */
export const FIT_KINDS: readonly ZoneKind[] = ['dock', 'rail', 'strip', 'launcher']
/** Kinds where `accepts` means something: the zones of buttons the user may fill (not a menu bar). */
export const ACCEPT_KINDS: readonly ZoneKind[] = ['dock', 'rail', 'strip', 'launcher']
export interface ItemSpec {
  type: ItemType
  icon: string                   // '' for an item that is only used in menus and gives none
  label: LayoutLabel             // a header or an inline menu: see their notes
  short?: LayoutLabel             // a name for places with little room (a tile)
  ariaLabel?: LayoutLabel         // the spoken name, when it must differ from the visible `label`
  activeAriaLabel?: LayoutLabel   // ... while the item is active or armed, over `ariaLabel`
  activeIcon?: string
  activeLabel?: LayoutLabel
  title?: LayoutLabel
  activeTitle?: LayoutLabel       // the tooltip while active (or armed), over `title`
  key?: string                   // canonical (`normalizeKey` syntax, modifiers first: `Mod+Z`)
  strip?: string                 // tools: the strip zone shown while active
  panel?: string                 // panel items: the panel id (default: the item id)
  value?: string                 // value items: the value name (default: the item id)
  setting?: string               // toggle items: the commands toggle they follow (default: the item id)
  choice?: string                // toggle items: the commands choice they set ...
  option?: string                // ... to this option; active while the choice equals it
  show?: Condition
  when?: Condition
  active?: Condition
  modified?: Condition
  badge?: string
  badgeColor?: string            // colour name of the badge, like `color`
  confirm?: boolean
  color?: string
  tint?: ItemTint                // `always`: `color` tints the item at rest too
  compact?: boolean
  drag?: boolean                 // the item is a handle: pressing it and moving emits the `drag` stream
  expands?: boolean              // says `aria-expanded` (always for a tool with a `strip`)
  hideBelow?: number             // hidden while the host is shorter than this along the zone's axis (px)
  keep?: boolean                 // never left out by the zone's `fit`
  items?: ItemRef[]              // menu items (a submenu): its static entries; exclusive with `provider`
  provider?: string              // menu items: the name of the app's provider (`createLayout({ providers })`) that lists its entries
  command?: string               // in a menu: the command it runs (default: the item id)
  args?: Record<string, unknown> // in a menu: the arguments of that command (a JSON object)
  swatch?: string                // in a menu: a colour dot instead of the icon: a CSS colour (starts with `#`, or `rgb(`...), else a state key holding one
  keepOpen?: boolean             // in a menu: the command runs and the menu stays open
  input?: 'color' | 'swatches'   // in a menu, actions: asks for a colour (`activate(id, { value: '#rrggbb' })`) or a choice among `swatches`/`swatchesFrom`; not with `confirm`
  swatches?: string[]            // input `swatches`: the colours (CSS), at least one; exclusive with `swatchesFrom`
  swatchesFrom?: string          // input `swatches`: the name of a provider whose entries' `swatch` are the colours
  open?: 'side' | 'inline'       // menu items, in a menu: `inline` unfolds the entries under the row (an accordion) instead of a side level; default `side`
  inline?: boolean               // menu items, in a menu: the entries are inserted in place instead of opening a submenu
}
export type ItemTint = 'active' | 'always'
export const ITEM_TINTS: readonly ItemTint[] = ['active', 'always']
export interface LayoutSpec {
  version: 1
  narrow: number
  zones: Record<string, ZoneSpec>
  items: Record<string, ItemSpec>
  /** mode -> zone -> items (replaces the zone's items in that mode), or null (the zone is hidden in that mode). */
  modes: Record<string, Record<string, ItemRef[] | null>>
  /** Context menus: target type -> menu; `"*"` is the menu of any other target (or none). Always normalized to the object form. */
  menus?: Record<string, MenuSpec>
  /** Starting arrangements written with the layout, by key (`createArrangements` lists them). */
  arrangements?: Record<string, ArrangementPreset>
}
/** A starting arrangement: for some button zones, the items it puts there (the other zones keep theirs, minus these). */
export interface ArrangementPreset {
  label: LayoutLabel
  zones: Record<string, ItemRef[]>
}
/** A context menu: its entries and an optional title. In JSON a bare `ItemRef[]` is also accepted. */
export interface MenuSpec {
  label?: LayoutLabel            // the title; `{target.name}` and plurals read the target's data
  swatch?: string                // a colour dot before the title (like an item's `swatch`)
  icon?: string                  // Lucide name, for a renderer that shows the menu by an icon
  items: ItemRef[]
}

export interface LayoutCheck { errors: string[]; warnings: string[] }
export interface CheckLayoutOptions {
  /** The app's bindings layer: a key declared on an item and bound to another command there is a warning. */
  bindings?: BindingsLayer | null
}

/** Thrown by `parseLayout`: `errors` holds every problem found (the message is the first few). */
export class LayoutError extends Error {
  errors: string[]
  warnings: string[]
  constructor(errors: string[], warnings: string[] = []) {
    super(`invalid layout: ${errors.slice(0, 3).join('; ')}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ''}`)
    this.name = 'LayoutError'
    this.errors = errors
    this.warnings = warnings
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isString = (v: unknown): v is string => typeof v === 'string'

/** Why `id` cannot be a zone, item or mode id (they become trigger origins `<item>:<gesture>`); null when it can. */
export function idProblem(id: unknown): string | null {
  if (!isString(id)) return 'must be a string'
  if (!ID_PATTERN.test(id)) return `"${id}" is not a valid id (a letter, then letters, digits, "_", "." or "-")`
  const low = id.toLowerCase()
  if (RESERVED_ORIGINS.includes(low) || low === 'layout' || low === 'menu') return `"${id}" is a reserved name`
  return null
}

/** Why a condition cannot be read by `evalWhen`; null when it can. */
export function conditionProblem(v: unknown): string | null {
  const list = Array.isArray(v) ? v : [v]
  if (list.length === 0 && Array.isArray(v)) return null
  for (const raw of list) {
    if (!isString(raw)) return 'must be a string or a list of strings'
    let s = raw.trim()
    if (s.startsWith('!')) s = s.slice(1).trim()
    const i = s.indexOf(':')
    const name = (i < 0 ? s : s.slice(0, i)).trim()
    if (raw.trim() !== '' && name === '') return `"${raw}" names no state key`
  }
  return null
}

const jsonOk = (v: unknown): boolean => {
  try { return JSON.stringify(v) !== undefined } catch { return false }
}

/** A plural is an object with `count` and/or `other` (a language record never has them). */
export const isPlural = (v: unknown): v is LayoutPlural => isRecord(v) && (isString(v.count) || 'count' in v) && 'other' in v

const textProblem = (v: unknown, plural = false): string | null => {
  if (isString(v)) return v.trim() === '' ? 'must not be empty' : null
  if (plural && isRecord(v) && ('count' in v || 'other' in v || 'one' in v || 'zero' in v)) {
    if (!isString(v.count) || v.count.trim() === '') return '.count: must be a state key (a non-empty string)'
    for (const k of Object.keys(v)) if (!['count', 'one', 'other', 'zero'].includes(k)) return `[${k}]: unknown key in a plural (count, one, other, zero)`
    for (const k of ['one', 'other'] as const) if (v[k] === undefined) return `.${k}: is required in a plural`
    for (const k of ['one', 'other', 'zero'] as const) {
      if (v[k] === undefined) continue
      const p = textProblem(v[k])
      if (p) return `.${k}: ${p}`
    }
    return null
  }
  if (!isRecord(v) || Object.keys(v).length === 0) return plural ? 'must be a string, an object { <lang>: string } or a plural { count, one, other }' : 'must be a string or an object { <lang>: string }'
  for (const k of Object.keys(v)) if (!isString(v[k]) || (v[k] as string).trim() === '') return `[${k}] must be a non-empty string`
  return null
}

/** Canonical key text (`Mod+Z`) of a key written in `normalizeKey` syntax, or null when it is not a key. */
export function canonicalKey(key: unknown): string | null {
  if (!isString(key) || key.trim() === '') return null
  if (parseTrigger(`key:${key}`) === null) return null
  const t = normalizeTrigger(`key:${key}`)
  return t === null ? null : t.slice(4)
}

// ---- reading ----

interface Sink { errors: string[]; warnings: string[]; noIcon: Set<string> }

// `zone`: the list is a zone's, where a spacer means something (in a menu it does not).
function readRefs(path: string, value: unknown, items: Record<string, unknown> | null, sink: Sink, zone = false): ItemRef[] {
  if (!Array.isArray(value)) { sink.errors.push(`${path}: must be a list of items`); return [] }
  const out: ItemRef[] = []
  const known = (id: string, at: string) => {
    if (items && !Object.prototype.hasOwnProperty.call(items, id)) sink.errors.push(`${at}: item "${id}" is not defined in items`)
  }
  value.forEach((ref, i) => {
    const at = `${path}[${i}]`
    if (isString(ref)) {
      if (ref === spacer && !zone) { sink.errors.push(`${at}: a spacer ("~") only goes in the items of a zone, not in a menu`); return }
      if (!isMarkRef(ref)) known(ref, at)
      out.push(ref)
    } else if (Array.isArray(ref)) {
      const group: string[] = []
      ref.forEach((id, j) => {
        const gat = `${at}[${j}]`
        if (Array.isArray(id)) sink.errors.push(`${gat}: groups cannot be nested`)
        else if (!isString(id)) sink.errors.push(`${gat}: must be an item id`)
        else if (id === separator) sink.errors.push(`${gat}: a group cannot hold a separator`)
        else if (id === spacer) sink.errors.push(`${gat}: a group cannot hold a spacer`)
        else {
          known(id, gat)
          const gt = items && isRecord(items[id]) ? (items[id] as Record<string, unknown>).type : undefined
          if (gt === 'header' || gt === 'note') sink.errors.push(`${gat}: a ${gt} cannot be in a group`)
          group.push(id)
        }
      })
      out.push(group)
    } else sink.errors.push(`${at}: must be an item id, "|" or a group (a list of item ids)`)
  })
  return out
}

const ZONE_FIELDS = ['kind', 'items', 'label', 'side', 'collapsible', 'collapsed', 'keepOut', 'narrow', 'insets', 'detents', 'detent', 'detentMax', 'modified', 'fit', 'place', 'accepts']
const ITEM_FIELDS = ['type', 'icon', 'label', 'short', 'ariaLabel', 'activeAriaLabel', 'activeIcon', 'activeLabel', 'title', 'activeTitle', 'key', 'strip', 'panel',
  'value', 'setting', 'choice', 'option', 'show', 'when', 'active', 'modified', 'badge', 'badgeColor', 'confirm', 'color', 'tint', 'compact', 'drag', 'expands',
  'hideBelow', 'keep', 'items', 'provider', 'command', 'args', 'swatch', 'keepOpen', 'input', 'inline', 'swatches', 'swatchesFrom', 'open']

function readZone(id: string, raw: unknown, items: Record<string, unknown> | null, sink: Sink): ZoneSpec | null {
  const path = `zones.${id}`
  if (!isRecord(raw)) { sink.errors.push(`${path}: must be an object`); return null }
  for (const k of Object.keys(raw)) if (!ZONE_FIELDS.includes(k)) sink.warnings.push(`${path}.${k}: unknown field`)
  const kind = raw.kind
  if (!ZONE_KINDS.includes(kind as ZoneKind)) {
    sink.errors.push(`${path}.kind: unknown kind ${JSON.stringify(kind)} (${ZONE_KINDS.join(', ')})`)
    return null
  }
  const zone: ZoneSpec = { kind: kind as ZoneKind, items: raw.items === undefined ? [] : readRefs(`${path}.items`, raw.items, items, sink, true) }
  if (raw.label !== undefined) {
    const p = textProblem(raw.label)
    if (p) sink.errors.push(`${path}.label: ${p}`)
    else zone.label = raw.label as LayoutText
  }
  if (raw.side !== undefined) {
    if (SIDES.includes(raw.side as Side)) zone.side = raw.side as Side
    else sink.errors.push(`${path}.side: must be one of ${SIDES.join(', ')}`)
  }
  for (const k of ['collapsible', 'collapsed', 'keepOut', 'insets'] as const) {
    if (raw[k] === undefined) continue
    if (typeof raw[k] === 'boolean') zone[k] = raw[k] as boolean
    else sink.errors.push(`${path}.${k}: must be true or false`)
  }
  if (raw.detents !== undefined) {
    const d = raw.detents
    const sheetAnywhere = zone.kind === 'sheet' || (isRecord(raw.narrow) && raw.narrow.kind === 'sheet')
    const share = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1
    const pixels = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
    const largest = (v: unknown): v is DetentLargestOf => {
      if (!isRecord(v)) return false
      const keys = Object.keys(v)
      if (keys.length === 0 || !keys.every((k) => (DETENT_FIELDS as readonly string[]).includes(k))) return false
      return (v.share === undefined || share(v.share)) && (v.header === undefined || pixels(v.header)) && (v.px === undefined || pixels(v.px))
    }
    // Plain shares must ascend among themselves; the larger-of stops only have to sit between "header" and "content".
    let before = 0
    const stopsOk = Array.isArray(d) && d.every((v, i) => {
      if (v === 'header') return i === 0
      if (v === 'content') return i === d.length - 1
      if (largest(v)) return true
      if (!share(v) || v <= before) return false
      before = v
      return true
    })
    if (!Array.isArray(d) || d.length === 0 || d.length > MAX_DETENTS) {
      sink.errors.push(`${path}.detents: must be a list of 1 to ${MAX_DETENTS} stops (shares of the height above 0 and at most 1, ascending; "header" first, "content" last; or { share?, header?, px? } with at least one field)`)
    } else if (!stopsOk) {
      sink.errors.push(`${path}.detents: every stop must be a share above 0 and at most 1 (strictly ascending), "header" (only first), "content" (only last) or { share?, header?, px? } of positive numbers, at least one field (got ${JSON.stringify(d)})`)
    } else if (!sheetAnywhere) {
      sink.warnings.push(`${path}.detents: ignored (this zone is a ${zone.kind}, not a sheet)`)
    } else zone.detents = (d as Detent[]).map((v) => (isRecord(v) ? { ...v } : v) as Detent)
  }
  if (raw.detentMax !== undefined) {
    if (typeof raw.detentMax !== 'number' || !Number.isFinite(raw.detentMax) || raw.detentMax <= 0 || raw.detentMax > 1) {
      sink.errors.push(`${path}.detentMax: must be a share of the height above 0 and at most 1`)
    } else if (!zone.detents || !zone.detents.includes('content')) sink.warnings.push(`${path}.detentMax: ignored (no "content" stop)`)
    else zone.detentMax = raw.detentMax
  }
  if (raw.fit !== undefined) {
    const kinds = [zone.kind, ...(isRecord(raw.narrow) && ZONE_KINDS.includes(raw.narrow.kind as ZoneKind) ? [raw.narrow.kind as ZoneKind] : [])]
    if (!ZONE_FITS.includes(raw.fit as ZoneFit)) sink.errors.push(`${path}.fit: must be one of ${ZONE_FITS.join(', ')}`)
    else if (!kinds.some((k) => FIT_KINDS.includes(k))) sink.warnings.push(`${path}.fit: ignored (this zone is a ${zone.kind}: only ${FIT_KINDS.join(', ')} lay items along an axis)`)
    else zone.fit = raw.fit as ZoneFit
  }
  if (raw.place !== undefined) {
    const kinds = [zone.kind, ...(isRecord(raw.narrow) && ZONE_KINDS.includes(raw.narrow.kind as ZoneKind) ? [raw.narrow.kind as ZoneKind] : [])]
    if (!ZONE_PLACES.includes(raw.place as ZonePlace)) sink.errors.push(`${path}.place: must be one of ${ZONE_PLACES.join(', ')}`)
    else if (!kinds.some((k) => PLACE_KINDS.includes(k))) sink.warnings.push(`${path}.place: ignored (this zone is a ${zone.kind}: only ${PLACE_KINDS.join(', ')} can leave their window)`)
    else zone.place = raw.place as ZonePlace
  }
  if (raw.accepts !== undefined) {
    const a = raw.accepts
    if (!ACCEPT_KINDS.includes(zone.kind)) sink.errors.push(`${path}.accepts: only a ${ACCEPT_KINDS.join(', ')} can accept items (this zone is a ${zone.kind})`)
    else if (a === true) zone.accepts = true
    else if (!Array.isArray(a) || a.length === 0) sink.errors.push(`${path}.accepts: must be true or a non-empty list of item types`)
    else {
      const bad = a.filter((t) => !ITEM_TYPES.includes(t as ItemType) || t === 'header' || t === 'note')
      if (bad.length > 0) sink.errors.push(`${path}.accepts: ${bad.map((t) => JSON.stringify(t)).join(', ')} cannot be accepted (${ITEM_TYPES.filter((t) => t !== 'header' && t !== 'note').join(', ')})`)
      else zone.accepts = [...(a as ItemType[])]
    }
  }
  if (raw.modified !== undefined) {
    const p = conditionProblem(raw.modified)
    if (p) sink.errors.push(`${path}.modified: ${p}`)
    else zone.modified = Array.isArray(raw.modified) ? [...(raw.modified as string[])] : (raw.modified as string)
  }
  if (raw.detent !== undefined) {
    const max = zone.detents ? zone.detents.length : 0
    if (typeof raw.detent !== 'number' || !Number.isInteger(raw.detent) || raw.detent < 0) {
      sink.errors.push(`${path}.detent: must be a whole number from 0 (an index of detents)`)
    } else if (!zone.detents) sink.warnings.push(`${path}.detent: ignored (no detents)`)
    else if (raw.detent >= max) sink.errors.push(`${path}.detent: ${raw.detent} is past the last of ${max} detents`)
    else zone.detent = raw.detent
  }
  const n = raw.narrow
  if (n === false) zone.narrow = false
  else if (n !== undefined) {
    if (!isRecord(n)) sink.errors.push(`${path}.narrow: must be false or an object { kind?, items? }`)
    else {
      for (const k of Object.keys(n)) if (k !== 'kind' && k !== 'items') sink.warnings.push(`${path}.narrow.${k}: unknown field`)
      const out: ZoneNarrow = {}
      if (n.kind !== undefined) {
        if (ZONE_KINDS.includes(n.kind as ZoneKind)) out.kind = n.kind as ZoneKind
        else sink.errors.push(`${path}.narrow.kind: unknown kind ${JSON.stringify(n.kind)} (${ZONE_KINDS.join(', ')})`)
      }
      if (n.items !== undefined) out.items = readRefs(`${path}.narrow.items`, n.items, items, sink, true)
      zone.narrow = out
    }
  }
  return zone
}

function readItem(id: string, raw: unknown, zones: Record<string, unknown> | null, items: Record<string, unknown> | null, sink: Sink): ItemSpec | null {
  const path = `items.${id}`
  if (!isRecord(raw)) { sink.errors.push(`${path}: must be an object`); return null }
  for (const k of Object.keys(raw)) if (!ITEM_FIELDS.includes(k)) sink.warnings.push(`${path}.${k}: unknown field`)
  const type = raw.type
  if (!ITEM_TYPES.includes(type as ItemType)) {
    sink.errors.push(`${path}.type: unknown type ${JSON.stringify(type)} (${ITEM_TYPES.join(', ')})`)
    return null
  }
  const t = type as ItemType
  const item = { type: t, icon: '', label: '' } as ItemSpec
  if (raw.icon === undefined || raw.icon === '') sink.noIcon.add(id)   // an error when the item is placed in a zone (checked in `read`)
  else if (!isString(raw.icon) || !ICON_PATTERN.test(raw.icon)) {
    sink.errors.push(`${path}.icon: must be a Lucide icon name in kebab-case (got ${JSON.stringify(raw.icon)})`)
  } else item.icon = raw.icon
  if (raw.activeIcon !== undefined) {
    if (isString(raw.activeIcon) && ICON_PATTERN.test(raw.activeIcon)) item.activeIcon = raw.activeIcon
    else sink.errors.push(`${path}.activeIcon: must be a Lucide icon name in kebab-case (got ${JSON.stringify(raw.activeIcon)})`)
  }
  const inlineMenu = t === 'menu' && raw.inline === true
  if (raw.label === undefined) { if (!inlineMenu) sink.errors.push(`${path}.label: is required`) }
  else {
    const p = textProblem(raw.label, true)
    if (p) sink.errors.push(`${path}.label: ${p}`)
    else item.label = raw.label as LayoutLabel
  }
  if (raw.activeLabel !== undefined) {
    const p = textProblem(raw.activeLabel, true)
    if (p) sink.errors.push(`${path}.activeLabel: ${p}`)
    else item.activeLabel = raw.activeLabel as LayoutLabel
  }
  for (const k of ['short', 'ariaLabel', 'activeAriaLabel', 'title', 'activeTitle'] as const) {
    if (raw[k] === undefined) continue
    const p = textProblem(raw[k], true)
    if (p) sink.errors.push(`${path}.${k}: ${p}`)
    else item[k] = raw[k] as LayoutLabel
  }
  if (raw.key !== undefined) {
    const k = canonicalKey(raw.key)
    if (k === null) sink.errors.push(`${path}.key: ${JSON.stringify(raw.key)} is not a key (expected "W", "Mod+Z", "Shift+Space"...)`)
    else item.key = k
  }
  if (raw.strip !== undefined) {
    if (t !== 'tool') sink.errors.push(`${path}.strip: only a tool can own a strip (this item is a ${t})`)
    else if (!isString(raw.strip)) sink.errors.push(`${path}.strip: must be a zone id`)
    else if (zones && !Object.prototype.hasOwnProperty.call(zones, raw.strip)) sink.errors.push(`${path}.strip: unknown zone "${raw.strip}"`)
    else {
      const z = zones ? zones[raw.strip] : null
      if (isRecord(z) && z.kind !== 'strip') sink.errors.push(`${path}.strip: zone "${raw.strip}" is not a strip zone`)
      item.strip = raw.strip
    }
  }
  for (const k of ['panel', 'value'] as const) {
    if (raw[k] === undefined) continue
    if (!isString(raw[k]) || (raw[k] as string).trim() === '') sink.errors.push(`${path}.${k}: must be a non-empty string`)
    else if (k === 'panel' && t !== 'panel') sink.warnings.push(`${path}.panel: ignored (this item is a ${t}, not a panel)`)
    else if (k === 'value' && t !== 'value') sink.warnings.push(`${path}.value: ignored (this item is a ${t}, not a value)`)
    else item[k] = raw[k] as string
  }
  for (const k of ['setting', 'choice', 'option'] as const) {
    if (raw[k] === undefined) continue
    if (!isString(raw[k]) || (raw[k] as string).trim() === '') sink.errors.push(`${path}.${k}: must be a non-empty string`)
    else if (t !== 'toggle') sink.warnings.push(`${path}.${k}: ignored (this item is a ${t}, not a toggle)`)
    else item[k] = raw[k] as string
  }
  if (t === 'toggle') {
    if ((raw.choice === undefined) !== (raw.option === undefined)) sink.errors.push(`${path}: choice and option go together`)
    else if (raw.choice !== undefined && raw.setting !== undefined) sink.errors.push(`${path}: setting and choice are exclusive (a toggle follows one or the other)`)
  }
  for (const k of ['show', 'when', 'active', 'modified'] as const) {
    if (raw[k] === undefined) continue
    const p = conditionProblem(raw[k])
    if (p) sink.errors.push(`${path}.${k}: ${p}`)
    else item[k] = Array.isArray(raw[k]) ? [...(raw[k] as string[])] : (raw[k] as string)
  }
  if (raw.badge !== undefined) {
    if (isString(raw.badge) && raw.badge.trim() !== '') item.badge = raw.badge
    else sink.errors.push(`${path}.badge: must be a state key (a non-empty string)`)
  }
  if (raw.badgeColor !== undefined) {
    if (!isString(raw.badgeColor)) sink.errors.push(`${path}.badgeColor: must be a string`)
    else if (raw.badge === undefined) sink.warnings.push(`${path}.badgeColor: ignored (the item has no badge)`)
    else item.badgeColor = raw.badgeColor
  }
  if (raw.tint !== undefined) {
    if (!ITEM_TINTS.includes(raw.tint as ItemTint)) sink.errors.push(`${path}.tint: must be one of ${ITEM_TINTS.join(', ')}`)
    else if (raw.color === undefined && raw.tint === 'always') sink.warnings.push(`${path}.tint: ignored (the item has no color)`)
    else item.tint = raw.tint as ItemTint
  }
  if (raw.expands !== undefined) {
    if (typeof raw.expands !== 'boolean') sink.errors.push(`${path}.expands: must be true or false`)
    else if (raw.expands && (t === 'action' || t === 'value')) sink.warnings.push(`${path}.expands: ignored (this item is a ${t})`)
    else if (raw.expands) item.expands = true
  }
  if (raw.hideBelow !== undefined) {
    if (typeof raw.hideBelow !== 'number' || !Number.isFinite(raw.hideBelow) || raw.hideBelow <= 0) {
      sink.errors.push(`${path}.hideBelow: must be a positive number of pixels`)
    } else item.hideBelow = raw.hideBelow
  }
  if (raw.keep !== undefined) {
    if (typeof raw.keep !== 'boolean') sink.errors.push(`${path}.keep: must be true or false`)
    else if (raw.keep) item.keep = true
  }
  if (t === 'menu') {
    if ((raw.items === undefined) === (raw.provider === undefined)) sink.errors.push(`${path}: a menu item has either items or provider (exactly one)`)
    if (raw.items !== undefined) item.items = readRefs(`${path}.items`, raw.items, items, sink)
    if (raw.provider !== undefined) {
      if (!isString(raw.provider) || raw.provider.trim() === '') sink.errors.push(`${path}.provider: must be a non-empty string (the name of a provider)`)
      else item.provider = raw.provider
    }
  } else {
    for (const k of ['items', 'provider'] as const) if (raw[k] !== undefined) sink.warnings.push(`${path}.${k}: ignored (this item is a ${t}, not a menu)`)
  }
  if (raw.command !== undefined) {
    if (!isString(raw.command) || raw.command.trim() === '') sink.errors.push(`${path}.command: must be a non-empty string (a command name)`)
    else if (t === 'menu') sink.warnings.push(`${path}.command: ignored (a menu item opens a submenu)`)
    else item.command = raw.command
  }
  if (raw.args !== undefined) {
    if (!isRecord(raw.args) || !jsonOk(raw.args)) sink.errors.push(`${path}.args: must be a JSON object`)
    else if (t === 'menu') sink.warnings.push(`${path}.args: ignored (a menu item opens a submenu)`)
    else item.args = JSON.parse(JSON.stringify(raw.args)) as Record<string, unknown>
  }
  if (raw.confirm !== undefined) {
    if (typeof raw.confirm !== 'boolean') sink.errors.push(`${path}.confirm: must be true or false`)
    else if (raw.confirm && t !== 'action' && t !== 'header' && t !== 'note') sink.errors.push(`${path}.confirm: only an action can be confirmed (this item is a ${t})`)
    else if (raw.confirm) item.confirm = true
  }
  if (raw.color !== undefined) {
    if (isString(raw.color)) item.color = raw.color
    else sink.errors.push(`${path}.color: must be a string`)
  }
  if (raw.swatch !== undefined) {
    if (isString(raw.swatch) && raw.swatch.trim() !== '') item.swatch = raw.swatch.trim()
    else sink.errors.push(`${path}.swatch: must be a non-empty string (a CSS colour or a state key)`)
  }
  if (raw.keepOpen !== undefined) {
    if (typeof raw.keepOpen !== 'boolean') sink.errors.push(`${path}.keepOpen: must be true or false`)
    else if (raw.keepOpen && (t === 'menu' || t === 'header' || t === 'note')) sink.warnings.push(`${path}.keepOpen: ignored (this item is a ${t})`)
    else if (raw.keepOpen) item.keepOpen = true
  }
  if (raw.input !== undefined) {
    if (raw.input !== 'color' && raw.input !== 'swatches') sink.errors.push(`${path}.input: must be "color" or "swatches"`)
    else if (t !== 'action') sink.errors.push(`${path}.input: only an action can ask for an input (this item is a ${t})`)
    else if (raw.confirm === true) sink.errors.push(`${path}.input: cannot go with confirm`)
    else item.input = raw.input
  }
  if (raw.input === 'swatches' && t === 'action') {
    const hasList = raw.swatches !== undefined
    const hasFrom = raw.swatchesFrom !== undefined
    if (hasList === hasFrom) sink.errors.push(`${path}: an input "swatches" has either swatches or swatchesFrom (exactly one)`)
    if (hasList) {
      if (!Array.isArray(raw.swatches) || raw.swatches.length === 0 || !raw.swatches.every((c) => isString(c) && c.trim() !== '')) {
        sink.errors.push(`${path}.swatches: must be a non-empty list of CSS colours`)
      } else item.swatches = (raw.swatches as string[]).map((c) => c.trim())
    }
    if (hasFrom) {
      if (!isString(raw.swatchesFrom) || raw.swatchesFrom.trim() === '') sink.errors.push(`${path}.swatchesFrom: must be a non-empty string (the name of a provider)`)
      else item.swatchesFrom = raw.swatchesFrom
    }
  } else {
    for (const k of ['swatches', 'swatchesFrom'] as const) if (raw[k] !== undefined) sink.warnings.push(`${path}.${k}: ignored (only an action with input "swatches" has swatches)`)
  }
  if (raw.open !== undefined) {
    if (raw.open !== 'side' && raw.open !== 'inline') sink.errors.push(`${path}.open: must be "side" or "inline"`)
    else if (t !== 'menu') sink.errors.push(`${path}.open: only a menu item can open inline (this item is a ${t})`)
    else if (raw.open === 'inline' && raw.inline === true) sink.errors.push(`${path}.open: "inline" cannot go with inline: true (the entries would be inserted and unfolded at once)`)
    else item.open = raw.open
  }
  if (raw.inline !== undefined) {
    if (typeof raw.inline !== 'boolean') sink.errors.push(`${path}.inline: must be true or false`)
    else if (raw.inline && t !== 'menu') sink.errors.push(`${path}.inline: only a menu item can be inline (this item is a ${t})`)
    else if (raw.inline) item.inline = true
  }
  if (raw.compact !== undefined) {
    if (typeof raw.compact === 'boolean') item.compact = raw.compact
    else sink.errors.push(`${path}.compact: must be true or false`)
  }
  if (raw.drag !== undefined) {
    if (typeof raw.drag !== 'boolean') sink.errors.push(`${path}.drag: must be true or false`)
    else if (raw.drag) item.drag = true
  }
  if (t === 'header' || t === 'note') {
    for (const k of ['key', 'command', 'confirm', 'args'] as const) if (raw[k] !== undefined) sink.warnings.push(`${path}.${k}: ignored (a ${t} has no command)`)
    if (raw.short !== undefined) sink.warnings.push(`${path}.short: ignored (a ${t} has no short name)`)
    delete item.short; delete item.key; delete item.command; delete item.confirm; delete item.args
  }
  return item
}

// ---- resolving (shared with the core) ----

/** Kind of a zone as shown: `narrow.kind` replaces it when the layout is narrow. */
export function zoneKindOf(spec: LayoutSpec, zone: string, narrow: boolean): ZoneKind {
  const z = spec.zones[zone]
  return narrow && z.narrow && z.narrow.kind ? z.narrow.kind : z.kind
}

/**
 * The items a zone holds in a mode, before the user's own moves: the mode's list, else `narrow.items` when narrow,
 * else the zone's. `null` = the zone is hidden (the mode says `null`, or `narrow: false` when narrow).
 */
export function zoneItemsOf(spec: LayoutSpec, zone: string, mode: string | null, narrow: boolean): ItemRef[] | null {
  const z = spec.zones[zone]
  if (narrow && z.narrow === false) return null
  const m = mode !== null && Object.prototype.hasOwnProperty.call(spec.modes, mode) ? spec.modes[mode] : null
  if (m && Object.prototype.hasOwnProperty.call(m, zone)) return m[zone]
  if (narrow && z.narrow && z.narrow.items) return z.narrow.items
  return z.items
}

/** Every item id of a list of refs, groups flattened, separators and spacers left out. */
export const idsOf = (refs: readonly ItemRef[]): string[] =>
  refs.flatMap((r) => (Array.isArray(r) ? r : isMarkRef(r) ? [] : [r]))

/** The ids of the items placed in a zone, in any mode or narrow list (the ones used only in menus are not). */
export function placedIds(spec: LayoutSpec): Set<string> {
  const placed = new Set<string>()
  for (const zone of Object.keys(spec.zones)) {
    const z = spec.zones[zone]
    for (const id of idsOf(z.items)) placed.add(id)
    if (z.narrow && z.narrow.items) for (const id of idsOf(z.narrow.items)) placed.add(id)
  }
  for (const mode of Object.keys(spec.modes)) for (const zone of Object.keys(spec.modes[mode])) {
    const refs = spec.modes[mode][zone]
    if (refs) for (const id of idsOf(refs)) placed.add(id)
  }
  return placed
}

/** The ids the preset arrangements put in a zone. */
function presetIds(spec: LayoutSpec): Set<string> {
  return new Set(Object.values(spec.arrangements ?? {}).flatMap((a) => Object.values(a.zones).flatMap((refs) => idsOf(refs))))
}

function readArrangements(value: unknown, rawZones: Record<string, unknown> | null, rawItems: Record<string, unknown> | null, spec: LayoutSpec, sink: Sink) {
  if (!isRecord(value)) { sink.errors.push('arrangements: must be an object { <key>: { label, zones } }'); return }
  const out: Record<string, ArrangementPreset> = {}
  for (const key of Object.keys(value)) {
    const path = `arrangements.${key}`
    if (!ID_PATTERN.test(key)) { sink.errors.push(`${path}: "${key}" is not a valid id (a letter, then letters, digits, "_", "." or "-")`); continue }
    const raw = value[key]
    if (!isRecord(raw)) { sink.errors.push(`${path}: must be an object { label, zones }`); continue }
    for (const k of Object.keys(raw)) if (k !== 'label' && k !== 'zones') sink.warnings.push(`${path}.${k}: unknown field`)
    const preset: ArrangementPreset = { label: '', zones: {} }
    if (raw.label === undefined) sink.errors.push(`${path}.label: is required`)
    else {
      const p = textProblem(raw.label, true)
      if (p) sink.errors.push(`${path}.label: ${p}`)
      else preset.label = raw.label as LayoutLabel
    }
    if (!isRecord(raw.zones)) sink.errors.push(`${path}.zones: must be an object { <zone>: items }`)
    else {
      const seen = new Set<string>()
      for (const zone of Object.keys(raw.zones)) {
        const at = `${path}.zones.${zone}`
        const z = Object.prototype.hasOwnProperty.call(spec.zones, zone) ? spec.zones[zone] : null
        // a zone that is there but could not be read has its own error already
        if (!z) { if (!rawZones || !Object.prototype.hasOwnProperty.call(rawZones, zone)) sink.errors.push(`${at}: unknown zone "${zone}"`); continue }
        if (WINDOW_KINDS.includes(z.kind)) { sink.errors.push(`${at}: an arrangement fills button zones only (this zone is a ${z.kind})`); continue }
        const refs = readRefs(at, raw.zones[zone], rawItems, sink, true)
        preset.zones[zone] = refs
        if (z.kind === 'menubar' && refs.some((r) => Array.isArray(r) || isMarkRef(r))) sink.errors.push(`${at}: a menu bar holds the ids of menu items only`)
        for (const id of idsOf(refs)) {
          if (seen.has(id)) sink.errors.push(`${at}: item "${id}" is listed twice in this arrangement`)
          seen.add(id)
          const def = spec.items[id]
          if (!def) continue
          if (def.type === 'header' || def.type === 'note') sink.errors.push(`${at}: a ${def.type} cannot be placed in a zone ("${id}")`)
          else if (def.type === 'menu' && def.inline === true) sink.errors.push(`${at}: an inline menu cannot be placed in a zone ("${id}")`)
          else if (z.kind === 'menubar' && def.type !== 'menu') sink.errors.push(`${at}: a menu bar holds menu items only ("${id}" has type "${def.type}")`)
          else if (z.kind !== 'menubar' && def.icon === '' && z.accepts === undefined) sink.errors.push(`${at}: item "${id}" has no icon, which only a zone with "accepts" or a menu bar takes`)
        }
      }
    }
    out[key] = preset
  }
  spec.arrangements = out
}

/** The ids that can take a key in some mode: placed in a zone, or a bindable option of a menu item placed in one. */
function keyedIds(spec: LayoutSpec): Set<string> {
  const placed = new Set([...placedIds(spec), ...presetIds(spec)])
  const out = new Set(placed)
  for (const id of placed) for (const entry of entriesUnder(spec.items, id, () => true)) out.add(entry)
  return out
}

/** Every list of items the zones can show, with its path and the kinds of zone that show it (wide, then narrow). */
function shownLists(spec: LayoutSpec): { path: string; refs: ItemRef[]; kinds: ZoneKind[] }[] {
  const out: { path: string; refs: ItemRef[]; kinds: ZoneKind[] }[] = []
  for (const id of Object.keys(spec.zones)) {
    const z = spec.zones[id]
    const narrowKind = z.narrow === false ? null : zoneKindOf(spec, id, true)
    const own = z.narrow ? z.narrow.items : undefined
    out.push({ path: `zones.${id}.items`, refs: z.items, kinds: narrowKind === null || own ? [z.kind] : [z.kind, narrowKind] })
    if (own && narrowKind !== null) out.push({ path: `zones.${id}.narrow.items`, refs: own, kinds: [narrowKind] })
    for (const mode of Object.keys(spec.modes)) {
      const refs = spec.modes[mode][id]
      if (refs) out.push({ path: `modes.${mode}.${id}`, refs, kinds: narrowKind === null ? [z.kind] : [z.kind, narrowKind] })
    }
  }
  return out
}

function read(json: unknown): { spec: LayoutSpec | null; errors: string[]; warnings: string[] } {
  const sink: Sink = { errors: [], warnings: [], noIcon: new Set() }
  if (!isRecord(json)) { sink.errors.push('layout must be an object'); return { spec: null, ...sink } }
  if (json.version !== 1) sink.errors.push(`version: must be 1 (got ${JSON.stringify(json.version)})`)
  let narrow = DEFAULT_NARROW
  if (json.narrow !== undefined) {
    if (typeof json.narrow === 'number' && Number.isFinite(json.narrow) && json.narrow > 0) narrow = json.narrow
    else sink.errors.push('narrow: must be a positive number of pixels')
  }
  const rawZones = isRecord(json.zones) ? json.zones : null
  const rawItems = isRecord(json.items) ? json.items : null
  if (!rawZones) sink.errors.push('zones: must be an object')
  if (!rawItems) sink.errors.push('items: must be an object')
  const spec: LayoutSpec = { version: 1, narrow, zones: {}, items: {}, modes: {} }

  for (const id of Object.keys(rawItems ?? {})) {
    const p = idProblem(id)
    if (p) { sink.errors.push(`items.${id}: ${p}`); continue }
    const item = readItem(id, (rawItems as Record<string, unknown>)[id], rawZones, rawItems, sink)
    if (item) spec.items[id] = item
  }
  for (const id of Object.keys(rawZones ?? {})) {
    const p = idProblem(id)
    if (p) { sink.errors.push(`zones.${id}: ${p}`); continue }
    const zone = readZone(id, (rawZones as Record<string, unknown>)[id], rawItems, sink)
    if (zone) spec.zones[id] = zone
  }
  if (json.modes !== undefined) {
    if (!isRecord(json.modes)) sink.errors.push('modes: must be an object')
    else {
      for (const mode of Object.keys(json.modes)) {
        const p = idProblem(mode)
        if (p) { sink.errors.push(`modes.${mode}: ${p}`); continue }
        const raw = json.modes[mode]
        if (!isRecord(raw)) { sink.errors.push(`modes.${mode}: must be an object { <zone>: items | null }`); continue }
        const out: Record<string, ItemRef[] | null> = {}
        for (const zone of Object.keys(raw)) {
          if (!rawZones || !Object.prototype.hasOwnProperty.call(rawZones, zone)) {
            sink.errors.push(`modes.${mode}.${zone}: unknown zone "${zone}"`)
            continue
          }
          out[zone] = raw[zone] === null ? null : readRefs(`modes.${mode}.${zone}`, raw[zone], rawItems, sink, true)
        }
        spec.modes[mode] = out
      }
    }
  }

  if (json.menus !== undefined) {
    if (!isRecord(json.menus)) sink.errors.push('menus: must be an object { <target type>: items | { label, items } }')
    else {
      const menus: Record<string, MenuSpec> = {}
      for (const type of Object.keys(json.menus)) {
        if (type !== '*' && !ID_PATTERN.test(type)) { sink.errors.push(`menus.${type}: "${type}" is not a valid target type ("*" or a letter, then letters, digits, "_", "." or "-")`); continue }
        const rawMenu = json.menus[type]
        if (isRecord(rawMenu)) {
          const m: MenuSpec = { items: rawMenu.items === undefined ? [] : readRefs(`menus.${type}.items`, rawMenu.items, rawItems, sink) }
          if (rawMenu.items === undefined) sink.errors.push(`menus.${type}.items: required (a list of items)`)
          if (rawMenu.label !== undefined) {
            const p = textProblem(rawMenu.label, true)
            if (p) sink.errors.push(`menus.${type}.label: ${p}`)
            else m.label = rawMenu.label as LayoutLabel
          }
          if (rawMenu.swatch !== undefined) {
            if (isString(rawMenu.swatch) && rawMenu.swatch.trim() !== '') m.swatch = rawMenu.swatch.trim()
            else sink.errors.push(`menus.${type}.swatch: must be a non-empty string (a CSS colour or a state key)`)
          }
          if (rawMenu.icon !== undefined) {
            if (isString(rawMenu.icon) && ICON_PATTERN.test(rawMenu.icon)) m.icon = rawMenu.icon
            else sink.errors.push(`menus.${type}.icon: must be a Lucide icon name in kebab-case (got ${JSON.stringify(rawMenu.icon)})`)
          }
          for (const k of Object.keys(rawMenu)) if (k !== 'label' && k !== 'items' && k !== 'swatch' && k !== 'icon') sink.warnings.push(`menus.${type}.${k}: unknown field, ignored`)
          menus[type] = m
        } else menus[type] = { items: readRefs(`menus.${type}`, rawMenu, rawItems, sink) }
      }
      spec.menus = menus
    }
  }

  if (json.arrangements !== undefined) readArrangements(json.arrangements, rawZones, rawItems, spec, sink)

  // An item placed twice in the same mode (every zone counts, with the mode's lists applied), wide and narrow.
  const dup = new Set<string>()
  for (const mode of [null, ...Object.keys(spec.modes)]) {
    for (const narrowNow of [false, true]) {
      const seen = new Map<string, string>()
      for (const zone of Object.keys(spec.zones)) {
        const refs = zoneItemsOf(spec, zone, mode, narrowNow)
        if (!refs) continue
        const inWindow = WINDOW_KINDS.includes(zoneKindOf(spec, zone, narrowNow))
        for (const id of idsOf(refs)) {
          // A panel item may be placed once as a button and once as its window (a `panels` or `sheet` zone).
          const slot = inWindow && spec.items[id]?.type === 'panel' ? `${id}#window` : id
          const first = seen.get(slot)
          if (first === undefined) seen.set(slot, zone)
          else {
            const where = `${mode === null ? 'base layout' : `mode "${mode}"`}${narrowNow ? ', narrow' : ''}`
            dup.add(`item "${id}" is placed twice in the ${where} (zones "${first}" and "${zone}"${first === zone ? ': twice in the same zone' : ''})`)
          }
        }
      }
    }
  }
  sink.errors.push(...dup)

  // Defined but placed nowhere (no mode, no narrow list).
  const placed = placedIds(spec)
  // A list shown as a menu bar holds menu items only. `elsewhere`: the ids shown by any other kind of zone, which need an icon.
  const elsewhere = new Set<string>()
  for (const list of shownLists(spec)) {
    if (list.kinds.some((k) => k !== 'menubar')) for (const id of idsOf(list.refs)) elsewhere.add(id)
    if (!list.kinds.includes('menubar')) continue
    list.refs.forEach((ref, i) => {
      const at = `${list.path}[${i}]`
      if (Array.isArray(ref)) sink.errors.push(`${at}: a menu bar cannot hold a group (only the ids of menu items)`)
      else if (isMarkRef(ref)) sink.errors.push(`${at}: a menu bar cannot hold a ${ref === spacer ? 'spacer' : 'separator'} (only the ids of menu items)`)
      else {
        const def = spec.items[ref]
        if (def && def.type !== 'menu') sink.errors.push(`${at}: a menu bar holds menu items only ("${ref}" has type "${def.type}")`)
      }
    })
  }
  for (const id of placed) if (spec.items[id]?.type === 'menu' && spec.items[id].inline) sink.errors.push(`items.${id}: an inline menu cannot be placed in a zone`)
  // Used in a menu: listed by one, or by a submenu of one.
  const inMenus = new Set<string>()
  for (const type of Object.keys(spec.menus ?? {})) for (const id of idsOf((spec.menus as Record<string, MenuSpec>)[type].items)) inMenus.add(id)
  for (const id of Object.keys(spec.items)) { const sub = spec.items[id].items; if (sub) for (const m of idsOf(sub)) inMenus.add(m) }
  const inPresets = presetIds(spec)
  for (const id of Object.keys(spec.items)) {
    const ct = spec.items[id].type
    if (ct === 'header' || ct === 'note') {
      if (placed.has(id)) sink.warnings.push(`items.${id}: a ${ct} is only used in menus (it does nothing in a zone)`)
      if (!inMenus.has(id)) sink.warnings.push(`items.${id}: a ${ct} listed in no menu`)
    } else if (spec.items[id].type === 'menu') {
      if (!placed.has(id) && !inMenus.has(id) && !inPresets.has(id)) sink.warnings.push(`items.${id}: a submenu listed in no menu`)
    } else if (!placed.has(id) && !inMenus.has(id) && !inPresets.has(id)) sink.warnings.push(`items.${id}: defined but placed in no zone`)
  }
  for (const id of sink.noIcon) {
    const def = spec.items[id]
    if (def && def.type !== 'header' && def.type !== 'note' && (def.type === 'menu' ? elsewhere : placed).has(id)) sink.errors.push(`items.${id}.icon: must be a Lucide icon name in kebab-case (got undefined)`)
  }
  // A submenu that holds itself, however deep.
  const state = new Map<string, 1 | 2>()
  const cyc = new Set<string>()
  const visit = (id: string, trail: string[]) => {
    const st = state.get(id)
    if (st === 2) return
    if (st === 1) { cyc.add(`items.${id}: submenus loop (${[...trail.slice(trail.indexOf(id)), id].join(' > ')})`); return }
    state.set(id, 1)
    const sub = spec.items[id]?.type === 'menu' ? spec.items[id].items : undefined
    if (sub) for (const m of idsOf(sub)) if (spec.items[m]?.type === 'menu') visit(m, [...trail, id])
    state.set(id, 2)
  }
  for (const id of Object.keys(spec.items)) visit(id, [])
  sink.errors.push(...cyc)

  // Two items on the same key. The items that can take a key count: placed in a zone, or an option of a menu placed in one.
  const keyed = keyedIds(spec)
  const keys = new Map<string, string>()
  for (const id of Object.keys(spec.items)) {
    if (!keyed.has(id)) continue
    const k = spec.items[id].key
    if (k === undefined) continue
    const other = keys.get(k)
    if (other === undefined) keys.set(k, id)
    else sink.warnings.push(`items.${id}.key: "${k}" is also the key of "${other}"`)
  }
  return { spec, errors: sink.errors, warnings: sink.warnings }
}

/**
 * Checks a layout JSON without throwing: `errors` make it unusable, `warnings` are worth a look (an item placed nowhere,
 * two items on one key, a key that `bindings` gives to another command).
 */
export function checkLayout(json: unknown, opts: CheckLayoutOptions = {}): LayoutCheck {
  let r: ReturnType<typeof read>
  try { r = read(json) } catch (err) { return { errors: [`layout could not be read: ${String(err)}`], warnings: [] } }
  const warnings = [...r.warnings]
  if (r.spec && opts.bindings) {
    let bound: ReturnType<typeof resolveBindings> = {}
    try { bound = resolveBindings(opts.bindings) } catch { /* a layer that cannot be read has no keys */ }
    const keyed = keyedIds(r.spec)
    for (const id of Object.keys(r.spec.items)) {
      const key = r.spec.items[id].key
      if (key === undefined || !keyed.has(id)) continue
      for (const command of Object.keys(bound)) {
        if (command === id) continue
        if (bound[command].some((s) => s.trigger === `key:${key}`)) {
          warnings.push(`items.${id}.key: "${key}" is also bound to "${command}" in bindings (the item calls "${id}")`)
        }
      }
    }
  }
  return { errors: r.errors, warnings }
}

/** The normalized spec of a layout JSON; throws a `LayoutError` carrying every error when it is not valid. */
export function parseLayout(json: unknown): LayoutSpec {
  const r = read(json)
  if (r.errors.length > 0 || !r.spec) throw new LayoutError(r.errors.length > 0 ? r.errors : ['layout could not be read'], r.warnings)
  return r.spec
}
