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
export type HandlerResult = boolean | void | { holdMs?: number | null; clickMs?: number; inside?: (x: number, y: number) => boolean; sticky?: boolean }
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
export interface Press { phase: Phase; kind: PointerKind; x0: number; y0: number; t0: number; x: number; y: number; holdMs: number | null; clickMs?: number; sticky?: boolean }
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
`sticky` (a `press` override, default false; the first object with `sticky: true` sets it): in 'wait', a move never disarms the hold
and never starts a drag; moving past the tap tolerance still sets noTap. At the deadline the hold fires as usual; with holdMs null the
press stays in 'wait' until its release or a cancel. In 'held', the tolerance before a holdDrag counts from where 'held' fired (hx, hy):
holdDragPx when set, else the tap tolerance. `inside` still cancels with reason 'leave'. Without it nothing changes.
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
  pressed(pointerId?: number): boolean  // a press is active (owned by that pointer, when given); the virtual pointer's isDown reads it
  destroy(): void
}
export function createGestures(opts?: GesturesOptions): Gestures
```
`GesturesOptions.actor?: string` is stamped on every event of the instance (`GestureEvent.actor`, absent when not given), never interpreted; `createCommands({ gestures })` copies it into `CommandEvent.actor`.

Pointer field (`src/field.ts`, root export): `createPointerField<T>({ config, targetAt(x, y, actor), map(x, y) → {x, y} | null, kind, now, setTimer, clearTimer, ticker })` keeps one `Gestures` (with `actor`) and one `VirtualPointer` (distinct pointer ids) per actor, created at first contact, destroyed by `remove`, `sync` (absent) and `destroy`. `on` registers on every instance, present and future, and returns one unsubscribe. `map` is called at each `move` / `down` / `sync` entry; `null` = off the surface: the press is cancelled with reason `'leave'`, `inside` is false, a `down` there is ignored. `pressed()` is the set of held targets, all actors. `sync(list)` creates, moves and removes the absent; its `down` is the button's state, repeatable at every frame: a press opens only when it goes from false to true with the cursor inside (a press ended by `leave`, `cancel()` or an escape is not reopened while the button stays down), `false` releases, omitted leaves it; `down(actor)` is the edge itself and opens a press whenever none is active. A removed actor's press ends with `cancel` (reason `'api'`). No clock, no DOM. One press per instance still.

Air pointer (`src/air.ts`, root export): `createAirPointer(options)` is a `VirtualPointer` with `leave()` that acts on the DOM (nothing read at import; `document`, `window`, `event`, `now` injectable). It hit tests with `elementFromPoint` (into open shadow roots; `skip` = nothing, `through` = the `fallback` pointer's), sends synthetic `PointerEvent`s with its own `pointerId` (9500+) and their mouse twins, holds the capture itself (moves, up, cancel go to the pressed element, or its document once it left), sends `click` on the common ancestor (none over nothing or on a disabled native control; `dblclick` within 500 ms and 6 px; `contextmenu` for the right button), gives the focus unless prevented, sets `input type="range"` and mirrors `:hover` / `:active` with `data-gos-air` (counted per element across pointers). `VirtualPointer.leave?()` is optional; `createHands` calls it whenever the viewfinder stops.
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
  preventContextMenu?: boolean    // default true: preventDefault on 'contextmenu' on el, unless Shift is held, the target is an editable field or inside [data-gos-native-menu]
  shiftNativeMenu?: boolean       // default true: Shift keeps the native menu. false: no Shift exception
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
export interface Rect { x: number; y: number; width: number; height: number }
/** @deprecated */ export interface Box { left: number; top: number; right: number; bottom: number }
export type AnyRect = Rect | Box   // with both sets (a DOMRect), the edges are read
export interface Marquee extends Rect { crossing: boolean; empty: boolean; leftward: boolean; left: number; top: number; right: number; bottom: number /* deprecated */ }
export function marquee(p: { x0: number; y0: number; x: number; y: number; mods?: Partial<Mods> }, cfg?: Partial<MarqueeConfig>): Marquee
export function rectContains(outer: AnyRect, inner: AnyRect): boolean     // inclusive edges
export function rectIntersects(a: AnyRect, b: AnyRect): boolean           // inclusive edges (touching counts)
export function marqueeTakes(m: AnyRect & Pick<Marquee, 'crossing'>, box: AnyRect): boolean  // crossing ? intersects : contains
```
Selection rectangle drawn during a `drag`/`holdDrag`; a GestureEvent can be passed directly. Recompute on every
move so the mode follows direction and Shift live. The rectangle is normalized (width, height >= 0);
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

## hands (src/hands/, subpath `gesture-os/hands`; no DOM at import time, no display)
- `HandFrame { t, aspect, mirror?, hands: Hand[<=2], source? }`; `Hand { points[21] (MediaPipe order), handedness: 'left'|'right'|null (the user's real hand), depth?, score?, confidence?, category? }`. `normalizeFrame(unknown)` is the one entry for anything from outside (drops a malformed hand, keeps no extra field, so no picture can ride along).
- `classifyPose(points, aspect, cfg.poses)` -> `{ pose: 'open'|'fist'|'pinch'|'L'|'point'|'thumbup'|'victory'|'other', score }` from wrist-to-tip / wrist-to-PIP ratios; `summarizeHand` adds palm centre (x mirrored when the frame says so), `size`, `pinch`. A GestureRecognizer `category` only confirms (score >= `categoryScore`, never over a pinch).
- Sources implement `HandSource { kind, status: off|loading|connecting|live|error, error, start, stop, onFrame, onStatus }`: camera (`CameraEnv` injected), MJPEG (`MjpegEnv` injected; `createMjpegParser`), network (`push(frame)`, `pushPhone(message, now)`). MediaPipe is a `Detector { detect(image, t) }` made by `createMediaPipeDetector({ settings, load })`: lazy `load` (default `import('@mediapipe/tasks-vision')`), once, GPU then CPU, strictly increasing timestamps. MediaPipe's label is for a mirrored picture, so `frameOf` swaps it unless `flipped`; Vision's chirality is kept.
- `createRoles({ dominant, graceMs })`: `right` / `left` pick by handedness; `auto` elects the first hand with an action pose (pinch, fist, L), keeps it while tracked and `graceMs` after, follows its side (a nearer hand never takes over), provisional main before election. Roles: `hand`, `offhand`, `hands`.
- `bindHands(hands, os, { priority, screen, toScreen, actor })` → dispose: one catch-all (`on('*')`, id `commands`) offering each event to `os.trigger(e.trigger, input)`: `source 'hand'`, `phase`, `cancelled`, `id` = role, `args` = detail, `native` = event, `at` = x,y × screen px, absolute `measures` (`handMeasures`: x, y, distance, ratio, scale, turn, offset, steps, at); returns the trigger's result. Composites stay opaque.
- `createHandBus()`: `Gestures.on` semantics for `<origin>:<gesture>` (priority, first `true` takes a discrete event, a continuous one belongs to its first taker, `when.hand`, `cancelAll` ends with `cancelled: true`; trigger `'*'` is a catch-all, ordered with the exact handlers by priority).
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

---

# Commands, bindings and values (0.4) — spec (source of truth for the implementer)

Goal: the app registers a function once under a **command** name; the config (`bindings`) says which **triggers**
call it (mouse, finger, key, hand, a layout button, MCP). A continuous setting (exploded view, opacity, zoom, volume)
is a **value**: GestureOS owns its stream; every writer (gesture, key, slider, MCP) writes through it and every reader
watches it, so nothing desynchronises. Same constraints as the core: no DOM in `src/bindings.ts` and
`src/commands.ts`, zero runtime dependencies, erasable TS, `.ts` relative imports, `import type`, `node --test`.

## Files
- `src/bindings.ts`  pure: trigger parsing/normalising, binding layers, validation.
- `src/commands.ts`  `createCommands()`: registry, dispatch, values. No DOM; clock and frame ticker injectable.
- `src/keys.ts`      `attachKeys(target, os, opts)`: DOM keyboard adapter (testable with a fake target, like dom.ts).
- `src/panels/commands.ts`  `panelCommands(panels, os, opts)`: lock, opacity & co. as commands/values.
- `src/index.ts` re-exports bindings, commands, keys. `src/panels/index.ts` re-exports panels/commands.
- `src/config.ts`: accept a top-level `bindings` key (validated by `checkBindings`, warnings prefixed `bindings.`),
  ignored by `resolveConfig` exactly like `panels`. Export `DEFAULT_BINDINGS: Bindings = {}`.
- Tests: `test/bindings.test.ts`, `test/commands.test.ts`, `test/values.test.ts`, `test/settings-commands.test.ts`, `test/layout-settings.test.ts`, `test/keys.test.ts`,
  `test/panels-commands.test.ts`. Existing tests must keep passing untouched.

## Triggers
Form `<origin>:<gesture>`. Reserved origins: `mouse`, `touch`, `touch2`..`touch5`, `key`, `hand`, `offhand`, `hands`.
Any other origin is a layout object (`wire:tap`, `undo:tap`, `layers:hold`) or a future source; it is opaque to the core.
Composite hand triggers such as `offhand:fist+hand:pinch` are opaque strings too (lot 10 emits them).

- `mouse:<g>` (kind mouse) and `touch:<g>` (kind touch **and pen**). Left button: `tap`, `doubleTap`, `hold`,
  `drag`, `holdDrag`. Other buttons: `right` / `middle` + gesture with a capital, and `tap` written `Click`:
  `rightClick`, `rightDoubleTap`, `rightHold`, `rightDrag`, `rightHoldDrag`, `middleClick`, … (touch has no
  right/middle). Optional modifiers before the gesture: `mouse:Shift+drag`, `mouse:Mod+tap`.
- `touchN:tap` = a core `multiTap` with `fingers === N` (N 2..5).
- `key:<mods+key>`: `key:E`, `key:Shift+E`, `key:Mod+Z`, `key:Shift+F10`, `key:Escape`, `key:Space`, `key:ArrowUp`.
  `Mod` = Meta on macOS, Ctrl elsewhere, resolved at match time (binding text stays `Mod`).
- Canonical text (`normalizeTrigger`): trimmed; modifiers ordered `Mod, Ctrl, Meta, Alt, Shift`, written with a
  capital, joined by `+`; key names: one letter → upper case, `Esc` → `Escape`, `' '`/`Spacebar` → `Space`,
  `Del` → `Delete`, `Up` → `ArrowUp` (etc.), other named keys with their first letter up (`f10` → `F10`). Mouse/touch
  gesture names are case-sensitive as listed. Malformed (no `:`, empty origin or gesture, empty key, unknown modifier)
  → `null`.
- `parseTrigger(text)` → `{ origin, gesture, mods: string[], key?: string } | null` on the canonical text.

## Bindings (config JSON, layered)
```json
"bindings": {
  "menu":    ["mouse:rightClick", "touch:hold", "touch2:tap", "hand:fist", "key:Shift+F10"],
  "orbit":   ["mouse:drag", "touch:drag", "hand:pinchDrag"],
  "undo":    ["undo:tap", "key:Mod+Z", "touch3:tap"],
  "explode": [
    { "trigger": "hands:spread", "map": "distance", "gain": 1.25 },
    { "trigger": "hand:pinchDrag", "map": "y", "when": "focus:explode" },
    { "trigger": "key:E", "step": 0.25 },
    { "trigger": "key:Shift+E", "step": -0.25 }
  ]
}
```
```ts
export interface BindingSpec {
  trigger: string                // canonical after resolve
  when?: string | string[]       // see `when` below
  priority?: number              // default: the command's / value's priority, else 0
  map?: string                   // values, continuous triggers: which measure drives it (default 'y')
  gain?: number                  // values: value units per measure unit (default 1)
  step?: number                  // values, discrete triggers: add this (negative allowed)
  smooth?: number                // values, continuous: smoothing time constant in ms (default 0 = none)
  repeat?: boolean               // key triggers: fire on auto-repeat (default false for commands, true for value steps)
}
export type BindingEntry = string | Omit<BindingSpec, 'trigger'> & { trigger: string }
export type BindingsLayer = Record<string, BindingEntry[] | null>
export type Bindings = Record<string, BindingSpec[]>
export const DEFAULT_BINDINGS: Bindings   // {} for now
export function resolveBindings(...layers: (BindingsLayer | null | undefined)[]): Bindings
export function checkBindings(layer: unknown): string[]
export function normalizeTrigger(text: string): string | null
export function parseTrigger(text: string): ParsedTrigger | null
export function evalWhen(when: string | string[] | undefined, state: Record<string, unknown>): boolean
```
- `resolveBindings`: defaults < app json < user settings. For each name, **a later layer replaces the whole list** of
  that name (so a user can remove a gesture); `null` or `[]` unbinds the name. Strings become `{ trigger }`; triggers
  are normalised; invalid entries are dropped silently (`checkBindings` reports them). Never throws, fresh objects.
