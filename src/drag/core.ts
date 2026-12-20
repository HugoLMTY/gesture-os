// Pure core of the drag-and-drop layer: the state machine (idle, pending, dragging), the choice of the drop target,
// the validation of every target and the open-on-hover timer. No DOM, no Date: timers are injectable.
// `S` is a source and `T` a target; the core only ever compares them with `===` (the DOM layer uses elements).
import { edgeScrollSpeed } from '../grid/geometry.ts'

export type DragPhase = 'idle' | 'pending' | 'dragging'

/** Why a drag ended without a drop. `outside`: released over no target. `refused`: released over a target that does not accept it. */
export type DragCancelReason = 'escape' | 'blur' | 'pointercancel' | 'multitouch' | 'leave' | 'api' | 'outside' | 'refused'

export type DragCoreEvent<S, T> =
  | { type: 'start'; source: S }
  | { type: 'over'; source: S; target: T | null; accepted: boolean }
  | { type: 'open'; source: S; target: T }
  | { type: 'drop'; source: S; target: T }
  | { type: 'cancel'; source: S; reason: DragCancelReason }

export interface DragCoreOptions<S, T> {
  /** May `source` be dropped on `target`? Read once per target and per drag (a throw counts as a refusal). Default: always. */
  accept?: (source: S, target: T) => boolean
  /** Hovering an accepting target this long fires `open` once (a folder that opens under a dragged item). `null` / 0: never. Default 800. */
  openDelayMs?: number | null
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

export interface DragCoreState<S, T> {
  phase: DragPhase
  source: S | null
  /** The hovered target (accepting or not), `null` over none. */
  over: T | null
  /** The hovered target accepts the source. */
  accepted: boolean
}

export interface DragCore<S, T> {
  /** idle -> pending: a source was pressed and may become a drag. False when not idle. */
  press(source: S): boolean
  /** pending -> idle: the press ended without a drag (a tap, a scroll, a lost pointer). */
  release(): void
  /** pending -> dragging: every target is validated now, `start` is emitted. False when not pending. */
  lift(targets: Iterable<T>): boolean
  /** dragging: targets that appeared are validated, those that left are forgotten. */
  sync(targets: Iterable<T>): { added: T[]; removed: T[] }
  /** dragging: the target under the pointer (`null`: none). Emits `over` on a change and arms the open timer. */
  hover(target: T | null): void
  /** Does the target accept the current source? A target met for the first time is validated on the spot. */
  accepts(target: T): boolean
  /** dragging -> idle: `drop` over an accepting target, else `cancel` (reason `outside` or `refused`). */
  end(): DragCoreEvent<S, T> | null
  /** pending or dragging -> idle, with `cancel` when it was dragging. */
  cancel(reason: DragCancelReason): void
  on(fn: (e: DragCoreEvent<S, T>) => void): () => void
  readonly state: DragCoreState<S, T>
}

export function createDragCore<S, T>(opts: DragCoreOptions<S, T> = {}): DragCore<S, T> {
  const setT = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearT = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const openMs = opts.openDelayMs === undefined ? 800 : opts.openDelayMs

  let phase: DragPhase = 'idle'
  let source: S | null = null
  let over: T | null = null
  let overOk = false
  let timer: unknown = null
  let verdicts = new Map<T, boolean>()
  const listeners = new Set<(e: DragCoreEvent<S, T>) => void>()

  const emit = (e: DragCoreEvent<S, T>) => {
    for (const fn of [...listeners]) {
      try { fn(e) } catch (err) { console.error(err) }
    }
  }
  const verdict = (t: T): boolean => {
    const known = verdicts.get(t)
    if (known !== undefined) return known
    let ok = true
    if (opts.accept) { try { ok = opts.accept(source as S, t) !== false } catch (err) { console.error(err); ok = false } }
    verdicts.set(t, ok)
    return ok
  }
  const stopTimer = () => { if (timer !== null) { clearT(timer); timer = null } }
  const reset = () => {
    stopTimer()
    phase = 'idle'; source = null; over = null; overOk = false
    verdicts = new Map()
  }

  return {
    press(s) {
      if (phase !== 'idle') return false
      phase = 'pending'; source = s
      return true
    },
    release() { if (phase === 'pending') reset() },
    lift(targets) {
      if (phase !== 'pending') return false
      phase = 'dragging'
      verdicts = new Map()
      for (const t of targets) verdict(t)
      emit({ type: 'start', source: source as S })
      return true
    },
    sync(targets) {
      if (phase !== 'dragging') return { added: [], removed: [] }
      const now = new Set(targets)
      const added: T[] = []
      const removed: T[] = []
      for (const t of now) if (!verdicts.has(t)) { verdict(t); added.push(t) }
      for (const t of [...verdicts.keys()]) if (!now.has(t)) { verdicts.delete(t); removed.push(t) }
      return { added, removed }
    },
    hover(target) {
      if (phase !== 'dragging' || target === over) return
      stopTimer()
      over = target
      overOk = target !== null && verdict(target)
      emit({ type: 'over', source: source as S, target, accepted: overOk })
      if (target !== null && overOk && openMs !== null && openMs > 0) {
        const armed = target
        timer = setT(() => {
          timer = null
          if (phase === 'dragging' && over === armed) emit({ type: 'open', source: source as S, target: armed })
        }, openMs)
      }
    },
    accepts(target) { return phase === 'dragging' && verdict(target) },
    end() {
      if (phase !== 'dragging') { reset(); return null }
      const s = source as S
      const t = over
      const ok = t !== null && overOk
      reset()
      const e: DragCoreEvent<S, T> = ok ? { type: 'drop', source: s, target: t as T } : { type: 'cancel', source: s, reason: t === null ? 'outside' : 'refused' }
      emit(e)
      return e
    },
    cancel(reason) {
      if (phase === 'idle') return
      const was = phase
      const s = source as S
      reset()
      if (was === 'dragging') emit({ type: 'cancel', source: s, reason })
    },
    on(fn) { listeners.add(fn); return () => { listeners.delete(fn) } },
    get state() { return { phase, source, over, accepted: overOk } },
  }
}

// ---- scrolling and the ghost, as numbers

export interface ScrollBand { left: number; top: number; right: number; bottom: number }

/**
 * Scroll (px per frame) a scroller whose visible band is `band` takes while a drag is at (`x`, `y`): negative towards the
 * top / left, positive towards the bottom / right, 0 in the middle; it grows towards the edge up to `speed`.
 */
export function dragScrollDelta(x: number, y: number, band: ScrollBand, zone = 60, speed = 18): { x: number; y: number } {
  return {
    x: edgeScrollSpeed(x, band.left, band.right, zone, speed),
    y: edgeScrollSpeed(y, band.top, band.bottom, zone, speed),
  }
}

/** Where the top left of a ghost scaled by `scale` goes so the point it was grabbed at (`grab`, from its own top left) stays under the pointer. */
export function ghostOrigin(pointer: { x: number; y: number }, grab: { x: number; y: number }, scale: number): { x: number; y: number } {
  return { x: pointer.x - grab.x * scale, y: pointer.y - grab.y * scale }
}
