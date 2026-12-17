// Pure operations on a free page and the ceilings of what runs. Every operation gives a new page, or the same reference
// when nothing changes (or cannot be done). `o.layout` is the id of the screen profile whose own list is edited; absent,
// or with no list of its own for that profile, the edit is made on `page.elements`.
import type { Box, Rect } from '../panels/geometry.ts'
import { nearestAnchor, type SpaceResolved } from './geometry.ts'
import {
  SPACE_PROFILES, clampWindowSize, closesLoop, fallbackAnchor, finite, hasOwnLayout, isLayoutId, isRecord, parseAnchor,
  parseSpaceElement, sameElements, clampNumber, isElementId, isPlain, plainCopy, MAX_SPACE_ELEMENTS, MAX_SPACE_ELEMENTS_LIMIT, MAX_SPACE_OPTIONS_BYTES, type SpaceWindow, sanitizeSpace, sizesOf, MAX_SPACE_LAYOUTS, MAX_SPACE_SIZE, profileOf,
  type SpaceAnchor, type SpaceElement, type SpaceLayer, type SpacePage, type SpaceProfile, type SpaceRules,
} from './model.ts'

export interface SpaceEditOptions { layout?: string }

const usable = (page: SpacePage): boolean => isRecord(page) && Array.isArray(page.elements)

const listOf = (page: SpacePage, o?: SpaceEditOptions): SpaceElement[] =>
  o && o.layout !== undefined && hasOwnLayout(page, o.layout) ? page.layouts![o.layout]! : page.elements

/** The page with the edited list replaced; the page itself when the list is the same. */
function withList(page: SpacePage, o: SpaceEditOptions | undefined, list: SpaceElement[]): SpacePage {
  if (sameElements(listOf(page, o), list)) return page
  if (o && o.layout !== undefined && hasOwnLayout(page, o.layout)) return { ...page, layouts: { ...page.layouts, [o.layout]: list } }
  return { ...page, elements: list }
}

/** The layer an element is on: that of the end of its chain of anchors. */
function layerIn(list: readonly SpaceElement[], e: SpaceElement): SpaceLayer {
  const byId = new Map(list.map((x) => [x.id, x] as const))
  let cur: SpaceElement | undefined = e
  for (let i = 0; i <= list.length && cur; i++) {
    if (cur.at.to !== 'element') return cur.at.to
    cur = byId.get(cur.at.id)
  }
  return 'page'
}

/** Is `at` an anchor this list can hold for `id`: valid, and an element anchor towards another element of the list that closes no loop. */
function holdable(list: readonly SpaceElement[], id: string, raw: unknown): SpaceAnchor | null {
  const at = parseAnchor(raw)
  if (!at) return null
  if (at.to === 'element' && (!list.some((e) => e.id === at.id) || closesLoop(list, id, at.id))) return null
  return at
}

const withMaxOff = (e: SpaceElement): SpaceElement => {
  if (e.kind !== 'window' || e.max !== true) return e
  const { max: _max, ...rest } = e
  return rest
}

/**
 * Puts the element in front of the list, or replaces the one with its id where it is. The element is read like
 * `sanitizeSpace` reads one (sizes bounded by `o.rules`); the page itself when it is not valid, when its anchor is not
 * valid or points to an absent element, itself or in a loop, or when a zone's `owner` is not a window of the list. A `max`
 * window turns the others' `max` off.
 */
export function withElement(page: SpacePage, element: SpaceElement, o: SpaceEditOptions & { rules?: SpaceRules } = {}): SpacePage {
  if (!usable(page) || !isRecord(element)) return page
  const list = listOf(page, o)
  const read = parseSpaceElement(element, o.rules ?? {}, profileOf(o.rules))
  if (!read) return page
  const rest = list.filter((e) => e.id !== read.id)
  const at = holdable(rest.concat(read), read.id, element.at)
  if (!at) return page
  if (read.kind === 'zone' && !rest.some((e) => e.kind === 'window' && e.id === read.owner)) return page
  const next: SpaceElement = { ...read, at }
  const index = list.findIndex((e) => e.id === read.id)
  const base = next.kind === 'window' && next.max === true ? list.map(withMaxOff) : list
  return withList(page, o, index >= 0 ? base.map((e, i) => (i === index ? next : e)) : [...base, next])
}

