// The model of a free page: windows, detached zones and page controls placed in pixels and anchored to the page, the
// view or another element. Types, screen profiles, and the reader that cleans any JSON into a valid page. No DOM, no
// state, no clock, nothing throws. EXPERIMENTAL: see src/space/index.ts.
import type { Anchor, Box } from '../panels/geometry.ts'

export type SpaceCorner = Anchor
export type SpaceSide = 'left' | 'right' | 'top' | 'bottom'
export type SpaceAlign = 'start' | 'center' | 'end'
export type SpaceLayer = 'page' | 'view'

/** Where an element holds on. */
export type SpaceAnchor =
  /** px from that corner of the page: the element slides away with its page. */
  | { to: 'page'; corner: SpaceCorner; x: number; y: number }
  /** px from that corner of the view: the element stays on screen when the page changes. */
  | { to: 'view'; corner: SpaceCorner; x: number; y: number }
  /** Against another element of the same layout: outside its `side`, `gap` px away, aligned, then shifted by `offset` px along the side. */
  | { to: 'element'; id: string; side: SpaceSide; align: SpaceAlign; gap: number; offset: number }

interface SpaceElementBase { id: string; at: SpaceAnchor }

/** A window showing an application (S2 mounts it with `apps.embed(app, id, { role: 'window' })`). */
export interface SpaceWindow extends SpaceElementBase {
  kind: 'window'; app: string; width: number; height: number
  /** The window fills its page; the other windows of the layout are hidden meanwhile. Same element, same instance. */
  max?: true
  options?: Record<string, unknown>
}
/** A zone of the layout of the window `owner`, taken out of it. A zone that is NOT listed is in its window (the fourth anchor). */
export interface SpaceZone extends SpaceElementBase { kind: 'zone'; owner: string; zone: string; width: number | null; height: number | null }
/** A control of the page drawn by the host (`control`: 'pages', 'dock'… the host's own names). `null` size: its own, measured. */
export interface SpaceControl extends SpaceElementBase { kind: 'control'; control: string; width: number | null; height: number | null }
export type SpaceElement = SpaceWindow | SpaceZone | SpaceControl

/**
 * The payload of a page of kind `space` (`HomePage.data`). The order of a list is the stacking order: the last is in front.
 * `elements` is the reference layout; `layouts[profileId]` is a layout of its own for that screen profile (a whole,
 * independent list), absent = automatic (`adapt`).
 */
export interface SpacePage {
  v: 1
  elements: SpaceElement[]
  layouts?: Record<string, SpaceElement[]>
  /** `false`: windows never cover each other (the controller separates them at drop). Default: they may. */
  overlap?: false
}

/** Sizes an application declares for its window, in px. */
export interface SpaceSizes { min: Box; initial: Box; max?: Box }

/** What a kind of screen does with a free page. Pure data, like ScreenProfile. */
export interface SpaceProfile {
  id: string
  /** `free`: where the layout says. `tiled`: an automatic layout puts the windows in `columns` columns. `stack`: one window at a time, the others stacked behind it. */
  windows: 'free' | 'tiled' | 'stack'
  columns: number
  /** `full`: move, resize, add, remove, detach. `move`: move and resize only. `none`: nothing. */
  edit: 'full' | 'move' | 'none'
  /** How a window is redrawn while it is resized. */
  resize: 'live' | 'frozen' | 'ghost'
  /** Ceilings: windows kept animated, windows kept mounted. */
  animated: number
  mounted: number
  /** Ceiling of mounted windows of an application that draws with WebGL (`AppDefinition.gl`): a browser keeps a handful of live contexts. */
  contexts: number
  /** px: room kept from the edges, room between tiled windows, magnet distance, travel past the edge before a zone leaves its window. */
  margin: number
  gap: number
  snap: number
  pass: number
  /** Sizes of a window whose application declares none. */
  sizes: SpaceSizes
}

