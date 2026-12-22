// Development only: a drawn hand (21 points, as MediaPipe orders them) to try the gestures without a camera.
import type { HandFrame, Landmark } from 'gesture-os/hands'

export interface DrawnHand {
  /** Where the wrist is, as the person sees it (0..1 of the camera picture). */
  x: number
  y: number
  pose: 'open' | 'fist' | 'pinch'
}

function points(cx: number, cy: number, pose: DrawnHand['pose'], size = 0.1): Landmark[] {
  const at = (along: number, across: number): Landmark => ({ x: cx + across * size, y: cy - along * size })
  const p: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  const out = pose !== 'fist'
  ;[-0.3, 0, 0.25, 0.5].forEach((across, i) => {
    const base = 5 + i * 4
    p[base] = at(1, across)
    p[base + 1] = at(1.25, across)
    p[base + 2] = at(out ? 1.65 : 1.15, across)
    p[base + 3] = at(out ? 2 : 0.95, across)
  })
  p[1] = at(0.3, -0.3)
  p[2] = at(0.6, -0.5)
  p[3] = at(0.8, -0.55)
  p[4] =
    pose === 'open' ? { x: p[5]!.x - 0.9 * size, y: p[5]!.y }
    : pose === 'pinch' ? { ...p[8]! }
    : { x: p[5]!.x + 0.2 * size, y: p[5]!.y + 0.2 * size }
  return p
}

export function drawnFrame(t: number, hand: DrawnHand | null): HandFrame {
  return {
    t,
    aspect: 1,
    mirror: true,
    hands: hand ? [{ points: points(1 - hand.x, hand.y, hand.pose), handedness: 'right' }] : [],
  }
}