- `checkBindings`: human-readable warnings, `[]` when clean: not an object; a list that is not an array (or null);
  an entry neither string nor object; malformed trigger; unknown gesture for `mouse`/`touch`/`touchN`
  (touchN: only `tap`); `key` with no key; unknown field in an object entry; `gain`/`smooth` not finite, `smooth` < 0,
  `step` not finite or 0; `when` not a string or string array; **duplicate**: the same canonical trigger bound to two
  names (or twice to one name) where neither entry has a `when` (message names both); a key trigger declared for two
  names (same rule).
- `when` (pure `evalWhen`): a string or a list (all must hold). Each item: `name` → `state[name]` truthy; `!name` →
  falsy; `name:value` → `String(state[name]) === value`; `!name:value` → not equal. `undefined` → true.

## createCommands
```ts
export type CommandSource = 'mouse' | 'touch' | 'key' | 'hand' | 'layout' | 'mcp' | 'api' | 'app' | 'restore' | (string & {})
export interface CommandEvent {
  command: string                 // name of the command or value
  trigger: string                 // canonical trigger, or 'run' for os.run
  source: CommandSource
  phase?: 'start' | 'move' | 'end'
  cancelled?: boolean             // phase 'end' only
  at?: { x: number; y: number }
  mods: Mods
  args: Record<string, unknown>   // os.run args / TriggerInput.args, {} otherwise
  actor?: string                  // who acts (multiplayer later); passed through, never interpreted
  gesture?: GestureEvent          // when it comes from a Gestures instance
  native?: unknown
  data: Record<string, unknown>   // scratch shared by the phases of one continuous gesture
}
export type CommandHandler = (e: CommandEvent) => boolean | void        // `false` = not taken: try the next candidate
export interface ContinuousCommand {
  start?(e: CommandEvent): boolean | void   // false = not taken; otherwise this command owns the gesture
  move?(e: CommandEvent): void
  end?(e: CommandEvent): void
  run?(e: CommandEvent): boolean | void     // discrete triggers and os.run
}
export interface CommandOptions { label?: string; priority?: number; when?: string | string[] | ((e: CommandEvent) => boolean) }

export interface ValueDef {
  range: [number, number]
  get(): number
  set(v: number, e: ValueEvent): void          // at most once per frame during a gesture
  commit?(from: number, to: number, e: ValueEvent): void   // once per finished change (one undo entry)
  snap?: number[]                               // applied at the end of a continuous gesture
  snapWithin?: number                           // default 5 % of the range span
  smooth?: number                               // default smoothing (ms) for continuous bindings without one
  label?: string
  priority?: number
  when?: string | string[]
}
export interface ValueEvent { value: string; source: CommandSource; trigger: string; phase?: 'start' | 'move' | 'end'; actor?: string }

export interface TriggerInput {
  source?: CommandSource          // default from the origin: mouse→mouse, touch/touchN→touch, key→key, hand/offhand/hands→hand, else layout
  phase?: 'start' | 'move' | 'end'   // absent = discrete
  cancelled?: boolean
  id?: string | number            // stream id: two hands can each run a continuous trigger (default '')
  at?: { x: number; y: number }
  mods?: Partial<Mods>
  measures?: Record<string, number>  // ABSOLUTE measures (x, y, distance, angle…); values use the change since start
  args?: Record<string, unknown>
  actor?: string
  native?: unknown
}

export interface CommandsOptions {
  gestures?: Gestures                     // the layer listens on it (see "From a Gestures instance")
  bindings?: Bindings | (() => Bindings)  // a function is read at each dispatch (live settings)
  state?: () => Record<string, unknown>   // for `when`; default () => ({})
  priority?: number                       // priority of the handlers registered on `gestures` (default 0)
  scale?: () => number                    // pointer measures: px per unit (default globalThis.innerHeight || 1000)
  mac?: boolean                           // Mod = Meta. default: same detection as dom.ts
  now?: () => number
  ticker?: (cb: (t: number) => void) => () => void   // like GesturesOptions.ticker
}

export interface ValueGrab { to(v: number): void; end(): void; cancel(): void; readonly value: number }

export interface Commands {
  command(name: string, handler: CommandHandler | ContinuousCommand, opts?: CommandOptions): () => void
  value(name: string, def: ValueDef): () => void
  run(name: string, args?: Record<string, unknown> & { source?: CommandSource; actor?: string; at?: { x: number; y: number } }): boolean
  trigger(trigger: string, input?: TriggerInput): boolean
  key(input: { key: string; code?: string; mods: Mods; repeat?: boolean; native?: unknown }): boolean
  grab(name: string, source: CommandSource, opts?: { actor?: string }): ValueGrab | null
  watch<T extends SettingValue = number>(name: string, fn: (v: T, e: ValueEvent) => void): () => void   // '*' = every setting
  toggle(name: string, def: ToggleDef): () => void
  choice(name: string, def: ChoiceDef): () => void
  onSettings(fn: () => void): () => void
  notify(name: string, source?: CommandSource): void
  get(name: string): number | undefined
  holder(name: string): string | null          // who holds a value now (e.g. 'hands:spread', 'slider'), null when free
  describe(): { name: string; kind: 'command' | 'value' | 'toggle' | 'choice'; label?: string; triggers: string[]; options?: string[] }[]
  snapshot(): { values: Record<string, number>; toggles: Record<string, boolean>; choices: Record<string, string> }
  restore(s: { values?: Record<string, number>; toggles?: Record<string, boolean>; choices?: Record<string, string> }): void
  destroy(): void
}
export function createCommands(opts?: CommandsOptions): Commands
```
Registering a name twice replaces the previous registration (warn with console.warn). Unregister functions are
idempotent. A throwing handler / get / set / commit / watcher is caught (`console.error`) and counts as "not taken"
for dispatch; the dispatcher state stays consistent.

### Dispatch (one taker per trigger)
For a trigger T with mods M (key: exact mods; mouse/touch: event mods):
1. **Candidates** = every (name, binding) whose binding trigger matches T, where `name` is registered as a command or
   value. Key: same key and exactly the same modifiers after resolving `Mod`; for a printable one-character key that is
   not a letter (`?`, `+`, `/`), Shift is ignored on both sides. Mouse/touch: same origin and gesture, and every
   modifier the binding lists is pressed (unlisted modifiers are free). Other origins: string equality.
2. **Implicit binding**: when T is `<obj>:tap` with a non-reserved origin and no candidate exists, the command (not
   value) named `<obj>` is the candidate (a layout button calls the command of its name with no `bindings` line).
3. Order: more listed modifiers first (specific wins), then priority (binding ?? registration ?? 0) desc, then
   resolution order (order of names in the bindings object, then of entries), then registration order.
4. Skip a candidate whose binding `when` or registration `when` is false, or (values) which is held by another holder.
5. Discrete T: command function or `.run` → taken unless it returns `false`; a value → step / toggle (below).
   Continuous T (`phase: 'start'`): command `.start` → owns the stream unless it returns `false` (a command with no
   `start` is skipped); a value → grabbed by this stream. `move`/`end` of that stream (key: trigger + id) go to its
   owner only, with the same `data` object; an `end` with `cancelled: true` is passed as such.
6. Nothing took it → `false` (and on a Gestures instance, lower-priority raw handlers can still take the gesture).

### From a Gestures instance (`opts.gestures`)
Registers handlers (priority `opts.priority`, id `commands`) for `tap`, `doubleTap`, `hold`, `multiTap` (discrete)
and `drag`, `holdDrag` (continuous: returns `true` at `start` only if a command/value took it; then forwards moves and
the end, `cancelled` included). Trigger = origin (`mouse`; `touch` for touch and pen; `touch<fingers>` for multiTap)
+ gesture name (button rule above). `at` = `{ x: e.x, y: e.y }`; `mods` = `e.mods`; `gesture` = the event;
`native` = `e.native`; measures for values: `x = e.x / scale()`, `y = -e.y / scale()` (absolute, up is positive).
**doubleTap fallback**: if nobody takes `<origin>:doubleTap` (or `rightDoubleTap`), the same event is offered as
`<origin>:tap` (`rightClick`), so a command bound only to `tap` does not lose a quick second tap. `holdDrag` never
falls back to `drag`. `destroy()` unregisters these handlers.

### Values
- **Continuous** (start/move/end): at start `v0 = get()`, `m0 = measures[map]` (a missing measure → not taken).
  Each move: `target = clamp(v0 + gain × (m − m0), range)`. A frame (ticker) then sets
  `current = smooth > 0 ? current + (target − current) × (1 − exp(−dt / smooth)) : target`, calls `set(current)` at
  most once per frame and only when it changed, tells the watchers, and schedules another frame while smoothing has
  not converged (|target − current| > 1e-6 × span). End: cancel the frame; final = target snapped to the nearest
  `snap` point within `snapWithin`; `set(final)` if it differs from the last set; `commit(v0, final)` once if
  final !== v0. **Cancelled end**: `set(v0)` (if changed), no commit. The holder is released.
- **Discrete with `step`**: `to = clamp(get() + step)`; `set`, watchers, `commit(from, to)` (skip all if unchanged).
  Discrete **without** `step` = toggle: to range max if `get()` < midpoint, else range min.
- **Single holder** (`holder(name)`): a continuous stream or a `grab` holds the value from start to end; while it is
  held, other continuous triggers skip this value, `grab` returns `null`, and `run`/discrete steps on it return
  `false`.
- `grab(name, source)` (a slider): `to(v)` clamps and sets at once (no smoothing, watchers told), `end()` commits once
  `(v0, last)` if changed (no snap), `cancel()` puts `v0` back without commit; both release the holder; calls after
  that are no-ops.
- `run(name, { to })` sets (clamped) and commits; `{ by }` adds; neither = toggle. Returns false when held or unknown.
- `watch(name, fn)` is told after every set by GestureOS with `(v, { value, source, trigger, phase, actor })`.

