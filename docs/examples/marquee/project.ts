import type { Marquee } from 'gesture-os'
declare const m: Marquee
declare const objects: { id: string }[]
/** The 8 corners of the object's bounds through the camera, in client pixels. */
declare function screenCorners(object: { id: string }): { x: number; y: number }[]
// ---8<---
import { marqueeTakes, type Rect } from 'gesture-os'

function screenBox(object: { id: string }): Rect {
  const points = screenCorners(object)                  // yours: a three.js, SVG or canvas projection
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

const taken = objects.filter((o) => marqueeTakes(m, screenBox(o)))
