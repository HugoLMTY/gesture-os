// Pure press state machine: no DOM, no timers, no Date. Functions never mutate their input.
import type { PointerKind, PressConfig } from './types.ts'

export type Phase = 'wait' | 'held' | 'drag' | 'holdDrag' | 'off'
export interface Press {
  phase: Phase; kind: PointerKind
  x0: number; y0: number; t0: number
  x: number; y: number
  holdMs: number | null   // null = never held
  clickMs?: number        // per-press override of cfg.clickMs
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

export function pressDown(kind: PointerKind, x: number, y: number, t: number, holdMs: number | null): Press {
  return { phase: 'wait', kind, x0: x, y0: y, t0: t, x, y, holdMs }
}

/** wait -> held once the hold delay has elapsed. */
export function pressTick(p: Press, t: number): Step {
  if (p.phase === 'wait' && p.holdMs !== null && t - p.t0 >= p.holdMs) {
    return [{ ...p, phase: 'held' }, [{ type: 'held' }]]
  }
  return [p, []]
}

export function pressMove(p: Press, x: number, y: number, t: number, cfg: PressConfig): Step {
  if (p.phase === 'off') return [p, []]
  const [ticked, outs] = pressTick(p, t)
  const q: Press = { ...ticked, x, y }
  if (q.phase === 'drag' || q.phase === 'holdDrag') return [q, [...outs, { type: 'dragMove' }]]
  // Leaving the tolerance (strictly) starts a drag; after the hold deadline it is a holdDrag.
  if (Math.hypot(x - q.x0, y - q.y0) > tolerance(q.kind, cfg)) {
    const held = q.phase === 'held'
    return [{ ...q, phase: held ? 'holdDrag' : 'drag' }, [...outs, { type: 'dragStart', held }]]
  }
  return [q, outs]
}

export function pressUp(p: Press, t: number, cfg: PressConfig): Step {
  if (p.phase === 'off') return [p, []]
  const [q, outs] = pressTick(p, t)
  const off: Press = { ...q, phase: 'off' }
  switch (q.phase) {
    case 'wait': return [off, t - q.t0 <= (q.clickMs ?? cfg.clickMs) ? [...outs, { type: 'tap' }] : outs]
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
