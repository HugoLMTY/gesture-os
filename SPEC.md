# GestureOS core v1 — spec (source of truth for implementers)

Goal: one pointer press yields up to 3 actions (tap, hold, hold+drag) plus plain drag, emitted as events
that the app handles with its own conditions. First handler (by priority) that returns `true` takes the gesture.
No three.js, no Vue, no framework. ESM TypeScript, zero runtime dependencies. English identifiers and comments.

## Files and owners
- `src/types.ts`      shared types (below)                                   [agent A]
- `src/press.ts`      PURE state machine (no DOM, no timers, no Date)        [agent A]
- `src/gestures.ts`   dispatcher `createGestures()` (no DOM; timers injected) [agent A]
- `src/dom.ts`        `attach(el, gestures, opts)` PointerEvent adapter      [agent A]
- `src/index.ts`      re-exports everything except vite                      [agent A]
- `test/press.test.ts`, `test/gestures.test.ts`, `test/dom.test.ts`          [agent A]
- `src/config.ts`     defaults + layered config (below)                      [agent B]
- `src/vite.ts`       Vite plugin exposing `gesture-os.config.json`         [agent B]
- `test/config.test.ts`, `test/vite.test.ts`                                 [agent B]
- `package.json`, `tsconfig.json`, `tsconfig.build.json`, `README.md`, `.gitignore`, `skill/SKILL.md` [agent B]
Do not edit files you do not own. `src/config.ts` must export exactly the `PressConfig`/`GestureOSConfig`
shapes below; agent A imports only the TYPES from `./types.ts` (types live there, config.ts re-exports them).

## Types (src/types.ts)
```ts
export type PointerKind = 'mouse' | 'touch' | 'pen'
export type Button = 'left' | 'middle' | 'right'
export interface Mods { shift: boolean; ctrl: boolean; alt: boolean; meta: boolean }

export interface PressConfig {
  tapPx: number        // 5    click tolerance for a mouse (px)
  touchFactor: number  // 2.4  tolerance multiplier for touch and pen
  clickMs: number      // 450  a press released later than this without moving and without a hold is not a tap
  holdMs: number       // 300  default long-press delay; a handler of 'press' may override per press
  doubleMs: number     // 320  max delay between two taps of a double tap
  doublePx: number     // 40   max distance between two taps of a double tap
  multiTapMs: number   // 450  max duration of a multi-finger tap
  multiTapPx: number   // 14   max travel of any finger in a multi-finger tap
}
export type Crossing = 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'
export interface MarqueeConfig { crossing: Crossing; minPx: number }   // 'leftward-or-shift', 1
export interface GestureOSConfig { press: PressConfig; marquee: MarqueeConfig }

export type GestureType =
  | 'press'      // pointer went down. Informational; handlers may return { holdMs } (see below). Never claimed.
  | 'held'       // the hold deadline passed while still within tolerance (ring, vibration, cursor). Never claimed.
  | 'tap'        // released within tolerance, before clickMs, no hold reached
  | 'doubleTap'  // second tap close in time and space (emitted INSTEAD of the second 'tap')
  | 'hold'       // hold reached, then released without moving
  | 'drag'       // left tolerance before the hold deadline. phases start/move/end
  | 'holdDrag'   // left tolerance after the hold deadline. phases start/move/end
  | 'multiTap'   // brief tap with 2+ touch fingers; e.fingers = count
  | 'cancel'     // the press was cancelled (second finger, pointercancel, Escape, blur, explicit)

export interface GestureEvent {
  type: GestureType
  phase?: 'start' | 'move' | 'end'      // drag and holdDrag only
  cancelled?: boolean                   // phase 'end' only: ended by a cancel, not a release
  reason?: 'multitouch' | 'pointercancel' | 'escape' | 'blur' | 'api'   // type 'cancel' and cancelled ends
  pointerId: number
  kind: PointerKind
  button: Button
  mods: Mods            // LIVE: read at the time of the event (Shift taken mid-gesture shows up)
  x: number; y: number  // current position (client px)
  x0: number; y0: number// position at pointer down
  dx: number; dy: number// x - x0, y - y0
  t: number; t0: number // ms timestamps (now, down)
  fingers: number       // touch pointers currently down (1 for mouse/pen); for multiTap: max fingers of the tap
  target?: unknown      // whatever the adapter passes at down (the DOM adapter passes the original event target)
  native?: unknown      // the original DOM event when there is one
  data: Record<string, unknown>  // per-press scratch object, same object for every event of one press
}
export type HandlerResult = boolean | void | { holdMs?: number | null; clickMs?: number }
export type Handler = (e: GestureEvent) => HandlerResult
export interface HandlerOptions {
  priority?: number            // higher is asked first. default 0. ties: registration order
  id?: string                  // e.g. 'part.move' — for describe()
  label?: string               // human label for a help table
  when?: { button?: Button | Button[]; kind?: PointerKind | PointerKind[]; mods?: Partial<Mods> } // cheap pre-filter
}
```

