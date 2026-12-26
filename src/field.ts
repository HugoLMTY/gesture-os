// Pointer field: several cursors at once, each with its own actor, on a surface that is not the screen.
// One Gestures instance and one virtual pointer per actor (GestureOS keeps one press per instance), all
// sharing the handlers registered on the field. No DOM, no clock of its own, no timers of its own.
import { createGestures } from './gestures.ts'
import type { Gestures, GesturesOptions } from './gestures.ts'
import type { Button, GestureEvent, GestureType, Handler, HandlerOptions, HandlerResult, Mods, PointerKind, PressConfig } from './types.ts'
import { createVirtualPointer } from './virtual.ts'
import type { VirtualPointer } from './virtual.ts'

export interface PointerFieldOptions<T = unknown> {
  /** Press timings, given to every instance (a function is read at each use). */
  config?: PressConfig | (() => PressConfig)
  /** The target under a cursor at the moment it presses; becomes `e.target`. `null`: nothing there. */
  targetAt?: (x: number, y: number, actor: string) => T | null
  /** The calibrated surface: turns what the input says (a wall seen by a camera, a projected plane…) into the
   *  coordinates handlers see, or `null` when the point is off the surface. Called at each `move`, `down` and
   *  `sync` entry; the maths (homography…) stay with the caller. */
  map?: (x: number, y: number) => { x: number; y: number } | null
  /** Pointer kind of every cursor (tolerances). Default 'mouse'. */
  kind?: PointerKind
  now?: () => number
  setTimer?: GesturesOptions['setTimer']
  clearTimer?: GesturesOptions['clearTimer']
  ticker?: GesturesOptions['ticker']
}
export interface FieldPointer {
  readonly actor: string
  /** Position in handler coordinates (after `map`). While outside the surface: the last one inside. */
  readonly x: number
  readonly y: number
  /** The press of this cursor is still the active one (a `leave` or an `escape` makes it false). */
  readonly isDown: boolean
  /** The cursor is on the surface (always true without `map`). */
  readonly inside: boolean
}
/** A `GestureEvent` as a field's cursors send it: it always says who acts, and its target is what `targetAt` gave at the
 *  press (`null`: nothing there, or no `targetAt`). A press fed by hand into `gesturesOf(actor)` carries whatever it was
 *  given as target. */
export interface FieldEvent<T = unknown> extends GestureEvent {
  target: T | null
  actor: string
}
/** A handler registered with `field.on`. A plain `Handler` is one too. */
export type FieldHandler<T = unknown> = (e: FieldEvent<T>) => HandlerResult

export interface PointerField<T = unknown> {
  /** Register on every instance, present and future. The returned function unregisters everywhere. */
  on(type: GestureType, handler: FieldHandler<T>, opts?: HandlerOptions): () => void
  /** Move an actor's cursor, creating it on first contact. While up it only updates the position. */
  move(actor: string, x: number, y: number): void
  /** Press at the actor's current position (0, 0 for an actor that never moved). Ignored while already down or
   *  off the surface. */
  down(actor: string, o?: { button?: Button; mods?: Partial<Mods> }): void
  /** Release at the current position. */
  up(actor: string): void
  /** Cancel one actor's press, or every press (reason 'api'). */
  cancel(actor?: string): void
  /** Set the whole field: the listed cursors are created or moved, the absent ones are removed (their press, if
   *  any, is cancelled). `down` is the state of the actor's button, safe to repeat at every frame: a press opens
   *  when it goes from false to true and the cursor is on the surface, and `false` releases. A press that ended
   *  on its own (the cursor left the surface, `cancel()`, an escape) is not opened again while the button stays
   *  down. `down` omitted leaves the button alone. */
  sync(cursors: readonly { actor: string; x: number; y: number; down?: boolean }[]): void
  /** Take an actor away: its press is cancelled (reason 'api'), its instance destroyed. */
  remove(actor: string): void
  pointers(): readonly FieldPointer[]
  /** The targets held right now, every actor together: a target held by two actors is in it once. */
  pressed(): ReadonlySet<T>
  gesturesOf(actor: string): Gestures | undefined
  destroy(): void
}

/** First pointer id given to a cursor; each new cursor takes the next one. */
const FIELD_POINTER_BASE = 9100

interface Reg { type: GestureType; handler: Handler; opts?: HandlerOptions; offs: Map<string, () => void> }
interface Cursor<T> {
  actor: string; pointerId: number; gestures: Gestures; pointer: VirtualPointer
  rawX: number; rawY: number   // what the input last said
  inside: boolean
  button: boolean              // what the input last said of the button (the press itself may have ended since)
  target: T | null             // the target of the current press
}

