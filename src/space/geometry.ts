// The geometry of a free page: anchors, the resolution of a layout into rectangles, the automatic layouts of a screen
// profile, the separation of windows, the stop before a zone leaves its window, the magnet. Pure: no DOM, no state.
import { avoidZones, clampPosition } from '../panels/geometry.ts'
import type { Box, Rect } from '../panels/geometry.ts'
import {
  MAX_SPACE_COORD, MAX_SPACE_SIZE, SPACE_PROFILES, fallbackAnchor, finite, hasOwnLayout, isRecord, resolveSpaceProfile, sanitizeInsets, sizesOf,
  type SpaceAnchor, type SpaceCorner, type SpaceInsets, type SpaceElement, type SpaceLayer, type SpacePage, type SpaceProfile, type SpaceRules, type SpaceSide, type SpaceAlign,
} from './model.ts'

export interface SpacePlaced {
  id: string
  element: SpaceElement
  /** Whole px. */
  rect: Rect
  layer: SpaceLayer
  /** 0 = at the back. */
  order: number
  shown: boolean
  /** Why it is not shown: behind the front window of a stack, behind a maximised window, or its window is not shown. */
  hidden?: 'stack' | 'max' | 'owner'
  /** Its size is its own and was not given in `sizes`: the rect has the size 0 x 0 until it is measured. */
  unsized?: true
}
export interface SpaceResolved {
  elements: SpacePlaced[]
  /** The layout was computed by `adapt`, not read from the page. */
  auto: boolean
}

const round = (n: number) => Math.round(n) + 0

// ---- hostile input
// These functions run at every frame on whatever the host holds, so none of them may throw: a page that did not go through
// `sanitizeSpace` is read defensively. The checks are light (direct field tests, no allocation for a valid element).

const CORNER_NAMES = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right'])
const SIDE_NAMES = new Set(['left', 'right', 'top', 'bottom'])
const ALIGN_NAMES = new Set(['start', 'center', 'end'])
const KIND_NAMES = new Set(['window', 'zone', 'control'])
const VIEW_LIMIT = 10_000_000
const within = (v: unknown, max: number): v is number => finite(v) && Math.abs(v) <= max
const num = (v: unknown, fallback = 0): number => (finite(v) ? v : fallback)
/** A size read from anything: a finite number from 0 to 10 000, else 0. */
const sizeNum = (v: unknown): number => (finite(v) ? Math.min(Math.max(v, 0), MAX_SPACE_SIZE) : 0)

/** Is this a well-formed anchor (the fields `anchorRect` reads, in range)? */
function validAnchor(at: unknown): at is SpaceAnchor {
  if (!isRecord(at)) return false
  if (at.to === 'page' || at.to === 'view') {
    return typeof at.corner === 'string' && CORNER_NAMES.has(at.corner) && within(at.x, MAX_SPACE_COORD) && within(at.y, MAX_SPACE_COORD)
  }
  if (at.to === 'element') {
    return typeof at.id === 'string' && typeof at.side === 'string' && SIDE_NAMES.has(at.side) && typeof at.align === 'string' && ALIGN_NAMES.has(at.align)
      && within(at.gap, MAX_SPACE_COORD) && within(at.offset, MAX_SPACE_COORD)
  }
  return false
}

/**
 * An element readable by `resolve` and `adapt`: the element itself when it is fine, a patched copy when a field is not
 * (an invalid anchor becomes the fallback, a size that is not a finite number becomes 0, a missing text becomes ''),
 * `null` when it cannot be read (not an object, no string id, unknown kind).
 */
function readable(e: unknown, margin: number): SpaceElement | null {
  if (!isRecord(e) || typeof e.id !== 'string' || typeof e.kind !== 'string' || !KIND_NAMES.has(e.kind)) return null
  let patch: Record<string, unknown> | null = null
  const set = (k: string, v: unknown) => { (patch ??= {})[k] = v }
  if (!validAnchor(e.at)) set('at', fallbackAnchor(margin))
  if (e.kind === 'window') {
    if (typeof e.app !== 'string') set('app', '')
    if (e.width !== sizeNum(e.width)) set('width', sizeNum(e.width))
    if (e.height !== sizeNum(e.height)) set('height', sizeNum(e.height))
  } else {
    if (e.kind === 'zone' && typeof e.owner !== 'string') set('owner', '')
    for (const k of ['width', 'height'] as const) {
      const v = e[k]
      if (v === null) continue
      if (v === undefined) set(k, null)
      else if (v !== sizeNum(v)) set(k, sizeNum(v))
    }
  }
  return (patch ? Object.assign({}, e, patch) : e) as unknown as SpaceElement
}