## press.ts — pure machine
```ts
export type Phase = 'wait' | 'held' | 'drag' | 'holdDrag' | 'off'
export interface Press { phase: Phase; kind: PointerKind; x0: number; y0: number; t0: number; x: number; y: number; holdMs: number | null; clickMs?: number }
export type Out =
  | { type: 'held' } | { type: 'dragStart'; held: boolean } | { type: 'dragMove' } | { type: 'dragEnd'; cancelled: boolean }
  | { type: 'tap' } | { type: 'hold' } | { type: 'cancel' }
export const tolerance(kind, cfg): number                       // tapPx, × touchFactor for touch and pen
export function pressDown(kind, x, y, t, holdMs: number | null): Press
export function pressTick(p, t): [Press, Out[]]                 // wait → held when holdMs !== null && t - t0 >= holdMs
export function pressMove(p, x, y, t, cfg): [Press, Out[]]      // applies tick(t) first. wait → drag, held → holdDrag when beyond tolerance (strictly >). in drag/holdDrag: dragMove
export function pressUp(p, t, cfg): [Press, Out[]]              // applies tick(t) first. wait: tap if t - t0 <= (p.clickMs ?? cfg.clickMs) else nothing; held: hold; drag/holdDrag: dragEnd{cancelled:false}. → off
export function pressCancel(p): [Press, Out[]]                  // drag/holdDrag: dragEnd{cancelled:true}; wait/held: cancel. → off
export function isDouble(prev: {x,y,t} | null, x, y, t, cfg): boolean
export function nextDeadline(p): number | null                  // t0 + holdMs while in 'wait', else null
```
Rules: holdMs 0 = held immediately at the first tick/move/up (a move beyond tolerance then yields holdDrag);
holdMs null = never held (a long motionless press released after clickMs emits nothing). Functions never mutate.
'off' absorbs everything (returns [p, []]).

## gestures.ts — dispatcher (no DOM)
```ts
export interface GesturesOptions {
  config?: PressConfig | (() => PressConfig)   // a function is read at each use (live settings). default DEFAULT_PRESS
  now?: () => number                            // default performance.now
  setTimer?: (fn: () => void, ms: number) => unknown; clearTimer?: (h: unknown) => void  // default setTimeout/clearTimeout
}
export interface PointerInput { pointerId: number; kind: PointerKind; button: Button; x: number; y: number; mods: Mods; target?: unknown; native?: unknown; t?: number }
export interface Gestures {
  on(type: GestureType, handler: Handler, opts?: HandlerOptions): () => void   // returns unsubscribe
  describe(): { type: GestureType; id?: string; label?: string; priority: number }[]  // handlers with an id, sorted by type then priority desc
  pointerDown(i: PointerInput): void
  pointerMove(i: Omit<PointerInput,'button'|'kind'> & Partial<Pick<PointerInput,'button'|'kind'>>): void
  pointerUp(i: same as move): void
  pointerCancel(pointerId: number, reason?: GestureEvent['reason']): void
  setMods(mods: Mods): void          // keyboard changed with no pointer event (keeps e.mods live)
  cancel(reason?): void              // cancel the active press, if any
  readonly active: { type: 'drag' | 'holdDrag' | null; owner?: string }  // gesture currently owned (owner = handler id)
  readonly busy: boolean             // a drag or holdDrag is owned by a handler
  destroy(): void
}
export function createGestures(opts?: GesturesOptions): Gestures
```
Dispatch rules:
1. ONE active press at a time: the first pointer down (primary). While a press is active, other MOUSE/PEN downs are ignored.
2. On down: emit 'press' to all matching handlers in priority order. The first handler returning an object with a
   `holdMs` key sets this press's holdMs (number or null); otherwise cfg.holdMs. Likewise a `clickMs` key (finite number >= 0, else ignored) overrides cfg.clickMs for
   this press only; the first object having each key wins for that key, independently. 'press' is never claimed. Then arm
   a timer for the hold deadline (setTimer); at the deadline run pressTick and emit 'held' (informational, all handlers).
3. Discrete events (tap, doubleTap, hold, multiTap): offered in priority order; stop at the first handler returning `true`.
4. drag / holdDrag: at dragStart, offer phase 'start' in priority order; the first handler returning `true` OWNS the
   gesture: it alone receives every later phase 'move' and the phase 'end' of that type. If none claims, later moves
   are not dispatched (no owner) and `busy` stays false. If nobody claims 'holdDrag' start, DO NOT fall back to 'drag'.