/** What the host knows and bounds. Everything is optional. */
export interface SpaceRules {
  /** Sizes declared by an application; `undefined`: the profile's `sizes`. */
  sizeOf?(app: string): SpaceSizes | undefined
  /** `false`: the element is removed (an application that no longer exists, a control the host does not draw). */
  knows?(element: SpaceElement): boolean
  /** Does this application draw with WebGL (its windows count against `profile.contexts`)? Default: no. */
  glOf?(app: string): boolean
  /** Default 64, at most 256. */
  maxElements?: number
  /** Default 16384 (the home's MAX_PAGE_DATA_BYTES). */
  maxBytes?: number
  /** Bounds sizes at sanitize time; default `SPACE_PROFILES.desktop`. */
  profile?: SpaceProfile
}

export const MAX_SPACE_ELEMENTS = 64
export const MAX_SPACE_ELEMENTS_LIMIT = 256
export const MAX_SPACE_BYTES = 16384
export const MAX_SPACE_LAYOUTS = 8
export const MAX_SPACE_OPTIONS_BYTES = 4096
/** Sizes, in px, are whole numbers from 1 to this. */
export const MAX_SPACE_SIZE = 10_000
/** Positions, gaps and offsets are bounded to ± this many px. */
export const MAX_SPACE_COORD = 100_000

// ---- reserved margins

/** Bands of the view, in px, that the host keeps for itself (a control bar, a drawer handle, a status bar). */
export interface SpaceInsets { top: number; right: number; bottom: number; left: number }
/** The smallest width and height left to the automatic layouts once the reserved margins are taken. */
export const MIN_INSET_ZONE = 64

/**
 * Reserved margins made valid: each side a finite number from 0 up, rounded to the px (else 0), always the four sides.
 * With a `view`, the margins that leave less than 64 px of width or of height are reduced in proportion to leave 64 px
 * (a view smaller than that keeps no margin on that axis): never a negative zone. Never throws.
 */
export function sanitizeInsets(raw?: unknown, view?: Box): SpaceInsets {
  const o: Record<string, unknown> = isRecord(raw) ? raw : {}
  const side = (k: string): number => { const v = o[k]; return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), MAX_SPACE_COORD) : 0 }
  let top = side('top'), right = side('right'), bottom = side('bottom'), left = side('left')
  if (isRecord(view) && finite(view.width) && finite(view.height)) {
    const fit = (a: number, b: number, length: number): [number, number] => {
      const allowed = Math.max(0, Math.floor(length) - MIN_INSET_ZONE)
      const sum = a + b
      if (sum <= allowed) return [a, b]
      const k = allowed / sum
      return [Math.floor(a * k), Math.floor(b * k)]
    }
    ;[left, right] = fit(left, right, view.width)
    ;[top, bottom] = fit(top, bottom, view.height)
  }
  return { top: top + 0, right: right + 0, bottom: bottom + 0, left: left + 0 }
}

