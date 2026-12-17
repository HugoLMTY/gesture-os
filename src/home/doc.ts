// The document of a home screen and the pure operations on it: pages of tiles, app pages, backdrops. No DOM, no state,
// no clock, nothing throws. Every operation returns a new document (the same one, untouched, when it cannot be done).
import { isAppId } from '../apps/profile.ts'
import {
  clampTile, firstFreeSpot, sanitizeGrid, transposed, transposedRange, usedRows,
  type GridLimits, type GridTile,
} from '../grid/geometry.ts'
import type { PageDef } from '../pages/core.ts'

export interface HomeTile extends GridTile {
  /** `app`: opens the application `ref`. `widget`: something the host draws, named by `ref`. */
  type: 'app' | 'widget'
  ref: string
  options?: Record<string, unknown>
}

export interface HomePage extends PageDef {
  /** Open: another type of page is declared in `rules.kinds`. */
  kind: 'grid' | 'app' | (string & {})
  /** The payload of a declared type of page. */
  data?: unknown
  /** Page `app`: the application shown full screen. */
  app?: string
  /** Page `grid`: an application drawn behind the tiles. */
  backdrop?: string
  /** In cells of the portrait grid. */
  tiles: HomeTile[]
  /** The layout of a landscape screen, in cells of the landscape grid. Absent: the portrait layout transposed. */
  landscape?: HomeTile[]
}

export interface HomeDoc { v: 1; pages: HomePage[] }

/** What a declared type of page knows how to do with its `data`. All three are optional. */
export interface HomeKind {
  sanitize?(data: unknown): unknown
  /** Takes the element out of `data`; gives the tile that stands for it. `null`: refused. */
  take?(data: unknown, tile: string): { data: unknown; tile: HomeTile } | null
  /** Adds the tile to `data`. `null`: refused. */
  put?(data: unknown, tile: HomeTile): unknown | null
}

export interface HomeRules {
  /** The grid, in portrait. */
  limits: GridLimits
  /**
   * The grid of a landscape screen, when it is not `limits` seen sideways (`landscapeLimits`, the default): a bound that
   * follows the screen and not the grid ("never taller than a third of the screen") does not transpose. With it, a page
   * with no landscape layout of its own shows its portrait tiles transposed, each brought into this grid (`tilesInView`
   * with the rules); the document keeps them as they are.
   */
  landscape?: GridLimits
  /** `false`: the tile is removed. */
  knows?(tile: HomeTile): boolean
  /** A `ref` at most once per page (and per layout). */
  uniqueRef?: boolean
  /** Default 24. */
  maxPages?: number
  /** Types of page besides `grid` and `app`. */
  kinds?: Record<string, HomeKind>
}