5. doubleTap: on a tap, if isDouble(lastTap) and same button → emit 'doubleTap' (not 'tap') and clear lastTap;
   else emit 'tap' and remember it.
6. Touch: track touch pointers. A second touch pointer going down while the primary press is in wait/held →
   cancel it (emit 'cancel' reason 'multitouch') and start multi-tap tracking. If the primary is in an OWNED drag/holdDrag,
   extra fingers are ignored (owner keeps it). If drag is unowned, cancel as multitouch too.
   multiTap: when all fingers are up, if max fingers >= 2, total duration <= multiTapMs and no finger moved more than
   multiTapPx → emit 'multiTap' with fingers = max count, x/y = centroid of the down positions. After a multitouch
   cancel, nothing else is emitted for those pointers until all are up.
7. `when` filter: a handler is skipped if button/kind/mods don't match (mods: every listed key must equal).
8. A handler that throws must not break the dispatcher state (catch, console.error, continue as not claimed).
9. e.data is one object per press, shared by all events of that press. e.mods is the latest known mods.

## dom.ts
```ts
export interface AttachOptions {
  preventContextMenu?: boolean    // default true: preventDefault on 'contextmenu' on el
  ctrlClickIsRight?: boolean      // default: true on macOS (navigator.platform/userAgent contains 'Mac'), else false. ctrl+left → button 'right', mods.ctrl stays true
  capture?: boolean               // default true: setPointerCapture on down (try/catch)
  escapeCancels?: boolean         // default true
  blurCancels?: boolean           // default true: window blur cancels the press
  window?: Window                 // default globalThis.window
  filter?: (ev: PointerEvent) => boolean  // return false to ignore this pointerdown entirely
  listenCapture?: boolean         // default false: pointerdown/move/up/cancel registered with { capture: true } (removed with the same flag)
  track?: 'element' | 'window'    // default 'element'. 'window': pointermove/up/cancel listened on the window (capture phase if listenCapture),
                                  // forwarded only for pointerIds that went down on el and are not yet up/cancelled. No setPointerCapture
                                  // is implied (combine with capture:false). pointerdown and contextmenu stay on el. No window: falls back to el
}
export function attach(el: HTMLElement, g: Gestures, opts?: AttachOptions): () => void  // returns detach
```
Listens on el: pointerdown, pointermove, pointerup, pointercancel, contextmenu; on window: keydown/keyup (setMods,
Escape → g.cancel('escape')), blur → g.cancel('blur'). Maps buttons 0/1/2 → left/middle/right (others ignored),
pointerType → kind (unknown → 'mouse'). Must not call preventDefault on pointer events. Must be testable under node
with a tiny fake element (no jsdom): only use addEventListener/removeEventListener/setPointerCapture.

## config.ts
```ts
export const DEFAULT_PRESS: PressConfig   // values in the comments above
export const DEFAULT_MARQUEE: MarqueeConfig   // { crossing: 'leftward-or-shift', minPx: 1 }
export const DEFAULT_CONFIG: GestureOSConfig = { press: DEFAULT_PRESS, marquee: DEFAULT_MARQUEE }
export type DeepPartial<T>
/** defaults < app json < user settings. Unknown keys are dropped and reported; non-finite or negative numbers fall back
 *  (also marquee.minPx); a marquee.crossing outside the five values falls back to the lower layer. */
export function resolveConfig(...layers: (DeepPartial<GestureOSConfig> | null | undefined)[]): GestureOSConfig
export function checkConfig(layer: unknown): string[]   // human-readable warnings (unknown keys, bad values); [] when clean
```

## marquee.ts  (pure, no DOM)
```ts
export interface Box { left: number; top: number; right: number; bottom: number }
export interface Marquee extends Box { width: number; height: number; crossing: boolean; empty: boolean; leftward: boolean }
export function marquee(p: { x0: number; y0: number; x: number; y: number; mods?: Partial<Mods> }, cfg?: Partial<MarqueeConfig>): Marquee
export function rectContains(outer: Box, inner: Box): boolean     // inclusive edges
export function rectIntersects(a: Box, b: Box): boolean           // inclusive edges (touching counts)
export function marqueeTakes(m: Pick<Marquee, 'left'|'top'|'right'|'bottom'|'crossing'>, box: Box): boolean  // crossing ? intersects : contains
```
Selection rectangle drawn during a `drag`/`holdDrag`; a GestureEvent can be passed directly. Recompute on every
move so the mode follows direction and Shift live. The box is normalized (left <= right, top <= bottom);
`leftward` = `x < x0` (strict). `crossing` (takes what it touches rather than what lies entirely inside) by
`cfg.crossing`: `'leftward-or-shift'` (default) = leftward || shift; `'leftward'` = leftward; `'shift'` = shift;
`'never'` = false; `'always'` = true. `empty` = width < minPx AND height < minPx (default 1): an armed rectangle
released almost where it started takes nothing. Drawing and the objects' hit test stay in the app.

