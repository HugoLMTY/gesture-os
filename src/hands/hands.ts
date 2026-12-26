// `createHands`: the one place where a `HandFrame` becomes gestures. Frames from any source go through `push`:
//   normalizeFrame -> summaries (one classifier) -> roles (dominant hand) -> recognizers -> events on `on()`.
// Recognizers an app enables or not (`use`): `view` (Teardown: rotate, pan, two-hand grab, spread, still, count, dial, finder),
// `wall` (HomeSku: fist drag, flick, pinch press, held thumbs-up / V), `finder` (the viewfinder alone). The poses recognizer
// (pose-enter events `hand:fist`, held poses `hand:fistHold`, the current pose of each role) is always on.
// No DOM: the pointer, the clock and the sources are injected.
import { createHandBus } from './bus.ts'
import type { HandBus, HandEvent, HandHandler, HandHandlerOptions } from './bus.ts'
import { defaultHandsConfig } from './config.ts'
import type { HandsConfig } from './config.ts'
import type { HandEventHandler, HandTrigger } from './events.ts'
import { normalizeFrame } from './frame.ts'
import { createRoles } from './roles.ts'
import type { Roles } from './roles.ts'
import { noHand, sampleOf, summarizeFrame } from './sample.ts'
import type { Dominant, HandFrame, HandPose, HandRole, HandSummary, Handedness, Role } from './types.ts'
import { createViewReader } from './view.ts'
import type { GestureCmd, GestureMode, ViewActor, ViewHandMeta, ViewReaderOptions } from './view.ts'
import { createWallReader } from './wall.ts'
import type { GestureContext, GestureState, WallGesture } from './wall.ts'
import type { VirtualPointer } from '../virtual.ts'
import type { HandSource } from './source.ts'

export type RecognizerName = 'view' | 'wall' | 'finder'

/** The current pose of a role. */
export interface RolePose {
  pose: HandPose
  score: number
  /** ms the same pose has been seen without a break. */
  since: number
  handedness: Handedness | null
  x: number
  y: number
  size: number
  pinch: number
  depth: number | null
}
export interface FinderState { active: boolean; x: number; y: number; two: boolean }
export interface ViewState { mode: GestureMode; hold: number; pick: number }

export interface HandsOptions {
  /** Resolved config (`resolveHandsConfig(...)`), or a function read again as frames arrive (live settings). Default: the
   *  defaults. Three values are read only once, at creation: `dominant` (set `hands.dominant` to change it), `graceMs` and,
   *  for the choice of the main hand, `poses.minScore`. */
  config?: HandsConfig | (() => HandsConfig)
  /** The pointer the viewfinder drives (`createVirtualPointer(gestures)`, or `createAirPointer()` to act on the page); the `finder` recognizer and `view`'s L need it. */
  pointer?: VirtualPointer
  /** Size of the surface the pointer lives on, px; default: the window, or 1000 x 1000 without one. */
  screen?: () => { width: number; height: number }
}
export interface ViewUse { modes?: ViewReaderOptions['modes'] }
export interface WallUse {
  context?: GestureContext | (() => GestureContext)
  /** Which roles get a wall reader (default both). `['hand']`: the main hand only; `wall('offhand')` is then null and no `offhand:*` wall event is emitted. */
  roles?: HandRole[]
}
export interface FinderUse { pointer?: VirtualPointer; screen?: () => { width: number; height: number } }

export interface Hands {
  /** Feed one frame (from `attach(source)`, or by hand: a network message already turned into a frame). */
  push(frame: HandFrame): void
  /** A known trigger gives a typed event (`e.detail`, and `e.x` / `e.y` when the gesture always has a place); `'*'` and
   *  any other string give a `HandEvent`. */
  on<K extends HandTrigger>(trigger: K, handler: HandEventHandler<K>, opts?: HandHandlerOptions): () => void
  on(trigger: string, handler: HandHandler, opts?: HandHandlerOptions): () => void
  /** Enable a recognizer; returns the function that disables it. Enabling twice replaces its settings. */
  use(name: 'view', opts?: ViewUse): () => void
  use(name: 'wall', opts?: WallUse): () => void
  use(name: 'finder', opts?: FinderUse): () => void
  /** Listen to a source's frames (and its loss: gestures in progress are cancelled). Returns the unsubscribe. */
  attach(source: HandSource): () => void
  /** The main hand: 'auto' (the first to make an action gesture), 'left' or 'right', or 'nearest' (the nearest to the previous main hand, else the largest; handedness ignored). Settable at runtime. */
  dominant: Dominant
  /** The current pose of a role (null when no hand holds it). `hands` has none: ask both roles. */
  pose(role: HandRole): RolePose | null
  poses(): { hand: RolePose | null; offhand: RolePose | null }
  /** The wall recognizer's state for a role (hold rings, pinch ring, drag), null when it is not enabled. */
  wall(role: HandRole): GestureState | null
  readonly view: ViewState
  readonly finder: FinderState
  /** Stop everything in progress (a touch, a lost source): owned continuous gestures end cancelled. */
  cancel(): void
  describe(): ReturnType<HandBus['describe']>
  readonly bus: HandBus
  destroy(): void
}

