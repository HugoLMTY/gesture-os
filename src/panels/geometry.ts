// Pure geometry of floating panels: bounds, anchored default position, edge snapping, automatic arrangement.
// No DOM, no state. Ported from Connect's floating-layout.ts (arrangeWindows -> arrangePanels).

export interface Box { width: number; height: number }
export interface Point { x: number; y: number }
export interface Rect extends Point, Box {}
export type Anchor = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

/** Default position: offset (x, y) measured from the `anchor` corner of the host. */
export interface AnchoredDefault { anchor: Anchor; x: number; y: number }

const DEFAULT_MARGIN = 8
const DEFAULT_SNAP_PX = 16
const DEFAULT_GAP = 8
const DEFAULT_CASCADE_PX = 24

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Last valid top-left position for the panel to stay whole inside the host. */
const maxPosition = (host: Box, size: Box, margin: number): Point => ({
  x: Math.max(margin, host.width - size.width - margin),
  y: Math.max(margin, host.height - size.height - margin),
})

/** Brings the panel back into the host. A host smaller than the panel pins it to the top left. */
export function clampPosition(position: Point, host: Box, size: Box, margin = DEFAULT_MARGIN): Point {
  const max = maxPosition(host, size, margin)
  return { x: clamp(position.x, margin, max.x), y: clamp(position.y, margin, max.y) }
}

/** Resolves a corner-anchored default position into top-left coordinates, clamped to the host. */
export function anchoredPosition(def: AnchoredDefault, host: Box, size: Box, margin = DEFAULT_MARGIN): Point {
  return clampPosition(
    {
      x: def.anchor.endsWith('left') ? def.x : host.width - size.width - def.x,
      y: def.anchor.startsWith('top') ? def.y : host.height - size.height - def.y,
    },
    host,
    size,
    margin,
  )
}

/** Sticks the panel to a host edge when it is within `threshold` px of it (after clamping). */
export function snapToEdges(
  position: Point,
  host: Box,
  size: Box,
  margin = DEFAULT_MARGIN,
  threshold = DEFAULT_SNAP_PX,
): Point {
  const clamped = clampPosition(position, host, size, margin)
  const max = maxPosition(host, size, margin)
  const snap = (value: number, maxValue: number) => {
    if (value - margin <= threshold) return margin
    if (maxValue - value <= threshold) return maxValue
    return value
  }
  return { x: snap(clamped.x, max.x), y: snap(clamped.y, max.y) }
}

// Automatic arrangement: panels that do not overlap

/** Do two rectangles overlap, leaving `gap` px of breathing room between them? */
const overlaps = (a: Rect, b: Rect, gap: number) =>
  a.x < b.x + b.width + gap &&
  a.x + a.width + gap > b.x &&
  a.y < b.y + b.height + gap &&
  a.y + a.height + gap > b.y
/** Area two rectangles share (0 when they only touch). */
const sharedArea = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

export interface ArrangeRequest {
  id: string
  /** Current size of the panel (collapsed or not). */
  size: Box
  /** Where it would like to be: its default anchored position. */
  preferred: Point
}

export interface ArrangeOptions {
  margin?: number
  /** Minimum space left between two automatically placed panels. */
  gap?: number
  /** Offset of the cascade used when nothing fits: every title bar stays visible, hence grabbable. */
  cascadePx?: number
  /** Zones the app keeps for itself (map controls...): an automatically placed panel never goes there. Default: none. */
  keepOut?: Rect[]
  /**
   * Obstacles already grown by their gap (`obstacleBounds`): like `keepOut`, but a panel may go flush against them (their
   * gap is already the room kept). Default: none.
   */
  obstacles?: Rect[]
}