/** The profile as a complete one: itself when it is, else what `resolveSpaceProfile` makes of it. */
function profileRead(p: unknown): SpaceProfile {
  if (isRecord(p) && typeof p.id === 'string' && (p.windows === 'free' || p.windows === 'tiled' || p.windows === 'stack')
    && finite(p.columns) && finite(p.margin) && finite(p.gap) && finite(p.snap) && finite(p.pass) && finite(p.animated) && finite(p.mounted)
    && isRecord(p.sizes) && isRecord(p.sizes.min)) return p as unknown as SpaceProfile
  const base = resolveSpaceProfile(isRecord(p) ? (p as Partial<SpaceProfile>) : null)
  return typeof (p as { id?: unknown } | null)?.id === 'string' ? { ...base, id: (p as { id: string }).id } : base
}

/** A rectangle of finite numbers (whatever is not is 0). */
const rectRead = (r: unknown): Rect => {
  const b = isRecord(r) ? r : {}
  return {
    x: Math.min(Math.max(num(b.x), -VIEW_LIMIT), VIEW_LIMIT),
    y: Math.min(Math.max(num(b.y), -VIEW_LIMIT), VIEW_LIMIT),
    width: Math.min(Math.max(num(b.width), 0), VIEW_LIMIT),
    height: Math.min(Math.max(num(b.height), 0), VIEW_LIMIT),
  }
}
const boxRead = (b: unknown): Box => {
  const r = rectRead(b)
  return { width: r.width, height: r.height }
}

// ---- anchors

/**
 * The rectangle of an element of this `size` held by `at`. `page` and `view`: the distances are measured inwards from the
 * corner (`top-right` with `x: 12, y: 8`: the right edge 12 px from the right edge of the view, the top 8 px from the
 * top). `element`: outside the `side` of the target, `gap` px away, aligned (`start`: top or left edges, `end`: bottom
 * or right, `center`), then shifted by `offset` px along the side (down for `left` and `right`, to the right for
 * `top` and `bottom`). `null` when the target has no rectangle. Not clamped, not rounded.
 */
export function anchorRect(at: SpaceAnchor, size: Box, view: Box, rectOf: (id: string) => Rect | undefined): Rect | null {
  if (!validAnchor(at)) return null
  size = boxRead(size)
  view = boxRead(view)
  if (at.to === 'page' || at.to === 'view') {
    return {
      x: at.corner.endsWith('left') ? at.x : view.width - size.width - at.x,
      y: at.corner.startsWith('top') ? at.y : view.height - size.height - at.y,
      width: size.width,
      height: size.height,
    }
  }
  let found: Rect | undefined
  try { found = typeof rectOf === 'function' ? rectOf(at.id) : undefined } catch { found = undefined }
  if (!isRecord(found)) return null
  const t = rectRead(found)
  const along = (start: number, extent: number, own: number) =>
    (at.align === 'start' ? start : at.align === 'end' ? start + extent - own : start + (extent - own) / 2) + at.offset
  switch (at.side) {
    case 'right': return { x: t.x + t.width + at.gap, y: along(t.y, t.height, size.height), width: size.width, height: size.height }
    case 'left': return { x: t.x - size.width - at.gap, y: along(t.y, t.height, size.height), width: size.width, height: size.height }
    case 'bottom': return { x: along(t.x, t.width, size.width), y: t.y + t.height + at.gap, width: size.width, height: size.height }
    case 'top': return { x: along(t.x, t.width, size.width), y: t.y - size.height - at.gap, width: size.width, height: size.height }
  }
}

/**
 * The `page` or `view` anchor at the corner nearest to the centre of the rectangle, with the current distances: an element
 * keeps its distance to its nearest edges when the view changes size.
 */