export function createPointerField<T = unknown>(o: PointerFieldOptions<T> = {}): PointerField<T> {
  const cursors = new Map<string, Cursor<T>>()
  const regs: Reg[] = []
  let nextId = FIELD_POINTER_BASE
  let destroyed = false

  const place = (c: Cursor<T>, x: number, y: number): void => {
    c.rawX = x; c.rawY = y
    const p = o.map ? o.map(x, y) : { x, y }
    if (p) {
      c.inside = true
      c.pointer.move(p.x, p.y)
      return
    }
    c.inside = false
    // Off the surface: the press in progress ends with the reason 'leave', as when a press's `inside` says so.
    if (c.pointer.isDown) c.gestures.pointerCancel(c.pointerId, 'leave')
  }

  const open = (actor: string): Cursor<T> => {
    const got = cursors.get(actor)
    if (got) return got
    const pointerId = nextId++
    const gestures = createGestures({
      actor,
      ...(o.config !== undefined && { config: o.config }),
      ...(o.now && { now: o.now }),
      ...(o.setTimer && { setTimer: o.setTimer }),
      ...(o.clearTimer && { clearTimer: o.clearTimer }),
      ...(o.ticker && { ticker: o.ticker }),
    })
    const c = { actor, pointerId, gestures, rawX: 0, rawY: 0, inside: true, button: false, target: null } as unknown as Cursor<T>
    c.pointer = createVirtualPointer(gestures, {
      pointerId,
      ...(o.kind && { kind: o.kind }),
      ...(o.now && { now: o.now }),
      targetAt: (x, y) => (c.target = o.targetAt ? o.targetAt(x, y, actor) : null),
    })
    cursors.set(actor, c)
    for (const r of regs) r.offs.set(actor, gestures.on(r.type, r.handler, r.opts))
    return c
  }

  const close = (c: Cursor<T>): void => {
    cursors.delete(c.actor)
    c.pointer.cancel()   // handlers hear a 'cancel' (reason 'api') before the instance goes
    c.gestures.destroy()
    for (const r of regs) r.offs.delete(c.actor)
  }

  const api: PointerField<T> = {
    on(type, handler, opts) {
      if (destroyed) return () => {}
      // every event of a cursor's instance has the actor and the target of `FieldEvent`
      const reg: Reg = { type, handler: handler as Handler, opts, offs: new Map() }
      regs.push(reg)
      for (const c of cursors.values()) reg.offs.set(c.actor, c.gestures.on(type, reg.handler, opts))
      return () => {
        const i = regs.indexOf(reg)
        if (i < 0) return
        regs.splice(i, 1)
        for (const off of reg.offs.values()) off()
        reg.offs.clear()
      }
    },
    move(actor, x, y) {
      if (destroyed) return
      place(open(actor), x, y)
    },
    down(actor, opts) {
      if (destroyed) return
      const c = open(actor)
      c.button = true
      place(c, c.rawX, c.rawY)   // the surface may have been recalibrated since the last move
      if (c.inside) c.pointer.down(opts)
    },
    up(actor) {
      const c = cursors.get(actor)
      if (!c) return
      c.button = false
      c.pointer.up()
    },
    cancel(actor) {
      if (actor !== undefined) { cursors.get(actor)?.pointer.cancel(); return }
      for (const c of [...cursors.values()]) c.pointer.cancel()
    },
    sync(list) {
      if (destroyed) return
      const seen = new Set<string>()
      for (const s of list) {
        seen.add(s.actor)
        const c = open(s.actor)
        place(c, s.x, s.y)
        if (s.down === true) {
          // Only the button going down opens a press: a list repeated at every frame must not reopen one that
          // GestureOS ended (leave, cancel, escape) while the button is still held.
          if (!c.button) { c.button = true; if (c.inside) c.pointer.down() }
        } else if (s.down === false) {
          c.button = false
          c.pointer.up()
        }
      }
      for (const c of [...cursors.values()]) if (!seen.has(c.actor)) close(c)
    },
    remove(actor) {
      const c = cursors.get(actor)
      if (c) close(c)
    },
    pointers() {
      return [...cursors.values()].map((c) => ({
        actor: c.actor, x: c.pointer.x, y: c.pointer.y, isDown: c.pointer.isDown, inside: c.inside,
      }))
    },
    pressed() {
      const out = new Set<T>()
      for (const c of cursors.values()) if (c.pointer.isDown && c.target !== null && c.target !== undefined) out.add(c.target)
      return out
    },
    gesturesOf(actor) { return cursors.get(actor)?.gestures },
    destroy() {
      if (destroyed) return
      for (const c of [...cursors.values()]) close(c)
      regs.length = 0
      destroyed = true
    },
  }
  return api
}