/**
 * Places panels without a chosen position so that none covers another.
 *
 * In list order (most important first): a panel stays at its preferred place when it is free, otherwise it takes the
 * nearest free place (against an already placed panel, a host corner or the edge of a keep-out zone). If there is none
 * it takes the place that covers the least of the keep-out zones and cascades (shifted by a few pixels): it may
 * overlap another panel, but its title stays visible.
 * Large hosts do not change: all panels fit at their preferred place.
 */
export function arrangePanels(
  requests: ArrangeRequest[],
  host: Box,
  { margin = DEFAULT_MARGIN, gap = DEFAULT_GAP, cascadePx = DEFAULT_CASCADE_PX, keepOut: ownKeepOut = [], obstacles = [] }: ArrangeOptions = {},
): Record<string, Point> {
  const keepOut = obstacles.length ? [...ownKeepOut, ...obstacles] : ownKeepOut
  const placed: Rect[] = []
  const result: Record<string, Point> = {}
  let cascade = 0

  for (const { id, size, preferred } of requests) {
    const max = maxPosition(host, size, margin)
    const want = clampPosition(preferred, host, size, margin)
    const rectAt = (p: Point): Rect => ({ x: p.x, y: p.y, width: size.width, height: size.height })
    const free = (p: Point) =>
      !keepOut.some((zone) => overlaps(rectAt(p), zone, 0)) && !placed.some((other) => overlaps(rectAt(p), other, gap))

    const candidates: Point[] = [
      want,
      { x: margin, y: margin },
      { x: max.x, y: margin },
      { x: margin, y: max.y },
      { x: max.x, y: max.y },
    ]
    for (const other of placed) {
      const right = other.x + other.width + gap
      const left = other.x - size.width - gap
      const below = other.y + other.height + gap
      const above = other.y - size.height - gap
      const alignRight = other.x + other.width - size.width
      candidates.push(
        { x: right, y: want.y },
        { x: right, y: other.y },
        { x: left, y: want.y },
        { x: left, y: other.y },
        { x: want.x, y: below },
        { x: other.x, y: below },
        { x: alignRight, y: below },
        { x: want.x, y: above },
        { x: other.x, y: above },
        { x: alignRight, y: above },
      )
    }
    for (const zone of ownKeepOut) {
      candidates.push(
        { x: zone.x + zone.width, y: want.y },
        { x: want.x, y: zone.y + zone.height },
        { x: want.x, y: zone.y - size.height - gap },
        { x: zone.x - size.width - gap, y: want.y },
      )
    }
    for (const zone of obstacles) {
      candidates.push(
        { x: zone.x + zone.width, y: want.y },
        { x: want.x, y: zone.y + zone.height },
        { x: want.x, y: zone.y - size.height },
        { x: zone.x - size.width, y: want.y },
      )
    }

    let best: Point | null = null
    let bestDistance = Infinity
    for (const raw of candidates) {
      const candidate = clampPosition(raw, host, size, margin)
      if (!free(candidate)) continue
      const distance = (candidate.x - want.x) ** 2 + (candidate.y - want.y) ** 2
      // Equal distance: the highest, then the leftmost (stable result from one computation to the next).
      const better =
        distance < bestDistance ||
        (distance === bestDistance && best !== null && (candidate.y < best.y || (candidate.y === best.y && candidate.x < best.x)))
      if (better) {
        best = candidate
        bestDistance = distance
      }
    }

    // No free place: the place that covers the least of the keep-out zones (the app's own controls stay usable),
    // the nearest among equals; then the cascade, from the first panel without room, shifts it (a zero offset would
    // stack it exactly on the previous one), unless the shift covers more of the keep-out zones.
    let position = best
    if (!position) {
      cascade += 1
      const covered = (p: Point) => keepOut.reduce((sum, zone) => sum + sharedArea(rectAt(p), zone), 0)
      let base = want
      let baseCovered = covered(want)
      let baseDistance = 0
      if (baseCovered > 0) {
        for (const raw of candidates) {
          const candidate = clampPosition(raw, host, size, margin)
          const area = covered(candidate)
          const distance = (candidate.x - want.x) ** 2 + (candidate.y - want.y) ** 2
          if (area < baseCovered || (area === baseCovered && distance < baseDistance)) {
            base = candidate
            baseCovered = area
            baseDistance = distance
          }
        }
      }
      const shifted = clampPosition({ x: base.x + cascade * cascadePx, y: base.y + cascade * cascadePx }, host, size, margin)
      position = covered(shifted) > baseCovered ? base : shifted
    }
    result[id] = position
    placed.push(rectAt(position))
  }

  return result
}