export function nearestAnchor(rect: Rect, view: Box, to: SpaceLayer): SpaceAnchor {
  rect = rectRead(rect)
  view = boxRead(view)
  to = to === 'view' ? 'view' : 'page'
  const right = rect.x + rect.width / 2 > view.width / 2
  const bottom = rect.y + rect.height / 2 > view.height / 2
  return {
    to,
    corner: `${bottom ? 'bottom' : 'top'}-${right ? 'right' : 'left'}` as SpaceCorner,
    x: round(right ? view.width - rect.x - rect.width : rect.x),
    y: round(bottom ? view.height - rect.y - rect.height : rect.y),
  }
}

// ---- automatic layouts

const cloneElement = (e: SpaceElement): SpaceElement => {
  const at = { ...e.at } as SpaceAnchor
  if (e.kind === 'window' && e.options) {
    let options: Record<string, unknown> = e.options
    try { options = JSON.parse(JSON.stringify(e.options)) } catch { /* shared */ }
    return { ...e, at, options }
  }
  return { ...e, at }
}

const viewOf = (view: Box): Box => boxRead(view)

/** The part of the view the automatic layouts and a maximised window use: the view minus the reserved margins. */
function zoneOf(view: Box, insets: unknown): Rect {
  const v = viewOf(view)
  const i = sanitizeInsets(insets, v)
  return { x: i.left, y: i.top, width: Math.max(0, v.width - i.left - i.right), height: Math.max(0, v.height - i.top - i.bottom) }
}

/**
 * The layout a screen profile gives a list of elements. `free`: a copy, as it is. `tiled`: the windows, in their order,
 * fill a grid of `columns` columns (fewer when there are fewer windows) and `ceil(n / columns)` rows of equal cells in
 * the view minus the margins, `gap` apart, each anchored to the page's top left corner; a single window takes the
 * whole room. `stack`: every window is the size of the view, anchored to the page's top left corner. Zones and controls
 * keep their anchor (a zone anchored to its window follows it). `o.insets` (reserved margins, see `sanitizeInsets`) takes
 * bands off the view first: `tiled` and `stack` use what is left, and the profile's margin applies inside it. A new list; the input is never written.
 */
export function adapt(elements: readonly SpaceElement[], view: Box, profile: SpaceProfile, o: { rules?: SpaceRules; insets?: Partial<SpaceInsets> } = {}): SpaceElement[] {
  profile = profileRead(profile)
  const list: SpaceElement[] = []
  for (const raw of Array.isArray(elements) ? elements : []) {
    const e = readable(raw, profile.margin)
    if (e) list.push(cloneElement(e))
  }
  const v = zoneOf(view, isRecord(o) ? o.insets : undefined)
  if (profile.windows === 'stack') {
    for (const e of list) if (e.kind === 'window') {
      e.at = { to: 'page', corner: 'top-left', x: round(v.x), y: round(v.y) }
      e.width = Math.max(1, round(v.width))
      e.height = Math.max(1, round(v.height))
    }
    return list
  }
  if (profile.windows !== 'tiled') return list
  const windows = list.filter((e) => e.kind === 'window')
  const n = windows.length
  if (n === 0) return list
  const cols = Math.max(1, Math.min(profile.columns, n))
  const rows = Math.ceil(n / cols)
  const m = profile.margin
  const gap = profile.gap
  const cw = Math.max(1, Math.floor((Math.max(0, v.width - 2 * m) - gap * (cols - 1)) / cols))
  const ch = Math.max(1, Math.floor((Math.max(0, v.height - 2 * m) - gap * (rows - 1)) / rows))
  windows.forEach((w, i) => {
    if (w.kind !== 'window') return
    w.at = { to: 'page', corner: 'top-left', x: v.x + m + (i % cols) * (cw + gap), y: v.y + m + Math.floor(i / cols) * (ch + gap) }
    w.width = cw
    w.height = ch
  })
  return list
}

// ---- resolution

