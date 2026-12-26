// Gesture dispatcher: turns raw pointer input into gesture events for prioritized handlers.
// No DOM; clock and timers are injectable.
import { DEFAULT_PRESS } from './config.ts'
import { isDouble, nextDeadline, pressCancel, pressDown, pressMove, pressTick, pressUp } from './press.ts'
import type { Out, Press } from './press.ts'
import type {
  Button, GestureEvent, GestureType, Handler, HandlerOptions, Mods, PointerKind, PressConfig, PressOverrides,
} from './types.ts'

export interface GesturesOptions {
  config?: PressConfig | (() => PressConfig)   // a function is read at each use (live settings)
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
  /** Schedules `cb` for the next frame and returns a cancel function (requestAnimationFrame-like, one shot).
   *  Default: requestAnimationFrame when present, else setTimeout 16 ms. The time it passes is ignored: the
   *  events use the same clock as the rest of the kit. Only used while a holdProgress handler is listening. */
  ticker?: (cb: (t: number) => void) => () => void
  /** Who this instance acts for. Stamped on every event it emits (`e.actor`), passed through, never interpreted.
   *  The command layer reads it back into `CommandEvent.actor`. Absent: events carry no `actor` field. */
  actor?: string
}
/** Only `x` and `y` are required. */
export interface PointerInput {
  pointerId?: number       // default 1
  kind?: PointerKind       // default 'mouse'; read at down only
  button?: Button          // default 'left'; read at down only
  x: number; y: number
  mods?: Partial<Mods>     // the keys held at this input; a missing one is up
  target?: unknown; native?: unknown; t?: number
}
export type MoveInput = PointerInput
export type CancelReason = GestureEvent['reason']

export interface Gestures {
  on(type: GestureType, handler: Handler, opts?: HandlerOptions): () => void
  describe(): { type: GestureType; id?: string; label?: string; priority: number }[]
  pointerDown(i: PointerInput): void
  pointerMove(i: MoveInput): void
  pointerUp(i: MoveInput): void
  pointerCancel(pointerId: number, reason?: CancelReason): void
  setMods(mods: Mods): void
  cancel(reason?: CancelReason): void
  readonly active: { type: 'drag' | 'holdDrag' | null; owner?: string }
  readonly busy: boolean
  /** Whether this pointer is the active press (any pointer when omitted). */
  pressed(pointerId?: number): boolean
  destroy(): void
}

interface Rec { type: GestureType; handler: Handler; opts: HandlerOptions; seq: number }
// The one active press.
interface Active {
  pointerId: number; kind: PointerKind; button: Button
  p: Press; data: Record<string, unknown>; target: unknown; native: unknown
  owner: Rec | null; dragType: 'drag' | 'holdDrag' | null
  timer: { h: unknown } | null
  inside: ((x: number, y: number) => boolean) | null
  keep: (() => boolean) | null   // keepOnMultitouch
  prog: { cancel: (() => void) | null; started: boolean } | null   // holdProgress ticker of this press
}
// One touch pointer that is down: where it landed, where it is, and where it was when the finger count last changed.
interface Touch { x0: number; y0: number; x: number; y: number; fx: number; fy: number }
// The drag of a multi-finger touch: the fingers travelling together.
interface MultiDrag {
  owner: Rec | null; fingers: number; data: Record<string, unknown>
  x0: number; y0: number; x: number; y: number   // the fingers' middle: where the drag is measured from, and now
}
// Multi-finger tracking (starts when a second finger cancels the primary press): a brief still touch is a multiTap,
// fingers that travel together are a multiDrag.
interface Multi {
  t0: number; max: number; downs: { x0: number; y0: number }[]
  moved: boolean; invalid: boolean; target: unknown; native: unknown; pointerId: number
  from: { x: number; y: number }   // the fingers' middle when their count last changed
  drag: MultiDrag | null
  spent: boolean                   // a drag was offered: nothing more starts until every finger is up
}

/** A drag wants every finger to go at least this share of the way their middle went (a pinch or a turn does not). */
const MULTI_TOGETHER = 0.4

