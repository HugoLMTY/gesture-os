import type { BoxLike, V3, ViewCamera } from 'gesture-os/view'
declare const camera: Omit<ViewCamera, 'anchor'>
declare const boxes: BoxLike[]                          // { min, max } of what is shown
declare function pick(x: number, y: number): V3 | null  // your raycast on the scene
// ---8<---
import { bubbleOf, dot, normalize, pivotInBubble, rayAtDepth, sub } from 'gesture-os/view'

let depth = 20                                          // of the last surface held

function anchor(x: number, y: number): V3 {
  const { origin, dir } = camera.ray(x, y)
  const { pos, target } = camera.pose()
  const forward = normalize(sub(target, pos))

  const hit = pick(x, y)
  if (hit) {
    depth = dot(sub(hit, pos), forward)
    return hit
  }
  // nothing under the pointer: stay near the content, else at the last depth
  const bubble = bubbleOf(boxes, { grow: 1.25, pad: 2 })
  return bubble ? pivotInBubble(origin, dir, bubble) : rayAtDepth(pos, forward, dir, depth)
}

const full: ViewCamera = { ...camera, anchor }
