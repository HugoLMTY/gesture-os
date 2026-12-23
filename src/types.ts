// Shared types of GestureOS. Pure declarations, no runtime code.

export type PointerKind = 'mouse' | 'touch' | 'pen'
export type Button = 'left' | 'middle' | 'right'
export interface Mods { shift: boolean; ctrl: boolean; alt: boolean; meta: boolean }

export interface PressConfig {
  tapPx: number        // click tolerance for a mouse (px)
  touchFactor: number  // tolerance multiplier for touch and pen
  clickMs: number      // a press released later than this without moving and without a hold is not a tap
  holdMs: number       // default long-press delay; a handler of 'press' may override it per press
  doubleMs: number     // max delay between two taps of a double tap
  doublePx: number     // max distance between two taps of a double tap
  multiTapMs: number   // max duration of a multi-finger tap
  multiTapPx: number   // max travel of any finger in a multi-finger tap; past it, fingers travelling together are a multiDrag
  holdPx?: number | null       // movement tolerance of the long press (mouse); null = same as the tap tolerance
  holdTouchPx?: number | null  // same for touch and pen; null = holdPx * touchFactor when holdPx is set, else the tap tolerance
  holdDragPx?: number | null   // after 'held', a holdDrag starts past this distance from where 'held' fired; null = leave the tap tolerance from the origin
}
/** When the selection rectangle takes what it touches ("crossing") instead of what lies entirely inside. */
export type Crossing = 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'
export interface MarqueeConfig {
  crossing: Crossing   // 'leftward-or-shift'
  minPx: number        // 1: smaller than this in both width and height = empty rectangle
}
export interface GestureOSConfig { press: PressConfig; marquee: MarqueeConfig }
/** @deprecated Old name (gesture-kit); use `GestureOSConfig`. */
export type GestureKitConfig = GestureOSConfig

export type GestureType =
  | 'press'      // pointer went down. Informational; handlers may return { holdMs, clickMs, inside }. Never claimed.
  | 'held'       // the hold deadline passed while still within tolerance. Never claimed.
  | 'holdProgress' // every frame while a press waits for its hold: phases start/move/end. Never claimed.
  | 'tap'        // released within tolerance, before clickMs, no hold reached
  | 'doubleTap'  // second tap close in time and space (emitted INSTEAD of the second 'tap')
  | 'hold'       // hold reached, then released without moving
  | 'drag'       // left tolerance before the hold deadline. phases start/move/end
  | 'holdDrag'   // left tolerance after the hold deadline. phases start/move/end
  | 'multiTap'   // brief tap with 2+ touch fingers; e.fingers = count
  | 'multiDrag'  // 2+ touch fingers travelling together. phases start/move/end; e.fingers = count, x / y = their middle
  | 'cancel'     // the press was cancelled (second finger, pointercancel, Escape, blur, explicit)

export interface GestureEvent {
  type: GestureType
  phase?: 'start' | 'move' | 'end'      // drag, holdDrag, multiDrag and holdProgress
  cancelled?: boolean                   // phase 'end' only: ended by a cancel, not a release
  reason?: 'multitouch' | 'pointercancel' | 'escape' | 'blur' | 'api' | 'leave'   // type 'cancel' and cancelled ends
  progress?: number     // holdProgress: elapsed / holdMs, 0..1
  elapsed?: number      // holdProgress: ms since the press went down
  endReason?: 'held' | 'tap' | 'release' | 'drag' | 'cancel' | 'disarmed'   // holdProgress phase 'end': why the wait ended
  pointerId: number
  kind: PointerKind
  button: Button
  mods: Mods            // live: read at the time of the event
  x: number; y: number  // current position (client px)
  x0: number; y0: number// position at pointer down (multiDrag: the fingers' middle when their count last changed)
  dx: number; dy: number// x - x0, y - y0
  t: number; t0: number // ms timestamps (now, down)
  fingers: number       // touch pointers currently down (1 for mouse/pen); multiTap: max fingers of the tap; multiDrag: the fingers of the drag
  target?: unknown      // whatever the adapter passes at down
  native?: unknown      // the original DOM event when there is one
  data: Record<string, unknown>  // per-press scratch object, same object for every event of one press
  actor?: string        // who acts: the `actor` option of the Gestures instance, passed through, never interpreted
}
/** What a 'press' handler may return: per-press overrides. `inside` cancels the press (reason 'leave') on a move to a point where it is false. */
export interface PressOverrides {
  holdMs?: number | null; clickMs?: number; inside?: (x: number, y: number) => boolean
  /** While the press waits, moving neither disarms the hold nor starts a drag; with `holdMs: null` it never holds and never drags. Default false. */
  sticky?: boolean
  /** Asked when a second finger arrives on a press nobody owns yet: true keeps the press (the extra finger is ignored) instead of cancelling it. Default: cancel. */
  keepOnMultitouch?: () => boolean
}
export type HandlerResult = boolean | void | PressOverrides
export type Handler = (e: GestureEvent) => HandlerResult
export interface HandlerOptions {
  priority?: number            // higher is asked first. default 0. ties: registration order
  id?: string                  // e.g. 'part.move', used by describe()
  label?: string               // human label for a help table
  when?: { button?: Button | Button[]; kind?: PointerKind | PointerKind[]; mods?: Partial<Mods> }
}