// Obstacles: zones no panel may cover (an app's toolbar, a list of avatars…), whether placed automatically or by hand

/** A zone no panel covers: `rect` is what it draws (host coordinates), `gap` the room kept around it. */
export interface ObstacleZone {
  rect: Rect
  /** Room kept between a panel and the zone (px). */
  gap: number
  /** At the end of a drag, a panel near it sticks to it and lines up with its edges. */
  snap: boolean
  /**
   * How far a drag pushes into the zone (its gap included, px) before the panel goes behind it: up to there the panel is
   * held against it, past it the panel follows the pointer under it. `null` (or missing): never, a wall.
   */
  pass?: number | null
}

/** The zone grown by its gap: what a panel's rectangle must not overlap. */
export const obstacleBounds = (o: ObstacleZone): Rect => ({
  x: o.rect.x - o.gap,
  y: o.rect.y - o.gap,
  width: o.rect.width + 2 * o.gap,
  height: o.rect.height + 2 * o.gap,
})

/** Area of the panel at `p` that lies on the zones (their gap included). */
export const coveredArea = (p: Point, size: Box, zones: readonly Rect[]): number => {
  const r = { x: p.x, y: p.y, width: size.width, height: size.height }
  return zones.reduce((sum, z) => sum + sharedArea(r, z), 0)
}

const MAX_AVOID_DEPTH = 3
const MAX_AVOID_CANDIDATES = 400

/**
 * Where the panel goes so that it covers none of `zones` (obstacles grown by their gap): `position` itself when it is
 * free, else the nearest free place found by pushing it out of the zones it lies on (left, right, above, below), then
 * out of the zones that push lands on, a few times. Every candidate goes through `fit` (the host's clamp). When no place
 * is free (a host smaller than the room left), the place that covers the least of the zones, the nearest among equals.
 */
export function avoidZones(position: Point, size: Box, zones: readonly Rect[], fit: (p: Point) => Point = (p) => p): Point {
  const start = fit(position)
  if (!zones.length) return start
  const rectAt = (p: Point): Rect => ({ x: p.x, y: p.y, width: size.width, height: size.height })
  const hits = (p: Point) => zones.filter((z) => overlaps(rectAt(p), z, 0))
  if (!hits(start).length) return start

  const distance = (p: Point) => (p.x - position.x) ** 2 + (p.y - position.y) ** 2
  // Equal distance: the highest, then the leftmost (stable from one frame to the next).
  const better = (p: Point, q: Point | null, dp: number, dq: number) => !q || dp < dq || (dp === dq && (p.y < q.y || (p.y === q.y && p.x < q.x)))
  const seen = new Set<string>([`${start.x},${start.y}`])
  const all: Point[] = [start]
  let level: Point[] = [start]
  let best: Point | null = null
  let bestDistance = Infinity
  for (let depth = 0; depth < MAX_AVOID_DEPTH && level.length && all.length < MAX_AVOID_CANDIDATES; depth++) {
    const next: Point[] = []
    for (const p of level) {
      for (const z of hits(p)) {
        for (const raw of [
          { x: z.x - size.width, y: p.y },
          { x: z.x + z.width, y: p.y },
          { x: p.x, y: z.y - size.height },
          { x: p.x, y: z.y + z.height },
        ]) {
          const c = fit(raw)
          const key = `${c.x},${c.y}`
          if (seen.has(key)) continue
          seen.add(key)
          all.push(c)
          if (!hits(c).length) {
            const d = distance(c)
            if (better(c, best, d, bestDistance)) {
              best = c
              bestDistance = d
            }
          } else next.push(c)
        }
      }
    }
    level = next
  }
  if (best) return best
  // Nowhere free: the least covered place, then the nearest.
  let least = start
  let leastArea = coveredArea(start, size, zones)
  let leastDistance = distance(start)
  for (const c of all) {
    const area = coveredArea(c, size, zones)
    const d = distance(c)
    if (area < leastArea || (area === leastArea && better(c, least, d, leastDistance))) {
      least = c
      leastArea = area
      leastDistance = d
    }
  }
  return least
}