/**
 * Turns a page into rectangles on a view (its box, origin at the top left, px). The list is
 * `page.layouts[profile.id]` when there is one (`auto: false`), else `adapt(page.elements)` (`auto: true`, also for `free`,
 * where it changes nothing). Targets are placed before what is anchored to them. A size is its own, else `o.sizes[id]`,
 * else 0 x 0 and `unsized`. What is anchored to the page or the view is brought into the view with the profile's `margin`;
 * a window larger than the view minus the margins is reduced to fit, never under its `min`; what is anchored to
 * another element follows it. A `max` window is the whole view (minus `o.insets`) and hides the other windows (`hidden: 'max'`); on a `stack`
 * profile only the front window is shown, as large as the zone (`hidden: 'stack'` for the others); a zone whose window
 * is not shown is `hidden: 'owner'`; controls stay shown. An anchor to an absent element or in a loop falls back to the
 * page's top left. `o.rects` gives the rectangle of some elements as it is (rounded, not brought into the view: what a drag holds
 * now), and what is anchored to them follows; a `max` window and the front window of a stack keep the whole zone (the view minus `o.insets`, the reserved margins: they take bands off the automatic layouts and off a maximised window, nothing else). Never throws; a view with no size puts every rectangle at 0, 0 with no size.
 */
export function resolve(page: SpacePage, view: Box, profile: SpaceProfile, opts: { sizes?: Readonly<Record<string, Box>>; rules?: SpaceRules; rects?: Readonly<Record<string, Rect>>; insets?: Partial<SpaceInsets> } = {}): SpaceResolved {
  profile = profileRead(profile)
  const o = isRecord(opts) ? opts : {}
  const own = hasOwnLayout(page, profile.id)
  const source = isRecord(page) && Array.isArray(page.elements) ? page.elements : []
  const list = own ? page.layouts![profile.id]! : adapt(source, view, profile, { rules: o.rules, insets: o.insets })
  const v = viewOf(view)
  const zone = zoneOf(view, o.insets)
  const empty = v.width <= 0 || v.height <= 0
  const margin = profile.margin
  const sizes: Readonly<Record<string, Box>> = isRecord(o.sizes) ? o.sizes : {}
  const given: Readonly<Record<string, Rect>> = isRecord(o.rects) ? o.rects : {}

  const byId = new Map<string, SpaceElement>()
  const elements: SpaceElement[] = []
  for (const raw of list) {
    const e = readable(raw, margin)
    if (e && !byId.has(e.id)) { byId.set(e.id, e); elements.push(e) }
  }

  const windows = elements.filter((e) => e.kind === 'window')
  const maxId = [...windows].reverse().find((w) => w.kind === 'window' && w.max === true)?.id
  const frontId = maxId ?? (profile.windows === 'stack' ? windows[windows.length - 1]?.id : undefined)
  const hiddenOf = (e: SpaceElement): SpacePlaced['hidden'] =>
    e.kind === 'window' && e.id !== frontId && frontId !== undefined ? (maxId !== undefined ? 'max' : 'stack') : undefined

  const rects = new Map<string, Rect>()
  const layers = new Map<string, SpaceLayer>()
  const unsized = new Set<string>()
  const state = new Map<string, 1 | 2>()
  const avail: Box = { width: Math.max(0, v.width - 2 * margin), height: Math.max(0, v.height - 2 * margin) }

  const sizeOf = (e: SpaceElement): Box => {
    if (e.kind === 'window') return { width: e.width, height: e.height }
    if (e.width !== null && e.height !== null) return { width: e.width, height: e.height }
    const known = sizes[e.id]
    if (isRecord(known) && finite(known.width) && finite(known.height)) return { width: e.width ?? sizeNum(known.width), height: e.height ?? sizeNum(known.height) }
    unsized.add(e.id)
    return { width: e.width ?? 0, height: e.height ?? 0 }
  }

  const place = (e: SpaceElement): void => {
    if (rects.has(e.id) || state.get(e.id) === 1) return
    state.set(e.id, 1)
    let size = sizeOf(e)
    let at: SpaceAnchor = e.at
    let rect: Rect | null = null
    let layer: SpaceLayer = 'page'
    if (at && at.to === 'element') {
      const target = byId.get(at.id)
      if (target && target.id !== e.id) place(target)
      const r = target ? rects.get(target.id) : undefined
      rect = r ? anchorRect(at, size, v, (id) => rects.get(id)) : null
      layer = target ? layers.get(target.id) ?? 'page' : 'page'
      if (!rect) at = fallbackAnchor(margin)
    } else if (!at || (at.to !== 'page' && at.to !== 'view')) at = fallbackAnchor(margin)
    if (!rect) {
      layer = at.to === 'view' ? 'view' : 'page'
      if (e.kind === 'window') {
        const min = sizesOf(e.app, o.rules).min
        size = {
          width: Math.min(size.width, Math.max(avail.width, min.width)),
          height: Math.min(size.height, Math.max(avail.height, min.height)),
        }
      }
      const raw = anchorRect(at, size, v, () => undefined)!
      const p = clampPosition({ x: raw.x, y: raw.y }, v, size, margin)
      rect = { x: p.x, y: p.y, width: size.width, height: size.height }
    }
    const live = Object.prototype.hasOwnProperty.call(given, e.id) ? given[e.id] : undefined
    if (isRecord(live) && finite(live.x) && finite(live.y) && finite(live.width) && finite(live.height)) rect = rectRead(live)
    if (e.id === frontId) rect = { x: zone.x, y: zone.y, width: zone.width, height: zone.height }
    rects.set(e.id, empty ? { x: 0, y: 0, width: 0, height: 0 } : { x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) })
    layers.set(e.id, layer)
    state.set(e.id, 2)
  }
  // `rects` must answer for an element while its dependents are placed, so a first pass fixes them in dependency order.
  for (const e of elements) place(e)

  const shownWindow = new Map<string, boolean>()
  for (const w of windows) shownWindow.set(w.id, hiddenOf(w) === undefined)

  const placed: SpacePlaced[] = elements.map((e, order) => {
    const out: SpacePlaced = { id: e.id, element: e, rect: rects.get(e.id)!, layer: layers.get(e.id)!, order, shown: true }
    if (e.kind === 'window') {
      const hidden = hiddenOf(e)
      if (hidden) { out.shown = false; out.hidden = hidden }
    } else if (e.kind === 'zone' && shownWindow.get(e.owner) !== true) {
      out.shown = false
      out.hidden = 'owner'
    }
    if (unsized.has(e.id)) out.unsized = true
    return out
  })
  return { elements: placed, auto: !own }
}