export const MAX_HOME_PAGES = 24
export const MAX_TILE_OPTIONS_BYTES = 4096
export const MAX_PAGE_DATA_BYTES = 16384
const PAGE_ID = /^[A-Za-z0-9_-]{1,32}$/
const MAX_TEXT = 200
const MAX_REF = 128
const MAX_KIND = 32

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (!isRecord(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/** A JSON copy, or `undefined` when the value is not JSON or longer than `max` characters. */
function jsonCopy(v: unknown, max: number): { value: unknown } | undefined {
  try {
    const text = JSON.stringify(v)
    if (text === undefined || text.length > max) return undefined
    return { value: JSON.parse(text) }
  } catch {
    return undefined
  }
}

/** The limits of the same grid seen sideways: columns and rows swapped, the allowed sizes transposed. */
export function landscapeLimits(limits: GridLimits): GridLimits {
  const sizeOf = limits.sizeOf
  return {
    columns: limits.rows,
    rows: limits.columns,
    ...(sizeOf ? { sizeOf: (id: string) => transposedRange(sizeOf(id)) } : {}),
  }
}

const sidewaysOf = new WeakMap<HomeRules, { from: GridLimits; limits: GridLimits }>()

/** The grid of a landscape screen under these rules: `rules.landscape`, else `rules.limits` seen sideways (the same object for the same rules). */
export function landscapeOf(rules: HomeRules): GridLimits {
  if (rules.landscape) return rules.landscape
  let kept = sidewaysOf.get(rules)
  if (!kept || kept.from !== rules.limits) { kept = { from: rules.limits, limits: landscapeLimits(rules.limits) }; sidewaysOf.set(rules, kept) }
  return kept.limits
}

// ---- reading

function tilesOf(input: unknown, limits: GridLimits, rules: HomeRules): HomeTile[] {
  if (!Array.isArray(input)) return []
  const meta = new Map<string, HomeTile>()
  const refs = new Set<string>()
  const candidates: GridTile[] = []
  for (const raw of input.slice(0, 2000)) {
    if (!isRecord(raw)) continue
    const { id, col, row, width, height } = raw
    if (typeof id !== 'string' || id === '' || id.length > 128 || meta.has(id)) continue
    if (![col, row, width, height].every(finite)) continue
    const ref = typeof raw.ref === 'string' && raw.ref !== '' && raw.ref.length <= MAX_REF ? raw.ref : id
    const tile: HomeTile = {
      id, col: col as number, row: row as number, width: width as number, height: height as number,
      type: raw.type === 'app' ? 'app' : 'widget',
      ref,
    }
    if (isPlain(raw.options)) {
      const copy = jsonCopy(raw.options, MAX_TILE_OPTIONS_BYTES)
      if (copy && isPlain(copy.value)) tile.options = copy.value
    }
    try {
      if (rules.knows && !rules.knows(tile)) continue
    } catch { continue }
    if (rules.uniqueRef) {
      if (refs.has(ref)) continue
      refs.add(ref)
    }
    meta.set(id, tile)
    candidates.push({ id, col: tile.col, row: tile.row, width: tile.width, height: tile.height })
  }
  const placed = sanitizeGrid(candidates, limits)
  return placed.map((g) => ({ ...meta.get(g.id)!, col: g.col, row: g.row, width: g.width, height: g.height }))
}

function pageOf(raw: unknown, rules: HomeRules, landscape: GridLimits): HomePage | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !PAGE_ID.test(raw.id)) return null
  const kind = typeof raw.kind === 'string' && raw.kind !== '' ? raw.kind : 'grid'
  if (kind.length > MAX_KIND) return null
  const custom = kind !== 'grid' && kind !== 'app'
  const hooks = custom && rules.kinds && hasOwn(rules.kinds, kind) && isRecord(rules.kinds[kind]) ? rules.kinds[kind]! : null
  if (custom && !hooks) return null
  const page: HomePage = { id: raw.id, kind, tiles: [] }
  if (typeof raw.name === 'string' && raw.name !== '' && raw.name.length <= MAX_TEXT) page.name = raw.name
  if (typeof raw.icon === 'string' && raw.icon !== '' && raw.icon.length <= MAX_TEXT) page.icon = raw.icon
  if (raw.on === false) page.on = false
  if (kind === 'app') {
    if (!isAppId(raw.app)) return null
    page.app = raw.app
    return page
  }
  page.tiles = tilesOf(raw.tiles, rules.limits, rules)
  if (Array.isArray(raw.landscape)) page.landscape = tilesOf(raw.landscape, landscape, rules)
  if (kind === 'grid' && isAppId(raw.backdrop)) page.backdrop = raw.backdrop
  if (custom && raw.data !== undefined) {
    let data: unknown
    try {
      data = typeof hooks!.sanitize === 'function' ? hooks!.sanitize(raw.data) : jsonCopy(raw.data, MAX_PAGE_DATA_BYTES)?.value
    } catch { data = undefined }
    if (data !== undefined) page.data = data
  }
  return page
}