### Toggles and choices
`toggle(name, { get(): boolean, set(v, e), commit?(from, to, e), label?, priority?, when? })` and
`choice(name, { options: string[] | () => string[], get(): string, set(v, e), commit?, label?, priority?, when? })`
are discrete settings. Registration, replacement (across kinds too, with the warning), `fallback` commands, `when`,
`ValueEvent` and the safe callbacks are those of values. `SettingValue = number | boolean | string`.
- Discrete trigger or `run(name)`: a toggle flips; a choice goes to the next option, wrapping. `run(name, { to })` sets
  (toggle: a boolean; already there: no write, no commit, `true`; choice: a string that is not an option: `false`).
  `{ by: n }` (a binding's `step`) moves a choice n options, wrapping, either way. A current value outside the options:
  forward goes to the first option, backward to the last. An empty list refuses.
- One `set`, the watchers, then one `commit(from, to)` per change; watchers are told only when `set` did not throw.
  A `get` that throws or answers another type counts as unreadable (`run` returns `false`, left out of `snapshot`).
- Not continuous: a `start` phase is skipped and the next candidate is tried; `holder` is always `null`.
  Key auto-repeat: a toggle only with `repeat: true`; a choice like a value (`repeat` ?? `step` present).
- `watch<T>(name, fn)` and `get<T>(name)` work for every kind (`T` defaults to `number`). `watch('*', fn)` is told of
  every change of every setting after that name's own watchers, with `e.value` = the name. `notify(name)` works for
  every kind. `onSettings(fn)` is called when a setting is registered or removed.
- `describe()`: `kind` is `'command' | 'value' | 'toggle' | 'choice'`; a choice also lists `options`.
- `snapshot()` returns `{ values, toggles, choices }`; `restore(s)`: each part optional; unknown names, wrong types, held
  values and a choice outside its options are ignored; `set` + watchers with source `'restore'`, never `commit`.
- Layout: a `toggle` item with a registered toggle named `setting` (default: the item id) is active while it is on and
  a tap nobody took flips it (the built-in step, after handlers and bindings); `choice` + `option` do the same for a
  choice (`run(choice, { to: option })`). The layout watches `'*'` and `onSettings` to refresh.
  `notify(name, source = 'app')` re-reads `get()` and tells the watchers if it differs from the last value told
  (for changes the app made itself, e.g. its own undo).
- Layout: a `menu` item shown in a zone (`menubar` or any other) opens its own entries when a tap on it is taken by nobody.
  `layout.bindings()` also lists, after the items shown in zones, the options of the menus of those items: static entries,
  through static submenus, of type `action`, `toggle`, `tool`, `panel` or `value`, with a `key`, without `confirm` or
  `input`, whose own `show` and `when` and those of every submenu above hold with `target` empty. The fallback command named
  like such an option runs the entry's `command` and `args` with `target: null`. The entries of `menus` (context menus) are
  never bound.
- Layout: a tap on an item of a zone that no handler, binding, command named like it or built-in behaviour takes runs the
  item's `command` (a `toggle` without one: its `choice` or `setting`) with its `args`, `target: null`, `item`, `zone`
  and `mode`; an item with `input` does nothing. The conditions of zone items are read with `target` empty, unless the app's own state has a `target` key.
- Layout: the user's arrangement (`items()`, `setItems`) is the moves of `moveItem`, `addItem` and `removeItem` per mode
  and width. A zone with `accepts` is one the user may fill (`canPlace`); an item the user put there stays, disabled,
  while its `show` does not hold. `addMark`, `moveMark` and `removeMark` place separators `"|"` and spacers `"~"` in such a zone,
  and they travel with the arrangement. `createArrangements` keeps named ones, pure and without storage.
- `snapshot()` = `{ values: { [name]: get() } }` for every registered value (plain JSON, for MCP and a future
  handoff of the whole view). `restore(s)` sets each known value (clamped, source `restore`, watchers told, **no
  commit**); unknown names are ignored. Values held at that moment are left alone.

### Commands
- `run(name, args)`: calls the command (function or `.run`) with trigger `'run'`, source `args.source ?? 'api'`.
  Returns true if taken. A registration `when` that is false → false. Unknown → false.
- `describe()`: every registered command and value, sorted by name, `triggers` = canonical triggers bound to it in
  the current bindings (no implicit ones), `label` from the registration.

## attachKeys (src/keys.ts)
```ts
export interface AttachKeysOptions {
  filter?: (ev: KeyboardEvent) => boolean   // false = ignore this keydown
  preventDefault?: boolean                  // default true: preventDefault when a command/value took the key
  editable?: boolean                        // default false: ignore keys typed in input, textarea, select, [contenteditable]
}
export function attachKeys(target: EventTarget, os: Commands, opts?: AttachKeysOptions): () => void
```
Listens `keydown` on the target (a window or an element). Ignores `isComposing` and bare modifier keys
(Shift, Control, Alt, Meta). Calls `os.key({ key: ev.key, code: ev.code, mods, repeat: ev.repeat, native: ev })`.
Digits: when `ev.key` is not alphanumeric but `ev.code` is `DigitN` (AZERTY), use `N`. Repeats: a command binding
fires on repeat only with `repeat: true`; a value step binding fires on repeat unless `repeat: false`.

## panelCommands (src/panels/commands.ts)
`panelCommands(panels, os, { prefix = 'panel' } = {})` → unregister. Works with the object `createPanels()` returns
(or the core): uses only `list()`, `get(id)`, panel methods and `save/revert/rearrange`. The target panel is
`e.args.id` when it names a panel, else the **active panel** = the visible panel with the highest stacking `order`.
- Commands: `${prefix}.pin` (args `{ id?, on? }`: toggle, or set when `on` is a boolean), `${prefix}.collapse`
  (same), `${prefix}.close` (hide), `${prefix}.open` (`{ id }`: show + bringToFront), `${prefix}.toggle` (`{ id }`),
  `${prefix}.reset` (resetPosition + resetSize), `${prefix}s.save`, `${prefix}s.revert`, `${prefix}s.rearrange`.
  A command with no target panel returns `false`.
- Value `${prefix}.opacity`: range `[config.minOpacity, 1]`, get/set on the active panel (get → 1, set → no-op
  without one), label "Opacity". A slider of the skin can `os.grab('panel.opacity', 'slider')`.
- No default bindings are added: the app binds them (`"panel.pin": ["key:Alt+L"]`).

## Docs, version
- README: a "Commands and bindings" section (after "Layered config"): register, bind in JSON, triggers table,
  `when`, single taker, `run`/`describe`, keys (`attachKeys`), and a "Values" subsection with the explode example;
  in the Panels section, the panel commands. CHANGELOG `0.4.0`. `package.json` version `0.4.0`. `skill/SKILL.md`:
  short section on commands, bindings and values.

# Pages (gesture-os/pages) — behaviour

Files: `src/pages/{index,core,config,dom,commands,vue}.ts`. Framework-free except `vue.ts`; nothing touches the DOM at import time.

- `PageDef { id, name?, icon?, kind?, on? }`: an entry with no usable string id, or a repeated id (the first wins), is dropped. `list` = the pages with `on !== false`; it is the same array until the shown pages really change.
- `createPages({ pages?, current?, config?, apps?, now?, setTimer?, clearTimer? })`. `current` starts as the given id when shown, else the first shown page, else `null`. `index` is its rank in `list` (-1 without).
- `go(id, why = 'api')`: `false` and nothing emitted for the current page or a page that is not shown; else `change { current, previous, why }` with `why` in `api | drag | idle | list | restore`. `next()` / `prev()` step in `list`, wrapping with `config.loop`, `false` when they cannot move (one page, no loop at an end).
- `setPages`: the current page stays when still shown; else the page at its old rank in the new list, else the last (`change` with `why: 'list'`); `list` is emitted when `all` changed. An empty list makes `current` `null`. A drag in progress is cancelled.
- Idle: with `config.idleMs > 0`, after `idleMs` without `touch()`, `go(idlePage, 'idle')` (the first shown page when `idlePage` is null or not shown), then `idle { page, idleFor }`. `touch()`, `go`, a list change and the end of a drag restart the timer; it is stopped during a drag; arriving by idle does not restart it; the page already being there does nothing. With `apps` (`{ front(), on('front', fn) }`, or `setApps`) and `config.idleInApp` false, no timer runs while `apps.front()` is not null, and a `front` event restarts the wait (`arm`); `idleInApp: true` or no `apps`: as before.
- `configure(patch)`: resolves `{ ...config, ...patch }` through the same validation as the config (invalid values and unknown keys keep the old value), swaps in a new frozen `config`, restarts the idle timer and emits `config { config, changed }` when at least one key changed (`true`), else `false` and nothing. `setApps(apps | null)` replaces the plugged applications (listener removed on `null` and at `destroy`). `createHome` calls `setApps` on a `Pages` it created, never on one it was given.
- Drag: `beginDrag()` (stops the timer), `dragTo(offset)` in pages, positive towards the next page. Past the first or last page the overshoot is multiplied by `config.edgeResistance`; a drag never loops. `endDrag({ velocity?, cancel? })`: unless cancelled, one page when `|offset| > dragShare` (the sign of the offset), else when `|velocity| > flickSpeed` pages per second (the sign of the velocity); never outside `list`; then `change` with `why: 'drag'`. The `drag` event carries `{ active, offset }`.
- `snapshot()` = `{ v: 1, current }`; `restore(s)` ignores anything else and goes to a shown page with `why: 'restore'`.
- `attachPager(el, pages, { axis = 'x', grab?, noGrab?, size?, window? })`: pointerdown (primary, button 0) on `el` calls `pages.touch()`; it does not start from `button, a, input, select, textarea, label, canvas, [role="slider"], [role="switch"], [data-gos-no-drag]` (+ `noGrab`), from an element between the target and `el` that scrolls, nor, with `grab`, from outside an element matching it. The window is followed from then on. After `config.dragPx` along the axis (the offset starts at 0 from that point) the drag begins and the pointer is captured; if the other axis exceeds `dragPx` and dominates first, the gesture is given up. Offset = -travel / page length (`size()` or the element's client size). Velocity = pages per second over the last 100 ms. Release: `endDrag({ velocity })`; cancel, blur or detach: `endDrag({ cancel: true })`. The click that follows a real drag is swallowed once (350 ms). Sets `touch-action` to `pan-y` (`pan-x` for the y axis) and restores it on detach.
- `pageCommands(pages, commands, { prefix = 'pages', choice = false })`: `<prefix>.next`, `<prefix>.prev`, `<prefix>.go` (`args.id`), each returning whether it moved (`false` = not taken); with `choice`, the choice `<prefix>.page` (options = shown ids, read at each use). No default binding.
- Config (`pages` top-level key, `resolvePagesConfig`, `checkPagesConfig`): `loop` true, `idleMs` null, `idlePage` null, `idleInApp` false, `dragPx` 12, `dragShare` 0.12, `flickSpeed` 0.5, `edgeResistance` 0.3. Invalid values are replaced by the default, unknown keys are warned.
- Vue: `providePages(optionsOrPages)` (a controller it created is destroyed with the scope), `usePages()` → `{ pages, list, current, index, drag }`, `pagesKey`.

---

# Home (gesture-os/home) — document and controller

Source of truth for `src/home/`. Files: `src/home/{index,doc,core,commands,vue}.ts`. Framework-free except `vue.ts`; no DOM, no timer of its own (the pages controller's are injectable), nothing runs at import time, nothing throws.

## The document
- `HomeDoc { v: 1, pages: HomePage[] }`. `HomePage` = `PageDef` + `kind` (`'grid'` | `'app'` | a type declared in `rules.kinds`; absent or not a string: `grid`), `tiles` (portrait cells), `landscape?` (the layout of a landscape screen, in landscape cells; absent: the portrait one transposed, `[]` is an own empty layout), `app?` (page `app`), `backdrop?` (page `grid`), `data?` (declared types). `HomeTile` = `GridTile` + `type` `'app' | 'widget'`, `ref`, `options?`.
- `sanitizeHome(raw, rules)`: accepts `{ v, pages }` or an array of pages (the version is not checked). Page ids `[A-Za-z0-9_-]{1,32}`, the first of a repeated id wins, at most `rules.maxPages` (default 24; 0 allowed). `name` and `icon`: non-empty strings of at most 200 characters; `on` is kept only when `false`. A page `app` needs a valid application id (`[a-z0-9][a-z0-9-]{0,31}`) and has no tiles, backdrop or data. A `grid` page keeps `backdrop` when it is a valid application id and has no `data`. A page of another type is kept only when `Object.hasOwn(rules.kinds, kind)`; its `data` goes through `sanitize` (a throw drops the data) or, without it, is kept as a JSON copy when at most 16 KB; its tiles and `landscape` are read like a grid page's; it has no backdrop.
- Tiles: read in order. An entry needs a string id (1..128, the first of a repeated id wins) and four finite numbers; `type` is `app` only when it says so, `ref` is the given non-empty string of at most 128 characters else the id, `options` is kept (as a JSON copy) when a plain object of at most 4096 characters of JSON. Then `rules.knows(tile)` (false or a throw removes it), then `rules.uniqueRef` (the first tile of a `ref` wins, per list), then `sanitizeGrid` with `rules.limits` (`landscapeOf(rules)` for `landscape`): sizes brought into the allowed ones, positions into the grid, overlaps pushed down, what no longer fits dropped. A ref taken by a tile that `sanitizeGrid` then drops stays taken.
- `landscapeLimits(limits)`: columns and rows swapped, `sizeOf` = `transposedRange(limits.sizeOf(id))`. `landscapeOf(rules)`: `rules.landscape` when given (a landscape grid that is not the portrait one seen sideways), else `landscapeLimits(rules.limits)`, the same object for the same rules and the same `limits`.
- `tilesInView(page, landscape, rules?)`: `[]` for a page `app`; portrait: `tiles`; landscape: `landscape` else the transposed tiles (the same array for the same `tiles` array). With `rules.landscape`, each transposed tile is replaced by `{ ...tile, ...clampTile(tile, rules.landscape) }` when that changes it (the same tile object otherwise; the same array for the same `tiles` array and the same grid); overlaps are not resolved. An own `landscape` layout and the portrait view are never fitted.

## Operations (pure)
Each returns a new document sharing the untouched pages, or the very same document when nothing can be done. They do no geometry beyond what is said here: the caller (a grid) resolved the layout, `sanitizeHome` cleans it later.
- `withTile(doc, page, tile, landscape = false)`: replaces the tile of that id in the view's list, else appends it. In landscape the tile is in cells of the landscape view: it goes to the page's own landscape layout when it has one, else to the portrait layout, transposed back (the page stays automatic; only `withOwnLandscape` makes an own layout). `withoutTile` follows the same rule. Not on a page `app`.
- `withoutTile`: removes it from the view's list; unchanged when it is not there.
- `withPage(doc, page, index?)`: replaces the page of that id (keeping its place unless `index`), else inserts at `index` (default last); `index` is clamped, an invalid id leaves the document unchanged. `withoutPage`. `movedPage(doc, page, to)`: `to` is a rank among all the pages (hidden included), clamped.
- `withOwnLandscape(doc, page, rules?)`: `landscape` = a copy of `tilesInView(page, true, rules)` (the transposed tiles, fitted to `rules.landscape` when given; unchanged when there is one already, or for a page `app`). `withAutoLandscape` deletes it. The other operations read the view without `rules`: the layout as it is kept.
- `movedTile(doc, from, tile, to, landscape = false, rules?)`: moves a tile of the view to another page. In landscape each page is edited where its landscape view comes from: its own landscape layout when it has one (its portrait layout is untouched), else its portrait layout, transposed back. Refused (the document unchanged) when `from === to`, a page or a tile is unknown, either page is `app`, the destination holds the same id or (with `rules.uniqueRef`) the same `ref`. Destination `grid`: with `rules` the tile is brought into the allowed sizes (`clampTile`) and put at `firstFreeSpot` of the view's limits, none = refused; without `rules` the grid is inferred (columns = the widest right edge among the destination's tiles and the tile, rows = used rows + the tile's height), so a place always exists. A source of another type: `kinds[kind].take(data, tile)` gives `{ data, tile }` (the page's `data` is replaced; the page's own tiles are not searched); a destination of another type: `kinds[kind].put(data, tile)` gives the new data. No `rules`, no hook, `null` or `undefined` answers and throws all mean refused.
- `sameHome(a, b)`: same content, whatever the order of the keys; the order of pages and of tiles counts.

## The controller
- `createHome({ doc?, rules, apps?, landscape = false, pages? })`. `pages` is `PagesOptions` (a `Pages` is made from the document's pages, with those options, and destroyed with the home) or a `Pages` (told `setPages(...)` at creation and at every change of the document, never destroyed by `destroy()`). The pages given to `Pages` are `{ id, name?, icon?, kind, on? }`; the home's document keeps the rest.
- Controlled: `setDoc(raw)` cleans, does nothing when the result is `sameHome`, else replaces the document, calls `pages.setPages`, updates the embeds and emits `doc { doc, previous }`. `propose(doc)` cleans and emits `commit { doc }` (always), changing nothing.
- `tiles(page = current)`: `tilesInView` of that page for the current orientation; `[]` for an unknown page. `setLandscape(v)` emits `view` when it changes. `view { current, landscape }` is emitted when the current page changes (by `pages`, or because the document moved it) and when the orientation changes. `rules` is the object given at creation; `limits` is `rules.limits` in portrait and `landscapeOf(rules)` in landscape, read once (the same object each time). `tiles()` and `activate()` read `tilesInView(page, landscape, rules)`.
- `activate(page, tile)`: looks in the current orientation's tiles. `app` tile: needs a registry that has `ref` registered, then `apps.open(ref)` and `true`; else `false`. `widget` tile: emits `tile { page, tile }`, `true`. Unknown page or tile: `false`.
- Embeds, with a registry: for each page in `pages.list` (shown): a page `app` gets `apps.embed(page.app, 'page:' + id, { role: 'page' })`, a `grid` page with `backdrop` gets `apps.embed(backdrop, 'backdrop:' + id, { role: 'backdrop' })`. An embed is active when its page is `pages.current` and `apps.front() === null` (so never under a kiosk profile). They are checked again at every `front`, `list` and `runs` event of the registry and at every change of the document or the current page: one whose page, application or run is gone is stopped, a missing one (its application registered since, or its run closed from outside) is made again; an application not registered yet is skipped. `embedOf(page, role)` gives the live embed (`null` for none); the host attaches the element (`embed.attach(el)`). `setApps(registry | null)` stops every embed and makes them again on the new registry; `destroy()` stops them and leaves the registry alone. `embeds { apps }` is emitted when an embed was made or stopped or when `setApps` gave another registry: once, at the end of the outermost check, so every embed of that change is in place (one `setDoc` that stops two and makes one is one event; a run closed from outside and made again is one event). Before `view` and `doc` when the same call emits them. Not emitted for `setActive` alone, for `setApps` with the registry already plugged and no embed, nor by `destroy()`.
- `snapshot()` = `{ v: 1, doc, current }`; `restore(s)` ignores what is not `v: 1`, sets the document when it is an object or an array, then goes to `current` with `why: 'restore'` when it is a string.
- Listeners are called in order; one that throws does not break the home. After `destroy()` every call does nothing.
- `homeCommands(home, commands, { prefix = 'home', choice = false })`: `pageCommands(home.pages, commands, { prefix, choice })` plus `<prefix>.show` (`apps.home()`; not taken without a registry, or when it answers `false`).
- Vue: `provideHome(optionsOrHome)` (one it created is destroyed with the scope), `useHome()` → `{ home, doc, list, current, landscape, limits, apps, tiles, embedOf }` (the refs follow `doc`, `view`, `embeds` and the pages' `list`; `tiles(page?)` and `embedOf(page, role)` read them, so a computed or a render that calls them follows), `homeKey`. `useHome` throws a readable error when nothing is provided.

---

# Space (gesture-os/space) — a free page: model and controller (experimental)

Source of truth for `src/space/`. Files: `src/space/{index,model,geometry,ops,kind,core,home,field,dom}.ts`. The model is pure: no DOM, no state, no clock, no `node:` import, nothing throws, nothing is written into an input, every function returns new objects (an operation returns the same reference when nothing changes). **Experimental**: the API may change before 0.8.0. The controller (`core`, `home`, `field`) has no DOM and no timer. Only `dom.ts` (`createSpaceStage`) touches a DOM: nothing at import, no key listener, no timer.

- A `SpacePage { v: 1, elements, layouts?, overlap? }` is the `data` of a home page of kind `space`. Elements: `window { app, width, height, max?, options? }`, `zone { owner, zone, width|null, height|null }`, `control { control, width|null, height|null }`, each with an `id` (`[A-Za-z0-9_-]{1,32}`, unique per list) and an anchor `at`. List order = stacking order (last in front). `elements` is the reference layout; `layouts[profileId]` a whole list of its own for a screen profile (at most 8), absent = automatic (`adapt`).
- Anchors: `page` / `view` (px inwards from a corner; `page` slides with its page, `view` stays) and `element` (outside a `side` of another element of the same list, `gap`, `align` start / center / end, `offset` along the side). An anchor to an absent element, to itself or that closes a loop is replaced by `{ page, top-left, margin, margin }` (the first anchor, in list order, that closes a loop is the one replaced).
- `sanitizeSpace(raw, rules)` never throws and is idempotent: anything but `{ v: 1 }` is empty; whole px; window sizes between `rules.sizeOf(app)` min / max (else the profile's); a zone needs a window of its list; one `max` window (the front one); `knows`; `maxElements` (default 64, at most 256, the last removed); over `maxBytes` (16384) the options, then the layouts, then the last elements go.
- `SPACE_PROFILES` `desktop`, `tablet`, `phone`, `wall` (no `kiosk`): `windows` free / tiled / stack, `columns`, `edit`, `resize`, `animated` <= `mounted`, `margin`, `gap`, `snap`, `pass`, `sizes`. `resolveSpaceProfile` / `checkSpaceProfile` follow `resolveProfile` / `checkProfile` (base default `desktop`). `desktop` was added to `PROFILES` of apps.
- `resolve(page, view, profile, o)`: the list is `layouts[profile.id]` (`auto: false`) else `adapt(elements)` (`auto: true`); dependency order; page / view anchors clamped with `margin` (a window larger than the view minus the margins is reduced, never under its `min`); element anchors follow their target and are not clamped; `max` window = the whole view, the other windows `hidden: 'max'`; `stack`: only the front window, the whole view, others `hidden: 'stack'`; a zone of a window not shown is `hidden: 'owner'`; unsized zones / controls are 0 × 0 with `unsized`; rects in whole px; a view with no size gives all-zero rects.
- `adapt`: `free` copies; `tiled` n windows in `min(columns, n)` columns and `ceil(n / columns)` rows of equal cells in the view minus `margin`, `gap` apart; `stack` the whole view for each window.
- `separate` (via `avoidZones`), `detachAt` (held in `home` up to `pass` px of overshoot), `magnet` (the nearest target within `snap` of the opposite edge at `gap`, aligned within `snap`, an `element` anchor; else the edges of the view at `margin`; else `nearestAnchor`).
- `spaceBudget(resolved, profile)`: windows only, front to back, shown first; `animated` (shown, at most `profile.animated`), `frozen` (up to `profile.mounted` in all), `unmounted`.
- `spaceKind({ rules?, cell? })` for `HomeRules.kinds`: `sanitize`; `take(data, id)` for a window of the reference layout (removed with its zones and from the own layouts; tile `app`, size `round(px / cell)` cells, at least 1); `put(data, tile)` for an `app` tile (window in front of the reference layout, cascade `margin + 24 k`, `k` = windows mod 8; `null` if `knows` refuses or `maxElements` is reached).
- Additions: `SpaceProfile.contexts` (GL windows mounted at once: 8, 4, 2, 8); `spaceBudget(resolved, profile, { gl })` sends a GL window past `contexts` to `unmounted` without giving its slot to another; `resolve(…, { rects })` holds the listed rectangles as they are; `reordered(page, id, index)`; `newWindow(page, app, { id?, size?, options?, rules?, layout? })` (id given if valid and free in every list, else `w-<n>`; cascade `margin + 24 k`; `null` when full or invalid).
- Controller `createSpace({ page?, rules?, profile?, view?, apps?, key?, active?, states? })`: controlled. `setPage(raw)` cleans, freezes, emits `page` unless the cleaned page is the same, and always forgets the rectangles kept since a drop; changes are `commit { page, reason, id }` and change nothing here. `resolved` / `budget` keep their identity until something changes (events `layout`, `budget`). Windows are embeds `<app>@<key>.<id>` of role `window`: shown windows are made, animated ones active only while `active`, frozen ones paused, `unmounted` ones suspended (their state and thumbnail kept) and woken when they come back; a window that leaves the page is stopped and its state forgotten; `embeds` once per change. `mountOf` gives `frozen` for an animated window while inactive.
- Grabs: one per pointer, several at once, one per element (`busy`); refusal order `destroyed`, `invalid`, `unknown`, `hidden`, `edit`, `max`, `busy`, `profile`. Move: free layout clamped by the margin then `magnet` (`free: true` skips it); tiled: windows only, drop is `reordered`; stack: refused. Resize: free layout only, `ghost` / `frozen` modes do not enter `resolved`. Drop proposes `raised(movedElement(…))`, `separate` + `nearestAnchor` when `overlap === false`; no movement: `raise`. `moveTo` / `resizeTo` / `pin` on an automatic layout, and `raise` on a tiled one, are refused `profile`. Refusals are `refused` events; listeners survive `destroy`.
- `connectSpace(space, home, pageId)`: `doc` → `setPage`, `view` → `setActive(current === pageId)`, `embeds` → `setApps`, space `commit` → `home.propose(withPage(…))`; returns an undo. `connectSpaceField(space, field)`: gestures `drag` (start on a `bar` = move, on an edge = resize, on a `body` not claimed; actor = pointer; Alt = no magnet), `tap` = raise, `doubleTap` on a bar = max.
- Stage `createSpaceStage(host, space, o)`: one `div` per element of `resolved`, created once, appended once, never reordered; written on change only; a window's embed is attached to its body while `animated` / `frozen`, `attach(null)` when `unmounted`; the application's `resize` follows the body and is held while a `frozen` grab holds the window; the host's pointers drive grabs (bar move, edge resize, body raise, `data-gos-no-grab` nothing, dblclick on a bar max); the returned undo removes everything it made.

# Handoff (gesture-os/handoff) — protocol

A view (its content, settings, menus and windows) moves or is copied from a *source* screen to a *target* screen. The
messages travel on the channel `handoff` of a `Transport` (`gesture-os/transport`): envelopes `{ v: 1, channel, type, from,
to?, body, t }`, JSON only. The sender and the clock are stamped by the transport. A message of an unknown `type` or with a
malformed `body` is ignored, never answered with an error: a newer version must not break an older one.

## Messages
- `hello` `{ kinds: string[] }`: the kinds of view the screen registered (what it can receive). Sent to everybody when the
  handoff starts, when the registered kinds change, and to a peer that appears. A screen answers a hello (with a hello to
  that peer only) when it comes from a peer it had not heard from yet, so everybody ends up knowing everybody; a hello
  from a known peer only updates its kinds and is not answered (no storm). A peer that never said hello is not a target.
  A target is a peer that said hello with at least one kind this screen can send.
- `offer` `{ id, mode: 'move' | 'copy', state, via? }` to one peer. `id` is unique per transfer. `state` is
  `{ v: 1, kind, content, settings, layout, panels, size }`: `settings`, `layout` and `panels` are the `snapshot()` of the
  parts the source has (null when it has none, or when the view does not take that part: `parts`), `size` is `{ width, height }` or null. `kind` must be registered on the
  target, `accept` must agree (default: peers of kind `own`), and the state version must be 1.
  `via` is optional: `{ edge: 'left' | 'right' | 'top' | 'bottom', pos }`, the target's own edge the view came through and the
  0..1 position along it (spatial handoff). The target validates it (anything else is dropped, `pos` is clamped) and hands
  it to `accept`, `transfer` and `received`; an old peer ignores it.
- `ack` `{ id }`: the target applied the state (content hydrated, then settings, layout, panels). On receipt a move closes
  the view on the source.
- `nack` `{ id, reason, message? }`: refused or failed. `reason` is one of `refused`, `unsupported-kind`, `failed`,
  `too-big`, `busy`; anything else reads as `failed`. `message` is free text for the app: it is the result's `message` on the source and the `transfer`
  event's `message` on both sides. Nothing is closed on the source.
- `cancel` `{ id }` from the source: the target drops an offer it has not applied yet (still deciding, or not yet
  arrived); one it already applied stays applied (it is not rolled back), and the source, which gave up, keeps its view.

## Rules
- The source waits for `ack` or `nack` for `timeoutMs` (default 8000). After that the result is `timeout` and the view stays;
  a late `ack` is ignored. One outgoing transfer per view at a time (`busy`).
- The target remembers the ids of the recent offers it applied (64): an offer with a known id is acked again and not applied
  twice, so a source may retry. An id the source cancelled before it arrived is dropped.
- Restores are lenient by nature: `os`, `layout` and `panels` ignore what they do not know, and the protocol adds no
  strictness. A part that the target does not have is skipped, and so is a part the view registered on the target does not
  take (`parts`), whatever the state received holds: the sender is not believed.
- A `bridge` peer (`PeerKind` `'bridge'`, see Relay) is accepted by the default `accept` hook. A screen that does not know
  a message type ignores it.

## Notes (`createNotes`)
No message of its own: a note is an offer of kind `note`, a view that takes no part (`settings`, `layout` and `panels` are
null and never restored). `content` is `{ v: 1, id, text, strokes, author }`: `id` 1 to 128 characters, `text` at most 1000
code points, `strokes` at most 200 arrays of `x0, y0, x1, y1...` in 0..1 (at least two points each, 4000 points in all),
`author` a name or null. Anything else is answered with a `nack` `failed` (too long or too many is refused, never cut; control
characters other than `\n` and `\t` are removed). A note with an `id` the target holds replaces its text and strokes. A target
also refuses a new note past 30 notes held, or 3 held from that sender.

## Spatial messages (`createHandoffSpatial`)
Same channel, same rules (unknown or malformed: ignored). They carry the plan of the person's screens and a live preview
of a view being dragged to one of them.
- `device` `{ device }`: the stable id of the screen (the app's, kept across reloads), to every `own` peer when the controller
  starts and to a peer that appears; answered once, with ours, by a screen that had not told that peer (no storm). It maps a
  peer id (new at each connection) to a device id. Only read from `own` peers.
- `arrange` `{ arrangement }`: `{ v: 1, t, screens: { [device]: { x, y, width, height } } }`, millimetres, origin top-left,
  y down, `t` the time of the last change (ms). Sent to every `own` peer on each local change, and to a peer that appears.
  The receiver validates it (at most 64 screens, ids of 1..128 characters, finite bounded numbers, positive sizes) and keeps
  the one with the larger `t`; on a tie the larger canonical text, so every screen converges. A plan is never sent to,
  nor accepted from, a `bridge` peer. A received plan is not forwarded.
- `preview` `{ id, edge, pos, progress, mode, kind, image? }` to the target while a view is dragged to it, at most `previewHz`
  (30) a second, the latest wins. `id` is the id the transfer will have (`offer.id`), `edge` the TARGET's edge the card
  comes through, `pos` and `progress` 0..1 (clamped by the receiver), `kind` the view's kind, `image` a `data:image/` URL of
  at most 64 KB, sent once per target and drag (the receiver keeps it for the same `id`; anything else is dropped). Read
  from `own` and `bridge` peers alike, validated and bounded: a single preview is kept, and it expires 2 s after the last one.
- `preview-end` `{ id, reason: 'left' | 'cancel' | 'drop' }`: the card left that edge, the drag was cancelled, or released
  (the `offer` follows when it is sent). Ignored unless `id` and the sender are those of the current preview.

- `device` also carries an optional `desktop` (a string of 1..128 characters): the same for the windows of one computer.
  Read from `own` peers only; a peer without it, or an old peer, has none.
- `device` also carries an optional `ask: true`, on the ones a controller sends when it starts and on no other: the
  peers already there told it who they are, and sent their plan, when its transport joined, perhaps before the controller
  existed. An `own` peer that reads `ask: true` answers with its `device` (without `ask`: no storm) even if it had told
  that peer before, and with an `arrange` when it has a plan. An old peer ignores the field.

### Pairing messages
A drag that leaves one screen through an edge with no neighbour and comes in at another one shortly after proposes a
placement. Only `own` peers take part (every one of these messages from any other peer is ignored); every field is
validated, anything else is dropped.
- `exit` `{ id, edge, pos, t, size, mm? }`: sent by the source to every `own` peer when a drag is released or thrown through
  `edge` (the source's) at `pos` (0..1 along it), where this screen has no placed neighbour. `size` is `{ width, height }` in
  CSS px (positive, at most 20000), `mm` the same in millimetres (positive, at most 10000; derived from `size` when missing or
  invalid), `t` the sender's clock (informative: never compared, clocks differ). The receiver keeps at most one per peer (the
  latest), stamped with its own receive time.
- `entry` `{ id, edge, pos, size, mm? }`: sent to the source by a screen where a pointer came in through `edge` (its own) at
  `pos` within the window (default 2500 ms, on the receiver's own clock) after that peer's `exit`; `id` is the exit's. The
  source accepts the first valid one per exit, within the window plus one second, and from a peer whose device id it knows.
- `pair` `{ id, from, to, edge, entryEdge, rects, moves }` from the source to the entering screen only: `from` and `to` are
  `{ device, peer, name }` (`from.peer` is the sender, `to.peer` the receiver), `edge` the source's edge, `entryEdge` the other
  one's, `rects` exactly the two screens' `{ x, y, width, height }` (mm, as in `arrange`) and `moves` the device that was already
  placed and moves, or null. Both screens show it (`pairing` phase `proposed`) and either may answer; unanswered it expires after
  `pairTtl` (15 s) on each side.
- `pair-answer` `{ id, answer: 'accepted' | 'declined' }` to the other screen of the proposal. The screen that accepts applies
  `rects` to the plan first (an `arrange` goes out before the answer); the other does not apply it again.
- Placement: the exit position and the entry position face each other across the source's edge; neither placed: the source at
  the origin; one placed: the other next to it; both: the entering one moves. The entry edge is not required to be the opposite
  of the exit edge (a turned screen): the placement is across the exit edge and `entryEdge` says what happened.


# Presence (gesture-os/presence) — protocol

Several screens look at the same view: who is there, in what role, where their pointer is, whom they follow, the shared
settings, and the operations of the app. The messages travel on the channel `presence` of a `Transport`
(`gesture-os/transport`): envelopes `{ v: 1, channel, type, from, to?, body, t }`, JSON only; the sender is stamped by the
transport. A message of an unknown `type`, with a malformed `body`, or from a peer that did not say a valid hello is ignored,
never answered with an error.

## Audience
Presence is not sent to everybody the transport reaches: `PresenceOptions.audience(peer)` (default `peer.kind === 'own'`) decides
who is let in. It is asked of each peer when the transport's peers change and on `refresh()`, and cached (a throw is false). Every
message of the channel, `hello` included, and every `x:` message of a module built on it, is sent only to the members, always with
`to` (a single member, or the members as an array of at most 64 ids, in several messages beyond that): there is no broadcast on
the channel. With `to`, a send to a peer that is not a member is not made. An incoming message from a peer that is not a member is
dropped before anything else (no participant, no extension delivery, no `refused`). A member that stops being one while a
participant is forgotten at once (as for `bye`, following it ends) and is sent a `bye` addressed to it alone; one that becomes one
is sent a `hello` (with `re` unless it was already on the link, so that it answers). `trust` is a different question: whose claims
of role and ownership are believed, among the members.

## Session
Only screens of one `session` (a string, default `default`) see each other. A `hello` carries the session; the receiver
records the sender only when it matches and reads nothing else from a peer it has no hello of (other messages do not repeat
the session). A hello of another session removes the sender, in case it changed. A peer that leaves the transport leaves the
participants.

`Participant.user` is not part of any message: it is the transport peer's `user` (the relay's vouched account name, `transport.self.user` for
self), read at each rebuild, and a `user` field in a `hello` or any other body is ignored.

## Messages
- `hello` `{ session, name, color, role, owner, following, view?, roles?, meta?, re? }`. `role` and `owner` are *claims*: see
  Roles. `following` is a peer id or null. `view` is the sender's last view (for newcomers). `roles` (owners only) is
  `{ <peer id>: role }`, the assignments the sender knows. Sent to the audience when presence starts and when the transport
  reopens, to a peer that becomes reachable (or that enters the audience), and to everybody when `name`, `color`, `role`, `owner`, `following` or `meta`
  change. A hello from a peer that was not known is answered once with a hello to that peer only. A hello sent as an
  answer or on a peer's appearance carries `re: true` and is not answered, so there is no storm: a new peer costs a few
  messages and a known peer's change costs none.
- `bye` `{}`: the sender leaves (`destroy()`); the receiver forgets it at once.
- `cursor` `{ c: { x, y, z?, down?, space? } | null }`: finite numbers (`z`, a third coordinate for a position in space, is dropped
  when it is not one, the cursor is kept); null when the pointer leaves. Sent at most `cursorHz`
  times a second, latest wins, null at once.
- `view` `{ state }`: the app's own JSON. Same throttling (`viewHz`). A receiver keeps the latest of each peer, and reports
  it (`view` event) only for the peer it follows.
- `role` `{ id, role }`: an owner gives `id` a role (`full`, `comment`, `observer`).
- `setting` `{ name, value }`: a shared setting changed on the sender; `value` is a number, boolean or string. At most
  `settingsHz` per name, latest wins, the last value is always sent. The receiver applies it through `os.restore()` in the
  part that matches the kind of the setting (`values`, `toggles`, `choices`); an unknown name, a wrong type or a name
  not shared here is ignored. A restore is never sent back.
- `op` `{ type, body }`: an operation of the app. `type` is a string of at most 100 characters.

## Roles
One rule, computed the same way by every screen:
- P is an **owner** in my eyes when P claims `owner` and I trust P (`trust(peer)`; default: `peer.kind === 'own'`), or P is
  me and my `owner` option is true.
- The **effective role** of P is the last role an owner assigned to P (`role` message, or the `roles` of an owner's hello),
  else P's claimed role when P is an owner, else `guestRole` (default `observer`). My own role follows the same rule.
- A `role` message from a non-owner is dropped (`refused`, `what: 'role'`). Assignments are forgotten when the peer leaves. With
  several owners the last assignment received wins on each screen.
- What a role may do, checked by the sender (the call returns false) and by every receiver (the message is dropped and
  `refused` is emitted): `full` everything; `comment` cursor, view, follow, and ops whose type starts with `comment:`, no
  settings; `observer` cursor, view, follow only. Changing a setting while not `full` stays on the screen and is not sent.

## Limits
A name is cut at 200 characters, a color is at most 64 characters of `[#\w(),.%/ -]` (else a color derived from the peer id),
a session or id is at most 200, a `meta` at most 4096 bytes (JSON), a view or an op body at most 64 KiB (JSON), a setting
string at most 1000, `roles` at most 256 entries, and at most 256 participants are kept. A cursor coordinate (`x`, `y`, `z`) is a finite
number below 1e9 in absolute value. What exceeds a limit is ignored (the name is cut).

## Shared document (`createShared`)
A replicated map of keys to JSON values, last writer wins per key. It rides on the presence as one message type, `x:shared`
(the presence delivers an `x:` type only from a participant that said a valid hello, with the sender's role as the receiver
sees it). Every body carries `d`, the document name (at most 200 characters; a message for another name is ignored), and `m`,
the kind. An entry is `[key, t, c, r, value?]`: `t` the clock in ms (finite, 0..1e15), `c` the counter (integer, 0..1e9), `r`
the replica id (at most 100 characters), and the value, which is absent for a tombstone (a value of `null` is a value).

- `w` `{ e: [entry] }`: live writes, to the presence's audience (never a broadcast); at most 200 entries (a batch is one message when it fits).
- `h` `{ g: [count, hashA, hashB], s, re?, a? }`: hello and repair. `g` is the digest: the number of entries (tombstones
  included) and two 32-bit sums, over the entries, of FNV-1a hashes of `key NUL t NUL c NUL r` (so it does not depend on
  order; values are not hashed, a clock names a write). `s` is the status: 1 synced, 0 asking for state, 2 gave up asking.
  Sent to a participant that appears (unless it is already known to hold the document), and to the audience once synced and,
  at most every `repairMs` and twice per burst (the second one three times later, then up to six more, each twice as far
  apart and at most a minute, while a participant still seems to differ), after the sender's own writes or after
  it applied state. A first `h` from an unknown participant is answered with an `h` carrying `re: true` (an answer is
  not answered). An `h` whose digest differs from mine, when I am synced and the sender is not `s: 0`: I push my state
  (`p`) and, unless `a: true`, answer with an `h` carrying `a: true` so that it pushes its own. An `h` with an equal
  digest from a synced sender makes an unsynced receiver synced.
- `q` `{ id }`: to one participant: send me your state. At most one request is open; after `syncTimeoutMs` (or when the
  source leaves) the next candidate is asked (at most 4 requests, then the repair goes on alone).
- `t` `{ id, i, n, e }`: the answer to `q`: chunk `i` of `n` (chunks respect `chunkBytes`, default 48 KiB, and 200 entries);
  the requester is synced when all `n` chunks of the open request arrived from the one asked.
- `p` `{ e }`: state pushed after a digest that differed, in chunks, never empty.
A participant serves state to another at most every 250 ms.

**Merge rule.** Clocks compare by `t`, then `c`, then `r` (string order); an entry replaces the one held when its clock is
greater (equal clocks with different content: the greater JSON text, a tombstone being the smallest, so even a reused
replica id converges). This is commutative, associative and idempotent: replicas that have seen the same entries are equal
in any order, with any duplication. The local clock is `max(wall, last)` with a counter: it never goes backwards and every
accepted remote clock raises it. A received entry whose `t` exceeds the receiver's clock by more than `maxDriftMs`
(default 5 minutes) is dropped, so a write stamped far ahead cannot make a key lose every later write; it is not used to
move the clock. A `seed(entries, t)` entry has the clock `(t, 0, '')`, the same on every replica that seeds the same copy.

**Roles.** The receiver checks, for each entry of `w`, `t` and `p`, that the sender's role (as the presence computes it) may
write the key (default: `full` every key, `comment` keys starting with `comment:`, `observer` none; or `canWrite(role, key)`);
the others are dropped and one `refused` event per message names the first key and the count. Nothing in an entry says who
wrote it: a receiver can verify only what the sender is allowed to say now, so a participant offers (in `t` and `p`) only the
keys its own role may write, and a receiver takes state only from a sender allowed to write each key. A demoted participant's
earlier writes stay.

**Limits.** A key is 1..512 characters and not `__proto__`, `constructor` or `prototype`; a value at most 32 KiB of JSON;
10 000 entries per document (tombstones included); 200 entries per message; 256 participants remembered as holding the
document. Anything invalid or over a limit is ignored, on send (the call returns false) and on receive.

## Cursor chat (`createCursorChat`)
A short message next to a participant's pointer, nothing kept. One presence message type, `x:chat`, body `{ t, k?, h? }`:
`t` the text, one line (control characters and line breaks are made spaces, at most 500 code points; '' or only spaces = the
message is gone); `k: 1` while it is being typed; `h` for a sent message, how many ms it still stays (a positive number,
capped at 60 000). A sent body without a valid `h` is ignored. Sent to the whole audience while typing (throttled, latest
wins), on send, on clear, and every half of the stale time while typing; to a newcomer alone when it appears. A receiver drops
a message being typed after the stale time without news, a sent one when its hold ends, and any message of a participant who
leaves. A clear (`t: ''`) is always accepted; a message is accepted when the receiver's `canChat` allows the sender's role as
it sees it (default every role).

## Pings (`createPings`)
A point of the shared view marked for a few seconds, nothing kept. One presence message type, `x:ping`. A ping: body
`{ n, x, y, z?, s?, v?, h }`: `n` its name, 1..32 characters of `[A-Za-z0-9_-]`, unique for its author (the ping's id on every
screen is `<author peer id>#<n>`); `x`, `y` finite numbers (|v| <= 1e9); `z` likewise or absent (not finite: dropped, not the
ping); `s` the point's `space`, a string of at most 200 characters, or absent; `v` the author's view when the ping was made, an
array of 1..16 finite numbers (|v| <= 1e9) whose meaning is the app's, or absent (anything else: dropped, not the ping), sent
again to a newcomer as it was; `h` how many ms it still stays (a positive number,
capped at 60 000). A body without a valid `n`, `x`, `y` or `h` is ignored. Its removal: `{ n, g: 1 }`, always accepted. Sent to
the whole audience when made or removed, and to a newcomer alone, with what is left of each hold, when it appears. The same `n`
again replaces the ping (point and hold). A receiver drops a ping when its hold ends and every ping of a participant who leaves,
keeps at most its own `perAuthor` (default 3) per author (the oldest going), and accepts a ping when its `canPing` allows the
sender's role as it sees it (default every role).

## Places (`createPlaces`)
Which surface each screen shows, and ephemeral state per surface. On top of a presence (`extend`), so it reaches exactly the audience.
A **canvas** is a surface with an id (`[A-Za-z0-9][A-Za-z0-9:._-]{0,63}`): a page (space `page:<id>`), an application (`app:<id>`) or a
canvas the app declares (`canvas:<id>`). Two kinds of presence message types.

A canvas's `cursor(c, { sub })` publishes the cursor in `<space>/<sub>` (`sub`: 1 to 32 characters, no whitespace or control character, the whole space at most `PRESENCE_LIMITS.id`; an invalid one is ignored, the cursor goes to `<space>`); `canvas.owns(s)` / `spaceWithin(s, root)` is `s === root` or `s` starts with `root + '/'`, and every clearing of my cursor by a canvas (`cursor(null)`, `show(false)`, `destroy`) uses it. `x:place` never carries a sub: `here`, `together` and `at` are those of the canvas.

`x:place`, body `{ page, app, canvases, at, hi?, re? }`: `page` / `app` the page current and the application in front (an id or
null), `canvases` the declared canvases shown (at most 16, ids as above, once each), `at` the one the screen is on (one of
`canvases`, else null). A receiver keeps the last place of each participant and forgets it when the participant leaves; what has not
the shape is dropped field by field (not the message). A screen shows the surfaces `app:<id>` if an application is in front, else
`page:<id>` if a page is current, plus `canvas:<id>` for each of `canvases`; two screens are *together* when they share one. Sent to
the audience when what a screen shows changes (changes of one turn are one send), in full with `hi: 1` to a newcomer and at start;
a `hi` without `re` is answered once, to its sender alone, with `re: 1`.

`x:ch:<name>` (`name` `[a-z0-9][a-z0-9:-]{0,63}`), one extension for every channel of that name; every body names its surface `sp`:
`{ sp, st }` a delta of the state (an object, at most 64 keys of at most 64 characters, per-key last write wins; with `full: 1` it is
the whole state), `{ sp, c, b }` a command of type `c` (1..100 characters) with body `b`, `{ sp, ask: 1 }` a request for the state.
The sender sends addressed, only to the screens whose place shows `sp` (for the session scope, to everyone); a receiver ignores a
message whose `sp` is not the surface of one of its channels of that name, or whose sender does not show it. A state delta needs the
role `full` (`canOp(role, 'state')`), a command `canOp(role, c)`; the sender checks its own role. A body over `PRESENCE_LIMITS.body`
is dropped. A channel sends deltas at most `hz` times a second and always sends the last value. A newcomer on a surface gets the whole
state from the present screen with the smallest peer id; a state is emptied when its surface goes (the canvas is hidden, the main
surface changes). Following: the place of the participant followed is applied (`pages.go`, `apps.open` or `apps.home`), and a canvas
that the screen declares and does not show, on which the followed one is, gets `bring` once per arrival.

# Apps (gesture-os/apps) — contract and lifecycle

Source of truth for `src/apps/`. No DOM access, no framework, no timer; `options.now` is the only clock.

## Runs
- An application id matches `[a-z0-9][a-z0-9-]{0,31}`. A **front** run is named by the id (one per application); an **embed** is `<id>@<key>` (`key` `[A-Za-z0-9._:-]{1,64}`) with a role other than `front` (default `page`; `backdrop` and free names).
- States: `starting` (waiting for an element, or for `bind`, or `mount` in flight), `active`, `paused`, `suspended` (unmounted, state kept). `AppRun { run, app, role, state, frontAt, thumbnail }`.

## open / home / close / suspend
- `open(B)`: unknown id -> `refused` (`unknown`), `false`. Else the switcher closes; the front A is left (`pause()`, `paused`, thumbnail asked), B is `starting` and becomes the front. With `mount`: once `attach(B, el)` has been given, `mount(el, ctx)` is awaited; without `mount`: `bind(B, instance)` is awaited. Then B is `active` and the promise gives `true`. If `mount` throws or rejects (or returns no instance with `unmount`): `error` (`mount`), B is removed, A resumes (else the kiosk base, else no front), the promise gives `false`. Opening a run already `active` in front: `true`, nothing called. A `starting` run replaced by another `open` is cancelled (its promise gives `false`; a late mount result is unmounted at once).
- `home()`: no kiosk: the front is paused, `front()` is `null`, `false` if there was none. Kiosk: see below.
- `close(run?)` (default the front): unmount, forget, no state kept; refused (`kiosk`) for the base. Closing the front leaves no front (kiosk: the base takes it back).
- `suspend(run)`: `snapshot()` then `unmount()`, `suspended`; refused for the base (`kiosk`), for the active front (`front`), for a run with no instance (`state`).
- `maxAlive`: after each mount, while more than `profile.maxAlive` front runs are mounted, the paused run with the oldest `frontAt` (never the base) is suspended. `keepAlive: false` suspends when the run leaves the front.
- A thumbnail is asked (`thumbnail()`, sync or promise) when a front run is paused, kept if a string of 1 to 65 536 characters.

## Kiosk
`profile.kiosk = <id>`: the base opens when it is registered (or when the profile is set), is never closed or suspended, stays mounted when another application opens over it (`paused`). One application on top at most: opening another, or `home()`, or `close()`, unmounts it without keeping state, whatever its `keepAlive`; `home()` gives the front to the base and returns `false` if the base is already in front; `open(base)` is `home()`. If the base itself is `starting` when another application opens, it is not cancelled: it settles `paused`. `setSwitcher(true)` needs `profile.switcher`.

## Element, box, commands
- `attach(run, el | null)` records the element of a run (forgotten when the run is removed). A new element for a mounted `mount` run remounts it (snapshot, unmount, mount); `null` takes the instance away (snapshot kept): the run goes `starting` if it must be shown (the front, a wanted embed), else `suspended`.
- `ctx.box()` = `options.box(run, el)` for that run's element; `{ width: 0, height: 0, landscape: false }` without element or without `options.box`. `resize(run?)` reads again and calls `instance.resize(box)` only when width, height or landscape changed since the last mount or resize.
- `ctx.command(name, handler, opts)` registers on `options.commands` a handler that answers `false` unless the run is `active`, and is removed at unmount.
- `claimed(trigger)`: the `claims` of the active front run, or of an active run with role `page`. `claims()` is the sorted union of those (the same array until it changes); the event `claims { claims }` fires after any change of it (front, state of a run, `update`, register, removal), checked at the end of each change, never for an empty-to-empty move.
- `update(id, patch)`: `patch` has `name` (non-empty string), `icon`, `color` (string or `null` to remove), `claims` (array of strings or `null`); other keys (`id`, `mount`, `keepAlive`) are ignored. Any invalid value, an unknown id or a definition that cannot be written (the previous values are put back) is `refused` `update` (`unknown` / `invalid`) and `false`; fields already equal are not changes (`true`, nothing emitted); otherwise the registered definition object is changed in place and `update { id, app, changed }` then `list` are emitted.
- `bind(run, null)` calls the instance's `snapshot()` (an error event if it throws) and keeps a value that is not `undefined` as the run's state, then drops it without `unmount`. `ctx.state` is read live (the state kept, as of now).
- `ctx.live`: `null` without `options.places`; else `{ space, here(), cursor(c, { sub }?), owns(space), channel(name, o) }` over `options.places.app(<app id>)` (`space` `app:<id>`, `here()` is `{ id, name, color, self }` and the same array until the source's changes). The channels it hands out are closed at unmount, and after it `live` does nothing; a `places.app` that throws gives `live` `null`.

## Snapshot
`{ v: 1, front: string | null, runs: [{ app, state? }] }`: front runs only, most recent first, `state` = the instance's `snapshot()` (or the kept one), omitted when `undefined`. `restore(s)`: reads leniently (an object, `v` absent or 1, at most 64 entries, known applications once each), drops the current front runs, creates the others `suspended` with their state, opens the base (kiosk) and then the front.

## Profiles
`ScreenProfile { id, home, switcher, edit, kiosk, maxAlive, grid { columns, rows }, unit { cells, share }, idleMs }`. `resolveProfile(base, ...layers)`: a fresh complete profile (base = a `PROFILES` name, or a profile completed from `tablet`), then each layer, invalid fields ignored. `checkProfile(layer)`: messages, `[]` when clean. Neither throws.

## Stage, commands, handoff view, Vue
Files: `src/apps/{dom,commands,handoff,vue}.ts`. Framework-free except `vue.ts`; nothing runs at import time; every registration returns its own undo; nothing throws.
- `elementBox(run, el)`: `getBoundingClientRect()` width and height (a non-finite or negative number is 0), `landscape` = width >= height; no element, no `getBoundingClientRect` or a throw gives `{ 0, 0, false }`.
- `createAppStage(host, apps, { role = 'front', window? })`: on every `runs` event (and once at creation) it shows the runs of the role (`apps.runs()` for `front`, else `apps.embeds()` of that role) whose state is not `suspended`: one `div` per run, appended to `host` once and never moved, attributes `data-gos-app` = the run, `data-gos-state` = the state, `inert` unless `active`; for a new child `apps.attach(run, el)` comes after it is in the host. A run that is `suspended` or gone loses its child: `apps.attach(run, null)`, then the child is removed. A `ResizeObserver` (the window's, else the global one; none: no watching) calls `apps.resize(run)` for the child that changed. A pass that changes the core is run again until stable. The undo removes every child, detaches them and disconnects the observer. No style is written. Without a `document`, nothing is done.
- `appCommands(apps, commands, { prefix = 'app', priority = -100, always = [], choice = false })`: `<prefix>.open` (`args.id`: a string, else not taken), `.close` (`args.run`: a string or absent), `.home`, `.next`, `.prev` (the running front applications in registration order, wrapping; from home the first or the last; fewer than two running and one in front: not taken), `.switcher` (`args.on` boolean, else a toggle). All registered with `{ label, priority }`. A handler answers `false` when `e.trigger` is neither `'run'` nor in `always` and `apps.claimed(e.trigger)`. A request is also not taken when the core emitted `refused` of the same kind (`open`, `close`) during the call, or when `home()` / `setSwitcher()` answer `false`. With `choice` and a host that has `choice()`: `<prefix>.front`, options `['home', ...registered ids]` read at each use, `get` = the front or `home`, `set` = `home()` or `open(id)`; it has the same priority and is not blocked by claims. No default binding.
- `appView(apps, run)`: `null` unless `run` is in `runs()` or `embeds()`, or is the id of a registered application. `kind` `app:<id>`; `serialize()` = `{ app }` plus `state` = the `snapshot()` entry of a front run when it has one; `hydrate(content)` = `apps.open(app, { state })` (state only when present; `content.app` is not read, the kind routes), never rejects; `preview()` = the kept thumbnail or `null`; `close()` = `apps.close(run)` when the run exists.
- Vue: `provideApps(optionsOrApps)` (a controller it created is destroyed with the scope), `useApps()` → `{ apps, list, runs, embeds, front, switcher, profile }` (shallow refs, each following its event), `provideAppRun(run)`, `useAppRunOrNull(hooks?, { el? })` (the same, `null` and nothing bound without `provideApps` or `provideAppRun`), `useAppRun(hooks?, { el? })` → `{ run, state, active, context }` (binds `{ ...hooks, unmount: hooks.unmount ?? noop }` at mount, `bind(run, null)` and a last read at scope disposal; `el` is attached while set), `appsKey`, `appRunKey`. `useApps` and `useAppRun` throw a readable error when nothing is provided.

# Transport addressing (gesture-os/transport)

`Outgoing.to` is absent (every reachable peer), a peer id, or an array of peer ids (`readonly string[]`, at most
`MAX_RECIPIENTS` = 64). An array means exactly those peers: the sender drops duplicates and its own id; every id must be a
non-empty string; an array that is empty once cleaned or too long is refused (`send` returns false) and is **never** a broadcast;
one id is the string form. It is ONE message for the size limit (the envelope is measured as sent, with the whole list in
`to`) and for the relay's rate limits. The transport hands each recipient an envelope whose `to` is that recipient's own id,
never the list, so a received `Envelope.to` is `string | undefined` and `isEnvelope` stays strict. Ids that are unknown or not
reachable from the sender are skipped without a word; if none is reachable the answer is that of an unknown single `to`.
- Memory hub: delivers a copy with `to` set to each reachable listed screen; false when none is reachable.
- Same-origin channel (`broadcastTransport`): the wire message `{ gos: 1, k: 'env', env }` carries `env.to` as an array; a tab
  keeps it only when it lists it, and hands it over with `to` set to itself.
- Relay: see `POST <base>/send`. Direct: see the Direct path section below.

# Socket link (gesture-os/transport) — wire protocol, version 1

`socketTransport` (client) and `createSocketHub` (server, pure) link the screens of one room over a WebSocket on a trusted local
network. **No accounts, no tokens, no resume, no bridges**: whoever can reach the server's port is in, and every peer is `own`.
Never expose it to the internet; for other networks use the relay. The hub opens no port: the app's server hands it each
accepted socket (`hub.accept(socket, { room? })`), any object with `send`, `close`, `addEventListener` and `readyState`
(`SocketLike`: a `ws` socket, a standard `WebSocket`). Frames are JSON text; a binary frame, text that is too long,
anything that is not JSON, or a message the receiver does not know is **ignored**, never answered and never a reason to close
(the two refused `hello`s below are the exceptions). Every message carries `gos: 1`, the protocol version; there is no other
version field.

Client to hub (the first message must be `hello`; until then everything else is ignored):
- `{ gos: 1, k: 'hello', room?, name?, meta? }`: joins `room` (1 to 64 of `A-Za-z0-9_.:-`, default `default`; the room given by the
  server to `accept` wins over this one). `name` is cut at 80 characters, `meta` is dropped (the screen is kept) above 2048
  characters of JSON. Whatever `id` or `kind` the client adds is not read. A `hello` with another `gos` number is refused: close 4003.
  A `hello` whose `room` is not a valid name (and no room from the server) is refused: `refused`, then close 1008. A second
  `hello` is ignored.
- `{ gos: 1, k: 'update', name?, meta? }`: this screen's new name and meta, with the limits of `hello`; a field that is absent
  or not usable (a `name` that is not text, a `meta` that is not an object or is too big) leaves the current one. The peers are
  told if something changed.
- `{ gos: 1, k: 'env', env }`: an envelope `{ v: 1, channel, type, body, t, to? }` (`to`: one id, or an array of ids, cleaned like
  `cleanRecipients`; absent: the whole room except the sender). `env.from` is not read: the hub writes the sender's id. An
  unknown recipient, or one of another room, is skipped; the hub never answers an error.
- `{ gos: 1, k: 'bye' }`: leaves; the hub closes the socket (1000).

Hub to client:
- `{ gos: 1, k: 'welcome', self, peers, maxBytes }`: the screen's id (`self`, a `Peer` with a fresh id; ids are not reused by a
  reconnection), the room's peers (itself included; the client leaves itself out) and the limit of one message.
- `{ gos: 1, k: 'peers', peers }`: the whole list, after each arrival, departure or update (not sent to the newcomer, whose
  `welcome` has it).
- `{ gos: 1, k: 'env', env }`: an envelope with `from` stamped and, when it was addressed, `to` the recipient's own id.
- `{ gos: 1, k: 'refused', reason }`, just before a close: `'room-full'` (4001), `'bad-room'` (1008).

Close codes (the 4000 range is the application's): **4001** room full (`maxPeers`; the client retries), **4002** hub closed
(`hub.close()`; the client retries), **4003** protocol unsupported (the client stops: its status becomes `closed`), 1000 after a `bye`
or a removal by the server, 1008 when the room is not a valid name (the server's own, or the client's). Ordering: the messages of
one sender reach each recipient in the order sent. Limits: `maxPeers` (16 per room), `maxBytes` (256 KiB: the length of an
envelope's JSON text, as the client's `send()` measures it; the hub reads a frame up to `SOCKET_WRAP`, 64, characters longer,
for what wraps the envelope), `rate` (a bucket of `messages` refilled over `perMs`, per socket, off by default), `maxBuffered`
(a socket whose `bufferedAmount` is above it gets no envelope until it catches up, 1 MiB; `welcome`, `peers` and `refused` are
always sent). There is no heartbeat and no timer in the hub: a socket that never says `hello` stays until it closes, so the
app's server sets its own ping and connection limits. Client: after any loss the peers are emptied, status `connecting`, a new
socket after `retryMs[min(n, last)]` (the counter starts again at each `welcome`); `send` is false unless `open`, or for a string
`to` that is not in `peers()` (ids of an array that are not there are dropped; none left: false). An `update()` made between
the `hello` and the `welcome` is sent at the `welcome`.

# Relay (gesture-os/relay) — wire protocol

The relay links the screens (tabs, windows, devices) of one account across networks. It is a piece an app adds to its
own API server: the app authenticates every request, the relay routes small JSON envelopes (`Envelope`, see the
transport types) and keeps nothing. Server: `createRelay` (Node, `gesture-os/relay`). Client: `relayTransport`
(`gesture-os/transport`). Everything below is under a base path chosen by the app (`<base>`, for example `/api/gos`).

## Identity
- `authenticate(req)` returns `Who = { account, device?, name?, meta?, user? }` or `null` (401), for **every** request.
  `user` is the display name of the account's holder, as the app's server vouches for it: control characters are removed, it is
  trimmed, and a value that is not a string, is empty or longer than 80 characters is ignored (never an error). The relay stamps
  it as `Peer.user` on every `Peer` it describes (`hello.self`, `hello.peers`, `peers`, bridge events) and as `from.user` of a
  bridge `request`; it is never read from the query string, a body or `meta`, and `nearby` does not disclose it. A resumed
  connection takes the `user` of the `authenticate` call that resumed it (the others get `peers` if it changed).
- The client chooses a `device` id (`[1, 128]` characters). It is scoped by the account: two accounts may use the same
  id without clashing. `authenticate` may return `device` to force it (the client's one is then ignored).
- The **peer id** is different: the relay draws an opaque random id at each new connection and tells it to the client in
  `hello.self`. A peer id cannot be guessed or claimed. A device connecting again (same account and device) while its
  previous stream is still attached replaces it: the old stream gets `event: closed` `{ reason: 'replaced' }` and ends, and
  the new connection has a new id. When the previous stream ended without a leave (see Resume below) the same device
  takes the screen back instead, with the same id; so does a device that presents the current peer id of that screen in
  `resume`, even when the relay still holds the old stream.
- Reachability: screens of one account reach each other (`kind: 'own'`); two screens of different accounts only
  through a bridge (`kind: 'bridge'`): opened by the two screens after an acceptance (see Bridges below) or by the server
  (`core.bridge`). It ends when either one leaves.

## `GET <base>/events?device=<id>&name=<name>[&meta=<json>][&resume=<peer id>]`
Answers `200 text/event-stream` with `Cache-Control: no-store` and `X-Accel-Buffering: no`. `name` is the screen's
name (default: `Who.name`, else `device`); `meta` is an optional URL-encoded JSON object (at most 2000 characters in
the URL; it is added over `Who.meta`). `resume` is the peer id the client was last given: at most 128
characters of `[A-Za-z0-9_-]`, anything else is ignored as if absent (see Resume). Any other query parameter is left to the app (a token, for example).
Events (`event: <name>` then `data: <json>`):
- `hello` `{ self: Peer, peers: Peer[], maxBytes, resumed: boolean, resume: number, nearby: boolean }`: always first. `self.id` is this
  connection's peer id. `maxBytes` is the relay's limit for one envelope (see `send`): the client adopts it when it is an integer
  above 0 (capped by its own `maxBytes` option) and, when it is absent or invalid, falls back to its option or 256 KiB. `nearby` is
  true only when the relay has a usable (normalised) address for this connection, so that "nearby" works for it; false when `address(req)`
  gave `undefined`, threw, or returned something that cannot be normalised. A client that finds the field absent (an older relay)
  treats it as true. `resumed` is true when this stream took over a screen that was waiting (same id, see Resume).
  `resume` is the relay's grace period in ms (`resumeMs`, 0: none): the client uses this value, not its own.
- `peers` `{ peers: Peer[] }`: the reachable peers changed (a screen came, left, was renamed, a bridge opened or
  closed). Never lists the receiver. The full list each time. When a bridge opens or ends, the `peers` event of a screen is sent **before**
  its `bridge` event; a client does not rely on it (see Client behaviour).
- `message` an `Envelope`, with `from` and `t` stamped by the relay.
- `bridge` a bridge event (see Bridges): `{ type: 'request', id, from: { name, meta?, user? } }`, `{ type: 'opened', peer }`,
  `{ type: 'closed', peer, reason: 'closed' | 'left' | 'idle' }`, `{ type: 'declined', id }`, `{ type: 'expired', id }`.
- `closed` `{ reason }`: the relay ends this stream (`replaced`, `resumed`, `shutdown`, `slow`, `overflow`, `left`). The stream ends right
  after. With any reason but `resumed` the screen is gone: there is nothing to resume. `resumed` is said to the *old* stream when
  a new one took the same screen over in place (see Resume); a client that already moved on to the new stream ignores it, and one
  that gets it on its current stream treats it as a lost id (state forgotten, no `resume` offered).
- Comment lines (`: hb`) every `heartbeatMs` (default 15 s) keep proxies and browsers from closing an idle stream.
The stream closing without a `closed` event or a `POST /leave` is a drop, not a leave: see Resume. Errors: 401, 405 (`Allow: GET`), 400 (bad device, name or meta),
429 (`limit`: the account already has `maxDevicesPerAccount` devices, 32 by default).

## `POST <base>/send`
`Content-Type: application/json`, body `{ device, channel, type, to?, body }`; `body` may be any JSON, absent is `null`.
`from` and `t` are never read from the client. With `to` (a peer id) the message goes to that peer if reachable; without,
to every reachable peer. `to` may also be an array of 1 to 64 peer ids (each a string of 1 to 200 characters; duplicates and the
sender's own id are ignored): the message goes to each listed peer that is reachable from the sender, exactly as a single `to`
is checked, silently skipping the others, and each receives it with `to` set to its own id (a detached screen's resume queue
keeps its own copy). It is one message for `maxBytes` (measured with the whole list) and for the rate: `delivered` counts the
recipients. An empty array, one with more than 64 entries or an entry that is not a valid id is `invalid`, an array of which no
id is reachable is `unreachable`; neither is ever a broadcast. The device must have an open stream for the authenticated account.
- `200 { ok: true, delivered }` (`delivered` may be 0).
- `{ ok: false, reason }`: `invalid` 400 (channel or type empty or over 100 characters, bad `to`, not JSON),
  `too-big` 413 (the envelope is over `maxBytes`, 256 KiB by default), `unreachable` 404 (`to` is unknown or not
  reachable), `rate` 429 (more than `rate.messages` in `rate.perMs` for this device, 120 per second by default),
  `closed` 409, `no-stream` 409 (no open stream for this device: the client reconnects).

## `POST <base>/leave`
Same rules as the other POSTs (JSON content type, 401, 405, 400 without a `device`). Body `{ device, id? }`: the deliberate
leave. The screen goes at once, whatever the grace period: the other screens are told, its bridges end with `left`. It works
on a screen that is waiting for its comeback too. Idempotent: `200 { ok: true }` also when there is nothing to leave. With
`id` (the peer id the client was given) a leave addressed to an earlier connection is ignored, so that the last words of
a page that reloads cannot end the page that replaced it. No `no-stream` answer. The client sends it from `close()` and on
`pagehide`, best effort (`keepalive`).

## Resume (a short drop is not a leave)
`resumeMs` (default 10 000, 0 turns it off). When a stream ends without `closed` from the relay and without a leave, the
screen is **detached** for `resumeMs`:
- It keeps its peer id, stays in the other screens' lists (no `peers` event), keeps its bridges, pending requests, live code,
  `nearby` flag, rate and attempt budgets, and keeps counting for `maxDevicesPerAccount`. It cannot send (`send` answers
  `no-stream`), and nothing is written to it.
- What would have gone to it is queued: messages (direct or broadcast) and `bridge` events, in order, at most 256 items and
  4 times `maxBytes` (`resumeQueue`). `peers` events are not queued: the next `hello` carries the current list. Past a limit
  the screen is dropped at once, for real (it missed something). Bridges still idle out and can be closed by the other side
  during the gap.
- The same account and device connecting within `resumeMs` **resumes**: same id, `hello.resumed: true`, `hello.peers` is the
  current list, then the queued items follow in order (`hello` is always first). `name`, `meta` and the address of the new
  request replace the old ones; the others are told only if the name or meta changed. Once resumed, items that arrive go
  behind the queue.
- After `resumeMs` without a resume it is dropped exactly as a leave: the others get `peers`, bridges end with `closed`
  `left`, requests `expired`. The deadline is applied by `sweep()`, when the core is used, and (HTTP adapter) by a timer set at
  the drop, so it does not wait for a heartbeat.
- **The screen noticed first.** A device that connects while its previous stream still looks attached (the relay has not
  noticed the loss: a dead TCP connection is only noticed at a failed write) and presents `resume=<peer id>` equal to that
  screen's current id (and `resumeMs > 0`) resumes it in place: same id, bridges, requests, code, flags and budgets;
  `hello.resumed: true`; the others notice nothing. The old stream gets `closed` `{ reason: 'resumed' }` and ends, and is not
  written to again. Nothing is queued in this case: what the relay wrote to the dead stream is lost (at-most-once), and what
  arrives after the new connection waits behind its `hello` as in any resume. Without `resume`, or with another value, the
  attached entry is replaced as above (a duplicated tab with a copied device id has no matching id to present). On a screen
  that is already detached `resume` is irrelevant: the device id identifies it, whatever the parameter says. With `resumeMs: 0`
  the parameter is ignored. The client sends it on every connection after its first `hello`, and stops once it forgot the
  state (end of the grace period, a `hello` that is not a resume, `closed`).
- **The peer id grants nothing.** It is known to the other screens of the account and to bridged screens of other accounts. It
  is read only for a connection that is already authenticated for the account and presents the device id of that very entry,
  and then only chooses between "same screen, keep the id" and "another screen, replace it". Another account, or another
  device id, presenting it changes nothing: it is a plain new connection or the usual replace of its own device.
- Limits: what the relay had already written to the dead stream is lost; nothing is kept beyond the queue; the state is in
  memory like the rest (a restart is a leave).

## `POST <base>/update`
`Content-Type: application/json`, body `{ device, name?, meta? }`. `name` is a string of at most 200 characters, `meta` a
JSON object of at most 4096 bytes. The peers are told. `nearby` (boolean) turns on or off "visible nearby" (below), it
is off at each new connection. `200 { ok: true }`, 400 `invalid`, 409 `no-stream`.

## Bridges: `POST <base>/bridge/<op>`
A bridge links two screens of different accounts for a while, after the asked side accepts. Same rules as the other
POSTs (JSON content type, `device`, an open stream, 401, 409 `no-stream`, 405). Answers are `{ ok: true, ... }` or
`{ ok: false, reason }`; the events arrive on the stream as `event: bridge`.
- `offer` `{}` -> 200 `{ ok: true, code, expires }`. A code is 6 characters of `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, one live
  per connection (a new one replaces it), 5 minutes, single use; `expires` is the relay's clock (ms).
- `join` `{ code }` -> 200 `{ ok: true, id }` and the connection that offered it gets `bridge` `request` `{ id, from }` (the
  asker's name and meta, and the `user` the relay vouches for when there is one; nothing else). The code is compared without case, spaces or dashes. 404 `unknown` for a code that is
  wrong, expired, used or whose owner left (nothing more is said); 409 `own` (same account), `already`, `busy` (that screen
  has too many requests waiting); 429 `rate` (5 `join` / `ask` a minute per device) or `limit` (too many requests or
  bridges). A refused request (`own`, `already`, `busy`, `limit`) does not use the code up.
- `nearby` `{}` -> 200 `{ ok: true, list: [{ handle, name }] }`: the connections of other accounts with `nearby` on and the
  same address (the app's `address(req)`, default the socket's; IPv4-mapped IPv6 is IPv4, IPv6 is cut to its /64).
  Nothing without an address. `handle` is opaque, belongs to the asker, lives 5 minutes, is single use, and is never the peer
  id. 429 `rate` (20 a minute).
- `ask` `{ handle }` -> as `join` (404 `unknown` for a handle that is unknown, spent, expired, someone else's, or whose
  screen turned `nearby` off).
- `accept` `{ id }`, `decline` `{ id }`: only the asked side. 200 `{ ok: true }`, 404 `unknown`. Accept opens the bridge: both
  get `peers` (each lists the other with `kind: 'bridge'`, and nobody else of the other account) and `bridge` `opened`
  `{ peer }`. Decline gives the asker `declined` `{ id }`, no reason.
- `close` `{ peer }` (a peer id): either side. 200, or 404 `unknown` when there is no such bridge. Both get `closed`
  reason `closed`.
- A request nobody answered in 60 s ends with `expired` `{ id }` on both sides (also when the asker leaves: the asked side
  gets `expired`; the asked side leaves: the asker does). A bridge with no envelope between its two screens for 10 minutes
  (either direction) ends with `closed` reason `idle` on both; a disconnect of either gives the other `closed` reason
  `left`. Expiries are applied when the core is used and on the relay's heartbeat. A bridge survives a drop that resumes in time
  (see Resume) and nothing else.

## Limits and errors common to the POSTs
- The body size limit (`maxBytes` plus 1 KiB) is enforced while reading: `413 { ok: false, reason: 'too-big' }`, and the
  connection is closed.
- Invalid JSON: 400. A content type other than `application/json`: 415 (it makes a browser on another origin ask
  permission first, so a foreign page cannot post with the user's cookies). Wrong method: 405 with `Allow`.
  Unauthenticated: 401 `{ ok: false, reason: 'unauthorized' }`. A URL under `<base>` that is no route: 404.
- Bodies are never logged. Delivery is best effort: a protocol that needs more acknowledges itself.

## Client behaviour (`relayTransport`)
`connecting` until `hello`. A stream error: `connecting`, a new stream, then `retryMs`, doubling up to 15 s (reset at
`hello`). Messages sent while connecting wait in a queue of 64 and are flushed in order at `hello`; POSTs are sent one after
the other. A `closed` event with `replaced`: a device id the app chose is not retaken and the transport closes; a generated
one is replaced by a new one. `close()` first posts `/leave` (`keepalive`), then ends the stream; `pagehide` posts it too
(option `leaveOnPageHide`, default on).

When the last `hello` announced `resume > 0` and the stream is lost without a `closed` event, the client **pauses** instead
of forgetting: status `connecting` with the peers, the bridges and the incoming requests as they were (so `connecting` can
come with peers listed), the first new stream at once, the next ones with the backoff, and a timer of `resume` ms.
- `hello` with `resumed: true` and the same `self.id`: status `open`, the list of `hello` replaces the peers (only real
  joins and leaves are reported), the queued messages are sent, nothing else is announced.
- `hello` that is not a resume (or has another id), or the timer ending first: what a lost stream does without a grace
  period happens then: peers emptied, bridges `closed` with `left`, incoming requests `expired`; the attempts go on. A `closed`
  event from the relay (other than a replace in the pause) does it at once.
- A 409 `no-stream` while `open` is treated as a pause too (the relay may still hold the screen).
Without `resume` the client behaves as before: peers emptied at the error, a new connection, a new id.

Limit and flag. At each `hello` the client sets its `maxBytes` (exposed as `Transport.maxBytes`; `send()` refuses an envelope whose
JSON text is longer than it, in `.length` units, before anything is posted) to the `hello`'s, capped by its option, and its nearby availability
(`bridge.canNearby()`, true when `hello.nearby` is not `false`); a change of the latter is the bridge event `{ type: 'nearby', available }`.

Bridge events and the peers list. A bridge event changes the client's peers list **before** it is announced: on `opened` the peer
(`kind: 'bridge'`) is put into the list, on `closed` it is taken out, so inside the listener `bridge.open()` and `peers()` agree with the
event, and `onPeers` is called once for that change (the relay's `peers` event, whichever side of the `bridge` event it arrives, then
changes nothing). The same holds when the state is forgotten (`closed` `left` after the peers are emptied) and for `bridge.close(peerId)`
once its POST answered `true`. `request` `from` and the peers keep a `user` only when it is a string of 1 to 80 characters.

# Direct path (gesture-os/transport, `directTransport`) — signalling

A wrapper over any `Transport` (normally the relay's) that opens one WebRTC data channel per peer. The wrapper adds no
route to the relay: the introduction is ordinary envelopes of the reserved channel `signal`, addressed with `to`, so
the relay sees only opaque bodies. `signal` is never delivered to `on()` (not even `'*'`) and `send` refuses it.

Every body carries `sid`, the id of one attempt (`<offerer id>.<n>`); a message of an unknown or abandoned `sid` is ignored.

- `offer` `{ sid, sdp: { type: 'offer', sdp } }`: from the peer with the **smaller id**, who creates the data channel
  (label `gos`, ordered, reliable).
- `answer` `{ sid, sdp: { type: 'answer', sdp } }`: the reply, same `sid`.
- `candidate` `{ sid, candidate: { candidate, sdpMid, sdpMLineIndex, usernameFragment } }`: one ICE candidate, either way.
  A sender holds its candidates until its offer or answer has gone out; a receiver holds them until it has set the remote
  description.

Rules. Signals are accepted only from a current peer of an allowed kind (`kinds`, default `own`). Glare: an `offer`
from a peer with a larger id is ignored while we have an attempt with it (we are the offerer); an `offer` from a smaller
id replaces any attempt of ours with it. An attempt not open after `connectTimeoutMs` is closed (the offerer tries
again after `retryMs`).

On the data channel each message is the JSON text of an `Envelope` (at most `maxDirectBytes` sent, the wrapped transport's `maxBytes` accepted and sent, 256 KiB when it has none).
The receiver rebuilds it: `from` is the peer the channel belongs to (the payload's is ignored), `t` the payload's when it
is a finite number else the local clock, `to` this screen when the payload was addressed and absent for a broadcast;
anything that is not a valid `Envelope`, or is on the `signal` channel, is dropped.

A message to several peers (`to` an array) is split like a broadcast: sent direct (with `to` set to that peer) to each listed
peer whose channel is open and allowed, and the rest in ONE message through the wrapped transport, addressed to the remaining ids
(a single id when only one is left). The size limit is the base's, measured on the envelope with the whole list; an unusable list
is refused here as the base would.