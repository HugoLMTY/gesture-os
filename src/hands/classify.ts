// The one pose classifier: 21 landmarks -> a pose, the same for MediaPipe, an MJPEG stream and an iPhone's Vision points.
// Merged from HomeSku's hand-sample.ts / remote-hand.ts (finger ratios, fist, thumbs-up, V, index) and Teardown's pinch and L.
// It never reads MediaPipe's gesture labels unless `category` is given (the optional GestureRecognizer), and then only to
// confirm: the fingers decide. Every threshold is `HandsConfig.poses`. No DOM.
import { DEFAULT_POSES } from './config.ts'
import type { PoseConfig } from './config.ts'
import type { Hand, HandPose, HandSummary, Landmark } from './types.ts'

const PALM = [0, 5, 9, 13, 17] as const
const WRIST = 0
const THUMB_TIP = 4
const INDEX_MCP = 5
const INDEX_TIP = 8
const MIDDLE_MCP = 9
const FINGERS = [[6, 8], [10, 12], [14, 16], [18, 20]] as const // [PIP, tip] of index, middle, ring, little

const MP_POSES: Readonly<Record<string, HandPose>> = { Open_Palm: 'open', Closed_Fist: 'fist', Pointing_Up: 'point', Thumb_Up: 'thumbup', Victory: 'victory' }
/** The pose of a MediaPipe GestureRecognizer category name; anything else (`None`, `Thumb_Down`, `ILoveYou`…) is `other`. */
export function poseOfCategory(name: string | undefined): HandPose {
  return (name !== undefined ? MP_POSES[name] : undefined) ?? 'other'
}

const len = (a: Landmark | undefined, b: Landmark | undefined, aspect: number): number =>
  a && b ? Math.hypot((a.x - b.x) * aspect, a.y - b.y) : 0

/** Wrist-to-tip over wrist-to-PIP for the index, middle, ring and little finger; null without readable landmarks. Distances, not an order of y: the hand may turn. */
export function fingerRatios(points: readonly Landmark[], aspect: number): number[] | null {
  if (!(len(points[WRIST], points[MIDDLE_MCP], aspect) > 0)) return null
  return FINGERS.map(([pip, tip]) => {
    const base = len(points[WRIST], points[pip], aspect)
    return base > 0 ? len(points[WRIST], points[tip], aspect) / base : 1.15
  })
}

export interface PoseRead { pose: HandPose; score: number }
const clamp01 = (n: number): number => Math.max(0, Math.min(1, n))

/**
 * The pose from the fingers, with a score (0.4 at the threshold, 1 with `marginFull` to spare on the least clear finger):
 * pinch (thumb tip on index tip, index not folded, the other fingers out), fist (four folded), thumbs-up (four folded,
 * the thumb out and above the index knuckle), V (index and middle out, ring and little folded), L (index out, ring and
 * little folded, the thumb out; the middle finger is free), pointing index (the others folded, thumb in), open (four out).
 * Anything else is `other` with score 0. Not the camera's mirror: only distances.
 */
export function classifyPose(points: readonly Landmark[], aspect: number, cfg: PoseConfig = DEFAULT_POSES): PoseRead {
  const r = fingerRatios(points, aspect)
  if (!r) return { pose: 'other', score: 0 }
  const out = r.map((x) => x - cfg.extended)
  const fold = r.map((x) => cfg.folded - x)
  const score = (...margins: number[]): number => clamp01(0.4 + (0.6 * Math.min(...margins)) / cfg.marginFull)
  const all = (m: number[]): boolean => m.every((x) => x > 0)
  const size = len(points[WRIST], points[MIDDLE_MCP], aspect)
  const thumb = points[THUMB_TIP]!
  const knuckle = points[INDEX_MCP]!
  const reach = len(thumb, knuckle, aspect) / size - cfg.thumbOut // > 0: the thumb is out
  const rise = (knuckle.y - thumb.y) / size - cfg.thumbUp          // > 0: and up
  const pinch = len(thumb, points[INDEX_TIP], aspect) / size
  const indexOk = r[0]! >= cfg.indexOut
  const fist = all(fold)
  const othersOut = Math.min(r[1]!, r[2]!, r[3]!)
  if (!fist && indexOk && pinch < cfg.pinchOn && (cfg.pinchOthers <= 0 || othersOut >= cfg.pinchOthers)) {
    return { pose: 'pinch', score: score(cfg.pinchOn - pinch, r[0]! - cfg.indexOut) }
  }
  if (fist) {
    if (reach > 0 && rise > 0 && thumb.y < points[WRIST]!.y) return { pose: 'thumbup', score: score(...fold, reach / 2, rise / 2) }
    return { pose: 'fist', score: score(...fold) }
  }
  if (all(out)) return { pose: 'open', score: score(...out) }
  if (out[0]! > 0 && out[1]! > 0 && fold[2]! > 0 && fold[3]! > 0) return { pose: 'victory', score: score(out[0]!, out[1]!, fold[2]!, fold[3]!) }
  if (out[0]! > 0 && fold[2]! > 0 && fold[3]! > 0 && reach > 0) return { pose: 'L', score: score(out[0]!, fold[2]!, fold[3]!, reach / 2) }
  if (out[0]! > 0 && fold[1]! > 0 && fold[2]! > 0 && fold[3]! > 0) return { pose: 'point', score: score(out[0]!, fold[1]!, fold[2]!, fold[3]!) }
  return { pose: 'other', score: 0 }
}

/** The index is not folded (its tip is not back toward the palm). With no readable landmarks: true. */
export function indexOut(points: readonly Landmark[], aspect: number, cfg: PoseConfig = DEFAULT_POSES): boolean {
  const r = fingerRatios(points, aspect)
  return !r || r[0]! >= cfg.indexOut
}

/**
 * The summary of one hand: palm centre (mirrored when `mirror`), size in image heights (x corrected by the aspect), the pinch
 * ratio, the pose. `hand.category`, when present, is the GestureRecognizer's label: a named pose is believed when its score is
 * at least `categoryScore` (a pinch, which the recognizer has no word for, is kept); otherwise the fingers decide.
 */
export function summarizeHand(hand: Hand, aspect: number, mirror: boolean, cfg: PoseConfig = DEFAULT_POSES): HandSummary | null {
  const points = hand.points
  if (!points || points.length < 21 || !(aspect > 0)) return null
  let sx = 0
  let sy = 0
  for (const i of PALM) {
    const p = points[i]
    if (!p) return null
    sx += p.x
    sy += p.y
  }
  const size = len(points[WRIST], points[MIDDLE_MCP], aspect)
  const pinch = size > 0 ? len(points[THUMB_TIP], points[INDEX_TIP], aspect) / size : 0
  let { pose, score } = classifyPose(points, aspect, cfg)
  const cat = hand.category
  if (cat && pose !== 'pinch') {
    const named = poseOfCategory(cat.name)
    if (named !== 'other' && cat.score >= cfg.categoryScore) ({ pose, score } = { pose: named, score: cat.score })
  }
  const cx = sx / PALM.length
  return {
    x: mirror ? 1 - cx : cx, y: sy / PALM.length, size, pose, score, pinch,
    indexOut: indexOut(points, aspect, cfg), handedness: hand.handedness, depth: hand.depth ?? null,
  }
}