// ---- dragging

/**
 * Where a rectangle goes so that it covers none of `others`, `gap` px (default 8) away from each, brought into the view with
 * `margin` px (default 8): the nearest free place (`avoidZones`); without a free place, the least bad one it gives.
 * Rectangles with no size are not in the way.
 */
export function separate(rect: Rect, others: readonly Rect[], view: Box, o: { gap?: number; margin?: number } = {}): Rect {
  const opt: Record<string, unknown> = isRecord(o) ? o : {}
  const gap = Math.max(0, num(opt.gap, 8))
  const margin = Math.max(0, num(opt.margin, 8))
  rect = rectRead(rect)
  view = boxRead(view)
  const size: Box = { width: rect.width, height: rect.height }
  const zones: Rect[] = (Array.isArray(others) ? others : [])
    .map(rectRead)
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ x: r.x - gap, y: r.y - gap, width: r.width + 2 * gap, height: r.height + 2 * gap }))
  const p = avoidZones({ x: rect.x, y: rect.y }, size, zones, (q) => clampPosition(q, view, size, margin))
  return { x: round(p.x), y: round(p.y), width: rect.width, height: rect.height }
}

/**
 * The stop before a zone leaves its window: while `rect` goes no further out of `home` than `pass` px (the largest overshoot of
 * the four sides) it is held inside `home` (`detached: false`); past that it is let go as it is (`detached: true`).
 */
export function detachAt(rect: Rect, home: Rect, pass: number): { detached: boolean; rect: Rect } {
  rect = rectRead(rect)
  home = rectRead(home)
  pass = Math.max(0, num(pass))
  const over = Math.max(
    home.x - rect.x,
    rect.x + rect.width - (home.x + home.width),
    home.y - rect.y,
    rect.y + rect.height - (home.y + home.height),
    0,
  )
  if (over > pass) return { detached: true, rect: { ...rect } }
  const p = clampPosition({ x: rect.x - home.x, y: rect.y - home.y }, { width: home.width, height: home.height }, rect, 0)
  return { detached: false, rect: { x: p.x + home.x, y: p.y + home.y, width: rect.width, height: rect.height } }
}

export interface SpaceMagnet {
  rect: Rect
  at: SpaceAnchor
  /** What it stuck to: element ids, and 'view' for an edge of the view. */
  to: string[]
}