/**
 * Reads a document that comes from outside (a server, a file, a saved setting): `{ v, pages }` or an array of pages.
 * Whatever the input the result is valid for `rules`. Never throws. Pages: ids of `[A-Za-z0-9_-]{1,32}`, the first of
 * a repeated id wins, at most `maxPages`; a page `app` with no (valid) application, and a page of a type that
 * `rules.kinds` does not declare, are dropped. Tiles go through `sanitizeGrid` (portrait limits; `landscape` with
 * `landscapeOf(rules)`), `type` is `widget` unless `app`, `ref` defaults to the id, `options` is kept when it is a plain
 * object of at most 4 KB of JSON.
 */
export function sanitizeHome(raw: unknown, rules: HomeRules): HomeDoc {
  const out: HomeDoc = { v: 1, pages: [] }
  try {
    const list = Array.isArray(raw) ? raw : isRecord(raw) && Array.isArray(raw.pages) ? raw.pages : []
    const max = finite(rules.maxPages) && rules.maxPages >= 0 ? Math.floor(rules.maxPages) : MAX_HOME_PAGES
    const sideways = landscapeOf(rules)
    const seen = new Set<string>()
    for (const entry of list.slice(0, 1000)) {
      if (out.pages.length >= max) break
      const page = pageOf(entry, rules, sideways)
      if (!page || seen.has(page.id)) continue
      seen.add(page.id)
      out.pages.push(page)
    }
  } catch { /* the document stays what was read so far */ }
  return out
}

// ---- the view

const autoTiles = new WeakMap<HomeTile[], HomeTile[]>()
const fittedTiles = new WeakMap<GridLimits, WeakMap<HomeTile[], HomeTile[]>>()

/** The tile brought into the grid (`clampTile`); itself when it already fits. */
function fitted(tile: HomeTile, limits: GridLimits): HomeTile {
  const c = clampTile(tile, limits)
  return c.col === tile.col && c.row === tile.row && c.width === tile.width && c.height === tile.height ? tile : { ...tile, ...c }
}

/**
 * The tiles a screen shows: the portrait ones, or on a landscape screen the page's own layout, else the portrait one
 * transposed (the same array until the page changes). With `rules` that give their own landscape grid
 * (`rules.landscape`), each transposed tile is brought into it (`clampTile`: a tile too tall once sideways is shown
 * shorter); tiles only move apart that way, unless that grid asks for a larger minimum than the tile has. The
 * operations (`withTile`, `movedTile`...) work on the layout as it is kept, so without that fitting.
 */
export function tilesInView(page: HomePage, landscape: boolean, rules?: HomeRules): HomeTile[] {
  if (page.kind === 'app') return []
  if (!landscape) return page.tiles
  if (page.landscape) return page.landscape
  let sideways = autoTiles.get(page.tiles)
  if (!sideways) { sideways = page.tiles.map((t) => transposed(t)); autoTiles.set(page.tiles, sideways) }
  const limits = rules?.landscape
  if (!limits) return sideways
  let byTiles = fittedTiles.get(limits)
  if (!byTiles) { byTiles = new WeakMap(); fittedTiles.set(limits, byTiles) }
  let shown = byTiles.get(sideways)
  if (!shown) { shown = sideways.map((t) => fitted(t, limits)); byTiles.set(sideways, shown) }
  return shown
}

// ---- operations

const indexOfPage = (doc: HomeDoc, id: string) => doc.pages.findIndex((p) => p.id === id)
const withPageAt = (doc: HomeDoc, i: number, page: HomePage): HomeDoc => ({ v: 1, pages: doc.pages.map((p, j) => (j === i ? page : p)) })
const holdsTiles = (page: HomePage) => page.kind !== 'app'

/** The page with the tiles of its view replaced. The landscape view of a page with no layout of its own is its portrait
 *  layout seen sideways: the edit is written there, transposed back, and the page stays automatic. */
function retiled(page: HomePage, tiles: HomeTile[], landscape: boolean): HomePage {
  if (!landscape) return { ...page, tiles }
  if (page.landscape) return { ...page, landscape: tiles }
  return { ...page, tiles: tiles.map((t) => transposed(t)) }
}