## vite.ts  (export default function gestureOS(opts?: { file?: string }): Plugin-like object)
Reads `<root>/gesture-os.config.json` (optional; missing file = `{}`), exposes it as the virtual module
`virtual:gesture-os-config` (default export = the parsed JSON), logs `checkConfig` warnings, reloads on file change
(handleHotUpdate / addWatchFile only when the file exists — Vite resolves watched files like imports — and configureServer watching its path so creating or removing it reloads). No dependency on the `vite` package at runtime: type the plugin structurally.
Also ship `virtual.d.ts` declaring the module. App usage:
`import app from 'virtual:gesture-os-config'; createGestures({ config: () => resolveConfig(app, userPrefs).press })`.

## hands (src/hands/, subpath `gesture-os/hands`; no DOM at import time, no display, no bindings)
- `HandFrame { t, aspect, mirror?, hands: Hand[<=2], source? }`; `Hand { points[21] (MediaPipe order), handedness: 'left'|'right'|null (the user's real hand), depth?, score?, confidence?, category? }`. `normalizeFrame(unknown)` is the one entry for anything from outside (drops a malformed hand, keeps no extra field, so no picture can ride along).
- `classifyPose(points, aspect, cfg.poses)` -> `{ pose: 'open'|'fist'|'pinch'|'L'|'point'|'thumbup'|'victory'|'other', score }` from wrist-to-tip / wrist-to-PIP ratios; `summarizeHand` adds palm centre (x mirrored when the frame says so), `size`, `pinch`. A GestureRecognizer `category` only confirms (score >= `categoryScore`, never over a pinch).
- Sources implement `HandSource { kind, status: off|loading|connecting|live|error, error, start, stop, onFrame, onStatus }`: camera (`CameraEnv` injected), MJPEG (`MjpegEnv` injected; `createMjpegParser`), network (`push(frame)`, `pushPhone(message, now)`). MediaPipe is a `Detector { detect(image, t) }` made by `createMediaPipeDetector({ settings, load })`: lazy `load` (default `import('@mediapipe/tasks-vision')`), once, GPU then CPU, strictly increasing timestamps. MediaPipe's label is for a mirrored picture, so `frameOf` swaps it unless `flipped`; Vision's chirality is kept.
- `createRoles({ dominant, graceMs })`: `right` / `left` pick by handedness; `auto` elects the first hand with an action pose (pinch, fist, L), keeps it while tracked and `graceMs` after, follows its side (a nearer hand never takes over), provisional main before election. Roles: `hand`, `offhand`, `hands`.
- `createHandBus()`: `Gestures.on` semantics for `<origin>:<gesture>` (priority, first `true` takes a discrete event, a continuous one belongs to its first taker, `when.hand`, `cancelAll` ends with `cancelled: true`).
- `createHands({ config, pointer, screen })`: `push`, `on`, `use('view'|'wall'|'finder')`, `attach(source)`, `dominant`, `pose(role)`, `poses()`, `wall(role)`, `view`, `finder`, `cancel`, `describe`, `destroy`. Pipeline: normalizeFrame -> summaries -> roles -> poses -> view -> finder -> wall. The view reader is Teardown's (`createViewReader`, commands -> events; `aim` / `click` drive the `VirtualPointer`), the wall reader HomeSku's (`createWallReader`, pure, time from the samples).
- Config (`hands` top-level key, `resolveHandsConfig`, `checkHandsConfig`): `dominant`, `graceMs`, `mirror`, `poses`, `holds`, `view`, `wall`, `mediapipe`; defaults in `DEFAULT_HANDS`. Invalid values are replaced by the default, unknown keys are warned.

## Tooling
- Node >= 22. Tests: `node --test` on TypeScript files directly (Node 22.18+ strips types natively; use
  `node --experimental-strip-types` flag in the script only if needed). Therefore: erasable TS only (no enums,
  no parameter properties, no namespaces), relative imports WITH `.ts` extension, `import type` for types.
- Build: `tsc -p tsconfig.build.json` → `dist/` (.js + .d.ts), with `rewriteRelativeImportExtensions: true`.
- package.json: name `gesture-os`, version `0.1.0`, `"private": true`, `"type": "module"`, exports:
  `.` → dist/index.js, `./vite` → dist/vite.js, `./virtual` types; `files: ["dist","skill","README.md","virtual.d.ts"]`;
  scripts `test`, `build`, `typecheck`, `prepare: npm run build`. devDependencies: typescript, @types/node only.