const HELD = ['fist', 'open', 'L', 'point'] as const
const ENTER = ['fist', 'open', 'L', 'point', 'thumbup', 'victory'] as const
const ROLES: HandRole[] = ['hand', 'offhand']

interface PoseTrack {
  pose: HandPose | null; since: number; lastSeen: number
  entered: HandPose | null
  hold: { pose: HandPose; t: number; x: number; y: number; size: number; fired: boolean } | null
  last: RolePose | null
}

export function createHands(options: HandsOptions = {}): Hands {
  const bus = createHandBus()
  const cfgOf = (): HandsConfig => (typeof options.config === 'function' ? options.config() : (options.config ?? defaultCfg))
  const defaultCfg = defaultHandsConfig()
  const roles: Roles = createRoles({ dominant: cfgOf().dominant, graceMs: cfgOf().graceMs, minScore: cfgOf().poses.minScore })
  let dominant: Dominant = cfgOf().dominant
  let destroyed = false

  const tracks: Record<HandRole, PoseTrack> = {
    hand: { pose: null, since: 0, lastSeen: -Infinity, entered: null, hold: null, last: null },
    offhand: { pose: null, since: 0, lastSeen: -Infinity, entered: null, hold: null, last: null },
  }

  // ---- recognizers
  let view: ReturnType<typeof createViewReader> | null = null
  let viewKey = ''
  let viewUse: ViewUse = {}
  let viewActive = false
  const finderUse: { on: boolean; use: FinderUse } = { on: false, use: {} }
  let finderReader: ReturnType<typeof createViewReader> | null = null
  let finderKey = ''
  const wall: Record<HandRole, ReturnType<typeof createWallReader> | null> = { hand: null, offhand: null }
  const wallState: Record<HandRole, GestureState | null> = { hand: null, offhand: null }
  let wallUse: WallUse = {}
  const wallDrag: Record<HandRole, { trigger: string } | null> = { hand: null, offhand: null }
  let wallFistsT = -Infinity   // the frame of the last `hands:fistsHold`, so two readers do not say it twice

  const viewState: ViewState = { mode: 'idle', hold: 0, pick: 0 }
  const finder: FinderState = { active: false, x: 0.5, y: 0.5, two: false }

  let lastFrameT = 0

  const make = (trigger: string, role: Role, gesture: string, actors: { hand: Handedness | null }[], t: number, extra: Partial<HandEvent> = {}): HandEvent => ({
    trigger, role, gesture, hand: actors[0]?.hand ?? null, hands: actors.map((a) => a.hand), t, detail: {}, data: {}, ...extra,
  })
  const emit = (e: HandEvent): boolean => bus.emit(e)

  /** The viewfinder stops: its press is cancelled and the cursor is gone. */
  const aimEnded = (pointer: VirtualPointer | undefined): void => {
    if (pointer?.isDown) pointer.cancel()
    pointer?.leave?.()
  }
  /** A reader that is dropped or replaced says nothing more: end its aim first. */
  const dropAim = (reader: ReturnType<typeof createViewReader> | null): void => {
    if (reader?.mode !== 'aim') return
    finder.active = false
    aimEnded(pointerOf())
  }

  // ---- view recognizer: commands -> events
  let stream: { trigger: string; role: Role; gesture: string; actors: ViewActor[] } | null = null
  let cancelling = false // the view reader's `end` commands come from `cancel()`: events end `cancelled`
  function emitView(cmd: GestureCmd, t: number, pointer: VirtualPointer | undefined, screen: () => { width: number; height: number }) {
    switch (cmd.kind) {
      case 'start': {
        const role = cmd.actors[0]?.role ?? 'hand'
        const gesture = ({ rotate: 'pinchDrag', pan: 'fistDrag', zoom: 'grab', explode: 'spread', dolly: 'threeDrag', dial: 'dial' } as Record<string, string | undefined>)[cmd.mode]
        viewState.mode = cmd.mode
        if (cmd.mode === 'aim') { finder.active = true; return }
        if (!gesture) return
        const trigger = `${role}:${gesture}`
        stream = { trigger, role, gesture, actors: cmd.actors }
        emit(make(trigger, role, gesture, cmd.actors, t, { phase: 'start' }))
        return
      }
      case 'end':
        if (cmd.mode === 'aim') { finder.active = false; aimEnded(pointer); return }
        if (stream) emit(make(stream.trigger, stream.role, stream.gesture, stream.actors, t, { phase: 'end', cancelled: cancelling }))
        stream = null
        return
      case 'rotate':
      case 'pan':
        if (stream) emit(make(stream.trigger, stream.role, stream.gesture, stream.actors, t, { phase: 'move', detail: { dx: cmd.dx, dy: cmd.dy } }))
        return
      case 'zoom':
        if (stream) emit(make(stream.trigger, stream.role, stream.gesture, stream.actors, t, { phase: 'move', detail: { ratio: cmd.ratio } }))
        return
      case 'grab':
        if (stream) emit(make(stream.trigger, stream.role, stream.gesture, stream.actors, t, { phase: 'move', detail: { grip: cmd.grip, from: cmd.from, to: cmd.to, scale: cmd.scale, turn: cmd.turn } }))
        return
      case 'explode':
        if (stream) emit(make(stream.trigger, stream.role, stream.gesture, stream.actors, t, { phase: 'move', detail: { ds: cmd.ds } }))
        return
      case 'dial':
        if (stream) emit(make(stream.trigger, stream.role, stream.gesture, stream.actors, t, { phase: 'move', detail: { at: cmd.at } }))
        return
      case 'reset':
        emit(make('hands:still', 'hands', 'still', [{ hand: null }], t))
        return
      case 'project':
        emit(make('hands:count', 'hands', 'count', [{ hand: null }], t, { detail: { n: cmd.n } }))
        return
      case 'aim': {
        finder.x = cmd.x; finder.y = cmd.y; finder.two = cmd.two
        if (pointer) { const s = screen(); pointer.move(cmd.x * s.width, cmd.y * s.height) }
        return
      }
      case 'click': {
        if (pointer) {
          const s = screen()
          pointer.move(cmd.x * s.width, cmd.y * s.height)
          // a click is a real tap: down and up at once; two fingers (deselect) holds Shift
          pointer.down({ mods: cmd.two ? { shift: true } : {} })
          pointer.up()
        }
        finder.x = cmd.x; finder.y = cmd.y; finder.two = cmd.two
        return
      }
    }
  }
  const defaultScreen = (): { width: number; height: number } => {
    const g = globalThis as { innerWidth?: number; innerHeight?: number }
    return { width: g.innerWidth || 1000, height: g.innerHeight || 1000 }
  }
  const screenOf = (): { width: number; height: number } => (finderUse.use.screen ?? options.screen ?? defaultScreen)()
  const pointerOf = (): VirtualPointer | undefined => finderUse.use.pointer ?? options.pointer

  function ensureView(frame: HandFrame, mirror: boolean, cfg: HandsConfig) {
    const key = `${frame.aspect}|${mirror}`
    if (view && viewKey !== key) {
      for (const c of view.configure({ aspect: frame.aspect, mirror })) emitView(c, frame.t, pointerOf(), screenOf)
    }
    if (!view) view = createViewReader({ aspect: frame.aspect, mirror, config: () => cfgOf().view, modes: viewUse.modes })
    viewKey = key
    void cfg
  }

  // ---- wall recognizer: gestures -> events
  function emitWall(role: HandRole, gestures: WallGesture[], state: GestureState, t: number, hand: Handedness | null, other: Handedness | null) {
    const actors = [{ hand }]
    const ev = (gesture: string, extra: Partial<HandEvent> = {}) => make(`${role}:${gesture}`, role, gesture, actors, t, extra)
    // the drag stream of the fist (or of a pinch on a page with no widgets)
    const dragGesture = state.drag ? (state.drag.by === 'fist' ? 'fistDrag' : 'pinchDrag') : null
    const open = wallDrag[role]
    const steps = gestures.reduce((n, g) => (g.kind === 'volume' ? n + g.steps : n), 0)
    if (dragGesture && !open) {
      wallDrag[role] = { trigger: `${role}:${dragGesture}` }
      emit(ev(dragGesture, { phase: 'start', x: state.x, y: state.y }))
    }
    if (dragGesture && wallDrag[role]) {
      emit(ev(dragGesture, { phase: 'move', x: state.x, y: state.y, detail: { axis: state.drag!.axis, offset: state.drag!.offset, steps } }))
    }
    if (!dragGesture && open) {
      const gesture = open.trigger.slice(role.length + 1)
      wallDrag[role] = null
      emit(ev(gesture, { phase: 'end', cancelled: false, x: state.x, y: state.y, detail: { committed: gestures.some((g) => g.kind === 'page') } }))
    }
    for (const g of gestures) {
      if (g.kind === 'thumbsUp') emit(ev('thumbupHold', { x: state.x, y: state.y }))
      else if (g.kind === 'victory') emit(ev('victoryHold', { x: state.x, y: state.y }))
      else if (g.kind === 'pinch') emit(ev('pinch', { x: g.x, y: g.y }))
      else if (g.kind === 'pinchHold') emit(ev('pinchHold', { x: g.x, y: g.y }))
      else if (g.kind === 'grabTap') emit(ev('grabTap', { x: g.x, y: g.y }))
      else if (g.kind === 'grabHold') emit(ev('grabHold', { x: g.x, y: g.y }))
      else if (g.kind === 'fists' && wallFistsT !== t) {
        // both hands: said once a frame, whichever reader saw it, at the middle of the two
        wallFistsT = t
        const o = state.other
        emit(make('hands:fistsHold', 'hands', 'fistsHold', [{ hand }, { hand: other }], t, { x: o ? (state.x + o.x) / 2 : state.x, y: o ? (state.y + o.y) / 2 : state.y }))
      }
      else if (g.kind === 'page') emit(ev('flick', { x: state.x, y: state.y, detail: { direction: g.direction === 'next' ? 'left' : 'right', page: g.direction } }))
    }
  }

  // ---- poses recognizer: current pose, pose-enter events, held poses
  function stepPoses(role: HandRole, s: HandSummary | null, t: number, cfg: HandsConfig) {
    const tr = tracks[role]
    const h = cfg.holds
    if (!s) {
      tr.last = null
      if (t - tr.lastSeen > h.gapMs) { tr.pose = null; tr.entered = null; tr.hold = null }
      return
    }
    tr.lastSeen = t
    const trusted = s.score >= cfg.poses.minScore || s.pose === 'other'
    const pose: HandPose = trusted ? s.pose : 'other'
    if (pose !== tr.pose) { tr.pose = pose; tr.since = t; tr.hold = null }
    tr.last = { pose, score: s.score, since: t - tr.since, handedness: s.handedness, x: s.x, y: s.y, size: s.size, pinch: s.pinch, depth: s.depth }
    const actors = [{ hand: s.handedness }]
    if ((ENTER as readonly string[]).includes(pose) && t - tr.since >= h.poseMs && tr.entered !== pose) {
      tr.entered = pose
      emit(make(`${role}:${pose}`, role, pose, actors, t, { x: s.x, y: s.y, detail: { score: s.score } }))
    } else if (!(ENTER as readonly string[]).includes(pose)) tr.entered = null
    if ((HELD as readonly string[]).includes(pose)) {
      const hold = tr.hold ?? (tr.hold = { pose, t, x: s.x, y: s.y, size: s.size, fired: false })
      const moved = Math.hypot(s.x - hold.x, s.y - hold.y) / Math.max(1e-6, hold.size)
      if (moved > h.holdSlop) { hold.t = t; hold.x = s.x; hold.y = s.y; hold.size = s.size }
      else if (!hold.fired && t - hold.t >= h.holdMs) {
        hold.fired = true
        emit(make(`${role}:${pose}Hold`, role, `${pose}Hold`, actors, t, { x: s.x, y: s.y }))
      }
    } else tr.hold = null
  }

  function push(frame: HandFrame): void {
    if (destroyed) return
    const f = normalizeFrame(frame)
    if (!f) return
    const cfg = cfgOf()
    const t = f.t
    lastFrameT = t
    const mirror = f.mirror ?? cfg.mirror
    const summaries = summarizeFrame(f, mirror, cfg.poses)
    const kinds = roles.assign(summaries, t, f.aspect)
    const byRole: Record<HandRole, number> = { hand: -1, offhand: -1 }
    kinds.forEach((r, i) => { if (summaries[i] && byRole[r] < 0) byRole[r] = i })
    const sideOf = (i: number): Handedness | null => (i >= 0 ? f.hands[i]!.handedness : null)

    for (const role of ROLES) stepPoses(role, byRole[role] >= 0 ? summaries[byRole[role]]! : null, t, cfg)

    if (viewActive) {
      ensureView(f, mirror, cfg)
      const metas: ViewHandMeta[] = f.hands.map((h, i) => ({ handedness: h.handedness, role: kinds[i] ?? 'hand' }))
      const r = view!.step(f.hands.map((h) => h.points), t, metas)
      viewState.mode = r.status.mode; viewState.hold = r.status.hold; viewState.pick = r.status.pick
      for (const c of r.cmds) emitView(c, t, pointerOf(), screenOf)
    }
    if (finderUse.on) {
      const key = `${f.aspect}|${mirror}`
      if (finderReader && finderKey !== key) { for (const c of finderReader.configure({ aspect: f.aspect, mirror })) emitView(c, t, pointerOf(), screenOf) }
      finderReader ??= createViewReader({ aspect: f.aspect, mirror, config: () => cfgOf().view, modes: ['aim'] })
      finderKey = key
      const r = finderReader.step(f.hands.map((h) => h.points), t, f.hands.map((h, i) => ({ handedness: h.handedness, role: kinds[i] ?? 'hand' })))
      for (const c of r.cmds) emitView(c, t, pointerOf(), screenOf)
    }
    for (const role of ROLES) {
      const reader = wall[role]
      if (!reader) continue
      const i = byRole[role]
      const sample = i >= 0 ? sampleOf(t, summaries, i, f.aspect) : noHand(t)
      const ctx = typeof wallUse.context === 'function' ? wallUse.context() : (wallUse.context ?? {})
      const { state, gestures } = reader.push(sample, ctx)
      wallState[role] = state
      emitWall(role, gestures, state, t, sideOf(i), sideOf(byRole[role === 'hand' ? 'offhand' : 'hand']))
    }
  }

  function cancel(): void {
    cancelling = true
    try {
      if (view) for (const c of view.cancel()) emitView(c, lastFrameT, pointerOf(), screenOf)
      if (finderReader) for (const c of finderReader.cancel()) emitView(c, lastFrameT, pointerOf(), screenOf)
    } finally { cancelling = false }
    for (const role of ROLES) { wall[role]?.reset(); wallState[role] = null; wallDrag[role] = null }
    bus.cancelAll(lastFrameT)
    stream = null
    finder.active = false
    viewState.mode = 'idle'; viewState.hold = 0; viewState.pick = 0
    // the poses and the elected main hand are forgotten too: `pose()` says null until the next frame with hands
    for (const role of ROLES) tracks[role] = { pose: null, since: 0, lastSeen: -Infinity, entered: null, hold: null, last: null }
    roles.reset()
  }

  const api: Hands = {
    push,
    on: ((trigger: string, handler: HandHandler, opts?: HandHandlerOptions) => bus.on(trigger, handler, opts)) as Hands['on'],
    use(name: RecognizerName, opts?: ViewUse & WallUse & FinderUse): () => void {
      if (name === 'view') {
        dropAim(view)
        viewUse = opts ?? {}
        viewActive = true
        view = null
        return () => { viewActive = false; cancelling = true; try { if (view) for (const c of view.cancel()) emitView(c, lastFrameT, pointerOf(), screenOf) } finally { cancelling = false }; view = null }
      }
      if (name === 'finder') {
        dropAim(finderReader)
        finderUse.on = true
        finderUse.use = opts ?? {}
        finderReader = null
        return () => { dropAim(finderReader); finderUse.on = false; finderReader = null; finder.active = false }
      }
      wallUse = opts ?? {}
      const wanted = wallUse.roles ?? ROLES
      for (const role of ROLES) {
        wall[role] = wanted.includes(role) ? createWallReader(() => cfgOf().wall) : null
        wallState[role] = null; wallDrag[role] = null
      }
      return () => { for (const role of ROLES) { wall[role] = null; wallState[role] = null; wallDrag[role] = null } }
    },
    attach(source) {
      const offFrame = source.onFrame((frame) => push(frame))
      const offStatus = source.onStatus((s) => { if (s === 'off' || s === 'error' || s === 'connecting') cancel() })
      return () => { offFrame(); offStatus() }
    },
    get dominant() { return dominant },
    set dominant(v: Dominant) { dominant = v; roles.dominant = v },
    pose: (role) => tracks[role].last,
    poses: () => ({ hand: tracks.hand.last, offhand: tracks.offhand.last }),
    wall: (role) => wallState[role],
    get view() { return viewState },
    get finder() { return finder },
    cancel,
    describe: () => bus.describe(),
    bus,
    destroy() { cancel(); destroyed = true },
  }
  return api
}