/** Puts the tile on the page: replaces the one with its id, else adds it last. `landscape`: the tile is in cells of the
 *  landscape view; it goes to the page's own landscape layout when it has one, else to the portrait layout, transposed
 *  back (the page stays automatic: `withOwnLandscape` is the only way to a layout of its own). Geometry is the caller's:
 *  the grid resolved it. */
export function withTile(doc: HomeDoc, page: string, tile: HomeTile, landscape = false): HomeDoc {
  const i = indexOfPage(doc, page)
  const p = doc.pages[i]
  if (!p || !holdsTiles(p) || !isRecord(tile) || typeof tile.id !== 'string' || tile.id === '') return doc
  const view = tilesInView(p, landscape)
  const at = view.findIndex((t) => t.id === tile.id)
  const next = at < 0 ? [...view, tile] : view.map((t, j) => (j === at ? tile : t))
  return withPageAt(doc, i, retiled(p, next, landscape))
}

/** Takes the tile off the page's view (in landscape: off its own landscape layout, else off the portrait one); the document itself when it is not there. */
export function withoutTile(doc: HomeDoc, page: string, tile: string, landscape = false): HomeDoc {
  const i = indexOfPage(doc, page)
  const p = doc.pages[i]
  if (!p || !holdsTiles(p)) return doc
  const view = tilesInView(p, landscape)
  if (!view.some((t) => t.id === tile)) return doc
  return withPageAt(doc, i, retiled(p, view.filter((t) => t.id !== tile), landscape))
}

/** Replaces the page with the same id (keeping its place unless `index` says otherwise), else inserts it at `index` (default last). */
export function withPage(doc: HomeDoc, page: HomePage, index?: number): HomeDoc {
  if (!isRecord(page) || typeof page.id !== 'string' || !PAGE_ID.test(page.id)) return doc
  const from = indexOfPage(doc, page.id)
  const rest = doc.pages.filter((p) => p.id !== page.id)
  const want = finite(index) ? index : from >= 0 ? from : rest.length
  const at = Math.min(Math.max(Math.round(want), 0), rest.length)
  return { v: 1, pages: [...rest.slice(0, at), page, ...rest.slice(at)] }
}

export function withoutPage(doc: HomeDoc, page: string): HomeDoc {
  if (indexOfPage(doc, page) < 0) return doc
  return { v: 1, pages: doc.pages.filter((p) => p.id !== page) }
}

/** Moves a page to rank `to` among all the pages of the document (hidden ones included), clamped. */
export function movedPage(doc: HomeDoc, page: string, to: number): HomeDoc {
  const from = indexOfPage(doc, page)
  if (from < 0 || !finite(to)) return doc
  const at = Math.min(Math.max(Math.round(to), 0), doc.pages.length - 1)
  if (at === from) return doc
  const rest = doc.pages.filter((p) => p.id !== page)
  return { v: 1, pages: [...rest.slice(0, at), doc.pages[from]!, ...rest.slice(at)] }
}

const kindOf = (rules: HomeRules | undefined, page: HomePage): HomeKind | null =>
  rules?.kinds && hasOwn(rules.kinds, page.kind) && isRecord(rules.kinds[page.kind]) ? rules.kinds[page.kind]! : null

/**
 * Moves a tile to another page, to the first free place there. Between two `grid` pages with `rules` the tile is brought
 * into the allowed sizes first and nothing moves if there is no room; without `rules` the grid is taken from the tiles
 * (its used width, one row more than the used rows), so a place always exists. A tile whose id (or, with `uniqueRef`, ref)
 * is already on the destination is not moved. `landscape` says which view is edited, on both pages: a page with a landscape
 * layout of its own changes there only, a page without one changes in its portrait layout (which is what it shows
 * sideways). A page of a declared type has no tile for its elements: its `take(data, tile)` gives the tile, the
 * destination's `put(data, tile)` takes it instead of a free place. With no `rules`, a type without the hook, a page `app`,
 * or a hook that refuses (or throws), the document comes back unchanged.
 */
