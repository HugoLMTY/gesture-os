// What each gesture carries, by trigger: `hands.on('hand:flick', …)` gets a typed event. Declarations only, no runtime.
// The maps below follow what `hands.ts` emits; `test/hands-events.test.ts` checks them against real events.
import type { HandEvent } from './bus.ts'
import type { HandRole } from './types.ts'
import type { Pt } from './view.ts'

/** Nothing: reading a field of this `detail` is a type error. */
export type NoDetail = Record<never, never>
/** A pose entered. */
export type PoseDetail = { score: number }
/** The wall's quick swipe. */
export type FlickDetail = { direction: 'left' | 'right'; page: 'next' | 'previous' }
/** `hands:count`: the number of fingers shown. */
export type CountDetail = { n: number }
/** `view` reader, `pinchDrag` / `fistDrag`: the path since the start, image heights. */
export type ViewDragDetail = { dx: number; dy: number }
/** `wall` reader, `fistDrag` / `pinchDrag`: the drag's axis, the page offset (pages) and the volume steps of this frame. */
export type WallDragDetail = { axis: 'x' | 'y' | null; offset: number; steps: number }
/** A `pinchDrag` / `fistDrag` move comes from the `view` or the `wall` reader, and the trigger does not say which: the
 *  fields of the other one are undefined. */
export type DragMoveDetail = Partial<ViewDragDetail> & Partial<WallDragDetail>
/** `committed` (wall reader): the page changed. Absent from the `view` reader and from a cancelled end. */
export type DragEndDetail = { committed?: boolean }
/** `hands:grab`: `from` / `to` are the grip's middle, from the picture's centre. */
export type GrabDetail = { grip: number; from: Pt; to: Pt; scale: number; turn: number }
export type SpreadDetail = { ds: number }
export type ZoomDetail = { ratio: number }
export type DialDetail = { at: number }

/** `at`: `true`, always `x` and `y`; `false`, never; `boolean`, depends on the recognizer that emits. */
type Discrete<D, At extends boolean> = { detail: D; at: At }
type Continuous<Move, End, At extends boolean> = { phases: { start: NoDetail; move: Move; end: End }; at: At }

/** The gestures of one hand: `hand:<name>` and `offhand:<name>`. */
export type HandGestures = {
  // poses, always on
  fist: Discrete<PoseDetail, true>
  open: Discrete<PoseDetail, true>
  L: Discrete<PoseDetail, true>
  point: Discrete<PoseDetail, true>
  thumbup: Discrete<PoseDetail, true>
  victory: Discrete<PoseDetail, true>
  fistHold: Discrete<NoDetail, true>
  openHold: Discrete<NoDetail, true>
  LHold: Discrete<NoDetail, true>
  pointHold: Discrete<NoDetail, true>
  // wall
  pinch: Discrete<NoDetail, true>
  pinchHold: Discrete<NoDetail, true>
  grabTap: Discrete<NoDetail, true>
  grabHold: Discrete<NoDetail, true>
  thumbupHold: Discrete<NoDetail, true>
  victoryHold: Discrete<NoDetail, true>
  flick: Discrete<FlickDetail, true>
  // wall and view (only the wall gives a position)
  pinchDrag: Continuous<DragMoveDetail, DragEndDetail, boolean>
  fistDrag: Continuous<DragMoveDetail, DragEndDetail, boolean>
  // view
  threeDrag: Continuous<ZoomDetail, NoDetail, false>
  dial: Continuous<DialDetail, NoDetail, false>
}

/** The gestures of both hands: `hands:<name>`. */
export type BothHandsGestures = {
  grab: Continuous<GrabDetail, NoDetail, false>
  spread: Continuous<SpreadDetail, NoDetail, false>
  still: Discrete<NoDetail, false>
  count: Discrete<CountDetail, false>
  fistsHold: Discrete<NoDetail, true>
}

/** Every trigger `createHands` emits. */
export type HandTrigger = `${HandRole}:${keyof HandGestures}` | `hands:${keyof BothHandsGestures}`

type Position<At> = [At] extends [true] ? { x: number; y: number }
  : [At] extends [false] ? { x?: undefined; y?: undefined }
    : { x?: number; y?: number }
type Common<At> = Omit<HandEvent, 'x' | 'y' | 'detail' | 'phase' | 'cancelled'> & Position<At>

// Continuous: `phase` narrows `detail`. A field of another phase stays readable, as optional, so that
// `e.detail.ds` needs no check of `phase` first.
type EventFor<S> =
  S extends { phases: { start: infer Start; move: infer Move; end: infer End }; at: infer At }
    ? (Common<At> & { phase: 'start'; cancelled?: undefined; detail: Start & Partial<Move> & Partial<End> })
      | (Common<At> & { phase: 'move'; cancelled?: undefined; detail: Move & Partial<End> })
      | (Common<At> & { phase: 'end'; cancelled: boolean; detail: End & Partial<Move> })
    : S extends { detail: infer D; at: infer At }
      ? Common<At> & Pick<HandEvent, 'phase' | 'cancelled'> & { detail: D }
      : never

type EventOfTrigger<K> =
  K extends `hands:${infer G}` ? (G extends keyof BothHandsGestures ? EventFor<BothHandsGestures[G]> : never)
    : K extends `${HandRole}:${infer G}` ? (G extends keyof HandGestures ? EventFor<HandGestures[G]> : never)
      : never

/** The event of every trigger. */
export type HandEventMap = { [K in HandTrigger]: EventOfTrigger<K> }

/** The event of a trigger: `HandEventOf<'hand:flick'>`. A union of triggers gives the union of their events.
 *  A lookup in the map (not a conditional type), so that a generic handler of `HandEvent` still fits `on`. */
export type HandEventOf<K extends HandTrigger> = HandEventMap[K]

export type HandEventHandler<K extends HandTrigger> = (e: HandEventOf<K>) => boolean | void