// ---- shared helpers (also used by geometry.ts, ops.ts and kind.ts)

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (!isRecord(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

const ELEMENT_ID = /^[A-Za-z0-9_-]{1,32}$/
const LAYOUT_ID = /^[a-z0-9][a-z0-9-]{0,31}$/
export const isElementId = (v: unknown): v is string => typeof v === 'string' && ELEMENT_ID.test(v)
export const isLayoutId = (v: unknown): v is string => typeof v === 'string' && LAYOUT_ID.test(v)
const isName = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 64

const CORNERS: readonly SpaceCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const SIDES: readonly SpaceSide[] = ['left', 'right', 'top', 'bottom']
const ALIGNS: readonly SpaceAlign[] = ['start', 'center', 'end']

export const clampNumber = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
/** Whole px, bounded to ± `MAX_SPACE_COORD`. */
export const coord = (v: number) => clampNumber(Math.round(v), -MAX_SPACE_COORD, MAX_SPACE_COORD)
/** `-0` becomes `0` (JSON and deep equality both say 0). */
const zero = (n: number) => (n === 0 ? 0 : n)

/** A JSON copy of a plain object of at most `max` characters of JSON, else `undefined`. */
export function plainCopy(v: unknown, max: number): Record<string, unknown> | undefined {
  if (!isPlain(v)) return undefined
  try {
    const text = JSON.stringify(v)
    if (text === undefined || text.length > max) return undefined
    const copy = JSON.parse(text)
    return isPlain(copy) ? copy : undefined
  } catch {
    return undefined
  }
}

// ---- profiles

const freezeProfile = (p: SpaceProfile): SpaceProfile => {
  Object.freeze(p.sizes.min)
  Object.freeze(p.sizes.initial)
  if (p.sizes.max) Object.freeze(p.sizes.max)
  Object.freeze(p.sizes)
  return Object.freeze(p)
}
const defaultSizes = (): SpaceSizes => ({ min: { width: 240, height: 160 }, initial: { width: 480, height: 360 } })
const profile = (p: Omit<SpaceProfile, 'sizes'>): SpaceProfile => freezeProfile({ ...p, sizes: defaultSizes() })

export const SPACE_PROFILES: { readonly desktop: SpaceProfile; readonly tablet: SpaceProfile; readonly phone: SpaceProfile; readonly wall: SpaceProfile } = Object.freeze({
  desktop: profile({ id: 'desktop', windows: 'free', columns: 2, edit: 'full', resize: 'live', animated: 8, mounted: 32, contexts: 8, margin: 8, gap: 8, snap: 16, pass: 48 }),
  tablet: profile({ id: 'tablet', windows: 'tiled', columns: 2, edit: 'full', resize: 'frozen', animated: 4, mounted: 16, contexts: 4, margin: 8, gap: 8, snap: 16, pass: 48 }),
  phone: profile({ id: 'phone', windows: 'stack', columns: 1, edit: 'full', resize: 'frozen', animated: 1, mounted: 8, contexts: 2, margin: 0, gap: 0, snap: 16, pass: 48 }),
  wall: profile({ id: 'wall', windows: 'free', columns: 2, edit: 'move', resize: 'live', animated: 8, mounted: 32, contexts: 8, margin: 8, gap: 8, snap: 16, pass: 48 }),
})

const copyProfile = (p: SpaceProfile): SpaceProfile => ({
  ...p,
  sizes: { min: { ...p.sizes.min }, initial: { ...p.sizes.initial }, ...(p.sizes.max ? { max: { ...p.sizes.max } } : {}) },
})

const KEYS = ['id', 'windows', 'columns', 'edit', 'resize', 'animated', 'mounted', 'contexts', 'margin', 'gap', 'snap', 'pass', 'sizes']
const int = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

const boxOf = (v: unknown): Box | null =>
  isRecord(v) && int(v.width, 1, MAX_SPACE_SIZE) && int(v.height, 1, MAX_SPACE_SIZE) ? { width: v.width, height: v.height } : null

/** Reads the valid fields of a layer into `out`; `problems` collects what was ignored. Never throws. */
function apply(out: SpaceProfile, layer: unknown, problems: string[]): void {
  if (layer === null || layer === undefined) return
  if (!isRecord(layer)) { problems.push('a space profile must be an object'); return }
  for (const k of Object.keys(layer)) if (!KEYS.includes(k)) problems.push(`unknown key "${k}"`)
  const v = layer
  if ('id' in v) { if (isName(v.id)) out.id = v.id; else problems.push('id must be a non-empty string of at most 64 characters') }
  if ('windows' in v) { if (oneOf(v.windows, ['free', 'tiled', 'stack'] as const)) out.windows = v.windows; else problems.push('windows must be "free", "tiled" or "stack"') }
  if ('columns' in v) { if (int(v.columns, 1, 6)) out.columns = v.columns; else problems.push('columns must be a whole number from 1 to 6') }
  if ('edit' in v) { if (oneOf(v.edit, ['full', 'move', 'none'] as const)) out.edit = v.edit; else problems.push('edit must be "full", "move" or "none"') }
  if ('resize' in v) { if (oneOf(v.resize, ['live', 'frozen', 'ghost'] as const)) out.resize = v.resize; else problems.push('resize must be "live", "frozen" or "ghost"') }
  // animated and mounted are judged together: animated <= mounted.
  const animated = 'animated' in v ? (int(v.animated, 0, 64) ? v.animated : null) : undefined
  const mounted = 'mounted' in v ? (int(v.mounted, 1, 128) ? v.mounted : null) : undefined
  if (animated === null) problems.push('animated must be a whole number from 0 to 64')
  if (mounted === null) problems.push('mounted must be a whole number from 1 to 128')
  if (animated !== null || mounted !== null) {
    const nextAnimated = animated ?? out.animated
    const nextMounted = mounted ?? out.mounted
    if (animated === undefined && mounted === undefined) { /* nothing given */ }
    else if (nextAnimated <= nextMounted) { out.animated = nextAnimated; out.mounted = nextMounted }
    else problems.push('animated must not be more than mounted')
  }
  if ('contexts' in v) { if (int(v.contexts, 0, 64)) out.contexts = v.contexts; else problems.push('contexts must be a whole number from 0 to 64') }
  for (const k of ['margin', 'gap', 'snap', 'pass'] as const) {
    if (k in v) { if (int(v[k], 0, 200)) out[k] = v[k] as number; else problems.push(`${k} must be a whole number from 0 to 200`) }
  }
  if ('sizes' in v) {
    const s = v.sizes
    if (!isRecord(s)) problems.push('sizes must be { min, initial, max? }')
    else {
      for (const k of ['min', 'initial'] as const) {
        if (k in s) { const b = boxOf(s[k]); if (b) out.sizes[k] = b; else problems.push(`sizes.${k} must be { width, height } of whole numbers from 1 to ${MAX_SPACE_SIZE}`) }
      }
      if ('max' in s) {
        if (s.max === null || s.max === undefined) delete out.sizes.max
        else { const b = boxOf(s.max); if (b) out.sizes.max = b; else problems.push(`sizes.max must be { width, height } of whole numbers from 1 to ${MAX_SPACE_SIZE}`) }
      }
    }
  }
}

/**
 * A complete, fresh profile: the base (a name of `SPACE_PROFILES`, or a partial profile, whose missing fields come from
 * `desktop`; none: `desktop`), then each layer in turn. A layer is a partial profile; null, undefined and invalid
 * fields are ignored. Never throws.
 */
export function resolveSpaceProfile(base?: keyof typeof SPACE_PROFILES | Partial<SpaceProfile> | null, ...layers: unknown[]): SpaceProfile {
  const out = copyProfile(SPACE_PROFILES.desktop)
  const sink: string[] = []
  try {
    if (typeof base === 'string') { if (hasOwn(SPACE_PROFILES, base)) apply(out, SPACE_PROFILES[base], sink) }
    else apply(out, base, sink)
    for (const l of layers) apply(out, l, sink)
  } catch { /* what was read so far stands */ }
  return out
}

/** Readable messages about a layer (`[]` when clean); never throws. */
export function checkSpaceProfile(layer: unknown): string[] {
  const problems: string[] = []
  try { apply(copyProfile(SPACE_PROFILES.desktop), layer, problems) } catch { problems.push('the profile could not be read') }
  return problems
}

/** The space profile of the screen profile of the same name; `null` for `kiosk` (no free page there) and for an unknown name. */
export function spaceProfileFor(screenProfileId: string): SpaceProfile | null {
  return typeof screenProfileId === 'string' && hasOwn(SPACE_PROFILES, screenProfileId) ? copyProfile((SPACE_PROFILES as Record<string, SpaceProfile>)[screenProfileId]!) : null
}

// ---- sizes

/** The profile the rules name, else `desktop`. */
export const profileOf = (rules?: SpaceRules): SpaceProfile => (rules && isRecord(rules.profile) ? (rules.profile as SpaceProfile) : SPACE_PROFILES.desktop)

/**
 * The sizes of a window of this application: what `rules.sizeOf` declares (made consistent: `min` <= `initial` <= `max`,
 * whole px from 1 to 10 000), else the profile's. Never throws.
 */
export function sizesOf(app: string, rules?: SpaceRules): SpaceSizes {
  const fallback = profileOf(rules).sizes
  let declared: unknown
  try { declared = rules && typeof rules.sizeOf === 'function' ? rules.sizeOf(app) : undefined } catch { declared = undefined }
  const base = isRecord(declared) ? declared : isRecord(fallback) ? fallback : SPACE_PROFILES.desktop.sizes
  const fix = (v: unknown, from: Box): Box => {
    const b = isRecord(v) ? v : {}
    return {
      width: finite(b.width) && b.width > 0 ? clampNumber(Math.round(b.width), 1, MAX_SPACE_SIZE) : from.width,
      height: finite(b.height) && b.height > 0 ? clampNumber(Math.round(b.height), 1, MAX_SPACE_SIZE) : from.height,
    }
  }
  const min = fix(base.min, SPACE_PROFILES.desktop.sizes.min)
  const max = isRecord(base.max) ? fix(base.max, { width: MAX_SPACE_SIZE, height: MAX_SPACE_SIZE }) : undefined
  if (max) { max.width = Math.max(max.width, min.width); max.height = Math.max(max.height, min.height) }
  const initial = fix(base.initial, SPACE_PROFILES.desktop.sizes.initial)
  initial.width = clampNumber(initial.width, min.width, max ? max.width : MAX_SPACE_SIZE)
  initial.height = clampNumber(initial.height, min.height, max ? max.height : MAX_SPACE_SIZE)
  return max ? { min, initial, max } : { min, initial }
}

/** The size brought between the `min` and the `max` of `sizes`, in whole px. */
export function clampWindowSize(size: Box, sizes: SpaceSizes): Box {
  const maxW = sizes.max ? sizes.max.width : MAX_SPACE_SIZE
  const maxH = sizes.max ? sizes.max.height : MAX_SPACE_SIZE
  return {
    width: clampNumber(Math.round(size.width), sizes.min.width, Math.max(maxW, sizes.min.width)),
    height: clampNumber(Math.round(size.height), sizes.min.height, Math.max(maxH, sizes.min.height)),
  }
}

// ---- anchors

/** The anchor an element falls back to: from the top left corner of the page, `margin` px in. */
export const fallbackAnchor = (margin: number): SpaceAnchor => ({ to: 'page', corner: 'top-left', x: margin, y: margin })

/** Reads an anchor; `null` when it is absent or invalid (the caller chooses the fallback). Never throws. */
export function parseAnchor(raw: unknown): SpaceAnchor | null {
  if (!isRecord(raw)) return null
  if (raw.to === 'page' || raw.to === 'view') {
    if (!oneOf(raw.corner, CORNERS) || !finite(raw.x) || !finite(raw.y)) return null
    return { to: raw.to, corner: raw.corner, x: zero(coord(raw.x)), y: zero(coord(raw.y)) }
  }
  if (raw.to === 'element') {
    if (!isElementId(raw.id) || !oneOf(raw.side, SIDES) || !oneOf(raw.align, ALIGNS) || !finite(raw.gap) || !finite(raw.offset)) return null
    return { to: 'element', id: raw.id, side: raw.side, align: raw.align, gap: zero(coord(raw.gap)), offset: zero(coord(raw.offset)) }
  }
  return null
}

/** Would anchoring `id` to `target` close a loop in `list` (following the element anchors from `target`)? Also true for `target === id`. */
export function closesLoop(list: readonly SpaceElement[], id: string, target: string): boolean {
  const byId = new Map<string, SpaceElement>()
  for (const e of list) if (!byId.has(e.id)) byId.set(e.id, e)
  let at: string | undefined = target
  for (let i = 0; i <= list.length + 1 && at !== undefined; i++) {
    if (at === id) return true
    const e = byId.get(at)
    at = e && e.at.to === 'element' ? e.at.id : undefined
  }
  return false
}

// ---- reading

function parseSize(v: unknown): number | null {
  return finite(v) && v >= 1 ? Math.min(Math.round(v), MAX_SPACE_SIZE) : null
}

/** One element read on its own (no link to the others is checked: see `mended`); `null` when it is not valid or `rules.knows` refuses it. */
export function parseSpaceElement(raw: unknown, rules: SpaceRules, prof: SpaceProfile): SpaceElement | null {
  if (!isRecord(raw) || !isElementId(raw.id)) return null
  const at = parseAnchor(raw.at) ?? fallbackAnchor(prof.margin)
  let element: SpaceElement
  if (raw.kind === 'window') {
    if (!isName(raw.app)) return null
    const sizes = sizesOf(raw.app, rules)
    const size = clampWindowSize(
      { width: finite(raw.width) ? raw.width : sizes.initial.width, height: finite(raw.height) ? raw.height : sizes.initial.height },
      sizes,
    )
    const w: SpaceWindow = { id: raw.id, at, kind: 'window', app: raw.app, width: size.width, height: size.height }
    if (raw.max === true) w.max = true
    const options = plainCopy(raw.options, MAX_SPACE_OPTIONS_BYTES)
    if (options) w.options = options
    element = w
  } else if (raw.kind === 'zone') {
    if (!isElementId(raw.owner) || !isName(raw.zone)) return null
    element = { id: raw.id, at, kind: 'zone', owner: raw.owner, zone: raw.zone, width: parseSize(raw.width), height: parseSize(raw.height) }
  } else if (raw.kind === 'control') {
    if (!isName(raw.control)) return null
    element = { id: raw.id, at, kind: 'control', control: raw.control, width: parseSize(raw.width), height: parseSize(raw.height) }
  } else return null
  try {
    if (rules.knows && !rules.knows(element)) return null
  } catch { return null }
  return element
}

const maxElementsOf = (rules: SpaceRules): number =>
  finite(rules.maxElements) && rules.maxElements >= 0 ? Math.min(Math.floor(rules.maxElements), MAX_SPACE_ELEMENTS_LIMIT) : MAX_SPACE_ELEMENTS

/**
 * The links between the elements of a list: a zone needs a window of the list for its owner, a single window is `max`
 * (the one in front), an anchor to an absent element, to itself or that closes a loop is replaced by the fallback.
 * Returns fresh elements.
 */
export function mended(list: readonly SpaceElement[], margin: number): SpaceElement[] {
  const windows = new Set(list.filter((e) => e.kind === 'window').map((e) => e.id))
  let kept = list.filter((e) => e.kind !== 'zone' || windows.has(e.owner))
  const front = [...kept].reverse().find((e) => e.kind === 'window' && e.max === true)
  kept = kept.map((e) => {
    if (e.kind === 'window' && e.max === true && e !== front) { const { max: _off, ...rest } = e; return rest as SpaceWindow }
    return e
  })
  const ids = new Set(kept.map((e) => e.id))
  const out: SpaceElement[] = []
  const loopFrom = new Map<string, string>()
  for (const e of kept) {
    let at = e.at
    if (at.to === 'element') {
      const target = at.id
      let loops = false
      let cur: string | undefined = target
      for (let i = 0; i <= kept.length + 1 && cur !== undefined; i++) {
        if (cur === e.id) { loops = true; break }
        cur = loopFrom.get(cur)
      }
      if (!ids.has(target) || loops) at = fallbackAnchor(margin)
      else loopFrom.set(e.id, target)
    }
    const next = at === e.at ? e : ({ ...e, at } as SpaceElement)
    out.push(next)
  }
  return out
}

/** A list read on its own: each element, the first of an id wins, at most `max` elements, then `mended`. */
function parseList(raw: unknown, rules: SpaceRules, prof: SpaceProfile): SpaceElement[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const list: SpaceElement[] = []
  const max = maxElementsOf(rules)
  for (const entry of raw.slice(0, 2000)) {
    const e = parseSpaceElement(entry, rules, prof)
    if (!e || seen.has(e.id)) continue
    seen.add(e.id)
    list.push(e)
  }
  return mended(list.slice(0, max), prof.margin)
}

export const emptySpace = (): SpacePage => ({ v: 1, elements: [] })

const encoder = new TextEncoder()
const bytesOf = (page: SpacePage): number => encoder.encode(JSON.stringify(page)).length

const withoutOptions = (list: readonly SpaceElement[]): SpaceElement[] =>
  list.map((e) => { if (e.kind === 'window' && e.options) { const { options: _o, ...rest } = e; return rest as SpaceWindow } return e })

/**
 * Reads a payload that comes from outside (a server, a file, a saved setting): the `data` of a page of kind `space`.
 * Whatever the input the result is a fresh, valid `SpacePage`; never throws; cleaning it again changes nothing.
 * Anything but `{ v: 1 }` is an empty page. Per list: ids of `[A-Za-z0-9_-]{1,32}`, the first of a repeated id wins;
 * names (`app`, `owner`, `zone`, `control`) of 1 to 64 characters; whole px; windows brought between the sizes of
 * `rules.sizeOf(app)` (else the profile's); a bad anchor is the fallback (`page`, top left, `margin` px in), also an
 * anchor to an absent element, to itself or that closes a loop (the first to close it is the one replaced); a zone with
 * no window as owner, a window with no `app` and what `rules.knows` refuses are removed; one `max` window (the front
 * one); at most `rules.maxElements` (the last ones are removed). `layouts`: at most 8 keys of
 * `[a-z0-9][a-z0-9-]{0,31}`, each a list cleaned the same way (a value that is not a list is removed). Over
 * `rules.maxBytes` of JSON: the `options` go first, then the `layouts`, then the last elements.
 */
export function sanitizeSpace(raw: unknown, rules: SpaceRules = {}): SpacePage {
  try {
    const r: SpaceRules = isRecord(rules) ? rules : {}
    if (!isRecord(raw) || raw.v !== 1) return emptySpace()
    const prof = profileOf(r)
    const page: SpacePage = { v: 1, elements: parseList(raw.elements, r, prof) }
    if (isRecord(raw.layouts)) {
      const layouts: Record<string, SpaceElement[]> = {}
      let n = 0
      for (const key of Object.keys(raw.layouts)) {
        if (n >= MAX_SPACE_LAYOUTS) break
        const list = (raw.layouts as Record<string, unknown>)[key]
        if (!isLayoutId(key) || !Array.isArray(list)) continue
        layouts[key] = parseList(list, r, prof)
        n++
      }
      if (n > 0) page.layouts = layouts
    }
    if (raw.overlap === false) page.overlap = false

    const limit = finite(r.maxBytes) && r.maxBytes >= 0 ? Math.floor(r.maxBytes) : MAX_SPACE_BYTES
    if (bytesOf(page) <= limit) return page
    // Too long: the options, then the layouts, then the last elements.
    page.elements = withoutOptions(page.elements)
    if (page.layouts) page.layouts = Object.fromEntries(Object.entries(page.layouts).map(([k, l]) => [k, withoutOptions(l)]))
    if (bytesOf(page) <= limit) return page
    delete page.layouts
    let elements = page.elements
    while (bytesOf({ ...page, elements }) > limit && elements.length > 0) elements = mended(elements.slice(0, -1), prof.margin)
    page.elements = elements
    return page
  } catch {
    return emptySpace()
  }
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (isRecord(v)) {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

/** Same content, whatever the order of the keys (deep equality). Never throws. */
export function sameSpace(a: SpacePage, b: SpacePage): boolean {
  if (a === b) return true
  try { return canonical(a) === canonical(b) } catch { return false }
}
/** Same list of elements, in the same order. */
export function sameElements(a: readonly SpaceElement[], b: readonly SpaceElement[]): boolean {
  if (a === b) return true
  try { return canonical(a) === canonical(b) } catch { return false }
}

/** Is there a list of its own for this screen profile? */
export function hasOwnLayout(page: SpacePage, profileId: string): boolean {
  return isRecord(page) && isRecord(page.layouts) && hasOwn(page.layouts, profileId) && Array.isArray(page.layouts[profileId])
}

/** The list of the profile when the page has one of its own, else the reference list `page.elements`. */
export function layoutOf(page: SpacePage, profileId: string): SpaceElement[] {
  return hasOwnLayout(page, profileId) ? page.layouts![profileId]! : Array.isArray(page?.elements) ? page.elements : []
}