export function movedTile(doc: HomeDoc, from: string, tile: string, to: string, landscape = false, rules?: HomeRules): HomeDoc {
  if (from === to) return doc
  const fi = indexOfPage(doc, from)
  const ti = indexOfPage(doc, to)
  const src = doc.pages[fi]
  const dst = doc.pages[ti]
  if (!src || !dst || src.kind === 'app' || dst.kind === 'app') return doc
  const guard = <T>(fn: () => T): T | null => { try { return fn() } catch { return null } }

  // 1. what leaves the source
  let moving: HomeTile | undefined
  let nextSrc: HomePage
  if (src.kind === 'grid') {
    const view = tilesInView(src, landscape)
    moving = view.find((t) => t.id === tile)
    if (!moving) return doc
    nextSrc = retiled(src, view.filter((t) => t.id !== tile), landscape)
  } else {
    const hook = kindOf(rules, src)
    if (!hook || typeof hook.take !== 'function') return doc
    const taken = guard(() => hook.take!(src.data, tile))
    if (!taken || !isRecord(taken.tile)) return doc
    moving = taken.tile
    nextSrc = { ...src }
    if (taken.data === undefined) delete nextSrc.data
    else nextSrc.data = taken.data
  }

  // 2. what arrives
  let nextDst: HomePage
  if (dst.kind === 'grid') {
    const view = tilesInView(dst, landscape)
    if (view.some((t) => t.id === moving.id || (rules?.uniqueRef && t.ref === moving.ref))) return doc
    const limits = rules ? (landscape ? landscapeOf(rules) : rules.limits) : null
    let placed: HomeTile
    if (limits) {
      const fit = clampTile(moving, limits)
      const spot = firstFreeSpot(view, fit, limits)
      if (!spot) return doc
      placed = { ...moving, ...spot, width: fit.width, height: fit.height }
    } else {
      const columns = Math.max(moving.width, ...view.map((t) => t.col + t.width))
      const inferred: GridLimits = { columns, rows: usedRows(view) + moving.height }
      const spot = firstFreeSpot(view, moving, inferred)
      if (!spot) return doc
      placed = { ...moving, ...spot }
    }
    nextDst = retiled(dst, [...view, placed], landscape)
  } else {
    const hook = kindOf(rules, dst)
    if (!hook || typeof hook.put !== 'function') return doc
    const data = guard(() => hook.put!(dst.data, moving))
    if (data === null || data === undefined) return doc
    nextDst = { ...dst, data }
  }

  return { v: 1, pages: doc.pages.map((p, j) => (j === fi ? nextSrc : j === ti ? nextDst : p)) }
}

/** The page gets a layout of its own for landscape screens, starting from what the automatic one shows: the portrait
 *  layout transposed and, with `rules` that give their own landscape grid, brought into it (nothing moves on screen). */
export function withOwnLandscape(doc: HomeDoc, page: string, rules?: HomeRules): HomeDoc {
  const i = indexOfPage(doc, page)
  const p = doc.pages[i]
  if (!p || !holdsTiles(p) || p.landscape) return doc
  return withPageAt(doc, i, { ...p, landscape: tilesInView(p, true, rules).map((t) => ({ ...t })) })
}

/** The page goes back to following the portrait layout on a landscape screen. */
export function withAutoLandscape(doc: HomeDoc, page: string): HomeDoc {
  const i = indexOfPage(doc, page)
  const p = doc.pages[i]
  if (!p || !p.landscape) return doc
  const { landscape: _own, ...rest } = p
  return withPageAt(doc, i, rest as HomePage)
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (isRecord(v)) {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

/** Same document: same pages in the same order with the same content, whatever the order of the keys. */
export function sameHome(a: HomeDoc, b: HomeDoc): boolean {
  if (a === b) return true
  try { return canonical(a) === canonical(b) } catch { return false }
}
