// Pure press state machine: no DOM, no timers, no Date. Functions never mutate their input.
import type { PointerKind, PressConfig } from './types.ts'

export type Phase = 'wait' | 'held' | 'drag' | 'holdDrag' | 'off'
export interface Press {
  phase: Phase; kind: PointerKind
  x0: number; y0: number; t0: number
  x: number; y: number
  holdMs: number | null   // null = never held
  clickMs?: number        // per-press override of cfg.clickMs
  sticky?: boolean        // per-press: while waiting, moving neither disarms the hold nor starts a drag (see pressMove)
  noTap?: boolean         // moved past the tap tolerance while waiting: a release in 'wait' emits nothing
  hx?: number; hy?: number // position when 'held' fired (origin of the holdDragPx rule)
}
export type Out =
  | { type: 'held' }
  | { type: 'dragStart'; held: boolean }
  | { type: 'dragMove' }
  | { type: 'dragEnd'; cancelled: boolean }
  | { type: 'tap' }
  | { type: 'hold' }
  | { type: 'cancel' }

type Step = [Press, Out[]]

/** Movement tolerance in px: touch and pen get a larger one than the mouse. */
export function tolerance(kind: PointerKind, cfg: PressConfig): number {
  return kind === 'mouse' ? cfg.tapPx : cfg.tapPx * cfg.touchFactor
}

/** Movement tolerance in px for the long press: leaving it disarms the hold. */
export function holdTolerance(kind: PointerKind, cfg: PressConfig): number {
  const hp = cfg.holdPx ?? null
  const ht = cfg.holdTouchPx ?? null
  if (kind === 'mouse') return hp ?? cfg.tapPx
  if (ht !== null) return ht
  return hp !== null ? hp * cfg.touchFactor : cfg.tapPx * cfg.touchFactor
}

export function pressDown(kind: PointerKind, x: number, y: number, t: number, holdMs: number | null): Press {
  return { phase: 'wait', kind, x0: x, y0: y, t0: t, x, y, holdMs }
}

/** wait -> held once the hold delay has elapsed. */
export function pressTick(p: Press, t: number): Step {
  if (p.phase === 'wait' && p.holdMs !== null && t - p.t0 >= p.holdMs) {
    return [{ ...p, phase: 'held', hx: p.x, hy: p.y }, [{ type: 'held' }]]
  }
  return [p, []]
}

export function pressMove(p: Press, x: number, y: number, t: number, cfg: PressConfig): Step {
  if (p.phase === 'off') return [p, []]
  const [ticked, outs] = pressTick(p, t)
  const q: Press = { ...ticked, x, y }
  if (q.phase === 'drag' || q.phase === 'holdDrag') return [q, [...outs, { type: 'dragMove' }]]
  if (q.phase === 'held') {
    // After the hold: holdDragPx (from where 'held' fired) when set, else the tap tolerance from the origin.
    // A sticky press may have drifted far from its origin before the hold: its tolerance always counts
    // from where 'held' fired.
    const hd = cfg.holdDragPx ?? null
    const out = hd !== null || q.sticky
      ? Math.hypot(x - (q.hx ?? q.x0), y - (q.hy ?? q.y0)) > (hd ?? tolerance(q.kind, cfg))
      : Math.hypot(x - q.x0, y - q.y0) > tolerance(q.kind, cfg)
    if (out) return [{ ...q, phase: 'holdDrag' }, [...outs, { type: 'dragStart', held: true }]]
    return [q, outs]
  }
  // Still waiting. Leaving the tap tolerance (strictly) forbids the tap; leaving the hold tolerance
  // disarms the hold; a drag starts once past the tap tolerance and the hold is disarmed or also left.
  const d = Math.hypot(x - q.x0, y - q.y0)
  const tapTol = tolerance(q.kind, cfg)
  // Sticky: the hold stays armed wherever the pointer goes and no drag starts before it (with no hold,
  // holdMs null, the press waits until its release or a cancel). Leaving the tap tolerance still forbids the tap.
  if (q.sticky) return [d > tapTol && !q.noTap ? { ...q, noTap: true } : q, outs]
  const holdTol = holdTolerance(q.kind, cfg)
  if (d > tapTol && (q.holdMs === null || d > holdTol)) {
    return [{ ...q, phase: 'drag' }, [...outs, { type: 'dragStart', held: false }]]
  }
  let w = q
  if (d > tapTol && !w.noTap) w = { ...w, noTap: true }
  if (d > holdTol && w.holdMs !== null) w = { ...w, holdMs: null }
  return [w, outs]
}

export function pressUp(p: Press, t: number, cfg: PressConfig): Step {
  if (p.phase === 'off') return [p, []]
  const [q, outs] = pressTick(p, t)
  const off: Press = { ...q, phase: 'off' }
  switch (q.phase) {
    case 'wait': return [off, !q.noTap && t - q.t0 <= (q.clickMs ?? cfg.clickMs) ? [...outs, { type: 'tap' }] : outs]
    case 'held': return [off, [...outs, { type: 'hold' }]]
    default: return [off, [...outs, { type: 'dragEnd', cancelled: false }]]
  }
}

export function pressCancel(p: Press): Step {
  const off: Press = { ...p, phase: 'off' }
  if (p.phase === 'drag' || p.phase === 'holdDrag') return [off, [{ type: 'dragEnd', cancelled: true }]]
  if (p.phase === 'off') return [p, []]
  return [off, [{ type: 'cancel' }]]
}

/** Is this tap the second of a double tap, given the previous tap? */
export function isDouble(prev: { x: number; y: number; t: number } | null, x: number, y: number, t: number, cfg: PressConfig): boolean {
  return prev !== null && t - prev.t <= cfg.doubleMs && Math.hypot(x - prev.x, y - prev.y) <= cfg.doublePx
}

/** Time of the hold deadline while waiting, else null. */
export function nextDeadline(p: Press): number | null {
  return p.phase === 'wait' && p.holdMs !== null ? p.t0 + p.holdMs : null
}
