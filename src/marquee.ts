import type { Mods, MarqueeConfig, Crossing } from './types.ts'
import { DEFAULT_MARQUEE } from './config.ts'
import { edgesOf } from './rect.ts'
import type { Rect } from './panels/geometry.ts'

export type { Crossing, MarqueeConfig } from './types.ts'

export type { Rect } from './panels/geometry.ts'

/** @deprecated Use `Rect`, `{ x, y, width, height }`. Still accepted wherever a rectangle is taken. */
export interface Box { left: number; top: number; right: number; bottom: number }

/** A rectangle as the functions here take it: `{ x, y, width, height }`, or the old `Box`. A `DOMRect` is both. */
export type AnyRect = Rect | Box

export interface Marquee extends Rect {
  /** @deprecated Use `x`. */
  left: number
  /** @deprecated Use `y`. */
  top: number
  /** @deprecated Use `x + width`. */
  right: number
  /** @deprecated Use `y + height`. */
  bottom: number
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
  return { x: left, y: top, width, height, left, top, right, bottom, crossing, empty: width < minPx && height < minPx, leftward }
}

/** `inner` lies entirely inside `outer`; edges inclusive. */
export function rectContains(outer: AnyRect, inner: AnyRect): boolean {
  const o = edgesOf(outer)
  const i = edgesOf(inner)
  return i.left >= o.left && i.right <= o.right && i.top >= o.top && i.bottom <= o.bottom
}

/** The two rectangles overlap or touch; edges inclusive. */
export function rectIntersects(a: AnyRect, b: AnyRect): boolean {
  const p = edgesOf(a)
  const q = edgesOf(b)
  return p.left <= q.right && p.right >= q.left && p.top <= q.bottom && p.bottom >= q.top
}

/** Does the rectangle take this one? Crossing: intersects; otherwise: contains. */
export function marqueeTakes(m: AnyRect & Pick<Marquee, 'crossing'>, box: AnyRect): boolean {
  return m.crossing ? rectIntersects(m, box) : rectContains(m, box)
}
