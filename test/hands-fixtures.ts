// Shared drawings for the hands tests: 21 points like MediaPipe's, and frames around them. Not a test file.
import type { Hand, HandFrame, Handedness, Landmark } from '../src/hands/index.ts'
import type { Pt } from '../src/hands/view.ts'

export type Finger = 'out' | 'in'
export interface Shape { fingers: [Finger, Finger, Finger, Finger]; thumb: 'in' | 'up' | 'side'; pinched?: boolean }

export const OPEN: Shape = { fingers: ['out', 'out', 'out', 'out'], thumb: 'side' }
export const FIST: Shape = { fingers: ['in', 'in', 'in', 'in'], thumb: 'in' }
export const PINCH: Shape = { fingers: ['out', 'out', 'out', 'out'], thumb: 'in', pinched: true }
export const L_POSE: Shape = { fingers: ['out', 'in', 'in', 'in'], thumb: 'side' }
export const POINT: Shape = { fingers: ['out', 'in', 'in', 'in'], thumb: 'in' }
export const VICTORY: Shape = { fingers: ['out', 'out', 'in', 'in'], thumb: 'in' }

/** A hand, fingers up, wrist at (cx, cy), `size` = wrist to middle knuckle in image heights. */
export function points(cx: number, cy: number, size: number, shape: Shape, aspect = 1): Landmark[] {
  const at = (along: number, across: number): Landmark => ({ x: cx + (across * size) / aspect, y: cy - along * size })
  const p: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  const across = [-0.3, 0, 0.25, 0.5]
  shape.fingers.forEach((finger, i) => {
    const b = 5 + i * 4
    p[b] = at(1, across[i]!)
    p[b + 1] = at(1.25, across[i]!)
    p[b + 2] = at(finger === 'out' ? 1.65 : 1.15, across[i]!)
    p[b + 3] = at(finger === 'out' ? 2 : 0.95, across[i]!)
  })
  const knuckle = p[5]!
  p[1] = at(0.3, -0.3); p[2] = at(0.6, -0.5); p[3] = at(0.8, -0.55)
  if (shape.thumb === 'in') p[4] = { x: knuckle.x + (0.2 * size) / aspect, y: knuckle.y + 0.2 * size }
  else if (shape.thumb === 'up') p[4] = { x: knuckle.x, y: knuckle.y - 0.9 * size }
  else p[4] = { x: knuckle.x - (0.9 * size) / aspect, y: knuckle.y }
  if (shape.pinched) p[4] = { ...p[8]! }
  return p
}

export interface Placed { x: number; y: number; shape: Shape; side?: Handedness | null; size?: number }
/** A frame with the hands placed at `x` as the USER sees it (x grows to the user's right); mirror: true flips the picture. */
export function frame(t: number, hands: Placed[], opts: { aspect?: number; mirror?: boolean; flipped?: boolean } = {}): HandFrame {
  const aspect = opts.aspect ?? 1
  const mirror = opts.mirror ?? true
  return {
    t, aspect, mirror,
    hands: hands.map((h): Hand => ({
      points: points(mirror ? 1 - h.x : h.x, h.y, h.size ?? 0.1, h.shape, aspect),
      handedness: h.side === undefined ? null : h.side,
    })),
  }
}
export const DT = 67
/** `n` frames from `t0`, the same hands. */
export function hold(t0: number, n: number, hands: Placed[], opts: Parameters<typeof frame>[2] = {}): HandFrame[] {
  return Array.from({ length: n }, (_, i) => frame(t0 + i * DT, hands, opts))
}

// Teardown's drawings (palm 0.1 high, fingers by pose) for the view recognizer's scenarios.
export type TdPose = 'open' | 'pinch' | 'fist' | 'relaxed' | 'half' | 'L' | 'L2' | 'Ldown' | 'Lhalf' | 'three' | 'n1' | 'n2' | 'n4'
/** Une main droite, paume face à la caméra : le poignet en bas, la paume de 0,1 de haut, centrée sur (cx, cy).
 *  `gap` : l'écart pouce-index d'une pince (0,01 serrée ; 0,038 à mi-chemin des seuils), en hauteurs d'image. */
export function teardownHand(cx: number, cy: number, pose: TdPose, gap = pose === 'half' ? 0.038 : 0.01): Pt[] {
  const P: Pt[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  P[0] = { x: cx, y: cy + 0.1 }
  const cols = [cx - 0.03, cx, cx + 0.03, cx + 0.06]
  cols.forEach((x, f) => {
    const base = 5 + f * 4
    P[base] = { x, y: cy }
    const ext = pose === 'open' || (pose === 'pinch' && f > 0) || (pose === 'half' && f > 0) || (pose === 'L' && f === 0) || (pose === 'L2' && f < 2) || (pose === 'three' && f < 3) || (pose === 'n1' && f < 1) || (pose === 'n2' && f < 2) || pose === 'n4'
    P[base + 1] = { x, y: ext ? cy - 0.04 : cy - 0.03 }
    P[base + 2] = { x, y: ext ? cy - 0.07 : cy - 0.01 }
    P[base + 3] = { x, y: ext ? cy - 0.09 : pose === 'relaxed' ? cy - 0.02 : cy + 0.02 }
  })
  for (const i of [1, 2, 3]) P[i] = { x: cx - 0.05, y: cy + 0.05 }
  if (pose === 'pinch' || pose === 'half') {
    // L'index vient au pouce (la pince) ; « half » : à mi-chemin (entre les deux seuils).
    P[8] = { x: cx - 0.04, y: cy - 0.06 }
    P[4] = { x: cx - 0.04 + gap, y: cy - 0.06 }
  } else if (pose === 'fist') P[4] = { x: cx - 0.02, y: cy + 0.03 }
  else if (pose === 'three' || pose === 'n4') P[4] = { x: cx + 0.04, y: cy + 0.03 } // le pouce replié vers l'auriculaire
  else if (pose === 'n1' || pose === 'n2') P[4] = { x: cx, y: cy + 0.03 } // le pouce sur les doigts repliés
  else if (pose.startsWith('L')) {
    // Le pouce écarté sur le côté ; à mi-course, l'index pointe de biais.
    P[4] = { x: cx - 0.12, y: cy + 0.02 }
    if (pose === 'Lhalf') {
      P[6] = { x: cx - 0.05, y: cy - 0.02 }
      P[7] = { x: cx - 0.07, y: cy - 0.025 }
      P[8] = { x: cx - 0.09, y: cy - 0.03 }
    }
  }
  else P[4] = { x: cx - 0.09, y: cy + 0.01 }
  return P
}

/** La main tournée autour du poignet pour pointer la caméra (l'écran), puis de `yaw` degrés vers la droite de l'image et
 *  `pitch` vers le bas. */
export function aiming(P: Pt[], yaw = 0, pitch = 0): Pt[] {
  const w = P[0]
  const a = ((90 + pitch) * Math.PI) / 180
  const b = (yaw * Math.PI) / 180
  return P.map((q) => {
    const x = q.x - w.x
    const y = q.y - w.y
    const z = q.z ?? 0
    // Basculée vers la caméra (autour de x), puis tournée (autour de y).
    const y1 = y * Math.cos(a) - z * Math.sin(a)
    const z1 = y * Math.sin(a) + z * Math.cos(a)
    return { x: w.x + x * Math.cos(b) - z1 * Math.sin(b), y: w.y + y1, z: x * Math.sin(b) + z1 * Math.cos(b) }
  })
}