/**
 * Removes an element; removing a window removes its zones. What was anchored to a removed element takes the anchor
 * `nearestAnchor` gives its present rectangle (`o.rects`, `o.view`) on the layer it had, else the fallback of
 * `sanitizeSpace`. The page itself when the id is absent.
 */
export function withoutElement(page: SpacePage, id: string, o: SpaceEditOptions & { rects?: Readonly<Record<string, Rect>>; view?: Box } = {}): SpacePage {
  if (!usable(page)) return page
  const list = listOf(page, o)
  const target = list.find((e) => e.id === id)
  if (!target) return page
  const gone = new Set<string>([id])
  if (target.kind === 'window') for (const e of list) if (e.kind === 'zone' && e.owner === id) gone.add(e.id)
  const next: SpaceElement[] = []
  for (const e of list) {
    if (gone.has(e.id)) continue
    if (e.at.to === 'element' && gone.has(e.at.id)) {
      const rect = o.rects ? o.rects[e.id] : undefined
      const view = o.view
      const at = rect && view && finite(view.width) && finite(view.height) ? nearestAnchor(rect, view, layerIn(list, e)) : fallbackAnchor(SPACE_PROFILES.desktop.margin)
      next.push({ ...e, at } as SpaceElement)
    } else next.push(e)
  }
  return withList(page, o, next)
}

/** Holds the element by another anchor. The page itself when the id is absent or the anchor is not valid, points to an absent element, itself or closes a loop. */
export function movedElement(page: SpacePage, id: string, at: SpaceAnchor, o: SpaceEditOptions = {}): SpacePage {
  if (!usable(page)) return page
  const list = listOf(page, o)
  const index = list.findIndex((e) => e.id === id)
  if (index < 0) return page
  const held = holdable(list, id, at)
  if (!held) return page
  return withList(page, o, list.map((e, i) => (i === index ? ({ ...e, at: held } as SpaceElement) : e)))
}

/**
 * Gives the element a size in px. A window is brought between the sizes its application declares (`o.rules.sizeOf`, else the
 * profile's); a zone or a control takes it as it is (1 to 10 000). The page itself when nothing changes or the size is not a number.
 */
export function resizedElement(page: SpacePage, id: string, size: Box, o: SpaceEditOptions & { rules?: SpaceRules } = {}): SpacePage {
  if (!usable(page) || !isRecord(size) || !finite(size.width) || !finite(size.height)) return page
  const list = listOf(page, o)
  const index = list.findIndex((e) => e.id === id)
  const e = list[index]
  if (!e) return page
  let next: SpaceElement
  if (e.kind === 'window') {
    const s = clampWindowSize(size, sizesOf(e.app, o.rules))
    next = { ...e, width: s.width, height: s.height }
  } else {
    const fit = (n: number) => Math.min(Math.max(Math.round(n), 1), MAX_SPACE_SIZE)
    next = { ...e, width: fit(size.width), height: fit(size.height) }
  }
  return withList(page, o, list.map((x, i) => (i === index ? next : x)))
}

/** Brings the element to the front; a window brings its zones with it, in their order, in front of it. */
export function raised(page: SpacePage, id: string, o: SpaceEditOptions = {}): SpacePage {
  if (!usable(page)) return page
  const list = listOf(page, o)
  const e = list.find((x) => x.id === id)
  if (!e) return page
  const zones = e.kind === 'window' ? list.filter((z) => z.kind === 'zone' && z.owner === id) : []
  const rest = list.filter((x) => x !== e && !zones.includes(x))
  return withList(page, o, [...rest, e, ...zones])
}

/**
 * Puts the element at place `index` among the elements of its kind (windows among windows, zones among zones, controls among
 * controls), the others keeping their relative order and the places of the other kinds staying where they are. `index` is
 * brought between 0 and the last place. The page itself when nothing changes, when `index` is not a whole number or the id is absent.
 */
export function reordered(page: SpacePage, id: string, index: number, o: SpaceEditOptions = {}): SpacePage {
  if (!usable(page) || !finite(index)) return page
  const list = listOf(page, o)
  const e = list.find((x) => x.id === id)
  if (!e) return page
  const places: number[] = []
  list.forEach((x, i) => { if (x.kind === e.kind) places.push(i) })
  const same = places.map((i) => list[i]!).filter((x) => x !== e)
  same.splice(clampNumber(Math.floor(index), 0, same.length), 0, e)
  const next = list.slice()
  places.forEach((at, k) => { next[at] = same[k]! })
  return withList(page, o, next)
}

