// HomeSku's per-frame `HandSample` (one main hand and the other): built from summaries, re-read when it comes from the
// network. DOM-free.
import type { HandFrame, HandPoint, HandPose, HandSample, HandSummary } from './types.ts'
import { summarizeHand } from './classify.ts'
import { DEFAULT_POSES } from './config.ts'
import type { PoseConfig } from './config.ts'

/** No hand seen. */
export function noHand(t: number): HandSample {
  return { t, hand: false, x: 0, y: 0, size: 0, pose: 'other', score: 0, pinch: 0 }
}

const point = (s: HandSummary): HandPoint => ({ x: s.x, y: s.y, size: s.size, pose: s.pose, score: s.score, pinch: s.pinch })

/**
 * The sample of a frame: `main` (index into `summaries`) in the main fields, the first other hand in `other`. A sample
 * with no main hand is `noHand`. `aspect` rides along only when it is not the reader's own.
 */
export function sampleOf(t: number, summaries: readonly (HandSummary | null)[], main: number, aspect?: number): HandSample {
  const first = summaries[main]
  if (!first) return noHand(t)
  const rest = summaries.find((s, i) => s && i !== main)
  return {
    t, hand: true, ...point(first), indexOut: first.indexOut,
    ...(rest ? { other: point(rest) } : {}),
    ...(aspect === undefined ? {} : { aspect }),
  }
}

/**
 * Which hand is the main one, stable from one frame to the next (the detector may change the order of its hands): the
 * nearest to `previous` (the main hand's place a moment ago), else the largest. Returns the index, or -1 without a hand.
 */
export function mainHand(points: readonly ({ x: number; y: number; size: number } | null)[], aspect: number, previous: { x: number; y: number } | null): number {
  let best = -1
  let bestKey = Infinity
  points.forEach((p, i) => {
    if (!p) return
    const key = previous ? Math.hypot((p.x - previous.x) * aspect, p.y - previous.y) : -p.size
    if (key < bestKey) { bestKey = key; best = i }
  })
  return best
}

/** The summaries of a frame, in the frame's order (`null` for a hand whose landmarks cannot be read). */
export function summarizeFrame(frame: HandFrame, mirror: boolean, cfg: PoseConfig = DEFAULT_POSES): (HandSummary | null)[] {
  return frame.hands.slice(0, 2).map((h) => summarizeHand(h, frame.aspect, mirror, cfg))
}

const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null
const round4 = (v: number): number => Math.round(v * 10000) / 10000
const POSES: readonly HandPose[] = ['open', 'fist', 'pinch', 'L', 'point', 'thumbup', 'victory', 'other']

function parsePoint(v: Record<string, unknown>): HandPoint | null {
  const x = num(v.x, -1, 2), y = num(v.y, -1, 2), size = num(v.size, 0, 4), score = num(v.score, 0, 1), pinch = num(v.pinch, 0, 100)
  const pose = POSES.find((p) => p === v.pose)
  if (x === null || y === null || size === null || score === null || pinch === null || !pose) return null
  return { x: round4(x), y: round4(y), size: round4(size), pose, score: round4(score), pinch: round4(pinch) }
}

/** A sample received from the network (a relay of one device's samples to another), re-read field by field: nothing else passes. Null when malformed. */
export function parseHandSample(value: unknown): HandSample | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const t = num(v.t, 0, 1e14)
  if (t === null || typeof v.hand !== 'boolean') return null
  if (!v.hand) return noHand(t)
  const main = parsePoint(v)
  if (!main) return null
  const other = v.other && typeof v.other === 'object' ? parsePoint(v.other as Record<string, unknown>) : null
  const aspect = num(v.aspect, 0.2, 5)
  return {
    t, hand: true, ...main,
    ...(typeof v.indexOut === 'boolean' ? { indexOut: v.indexOut } : {}),
    ...(other ? { other } : {}),
    ...(aspect === null ? {} : { aspect: round4(aspect) }),
  }
}