/** What snapping to obstacles found on each axis (null: nothing within reach). */
export interface ObstacleSnap { x: number | null; y: number | null }

/**
 * Sticks a panel to the obstacles near it, at the end of a drag: a side within `threshold` px of a zone's gap goes flush
 * against it (the gap kept), and along that side the panel lines up with the zone's own edges (left, right or centre;
 * top, bottom or middle) when one is within `threshold` px. Each axis takes the nearest pull; null when there is none.
 * Only zones with `snap`. The caller checks that the result is still free.
 */
export function snapToObstacles(position: Point, size: Box, obstacles: readonly ObstacleZone[], threshold = DEFAULT_SNAP_PX): ObstacleSnap {
  let x: { value: number; d: number } | null = null
  let y: { value: number; d: number } | null = null
  const offer = (axis: 'x' | 'y', value: number) => {
    const d = Math.abs(value - position[axis])
    if (d > threshold) return
    const cur = axis === 'x' ? x : y
    if (cur && cur.d <= d) return
    if (axis === 'x') x = { value, d }
    else y = { value, d }
  }
  const left = position.x
  const right = position.x + size.width
  const top = position.y
  const bottom = position.y + size.height
  for (const o of obstacles) {
    if (!o.snap) continue
    const b = obstacleBounds(o)
    const r = o.rect
    // Side by side along an axis: the spans overlap on the other one (within the threshold).
    const alongX = left < b.x + b.width + threshold && right > b.x - threshold
    const alongY = top < b.y + b.height + threshold && bottom > b.y - threshold
    let stuckY = false
    let stuckX = false
    if (alongX) {
      if (bottom <= b.y + 0.5 && b.y - bottom <= threshold) { offer('y', b.y - size.height); stuckY = true }
      else if (top >= b.y + b.height - 0.5 && top - (b.y + b.height) <= threshold) { offer('y', b.y + b.height); stuckY = true }
    }
    if (alongY) {
      if (right <= b.x + 0.5 && b.x - right <= threshold) { offer('x', b.x - size.width); stuckX = true }
      else if (left >= b.x + b.width - 0.5 && left - (b.x + b.width) <= threshold) { offer('x', b.x + b.width); stuckX = true }
    }
    // Lined up with the zone's own edges along the side it sticks to.
    if (stuckY) {
      offer('x', r.x)
      offer('x', r.x + r.width - size.width)
      offer('x', r.x + (r.width - size.width) / 2)
    }
    if (stuckX) {
      offer('y', r.y)
      offer('y', r.y + r.height - size.height)
      offer('y', r.y + (r.height - size.height) / 2)
    }
  }
  const fx = x as { value: number } | null
  const fy = y as { value: number } | null
  return { x: fx ? Math.round(fx.value) : null, y: fy ? Math.round(fy.value) : null }
}

/** How deep `r` lies in the zone `z`: the shortest push that takes it out (0 when they do not overlap). */
export function penetration(r: Rect, z: Rect): number {
  const x = Math.min(r.x + r.width - z.x, z.x + z.width - r.x)
  const y = Math.min(r.y + r.height - z.y, z.y + z.height - r.y)
  return x > 0 && y > 0 ? Math.min(x, y) : 0
}