const CASCADE = 24
const CASCADE_STEPS = 8

/**
 * A new window for `app`, not yet in the page: the id `o.id` when valid and free (in the reference list and in every list of its
 * own), else the first free `w-<n>`; the size `o.size` (else the `initial` of the application, `o.rules.sizeOf`, else the
 * profile's) brought between the application's sizes; in cascade from the top left of the page (`margin` + 24 px a window, eight
 * steps); `o.options` when plain JSON of at most 4 KB. `null` when `app` is not a name, or when the list (`o.layout`, else
 * `page.elements`) holds `rules.maxElements` elements already. Pass it to `withElement` to put it in the page.
 */
export function newWindow(page: SpacePage, app: string, o: { id?: string; size?: Box; options?: Record<string, unknown>; rules?: SpaceRules; layout?: string } = {}): SpaceWindow | null {
  if (!usable(page) || typeof app !== 'string' || app.length < 1 || app.length > 64) return null
  const opt = isRecord(o) ? o : {}
  const rules: SpaceRules = isRecord(opt.rules) ? opt.rules : {}
  const list = listOf(page, opt)
  const max = finite(rules.maxElements) && rules.maxElements >= 0 ? Math.min(Math.floor(rules.maxElements), MAX_SPACE_ELEMENTS_LIMIT) : MAX_SPACE_ELEMENTS
  if (list.length >= max) return null
  const taken = new Set<string>()
  for (const l of [page.elements, ...(isRecord(page.layouts) ? Object.values(page.layouts) : [])]) for (const e of Array.isArray(l) ? l : []) taken.add(e.id)
  let id = isElementId(opt.id) && !taken.has(opt.id) ? opt.id : ''
  for (let n = 1; !id; n++) if (!taken.has(`w-${n}`)) id = `w-${n}`
  const sizes = sizesOf(app, rules)
  const want = isRecord(opt.size) && finite(opt.size.width) && finite(opt.size.height) ? opt.size : sizes.initial
  const size = clampWindowSize(want, sizes)
  const margin = profileOf(rules).margin ?? SPACE_PROFILES.desktop.margin
  const k = list.filter((e) => e.kind === 'window').length % CASCADE_STEPS
  const window: SpaceWindow = {
    id, kind: 'window', app, width: size.width, height: size.height,
    at: { to: 'page', corner: 'top-left', x: margin + CASCADE * k, y: margin + CASCADE * k },
  }
  const options = isPlain(opt.options) ? plainCopy(opt.options, MAX_SPACE_OPTIONS_BYTES) : undefined
  if (options) window.options = options
  return window
}

/** Maximises a window (the others' `max` goes off) or restores it. Windows only; the page itself for another element. */
export function withMax(page: SpacePage, id: string, on: boolean, o: SpaceEditOptions = {}): SpacePage {
  if (!usable(page)) return page
  const list = listOf(page, o)
  const e = list.find((x) => x.id === id)
  if (!e || e.kind !== 'window') return page
  const next = list.map((x) => (x === e ? (on ? ({ ...e, max: true } as SpaceElement) : withMaxOff(e)) : on ? withMaxOff(x) : x))
  return withList(page, o, next)
}

/** Moves the element to the other layer without moving it on screen: the anchor of `rect` (its present rectangle) in `view` on `to`. */
export function withPin(page: SpacePage, id: string, to: SpaceLayer, rect: Rect, view: Box, o: SpaceEditOptions = {}): SpacePage {
  if (!usable(page) || (to !== 'page' && to !== 'view') || !isRecord(rect) || !isRecord(view)) return page
  if (![rect.x, rect.y, rect.width, rect.height, view.width, view.height].every(finite)) return page
  const list = listOf(page, o)
  const index = list.findIndex((e) => e.id === id)
  if (index < 0) return page
  const at = nearestAnchor(rect, view, to)
  return withList(page, o, list.map((e, i) => (i === index ? ({ ...e, at } as SpaceElement) : e)))
}

/**
 * The page gets a list of its own for this screen profile (a whole list, cleaned like `sanitizeSpace` does, with `o.rules`).
 * The page itself when the id is not valid, when the page already has eight lists and none for this id, or when nothing changes.
 */
