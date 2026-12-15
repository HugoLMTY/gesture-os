// Pairing geometry: where two screens sit once a drag left one through an edge and entered the other. Pure, on plain
// JSON, no state. The controller (spatial.ts) carries the messages; this only answers "where would they go".
import { opposite } from './arrangement.ts'
import type { Arrangement, Edge, PlacedScreen } from './arrangement.ts'

export interface PairSide {
  device: string
  /** `from`: the edge the drag left through. `to`: the edge it came in through. */
  edge: Edge
  /** 0..1 along that edge. */
  pos: number
  /** The screen's size in mm; only used when the device is not placed yet. */
  mm: { width: number; height: number }
}
export interface PairPlacement {
  /** Both screens, as they would sit (empty when the input is not usable). */
  rects: Record<string, PlacedScreen>
  /** The device that was already placed and would move; null when none does. */
  moves: string | null
}

export const MAX_SCREEN_MM = 10000
export const validMm = (m: unknown): m is { width: number; height: number } => {
  const s = m as { width?: unknown; height?: unknown } | null
  return typeof s === 'object' && s !== null && typeof s.width === 'number' && typeof s.height === 'number'
    && s.width > 0 && s.height > 0 && s.width <= MAX_SCREEN_MM && s.height <= MAX_SCREEN_MM
}
const PAD = 0.05                                      // two points at opposite corners would not even touch
const clampPos = (n: number) => (n < PAD ? PAD : n > 1 - PAD ? 1 - PAD : n)

/** A screen of `size` across `edge` of `anchor`, its point `sPos` facing the anchor's point `aPos` (whole mm). */
function across(anchor: PlacedScreen, edge: Edge, aPos: number, size: { width: number; height: number }, sPos: number): PlacedScreen {
  const { width, height } = size
  const alongY = anchor.y + aPos * anchor.height - sPos * height
  const alongX = anchor.x + aPos * anchor.width - sPos * width
  const r = edge === 'right' ? { x: anchor.x + anchor.width, y: alongY }
    : edge === 'left' ? { x: anchor.x - width, y: alongY }
      : edge === 'bottom' ? { x: alongX, y: anchor.y + anchor.height }
        : { x: alongX, y: anchor.y - height }
  return { x: Math.round(r.x), y: Math.round(r.y), width, height }
}

/**
 * The placement a pairing gesture gives. The exit position and the entry position face each other across the exit edge
 * (a rotated entry edge is not modelled: the proportion along the edge is used as is). Neither placed: the source goes
 * to the origin. One placed: the other goes next to it. Both: the entering one moves (`moves`).
 */
export function pairPlacement(a: Arrangement, o: { from: PairSide; to: PairSide }): PairPlacement {
  const { from: f, to: t } = o
  const none: PairPlacement = { rects: {}, moves: null }
  if (f.device === t.device || !validMm(f.mm) || !validMm(t.mm) || !Number.isFinite(f.pos) || !Number.isFinite(t.pos)) return none
  const fp = a.screens[f.device], tp = a.screens[t.device]
  const fpos = clampPos(f.pos), tpos = clampPos(t.pos)
  const fSize = fp ? { width: fp.width, height: fp.height } : f.mm
  const tSize = tp ? { width: tp.width, height: tp.height } : t.mm
  if (!fp && tp) {                                    // only the entering one is placed: the source goes next to it
    const from = across(tp, opposite(f.edge), tpos, fSize, fpos)
    return { rects: { [f.device]: from, [t.device]: { ...tp } }, moves: null }
  }
  const from: PlacedScreen = fp ? { ...fp } : { x: 0, y: 0, width: fSize.width, height: fSize.height }
  const to = across(from, f.edge, fpos, tSize, tpos)
  const moved = tp !== undefined && (tp.x !== to.x || tp.y !== to.y)
  return { rects: { [f.device]: from, [t.device]: to }, moves: moved ? t.device : null }
}
