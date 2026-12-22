// The numbers behind motion.ts, without the DOM so they can be tested.

export const clamp = (v: number) => Math.min(1, Math.max(-1, v))

/**
 * Where the mouse is along one side of a box: 0 at its centre, -1 on its first edge (left, top), 1 on the other one, and
 * no further beyond them.
 */
export const pointerAxis = (pointer: number, start: number, size: number) => (size > 0 ? clamp((pointer - start - size / 2) / (size / 2)) : 0)

/** Whether a point is in a box, its edges included. */
export const inside = (x: number, y: number, box: { left: number; top: number; width: number; height: number }) =>
  x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height

/** Progress of a box through the viewport: -1 with its centre on the bottom edge, 0 centred, 1 on the top edge. */
export const scrollProgress = (top: number, height: number, viewport: number) => (viewport > 0 ? clamp(1 - (2 * (top + height / 2)) / viewport) : 0)

/**
 * Exponential smoothing by elapsed time, so 60 Hz and 120 Hz draw the same curve: after `tau` ms about two thirds of the
 * way is done. Lands on the target once closer than `near`, which is what lets the loop stop.
 */
export function approach(value: number, target: number, elapsed: number, tau: number, near: number) {
  const next = target + (value - target) * Math.exp(-elapsed / tau)
  return Math.abs(target - next) < near ? target : next
}

/** At most 3 decimals, and never "-0". */
export const round3 = (v: number) => Math.round(v * 1000) / 1000 || 0

/** A block starts at most this many pixels of scroll before its place when the page's end cuts its way short. */
const SHORTEST = 100

/**
 * How much of its rise a block still has to do, 1 to 0, at this scroll position. `top` is its place in the layout, from
 * the top of the page. It starts `lead` pixels after that place enters the window and takes `span` pixels of scroll, and
 * is over by the last scroll position (`max`) at the latest. What the window shows with the page at the top never rises.
 */
export function riseLeft(scroll: number, top: number, viewport: number, max: number, lead: number, span: number) {
  if (top < viewport) return 0
  const enters = top - viewport + lead
  const end = Math.min(enters + span, max)
  const begin = Math.max(0, Math.min(enters, end - Math.min(span, SHORTEST)))
  if (end <= begin) return 0
  // Fast at first, then it settles.
  return (1 - Math.min(1, Math.max(0, (scroll - begin) / (end - begin)))) ** 1.5
}
