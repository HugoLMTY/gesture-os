import type { Mods, MarqueeConfig, Crossing } from './types.ts'
import { DEFAULT_MARQUEE } from './config.ts'

export type { Crossing, MarqueeConfig } from './types.ts'

export interface Box { left: number; top: number; right: number; bottom: number }

export interface Marquee extends Box {
  width: number
  height: number
  /** true: takes what it touches; false: takes what lies entirely inside */
  crossing: boolean
  /** armed rectangle released almost where it started: takes nothing */
  empty: boolean
  /** x < x0 (strictly) */
  leftward: boolean
}

/**
 * Pure selection rectangle from a drag. A GestureEvent can be passed directly (x0, y0, x, y, mods).
 * Recompute on every move so the mode follows direction and Shift live.
 */
export function marquee(
  p: { x0: number; y0: number; x: number; y: number; mods?: Partial<Mods> },
  cfg?: Partial<MarqueeConfig>,
): Marquee {
  const mode: Crossing = cfg?.crossing ?? DEFAULT_MARQUEE.crossing
  const minPx = cfg?.minPx ?? DEFAULT_MARQUEE.minPx
  const left = Math.min(p.x0, p.x)
  const right = Math.max(p.x0, p.x)
  const top = Math.min(p.y0, p.y)
  const bottom = Math.max(p.y0, p.y)
  const width = right - left
  const height = bottom - top
  const leftward = p.x < p.x0
  const shift = p.mods?.shift === true
  let crossing: boolean
  switch (mode) {
    case 'leftward': crossing = leftward; break
    case 'shift': crossing = shift; break
    case 'never': crossing = false; break
    case 'always': crossing = true; break
    default: crossing = leftward || shift
  }
  return { left, top, right, bottom, width, height, crossing, empty: width < minPx && height < minPx, leftward }
}

/** `inner` lies entirely inside `outer`; edges inclusive. */
export function rectContains(outer: Box, inner: Box): boolean {
  return inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom
}

/** The two boxes overlap or touch; edges inclusive. */
export function rectIntersects(a: Box, b: Box): boolean {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top
}

/** Does the rectangle take this box? Crossing: intersects; otherwise: contains. */
export function marqueeTakes(m: Pick<Marquee, 'left' | 'top' | 'right' | 'bottom' | 'crossing'>, box: Box): boolean {
  return m.crossing ? rectIntersects(m, box) : rectContains(m, box)
}