/**
 * The magnet. When an edge of `rect` is within `snap` px of the opposite edge of a target (the room kept between them being
 * `gap`) and the two overlap on the other axis (or are within `snap` of it), the rectangle sticks to it at `gap` px and, along
 * the other axis, lines up with an edge or the middle of the target when one is within `snap`; the anchor is then
 * `element` (the side, the nearest alignment, the offset left). The nearest target wins. With no target in reach: the edges of
 * the view, `margin` px in (`to: ['view']`). Nothing near: the rectangle as it is with `nearestAnchor` on `layer` (`to: []`).
 * A target is never the element itself: the caller leaves it out.
 */
export function magnet(rect: Rect, targets: readonly { id: string; rect: Rect }[], view: Box, o: { layer: SpaceLayer; snap: number; gap: number; margin: number }): SpaceMagnet {
  const opt: Record<string, unknown> = isRecord(o) ? o : {}
  const layer: SpaceLayer = opt.layer === 'view' ? 'view' : 'page'
  const snap = Math.max(0, num(opt.snap, 16))
  const gap = num(opt.gap, 8)
  const margin = Math.max(0, num(opt.margin, 8))
  rect = rectRead(rect)
  view = boxRead(view)
  const known: { id: string; rect: Rect }[] = []
  for (const t of Array.isArray(targets) ? targets : []) if (isRecord(t) && typeof t.id === 'string') known.push({ id: t.id, rect: rectRead(t.rect) })
  const right = rect.x + rect.width
  const bottom = rect.y + rect.height
  let best: { d: number; id: string; side: SpaceSide; t: Rect } | null = null
  const offer = (d: number, id: string, side: SpaceSide, t: Rect) => { if (d <= snap && (!best || d < best.d)) best = { d, id, side, t } }
  for (const { id, rect: t } of known) {
    const alongY = rect.y < t.y + t.height + snap && bottom > t.y - snap
    const alongX = rect.x < t.x + t.width + snap && right > t.x - snap
    if (alongY) {
      offer(Math.abs(right + gap - t.x), id, 'left', t)
      offer(Math.abs(rect.x - (t.x + t.width + gap)), id, 'right', t)
    }
    if (alongX) {
      offer(Math.abs(bottom + gap - t.y), id, 'top', t)
      offer(Math.abs(rect.y - (t.y + t.height + gap)), id, 'bottom', t)
    }
  }
  const hit = best as { d: number; id: string; side: SpaceSide; t: Rect } | null
  if (hit) {
    const { id, side, t } = hit
    const vertical = side === 'left' || side === 'right'
    const own = vertical ? rect.height : rect.width
    const start = vertical ? t.y : t.x
    const extent = vertical ? t.height : t.width
    const now = vertical ? rect.y : rect.x
    const values: [SpaceAlign, number][] = [['start', start], ['center', start + (extent - own) / 2], ['end', start + extent - own]]
    let align: SpaceAlign = 'start'
    let value = values[0]![1]
    for (const [a, val] of values) if (Math.abs(val - now) < Math.abs(value - now)) { align = a; value = val }
    const aligned = Math.abs(value - now) <= snap
    const offset = aligned ? 0 : round(now - value)
    const along = round(value) + offset
    const stuck = side === 'left' ? t.x - gap - rect.width : side === 'right' ? t.x + t.width + gap : side === 'top' ? t.y - gap - rect.height : t.y + t.height + gap
    const out: Rect = vertical
      ? { x: round(stuck), y: along, width: rect.width, height: rect.height }
      : { x: along, y: round(stuck), width: rect.width, height: rect.height }
    return { rect: out, at: { to: 'element', id, side, align, gap, offset }, to: [id] }
  }

  // The edges of the view.
  const pull = (lo: number, hi: number, own: number, room: number): number | null => {
    const dLo = Math.abs(lo - margin)
    const dHi = Math.abs(room - margin - hi)
    if (Math.min(dLo, dHi) > snap) return null
    return dLo <= dHi ? margin : room - margin - own
  }
  const px = pull(rect.x, right, rect.width, view.width)
  const py = pull(rect.y, bottom, rect.height, view.height)
  if (px !== null || py !== null) {
    const out: Rect = { x: round(px ?? rect.x), y: round(py ?? rect.y), width: rect.width, height: rect.height }
    return { rect: out, at: nearestAnchor(out, view, layer), to: ['view'] }
  }
  const same: Rect = { x: round(rect.x), y: round(rect.y), width: rect.width, height: rect.height }
  return { rect: same, at: nearestAnchor(same, view, layer), to: [] }
}