export function withOwnLayout(page: SpacePage, profileId: string, elements: readonly SpaceElement[], o: { rules?: SpaceRules } = {}): SpacePage {
  if (!usable(page) || !isLayoutId(profileId) || !Array.isArray(elements)) return page
  const has = hasOwnLayout(page, profileId)
  if (!has && page.layouts && Object.keys(page.layouts).length >= MAX_SPACE_LAYOUTS) return page
  const list = sanitizeSpace({ v: 1, elements }, o.rules).elements
  if (has && sameElements(page.layouts![profileId]!, list)) return page
  return { ...page, layouts: { ...page.layouts, [profileId]: list } }
}

/** The profile goes back to the automatic layout. The page itself when it had no list of its own. */
export function withAutoLayout(page: SpacePage, profileId: string): SpacePage {
  if (!usable(page) || !hasOwnLayout(page, profileId)) return page
  const { [profileId]: _own, ...rest } = page.layouts!
  const { layouts: _layouts, ...others } = page
  return Object.keys(rest).length ? { ...others, layouts: rest } : others
}

// ---- ceilings

export interface SpaceBudget {
  /** Windows kept animated. */
  animated: string[]
  /** Windows kept mounted but not animated (the renderer freezes them). */
  frozen: string[]
  /** Windows not kept mounted (the renderer shows their thumbnail). */
  unmounted: string[]
}

/**
 * What may run. Windows only, from the front one to the back, the shown ones first: the first `profile.animated` shown
 * ones are `animated`; the following ones (shown or not) are `frozen` up to `profile.mounted` windows mounted in all;
 * the rest are `unmounted`. A hidden window is never `animated`. With `o.gl` (does this application draw with WebGL?), a
 * WebGL window past `profile.contexts` WebGL windows mounted is `unmounted` and takes no `animated` nor `mounted` place:
 * the windows in front keep their context and the following windows fill the places up to the ceilings. Without `o.gl`
 * nothing changes.
 */
export function spaceBudget(resolved: SpaceResolved, profile: SpaceProfile, o: { gl?: (app: string) => boolean } = {}): SpaceBudget {
  const out: SpaceBudget = { animated: [], frozen: [], unmounted: [] }
  const prof = isRecord(profile) ? profile : SPACE_PROFILES.desktop
  const cap = (v: unknown, fallback: number) => (finite(v) ? Math.max(0, v) : fallback)
  const windows = (isRecord(resolved) && Array.isArray(resolved.elements) ? resolved.elements : [])
    .filter((p) => isRecord(p) && isRecord(p.element) && p.element.kind === 'window' && typeof p.id === 'string')
  const byFront = (a: { order: number }, b: { order: number }) => (finite(b.order) ? b.order : 0) - (finite(a.order) ? a.order : 0)
  const ordered = [...windows.filter((p) => p.shown).sort(byFront), ...windows.filter((p) => !p.shown).sort(byFront)]
  const mounted = cap(prof.mounted, SPACE_PROFILES.desktop.mounted)
  const animated = Math.min(cap(prof.animated, SPACE_PROFILES.desktop.animated), mounted)
  const gl = isRecord(o) && typeof o.gl === 'function' ? o.gl : null
  const isGl = (app: unknown): boolean => { if (!gl) return false; try { return gl(typeof app === 'string' ? app : '') === true } catch { return false } }
  const contexts = cap(prof.contexts, SPACE_PROFILES.desktop.contexts)
  let shown = 0
  let kept = 0
  let live = 0
  for (const p of ordered) {
    // A WebGL window past the ceiling of contexts is not mounted, and it takes no `animated` nor `mounted` place: the windows behind it fill them.
    if (isGl((p.element as { app?: unknown }).app)) {
      if (live >= contexts) { out.unmounted.push(p.id); continue }
    }
    let slot: 'animated' | 'frozen' | 'unmounted'
    if (p.shown && shown < animated) { slot = 'animated'; shown++ }
    else if (kept < mounted) slot = 'frozen'
    else slot = 'unmounted'
    if (slot !== 'unmounted') {
      kept++
      if (isGl((p.element as { app?: unknown }).app)) live++
    }
    out[slot].push(p.id)
  }
  return out
}