const NO_MODS: Mods = { shift: false, ctrl: false, alt: false, meta: false }
const modsOf = (m: Partial<Mods> | undefined): Mods =>
  ({ shift: !!m?.shift, ctrl: !!m?.ctrl, alt: !!m?.alt, meta: !!m?.meta })
const asArray = <T>(v: T | T[]): T[] => (Array.isArray(v) ? v : [v])

export function createGestures(opts: GesturesOptions = {}): Gestures {
  const clock = opts.now ?? (() => performance.now())
  const setT = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearT = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const tick = opts.ticker ?? ((cb: (t: number) => void): (() => void) => {
    const g = globalThis as { requestAnimationFrame?: (f: (t: number) => void) => number; cancelAnimationFrame?: (h: number) => void }
    if (typeof g.requestAnimationFrame === 'function') {
      const h = g.requestAnimationFrame(cb)
      return () => g.cancelAnimationFrame?.(h)
    }
    const h = setT(() => cb(clock()), 16)
    return () => clearT(h)
  })
  const cfg = (): PressConfig =>
    typeof opts.config === 'function' ? opts.config() : (opts.config ?? DEFAULT_PRESS)

  let handlers: Rec[] = []
  let seq = 0
  let mods: Mods = { ...NO_MODS }
  let press: Active | null = null
  const touches = new Map<number, Touch>()  // touch pointers currently down
  let multi: Multi | null = null
  let lastTap: { x: number; y: number; t: number; button: Button } | null = null
  let destroyed = false

  // ---- handler dispatch ----

  /** Handlers of a type: priority desc, then registration order. */
  const list = (type: GestureType): Rec[] =>
    handlers.filter((h) => h.type === type)
      .sort((a, b) => (b.opts.priority ?? 0) - (a.opts.priority ?? 0) || a.seq - b.seq)

  const matches = (h: Rec, e: GestureEvent): boolean => {
    const w = h.opts.when
    if (!w) return true
    if (w.button && !asArray(w.button).includes(e.button)) return false
    if (w.kind && !asArray(w.kind).includes(e.kind)) return false
    if (w.mods) {
      for (const k of Object.keys(w.mods) as (keyof Mods)[]) {
        if (w.mods[k] !== undefined && w.mods[k] !== e.mods[k]) return false
      }
    }
    return true
  }

  /** Call a handler; a throwing handler counts as "not claimed". */
  const call = (h: Rec, e: GestureEvent): unknown => {
    try { return h.handler(e) } catch (err) { console.error(err); return undefined }
  }
  /** Informational event: everybody matching is called. */
  const emitAll = (type: GestureType, e: GestureEvent): unknown[] =>
    list(type).filter((h) => matches(h, e)).map((h) => call(h, e))
  /** Discrete event: stop at the first handler that returns true. */
  const offer = (type: GestureType, e: GestureEvent): Rec | null => {
    for (const h of list(type)) if (matches(h, e) && call(h, e) === true) return h
    return null
  }

  // ---- event building ----

  const ev = (r: Pick<Active, 'pointerId' | 'kind' | 'button' | 'p' | 'data' | 'target' | 'native'>,
    type: GestureType, t: number, extra: Partial<GestureEvent> = {}, fingers?: number): GestureEvent => {
    const p = r.p
    const e: GestureEvent = {
      type, pointerId: r.pointerId, kind: r.kind, button: r.button, mods: { ...mods },
      x: p.x, y: p.y, x0: p.x0, y0: p.y0, dx: p.x - p.x0, dy: p.y - p.y0, t, t0: p.t0,
      fingers: fingers ?? (r.kind === 'touch' ? Math.max(1, touches.size) : 1),
      target: r.target, native: r.native, data: r.data, ...extra,
    }
    if (opts.actor !== undefined) e.actor = opts.actor
    return e
  }

  // ---- the active press ----

  const disarm = (r: Active) => { if (r.timer) { clearT(r.timer.h); r.timer = null } }
  /** (Re)arm the timer for the hold deadline. */
  const arm = (r: Active) => {
    disarm(r)
    const d = nextDeadline(r.p)
    if (d === null) return
    const slot: { h: unknown } = { h: null }
    r.timer = slot
    slot.h = setT(() => {
      r.timer = null
      if (press !== r) return
      const t = clock()
      const [p, outs] = pressTick(r.p, t)
      r.p = p
      settle(r, t, outs)
      run(r, outs, t)
      arm(r)  // re-arms only when the timer fired early
    }, Math.max(0, d - clock()))
  }
  /** A throwing `inside` counts as inside. */
  const callInside = (r: Active, x: number, y: number): boolean => {
    try { return r.inside ? r.inside(x, y) !== false : true } catch (err) { console.error(err); return true }
  }
  /** A throwing `keepOnMultitouch` counts as false. */
  const callKeep = (r: Active): boolean => {
    try { return r.keep?.() === true } catch (err) { console.error(err); return false }
  }
  const endPress = (r: Active) => { disarm(r); stopProgress(r); if (press === r) press = null }

  // ---- hold progress (only while a holdProgress handler listens and the press waits for its hold) ----

  const stopProgress = (r: Active) => { if (r.prog?.cancel) r.prog.cancel(); r.prog = null }
  const progressEvent = (r: Active, t: number, phase: 'start' | 'move' | 'end', extra: Partial<GestureEvent> = {}): GestureEvent => {
    const hold = r.p.holdMs ?? 0
    const elapsed = Math.max(0, t - r.p.t0)
    return ev(r, 'holdProgress', t, { phase, elapsed, progress: hold > 0 ? Math.min(1, elapsed / hold) : 1, ...extra })
  }
  const frame = (r: Active) => {
    if (!r.prog) return
    r.prog.cancel = null
    if (press !== r || r.p.phase !== 'wait' || r.p.holdMs === null) return
    const t = clock()
    const phase = r.prog.started ? 'move' : 'start'
    r.prog.started = true
    emitAll('holdProgress', progressEvent(r, t, phase))
    if (r.prog && press === r) r.prog.cancel = tick(() => frame(r))
  }
  const startProgress = (r: Active, t: number) => {
    if (r.p.phase !== 'wait' || r.p.holdMs === null) return
    const probe = progressEvent(r, t, 'start')
    if (!list('holdProgress').some((h) => matches(h, probe))) return
    r.prog = { cancel: null, started: false }
    r.prog.cancel = tick(() => frame(r))
  }
  /** After a state change: if the press no longer waits for its hold, end the progress (once) with its reason. */
  const settle = (r: Active, t: number, outs: Out[], cancelled = false, reason?: CancelReason) => {
    const pr = r.prog
    if (!pr || (r.p.phase === 'wait' && r.p.holdMs !== null && !cancelled)) return
    const endReason: NonNullable<GestureEvent['endReason']> =
      cancelled ? 'cancel'
      : outs.some((o) => o.type === 'held') || r.p.phase === 'held' ? 'held'
      : r.p.phase === 'drag' || r.p.phase === 'holdDrag' ? 'drag'
      : r.p.phase === 'off' ? (outs.some((o) => o.type === 'tap') ? 'tap' : 'release')
      : 'disarmed'
    stopProgress(r)
    if (pr.started) emitAll('holdProgress', progressEvent(r, t, 'end', reason === undefined ? { endReason } : { endReason, reason }))
  }

  /** Turn machine outputs into handler calls. */
  const run = (r: Active, outs: Out[], t: number, reason?: CancelReason) => {
    for (const o of outs) {
      switch (o.type) {
        case 'held': emitAll('held', ev(r, 'held', t)); break
        case 'dragStart':
          r.dragType = o.held ? 'holdDrag' : 'drag'
          // The first handler to return true owns the drag; if none does, moves are not dispatched.
          r.owner = offer(r.dragType, ev(r, r.dragType, t, { phase: 'start' }))
          break
        case 'dragMove':
          if (r.owner && r.dragType) call(r.owner, ev(r, r.dragType, t, { phase: 'move' }))
          break
        case 'dragEnd':
          if (r.owner && r.dragType) {
            call(r.owner, ev(r, r.dragType, t, o.cancelled ? { phase: 'end', cancelled: true, reason } : { phase: 'end' }))
          }
          break
        case 'tap': {
          const double = lastTap !== null && lastTap.button === r.button
            && isDouble(lastTap, r.p.x, r.p.y, t, cfg())
          if (double) { lastTap = null; offer('doubleTap', ev(r, 'doubleTap', t)) }
          else { lastTap = { x: r.p.x, y: r.p.y, t, button: r.button }; offer('tap', ev(r, 'tap', t)) }
          break
        }
        case 'hold': offer('hold', ev(r, 'hold', t)); break
        case 'cancel': emitAll('cancel', ev(r, 'cancel', t, { reason })); break
      }
    }
  }

  const cancelPress = (reason: CancelReason, t: number) => {
    const r = press
    if (!r) return
    disarm(r)
    const [p, outs] = pressCancel(r.p)
    r.p = p
    settle(r, t, outs, true, reason)
    run(r, outs, t, reason)
    endPress(r)
  }

  const startPress = (i: PointerInput & { pointerId: number; kind: PointerKind; button: Button }, t: number) => {
    const r: Active = {
      pointerId: i.pointerId, kind: i.kind, button: i.button,
      p: pressDown(i.kind, i.x, i.y, t, null), data: {}, target: i.target, native: i.native,
      owner: null, dragType: null, timer: null, inside: null, keep: null, prog: null,
    }
    press = r
    // 'press' handlers may override the hold delay and the click window: for each key, the first
    // object having it wins (independently). A clickMs that is not a finite number >= 0 is ignored.
    let holdMs: number | null = cfg().holdMs
    let clickMs: number | undefined
    let gotHold = false, gotClick = false, sticky = false
    for (const res of emitAll('press', ev(r, 'press', t))) {
      if (!res || typeof res !== 'object') continue
      const o = res as PressOverrides
      if (r.inside === null && typeof o.inside === 'function') r.inside = o.inside
      if (r.keep === null && typeof o.keepOnMultitouch === 'function') r.keep = o.keepOnMultitouch
      if (o.sticky === true) sticky = true
      if (!gotHold && o.holdMs !== undefined) { holdMs = o.holdMs; gotHold = true }
      if (!gotClick && 'clickMs' in o) {
        gotClick = true
        if (typeof o.clickMs === 'number' && Number.isFinite(o.clickMs) && o.clickMs >= 0) clickMs = o.clickMs
      }
    }
    if (press !== r) return  // cancelled from inside a handler
    r.p = clickMs === undefined ? { ...r.p, holdMs } : { ...r.p, holdMs, clickMs }
    if (sticky) r.p = { ...r.p, sticky: true }
    arm(r)
    startProgress(r, t)
  }

  // ---- multi-finger taps and drags ----

  const middle = (): { x: number; y: number } => {
    let x = 0, y = 0
    for (const tc of touches.values()) { x += tc.x; y += tc.y }
    const n = Math.max(1, touches.size)
    return { x: x / n, y: y / n }
  }
  /** The finger count changed: a drag is measured from where the fingers are now. */
  const rebase = (m: Multi) => {
    m.from = middle()
    for (const tc of touches.values()) { tc.fx = tc.x; tc.fy = tc.y }
  }

  /** A second finger arrived while the primary press is not owned: cancel it and track the multi-finger touch. */
  const startMulti = (r: Active, t: number) => {
    const m: Multi = {
      t0: r.p.t0, max: touches.size, downs: [...touches.values()], pointerId: r.pointerId,
      moved: Math.hypot(r.p.x - r.p.x0, r.p.y - r.p.y0) > cfg().multiTapPx,
      invalid: false, target: r.target, native: r.native, from: { x: 0, y: 0 }, drag: null, spent: false,
    }
    rebase(m)
    multi = m
    cancelPress('multitouch', t)
  }

  const multiEv = (m: Multi, d: MultiDrag, t: number, extra: Partial<GestureEvent>): GestureEvent => ev({
    pointerId: m.pointerId, kind: 'touch' as const, button: 'left' as const,
    p: { phase: 'off' as const, kind: 'touch' as const, x0: d.x0, y0: d.y0, x: d.x, y: d.y, t0: m.t0, holdMs: null },
    data: d.data, target: m.target, native: m.native,
  }, 'multiDrag', t, extra, d.fingers)

  /** Whether every finger went the way their middle went. */
  const together = (dx: number, dy: number, len: number): boolean => {
    for (const tc of touches.values()) {
      if (((tc.x - tc.fx) * dx + (tc.y - tc.fy) * dy) / len < len * MULTI_TOGETHER) return false
    }
    return true
  }

  /** A finger of the multi-finger touch moved: carry its drag on, or start it once the fingers travelled together. */
  const moveMulti = (m: Multi, t: number) => {
    const d = m.drag
    if (d) {
      const c = middle()
      d.x = c.x; d.y = c.y
      if (d.owner) call(d.owner, multiEv(m, d, t, { phase: 'move' }))
      return
    }
    if (m.spent || m.invalid || touches.size < 2) return
    const c = middle()
    const dx = c.x - m.from.x, dy = c.y - m.from.y
    const len = Math.hypot(dx, dy)
    if (len <= cfg().multiTapPx || !together(dx, dy, len)) return
    m.spent = true
    m.moved = true
    const drag: MultiDrag = { owner: null, fingers: touches.size, data: {}, x0: m.from.x, y0: m.from.y, x: c.x, y: c.y }
    m.drag = drag
    // The first handler to return true owns the drag; if none does, moves are not dispatched.
    drag.owner = offer('multiDrag', multiEv(m, drag, t, { phase: 'start' }))
  }

  /** The drag of a multi-finger touch is over: released (a finger left), or cancelled with its reason. */
  const endMultiDrag = (m: Multi, t: number, reason?: CancelReason) => {
    const d = m.drag
    if (!d) return
    m.drag = null
    if (d.owner) call(d.owner, multiEv(m, d, t, reason === undefined ? { phase: 'end' } : { phase: 'end', cancelled: true, reason }))
  }

  /** All fingers are up: emit multiTap if it was brief and still. */
  const finishMulti = (t: number) => {
    const m = multi
    multi = null
    if (!m || m.invalid || m.moved || m.max < 2 || t - m.t0 > cfg().multiTapMs) return
    const x = m.downs.reduce((s, d) => s + d.x0, 0) / m.downs.length
    const y = m.downs.reduce((s, d) => s + d.y0, 0) / m.downs.length
    const pseudo = {
      pointerId: m.pointerId, kind: 'touch' as const, button: 'left' as const,
      p: { phase: 'off' as const, kind: 'touch' as const, x0: x, y0: y, x, y, t0: m.t0, holdMs: null },
      data: {}, target: m.target, native: m.native,
    }
    offer('multiTap', ev(pseudo, 'multiTap', t, {}, m.max))
  }

  // ---- public API ----

  return {
    on(type, handler, o = {}) {
      const rec: Rec = { type, handler, opts: o, seq: seq++ }
      handlers.push(rec)
      return () => { handlers = handlers.filter((h) => h !== rec) }
    },

    describe() {
      return handlers.filter((h) => h.opts.id !== undefined)
        .sort((a, b) => a.type.localeCompare(b.type) || (b.opts.priority ?? 0) - (a.opts.priority ?? 0) || a.seq - b.seq)
        .map((h) => ({ type: h.type, id: h.opts.id, label: h.opts.label, priority: h.opts.priority ?? 0 }))
    },

    pointerDown(i) {
      if (destroyed) return
      mods = modsOf(i.mods)
      const t = i.t ?? clock()
      const pointerId = i.pointerId ?? 1
      const kind = i.kind ?? 'mouse'
      if (kind === 'touch') {
        if (touches.has(pointerId)) return
        const first = touches.size === 0
        touches.set(pointerId, { x0: i.x, y0: i.y, x: i.x, y: i.y, fx: i.x, fy: i.y })
        if (press) {
          // Extra finger: ignored while a handler owns the drag or the press keeps itself, otherwise it cancels the press.
          if (press.kind === 'touch' && !press.owner && !callKeep(press)) startMulti(press, t)
          return
        }
        if (multi) {
          multi.max = Math.max(multi.max, touches.size)
          multi.downs.push({ x0: i.x, y0: i.y })
          // One more finger: a drag in progress is no longer that drag, and one to come is measured from here.
          endMultiDrag(multi, t, 'multitouch')
          if (multi && !multi.spent) rebase(multi)
          return
        }
        if (!first) return  // a leftover finger from an earlier gesture is still down
      } else if (press) {
        return  // only one press at a time for mouse and pen
      }
      startPress({ ...i, pointerId, kind, button: i.button ?? 'left' }, t)
    },

    pointerMove(i) {
      if (destroyed) return
      mods = modsOf(i.mods)
      const t = i.t ?? clock()
      const pointerId = i.pointerId ?? 1
      const tc = touches.get(pointerId)
      if (tc) { tc.x = i.x; tc.y = i.y }
      if (tc && multi) {
        if (Math.hypot(i.x - tc.x0, i.y - tc.y0) > cfg().multiTapPx) multi.moved = true
        if (i.native !== undefined) multi.native = i.native
        moveMulti(multi, t)
      }
      const r = press
      if (!r || r.pointerId !== pointerId) return
      if (i.native !== undefined) r.native = i.native
      if (r.inside && !callInside(r, i.x, i.y)) { cancelPress('leave', t); return }
      const [p, outs] = pressMove(r.p, i.x, i.y, t, cfg())
      r.p = p
      settle(r, t, outs)
      run(r, outs, t)
      if (nextDeadline(r.p) === null) disarm(r)
    },

    pointerUp(i) {
      if (destroyed) return
      mods = modsOf(i.mods)
      const t = i.t ?? clock()
      const pointerId = i.pointerId ?? 1
      const tc = touches.get(pointerId)
      if (tc && multi?.drag) {
        // An up at a new position counts as a move first; then a finger left, so the drag is over.
        if (i.x !== tc.x || i.y !== tc.y) { tc.x = i.x; tc.y = i.y; moveMulti(multi, t) }
        if (multi) endMultiDrag(multi, t)
      }
      touches.delete(pointerId)
      const r = press
      if (r && r.pointerId === pointerId) {
        if (i.native !== undefined) r.native = i.native
        // An up at a new position counts as a move first.
        if (i.x !== r.p.x || i.y !== r.p.y) {
          if (r.inside && !callInside(r, i.x, i.y)) cancelPress('leave', t)
          else {
            const [p, outs] = pressMove(r.p, i.x, i.y, t, cfg())
            r.p = p
            settle(r, t, outs)
            run(r, outs, t)
          }
        }
        if (press === r) {
          const [p, outs] = pressUp(r.p, t, cfg())
          r.p = p
          disarm(r)
          settle(r, t, outs)
          run(r, outs, t)
          endPress(r)
        }
      }
      if (multi && touches.size === 0) finishMulti(t)
      else if (multi && tc && !multi.spent) rebase(multi)
    },

    pointerCancel(pointerId, reason = 'pointercancel') {
      if (destroyed) return
      const wasTouch = touches.delete(pointerId)
      if (press && press.pointerId === pointerId) cancelPress(reason, clock())
      if (multi && wasTouch) {
        endMultiDrag(multi, clock(), reason)
        if (multi) {
          multi.invalid = true
          if (touches.size === 0) multi = null
        }
      }
    },

    setMods(m) { mods = { ...m } },

    cancel(reason = 'api') {
      if (destroyed) return
      cancelPress(reason, clock())
      if (multi) endMultiDrag(multi, clock(), reason)
      touches.clear()
      multi = null
    },

    get active() {
      const r = press
      if (!r || !r.owner || !r.dragType) return { type: null }
      return r.owner.opts.id === undefined ? { type: r.dragType } : { type: r.dragType, owner: r.owner.opts.id }
    },
    get busy() { return !!press?.owner },
    pressed(pointerId) { return !!press && (pointerId === undefined || press.pointerId === pointerId) },

    destroy() {
      if (destroyed) return
      destroyed = true   // first: a handler told of its ending may call back in
      const r = press
      if (r) {
        // The owner of a drag is told, as by `cancel()`; a press that was not dragging just ends, with no event.
        const [p, outs] = pressCancel(r.p)
        r.p = p
        const t = clock()
        settle(r, t, [], true, 'api')
        run(r, outs.filter((o) => o.type === 'dragEnd'), t, 'api')
        endPress(r)
      }
      if (multi) endMultiDrag(multi, clock(), 'api')
      press = null; multi = null; handlers = []; touches.clear(); lastTap = null
    },
  }
}
