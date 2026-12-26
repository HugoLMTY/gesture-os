// ---8<---
// test/drawn-hand.ts
import type { HandFrame, Landmark } from 'gesture-os/hands'

type Shape = 'open' | 'fist' | 'pinch' | 'thumbup'

/** 21 points like MediaPipe's: a hand, fingers up, wrist at (cx, cy), in image fractions (0..1). */
export function drawnHand(cx: number, cy: number, shape: Shape, size = 0.1): Landmark[] {
  const at = (along: number, across: number): Landmark => ({ x: cx + across * size, y: cy - along * size })
  const p: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  const out = shape === 'open' || shape === 'pinch'
  ;[-0.3, 0, 0.25, 0.5].forEach((across, i) => {
    const base = 5 + i * 4                               // index, middle, ring, little
    p[base] = at(1, across)
    p[base + 1] = at(1.25, across)
    p[base + 2] = at(out ? 1.65 : 1.15, across)
    p[base + 3] = at(out ? 2 : 0.95, across)
  })
  p[1] = at(0.3, -0.3); p[2] = at(0.6, -0.5); p[3] = at(0.8, -0.55)      // thumb
  p[4] = shape === 'open' ? { x: p[5]!.x - 0.9 * size, y: p[5]!.y }
    : shape === 'pinch' ? { ...p[8]! }
    : shape === 'thumbup' ? { x: p[5]!.x - 0.3 * size, y: p[5]!.y - 0.8 * size }
    : { x: p[5]!.x + 0.2 * size, y: p[5]!.y + 0.2 * size }
  return p
}

/** A frame with one right hand, mirrored like a selfie view: `x` is where the user sees it. */
export const frameOf = (t: number, x: number, y: number, shape: Shape): HandFrame =>
  ({ t, aspect: 1, mirror: true, hands: [{ points: drawnHand(1 - x, y, shape), handedness: 'right' }] })