/** What a panel keeps in sight when it goes behind an obstacle: its top band (the title bar), `band` px high, `visible` px wide at least. */
export interface PassGuard {
  band: number
  visible: number
}
const DEFAULT_GUARD: PassGuard = { band: 24, visible: 48 }

/** Width of the panel's top band at `p` that no zone touches (a zone over any part of the band's height hides its width). */
function bandInSight(p: Point, size: Box, rects: readonly Rect[], band: number): number {
  const top = p.y
  const bottom = p.y + Math.min(band, size.height)
  const spans = rects
    .filter((z) => z.y < bottom && z.y + z.height > top)
    .map((z) => [Math.max(p.x, z.x), Math.min(p.x + size.width, z.x + z.width)] as const)
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0])
  let covered = 0
  let end = -Infinity
  for (const [a, b] of spans) {
    if (b <= end) continue
    covered += b - Math.max(a, end)
    end = b
  }
  return size.width - covered
}

/** Where a drag puts a panel among obstacles that may let it pass (`passThrough`). */
export interface PassResult {
  position: Point
  /** The panel lies behind at least one obstacle (it went past its `pass` distance). */
  behind: boolean
}

/**
 * A drag among obstacles: where the panel asked at `position` goes. An obstacle it lies in by no more than its `pass`
 * distance (gap included) holds it against its side, like a wall (`avoidZones`); past that distance the panel goes behind
 * it, at the place asked. Behind obstacles, its top band (its title bar) stays in sight: a place that would hide it moves
 * to the nearest one that does not (the band just above the obstacle, the panel below its gap or `visible` px out of its
 * side), else the obstacles are walls.
 * Every candidate goes through `fit` (the host's clamp).
 */
export function passThrough(
  position: Point,
  size: Box,
  obstacles: readonly ObstacleZone[],
  fit: (p: Point) => Point = (p) => p,
  guard: PassGuard = DEFAULT_GUARD,
): PassResult {
  const start = fit(position)
  const zones = obstacles.map((o) => ({ o, b: obstacleBounds(o) }))
  const rectAt = (p: Point): Rect => ({ x: p.x, y: p.y, width: size.width, height: size.height })
  const passed = zones.filter(({ o, b }) => o.pass !== null && o.pass !== undefined && penetration(rectAt(start), b) > o.pass)
  const walls = () => zones.map((z) => z.b)
  if (!passed.length) return { position: avoidZones(start, size, walls(), fit), behind: false }
  const hard = zones.filter((z) => !passed.includes(z)).map((z) => z.b)
  const shown = passed.map((z) => z.o.rect)
  const minSight = Math.min(guard.visible, size.width)
  const inSight = (p: Point) => bandInSight(p, size, shown, guard.band) >= minSight
  const hitsHard = (p: Point) => hard.some((z) => overlaps(rectAt(p), z, 0))
  let p = avoidZones(start, size, hard, fit)
  if (!inSight(p)) {
    const band = Math.min(guard.band, size.height)
    const distance = (q: Point) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2
    let best: Point | null = null
    // The band just above what the obstacle draws (the panel as deep behind it as its bar allows), the panel past its gap
    // below it, or `visible` px of it out of its side.
    for (const { o, b } of passed) {
      const r = o.rect
      for (const raw of [
        { x: p.x, y: r.y - band },
        { x: p.x, y: b.y + b.height },
        { x: r.x - minSight, y: p.y },
        { x: r.x + r.width - size.width + minSight, y: p.y },
      ]) {
        const c = fit(raw)
        if (hitsHard(c) || !inSight(c)) continue
        if (!best || distance(c) < distance(best)) best = c
      }
    }
    if (!best) return { position: avoidZones(start, size, walls(), fit), behind: false }
    p = best
  }
  return { position: p, behind: passed.some((z) => overlaps(rectAt(p), z.b, 0)) }
}
