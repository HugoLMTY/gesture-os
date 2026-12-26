// The two ways a rectangle can be written on the way in. Results and docs use `{ x, y, width, height }`.
import type { Rect } from './panels/geometry.ts'

export interface Edges { left: number; top: number; right: number; bottom: number }

/**
 * The edges of a rectangle of either shape. When an object has both (a `DOMRect`, a marquee), its four edges are read:
 * that is what callers written for `left, top, right, bottom` have always got.
 */
export function edgesOf(r: Rect | Edges): Edges {
  const e = r as Edges
  if (typeof e.left === 'number' && typeof e.top === 'number' && typeof e.right === 'number' && typeof e.bottom === 'number') return e
  const { x, y, width, height } = r as Rect
  return { left: Math.min(x, x + width), top: Math.min(y, y + height), right: Math.max(x, x + width), bottom: Math.max(y, y + height) }
}
