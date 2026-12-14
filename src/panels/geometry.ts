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
  { margin = DEFAULT_MARGIN, gap = DEFAULT_GAP, cascadePx = DEFAULT_CASCADE_PX, keepOut = [] }: ArrangeOptions = {},
): Record<string, Point> {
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
    for (const zone of keepOut) {
      candidates.push(
        { x: zone.x + zone.width, y: want.y },
        { x: want.x, y: zone.y + zone.height },
        { x: want.x, y: zone.y - size.height - gap },
        { x: zone.x - size.width - gap, y: want.y },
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
