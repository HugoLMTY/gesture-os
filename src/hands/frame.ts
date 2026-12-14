// The common format and its one entry from outside: `normalizeFrame` re-reads a frame that came from anywhere (a network
// message, a detector's result mapped by a source) and returns a clean `HandFrame`, or null. Every source goes through it,
// then through `hands.push`, so MediaPipe, an MJPEG stream and points received from the network take exactly one path.
// DOM-free.
import type { Hand, HandFrame, Handedness, Landmark } from './types.ts'

/** Hands kept per frame (the recognizers read the two first). */
export const MAX_HANDS = 2
const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null
const side = (v: unknown): Handedness | null => (v === 'left' || v === 'right' ? v : null)

function readHand(v: unknown): Hand | null {
  if (!v || typeof v !== 'object') return null
  const h = v as Record<string, unknown>
  if (!Array.isArray(h.points) || h.points.length !== 21) return null
  const points: Landmark[] = []
  for (const p of h.points) {
    if (!p || typeof p !== 'object') return null
    const q = p as Record<string, unknown>
    const x = num(q.x, -1, 2), y = num(q.y, -1, 2)
    if (x === null || y === null) return null
    const z = num(q.z, -10, 10)
    points.push(z === null ? { x, y } : { x, y, z })
  }
  const out: Hand = { points, handedness: side(h.handedness) }
  const depth = num(h.depth, 0.01, 50)
  if (depth !== null) out.depth = depth
  const score = num(h.score, 0, 1)
  if (score !== null) out.score = score
  if (Array.isArray(h.confidence) && h.confidence.length === 21) out.confidence = h.confidence.map((c) => num(c, 0, 1) ?? 0)
  const cat = h.category as Record<string, unknown> | undefined
  if (cat && typeof cat.name === 'string' && num(cat.score, 0, 1) !== null) out.category = { name: cat.name.slice(0, 40), score: cat.score as number }
  return out
}

/** A frame re-read: finite time, a plausible aspect, at most two well-formed hands (a malformed hand is dropped, not the frame). */
export function normalizeFrame(value: unknown): HandFrame | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const t = num(v.t, 0, 1e15)
  if (t === null || !Array.isArray(v.hands)) return null
  const hands: Hand[] = []
  for (const item of v.hands.slice(0, 4)) {
    const h = readHand(item)
    if (h) hands.push(h)
    if (hands.length === MAX_HANDS) break
  }
  const frame: HandFrame = { t, aspect: num(v.aspect, 0.2, 5) ?? 4 / 3, hands }
  if (typeof v.mirror === 'boolean') frame.mirror = v.mirror
  if (typeof v.source === 'string') frame.source = v.source.slice(0, 40)
  return frame
}
