// Hands seen by an iPhone (Vision's VNDetectHumanHandPoseRequest, with the LiDAR depth at the wrist) and sent over the
// network as the 21 points of each hand, never the picture. The message becomes the common `HandFrame` and takes the same
// path as a camera's frames. Ported from HomeSku's remote-hand.ts; the pose classifier is the shared one (`classifyPose`).
// DOM-free.
//
// Message: `{ type: 'hands', t, aspect?, hands: [{ points: [[x, y, confidence] x 21], depth, chirality }] }`, points
// normalised 0..1 in the upright image (portrait phone), origin top left, MediaPipe's order.
// Handedness: Vision reports the hand's actual chirality, so it is used as is (MediaPipe's labels are swapped, see mediapipe.ts).
import type { Hand, HandFrame, HandSample, Handedness, Landmark } from './types.ts'
import { mainHand, noHand, sampleOf, summarizeFrame } from './sample.ts'
import { normalizeFrame } from './frame.ts'
import { DEFAULT_POSES } from './config.ts'
import type { PoseConfig } from './config.ts'

/** Width / height of an iPhone's image in portrait (1440 x 1920). */
export const PHONE_ASPECT = 0.75
/** A hand is kept when its wrist is in this range, in metres from the phone. */
export interface HandRange { min: number; max: number }
export const DEFAULT_HAND_RANGE: HandRange = { min: 0.5, max: 3.5 }
/** A palm point below this confidence: the hand is not kept. */
export const MIN_POINT_CONFIDENCE = 0.3

export interface PhoneHand { points: Landmark[]; confidence: number[]; depth: number | null; chirality: Handedness | null }
export interface PhoneHands { t: number; aspect: number; hands: PhoneHand[] }

const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null

/** The phone's `hands` message; null if it is not one. A malformed hand is left out, two at most are kept. */
export function parsePhoneHands(value: unknown): PhoneHands | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (v.type !== 'hands' || !Array.isArray(v.hands)) return null
  const hands: PhoneHand[] = []
  for (const item of v.hands.slice(0, 4)) {
    if (!item || typeof item !== 'object') continue
    const h = item as Record<string, unknown>
    if (!Array.isArray(h.points) || h.points.length !== 21) continue
    const points: Landmark[] = []
    const confidence: number[] = []
    for (const p of h.points) {
      if (!Array.isArray(p)) break
      const x = num(p[0], -1, 2)
      const y = num(p[1], -1, 2)
      if (x === null || y === null) break
      points.push({ x, y })
      confidence.push(num(p[2], 0, 1) ?? 0)
    }
    if (points.length !== 21) continue
    hands.push({ points, confidence, depth: num(h.depth, 0.01, 50), chirality: h.chirality === 'left' || h.chirality === 'right' ? h.chirality : null })
    if (hands.length === 2) break
  }
  return { t: num(v.t, 0, 1e12) ?? 0, aspect: num(v.aspect, 0.2, 5) ?? PHONE_ASPECT, hands }
}

/** `0.5-3.5`, `0.5,3.5` or `0.5 3.5` (m); `off`: no filter (null); unreadable or absent: the default range. */
export function parseHandRange(text: string | null | undefined): HandRange | null {
  if (!text) return DEFAULT_HAND_RANGE
  if (/^(off|none|0)$/i.test(text.trim())) return null
  const parts = text.split(/[\s,;-]+/).filter(Boolean).map(Number)
  const [min, max] = parts
  if (parts.length !== 2 || !Number.isFinite(min) || !Number.isFinite(max) || min! < 0 || max! <= min!) return DEFAULT_HAND_RANGE
  return { min: min!, max: max! }
}

/** A phone hand is kept when its palm is sure and its wrist is in range (or its depth is unknown). */
export function keepsHand(hand: PhoneHand, range: HandRange | null): boolean {
  for (const index of [0, 5, 9, 13, 17]) if ((hand.confidence[index] ?? 0) < MIN_POINT_CONFIDENCE) return false
  if (!range || hand.depth === null) return true
  return hand.depth >= range.min && hand.depth <= range.max
}

/** The phone's message as a `HandFrame` (`now`: ms on the receiver's clock). The mirror is the receiver's: the phone looks at the room like a webcam over the screen, so it is true. */
export function frameFromPhone(message: PhoneHands, now: number, options: { range?: HandRange | null; mirror?: boolean } = {}): HandFrame {
  const range = options.range === undefined ? DEFAULT_HAND_RANGE : options.range
  const hands: Hand[] = message.hands.filter((h) => keepsHand(h, range)).map((h) => ({
    points: h.points, handedness: h.chirality, depth: h.depth, confidence: h.confidence,
  }))
  return { t: now, aspect: message.aspect, mirror: options.mirror ?? true, hands, source: 'phone' }
}

const round4 = (v: number): number => Math.round(v * 10000) / 10000
function rounded(sample: HandSample, aspect: number): HandSample {
  if (!sample.hand) return sample
  const point = <T extends { x: number; y: number; size: number; score: number; pinch: number }>(p: T): T => ({ ...p, x: round4(p.x), y: round4(p.y), size: round4(p.size), score: round4(p.score), pinch: round4(p.pinch) })
  const { other, ...main } = sample
  return { ...point(main), ...(other ? { other: point(other) } : {}), aspect: round4(aspect) }
}

/**
 * Phone messages to wall samples, for a relay that forwards one `HandSample` per message. The main hand is followed from
 * one message to the next (500 ms); a sample is returned even with no hand (the reader only learns by it that the hand left).
 * Goes through the same `normalizeFrame` and classifier as every other source.
 */
export function createPhoneHandReader(options: { range?: HandRange | null; poses?: PoseConfig } = {}): { push: (message: PhoneHands, now: number) => HandSample } {
  let lastMain: { t: number; x: number; y: number } | null = null
  const poses = options.poses ?? DEFAULT_POSES
  return {
    push(message, now) {
      const frame = normalizeFrame(frameFromPhone(message, now, { range: options.range }))
      if (!frame) return noHand(now)
      const summaries = summarizeFrame(frame, frame.mirror !== false, poses)
      const previous = lastMain && now - lastMain.t < 500 ? lastMain : null
      const main = mainHand(summaries, frame.aspect, previous)
      const sample = sampleOf(now, summaries, main, frame.aspect)
      if (sample.hand) lastMain = { t: now, x: sample.x, y: sample.y }
      return rounded(sample, message.aspect)
    },
  }
}
