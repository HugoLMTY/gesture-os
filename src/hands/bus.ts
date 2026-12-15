// The dispatcher of hand events: the same semantics as `Gestures.on` (one taker per gesture, priorities, `when`), for
// triggers named `<origin>:<gesture>` where the origin is `hand` (the main hand), `offhand` (the other) or `hands` (both).
// No DOM, no timers.
import type { Handedness, Role } from './types.ts'

export interface HandEvent {
  /** The trigger, e.g. `hand:pinchDrag`, `hands:spread`. */
  trigger: string
  role: Role
  /** The gesture part of the trigger. */
  gesture: string
  /** Which hand acted (null when the source does not know the side, and for `hands`). */
  hand: Handedness | null
  /** Every hand that acts: one, or both for `hands`. */
  hands: (Handedness | null)[]
  /** Continuous gestures: start / move / end. Absent for a discrete one. */
  phase?: 'start' | 'move' | 'end'
  /** Phase 'end' only: the gesture was cancelled (a touch, a lost source), not finished. */
  cancelled?: boolean
  /** ms, the frame's clock. */
  t: number
  /** Where the hand is, 0..1 (mirrored: x grows to the user's right), when it means something. */
  x?: number
  y?: number
  /** What the gesture carries (distances, ratios, a direction…); see the table in docs/hands.md (Recognizers and events). */
  detail: Record<string, number | string | boolean | object | null>
  /** The same object for every event of one continuous gesture. */
  data: Record<string, unknown>
}
export type HandHandler = (e: HandEvent) => boolean | void
export interface HandHandlerOptions {
  /** Higher is asked first. Default 0; ties: registration order. */
  priority?: number
  id?: string
  label?: string
  /** Only for these hands (by side). */
  when?: { hand?: Handedness | Handedness[] }
}

/** The trigger of a catch-all handler: it is offered every event, after nothing else is implied (priority and order decide). */
export const ANY = '*'

interface Rec { trigger: string; handler: HandHandler; opts: HandHandlerOptions; seq: number }

export interface HandBus {
  /** Register a handler for a trigger (`'*'`: every trigger). Returns the unsubscribe. A discrete gesture goes to the first handler (by priority)
   *  that returns `true`; a continuous one is offered at 'start' and its first taker gets every move and the end. */
  on(trigger: string, handler: HandHandler, opts?: HandHandlerOptions): () => void
  /** Offer an event; true when someone took it (a continuous gesture: owns it now). */
  emit(e: HandEvent): boolean
  /** End every owned continuous gesture with `cancelled: true`. */
  cancelAll(t: number): void
  describe(): { trigger: string; id?: string; label?: string; priority: number }[]
  /** Who owns the continuous gestures now: trigger -> handler id (or ''). */
  readonly owners: Record<string, string>
}

export function createHandBus(): HandBus {
  let handlers: Rec[] = []
  let seq = 0
  const streams = new Map<string, { rec: Rec; last: HandEvent }>()

  const list = (trigger: string): Rec[] =>
    handlers.filter((h) => h.trigger === trigger || h.trigger === ANY).sort((a, b) => (b.opts.priority ?? 0) - (a.opts.priority ?? 0) || a.seq - b.seq)
  const matches = (h: Rec, e: HandEvent): boolean => {
    const w = h.opts.when?.hand
    if (!w) return true
    const want = Array.isArray(w) ? w : [w]
    return e.hands.some((s) => s !== null && want.includes(s))
  }
  const call = (h: Rec, e: HandEvent): unknown => {
    try { return h.handler(e) } catch (err) { console.error(err); return undefined }
  }

  return {
    on(trigger, handler, opts = {}) {
      const rec: Rec = { trigger, handler, opts, seq: seq++ }
      handlers = [...handlers, rec]
      return () => { handlers = handlers.filter((h) => h !== rec) }
    },
    emit(e) {
      if (e.phase === undefined) {
        for (const h of list(e.trigger)) if (matches(h, e) && call(h, e) === true) return true
        return false
      }
      if (e.phase === 'start') {
        for (const h of list(e.trigger)) {
          if (matches(h, e) && call(h, e) === true) { streams.set(e.trigger, { rec: h, last: e }); return true }
        }
        return false
      }
      const s = streams.get(e.trigger)
      if (!s) return false
      e.data = s.last.data
      s.last = e
      if (e.phase === 'end') streams.delete(e.trigger)
      call(s.rec, e)
      return true
    },
    cancelAll(t) {
      for (const [trigger, s] of [...streams]) {
        streams.delete(trigger)
        call(s.rec, { ...s.last, phase: 'end', cancelled: true, t, detail: {} })
      }
    },
    describe() {
      return handlers.filter((h) => h.opts.id !== undefined || h.opts.label !== undefined)
        .map((h) => ({ trigger: h.trigger, id: h.opts.id, label: h.opts.label, priority: h.opts.priority ?? 0 }))
        .sort((a, b) => a.trigger.localeCompare(b.trigger) || b.priority - a.priority)
    },
    get owners() {
      const out: Record<string, string> = {}
      for (const [k, s] of streams) out[k] = s.rec.opts.id ?? ''
      return out
    },
  }
}
