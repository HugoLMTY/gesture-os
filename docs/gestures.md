<div align="center">

<img src="media/brand/icons/gestures.svg" width="72" alt="" />

# Gestures

**One press, three actions: tap, long press and hold-and-drag from a single pointer, with one clear owner per gesture.**

<code>import { createGestures, attach } from 'gesture-os'</code>

[Quick start](#quick-start) · [How a press is read](#how-a-press-is-read) · [Events](#events) · [Taking a gesture](#taking-a-gesture-priorities-and-when) · [Long presses](#long-presses) · [DOM adapter](#the-dom-adapter-attach) · [API](#api-reference)

</div>

---

Every interactive canvas ends up re-implementing the same fragile code: a `pointerdown` listener, a long-press timer, a
"did it move too far?" check, a bigger tolerance for fingers, a right-click menu that must also work on a tablet, and
three features fighting over the same drag. The core of GestureOS turns raw pointer input into a small set of
well-defined gestures and lets your handlers decide, **in priority order, who takes each one**.

## Quick start

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures)

gestures.on('tap', (e) => {
  if (!pick(e.x, e.y)) return          // not ours: let lower priorities try
  select(e.x, e.y, e.mods.shift)
  return true                          // we take the gesture
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true = we own this drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undo() : commit()
}, { id: 'part.move', label: 'Long press and drag to move a part', priority: 10 })

gestures.on('multiTap', (e) => e.fingers === 2 && openMenu(e.x, e.y),
  { id: 'menu.touch', label: 'Two-finger tap: menu' })
```

## How a press is read

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/readme/press-dark.webp">
  <img src="media/readme/press-light.webp" alt="How a press is read: released quickly it is a tap, moved it is a drag, still pressed at holdMs it is held, then released it is a hold and moved it is a holdDrag; a second finger, Escape or a lost focus cancels" width="100%">
</picture></p>

The same thing as a state diagram:

```mermaid
stateDiagram-v2
  [*] --> wait: pointer down · emits press
  wait --> drag: moved past the tap tolerance<br/>before holdMs
  wait --> tap: released before clickMs,<br/>did not move
  wait --> held: holdMs reached · emits held
  held --> hold: released without moving
  held --> holdDrag: moved
  wait --> cancelled: 2nd finger · Escape · blur · pointercancel
  drag --> [*]: phase end
  holdDrag --> [*]: phase end
  tap --> [*]: or doubleTap
  hold --> [*]
  cancelled --> multiTap: brief, all fingers up
  cancelled --> multiDrag: the fingers travel together
  cancelled --> [*]
```

- **One active press at a time.** The first pointer down owns the press; other mouse or pen downs are ignored until it
  ends.
- **A second finger cancels** a pending touch press (`cancel`, reason `multitouch`) and starts multi-tap tracking.
  Once a drag is *owned*, extra fingers are ignored: the owner keeps it. A press can also keep itself before that
  (`keepOnMultitouch`, [per-press overrides](#per-press-overrides)).
- **Escape, window blur and `pointercancel`** cancel the press; a drag in progress gets an `end` with
  `cancelled: true` so you can undo.

## Events

| Type | When | Claimable |
| --- | --- | :---: |
| `press` | The pointer went down. Return [per-press overrides](#per-press-overrides) from it. | no |
| `held` | The hold deadline passed while still within tolerance (ring, vibration, cursor change). | no |
| `holdProgress` | Every frame while a press waits for its hold, phases `start` / `move` / `end`. | no |
| `tap` | Released within tolerance, before `clickMs`, no hold reached. | yes |
| `doubleTap` | A second tap close in time and space, emitted **instead of** the second `tap`. | yes |
| `hold` | The hold was reached, then released without moving. | yes |
| `drag` | Left the tolerance **before** the hold deadline. Phases `start` / `move` / `end`. | at `start` |
| `holdDrag` | Left the tolerance **after** the hold deadline. Phases `start` / `move` / `end`. | at `start` |
| `multiTap` | A brief tap with 2+ touch fingers. `e.fingers` is the count, `x` / `y` the centroid. | yes |
| `multiDrag` | 2+ touch fingers travelling together. Phases `start` / `move` / `end`; `e.fingers` is the count, `x` / `y` their middle. | at `start` |
| `cancel` | The press was cancelled: `reason` is `multitouch`, `pointercancel`, `escape`, `blur`, `api` or `leave`. | no |

> [!IMPORTANT]
> An unclaimed `holdDrag` **does not fall back to `drag`**. If nobody claims a long press + drag, the gesture is simply
> not dispatched. This keeps "move this object" and "orbit the camera" from ever stealing each other's input.

### The event object

Every handler receives a `GestureEvent`:

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | `GestureType` | The event type above. |
| `phase` | `'start' \| 'move' \| 'end'` | `drag`, `holdDrag` and `holdProgress` only. |
| `cancelled` | `boolean` | Phase `end` only: ended by a cancel, not by a release. |
| `reason` | string | Why it was cancelled (`cancel` events and cancelled ends). |
| `x`, `y` | `number` | Current position, client pixels. |
| `x0`, `y0` | `number` | Position at pointer down. |
| `dx`, `dy` | `number` | `x - x0`, `y - y0`. |
| `t`, `t0` | `number` | Timestamps in ms (now, and at pointer down). |
| `kind` | `'mouse' \| 'touch' \| 'pen'` | The pointer type. |
| `button` | `'left' \| 'middle' \| 'right'` | Ctrl + click is `right` on macOS (see `attach`). |
| `mods` | `{ shift, ctrl, alt, meta }` | **Live**: Shift pressed in the middle of a drag shows up. |
| `fingers` | `number` | Touch pointers down (1 for mouse and pen); the max count for `multiTap`; the fingers of a `multiDrag`. |
| `pointerId` | `number` | The pointer's id. |
| `target` | `unknown` | What the adapter passed at down (the DOM target with `attach`). |
| `native` | `unknown` | The original DOM event, when there is one. |
| `data` | `Record<string, unknown>` | A scratch object **shared by every event of one press**. |
| `progress`, `elapsed`, `endReason` | | `holdProgress` only, see [Hold progress](#hold-progress-rings). |

## Taking a gesture: priorities and `when`

Discrete events (`tap`, `doubleTap`, `hold`, `multiTap`) go to handlers **in priority order until one returns
`true`**. For `drag`, `holdDrag` and `multiDrag`, the handler that returns `true` on `phase: 'start'` **owns** the
gesture and alone receives every `move` and the `end`.

**Several fingers travelling together** (a two-finger swipe) are a `multiDrag`. It starts once the fingers' middle
has left `multiTapPx` from where it was when the last finger landed, and only when every finger went that way: a
pinch or a turn, where the fingers move apart or around, is not one. `x0` / `y0` is that starting middle, `dx` / `dy`
the travel since. It is offered **once a touch**: it ends when a finger leaves (`end`), or cancelled when one more
lands (`reason: 'multitouch'`), and nothing more starts until every finger is up. It never starts while a handler
owns the first finger's drag, or while that press keeps itself (`keepOnMultitouch`).

```ts
gestures.on('multiDrag', (e) => {
  if (e.fingers !== 2) return false
  if (e.phase === 'start') return true                    // take it; decide on the way
  if (e.phase === 'move' && e.dy < -120 && !e.data.done) { e.data.done = true; openSwitcher() }
}, { id: 'switcher.swipe', label: 'Two fingers up: the open applications' })
```

> [!NOTE]
> The page must let the fingers through: an element with `touch-action: pan-y` (or `auto`) hands a two-finger pan to
> the browser, which then sends `pointercancel`. Use `touch-action: none` where a `multiDrag` is to be read.

```ts
gestures.on('tap', handler, {
  priority: 10,                       // higher is asked first (default 0; ties: registration order)
  id: 'wire.pick',                    // for describe()
  label: 'Pick a wire',
  when: {                             // cheap pre-filter, checked before calling you
    button: 'left',                   // a value or a list
    kind: ['mouse', 'pen'],
    mods: { alt: false },             // every listed key must match
  },
})
```

```mermaid
sequenceDiagram
  participant P as Press
  participant A as priority 10<br/>wire.pick
  participant B as priority 0<br/>part.select
  P->>A: tap
  A-->>P: undefined (not on a wire)
  P->>B: tap
  B-->>P: true (taken)
  Note over P: stops here
```

- `on()` returns an **unsubscribe** function. Call it when the owning component goes away.
- A handler that throws is caught (`console.error`) and counts as "not taken"; the dispatcher stays consistent.
- `e.data` is one object per press: stash things at `start`, read them at `end`.

> [!TIP]
> Modifiers are **data, not events**: there is no "Shift + drag" event. Use `when.mods` as a pre-filter, and read
> `e.mods` inside a drag to switch behaviour live.

## Long presses

### Per-press overrides

A `press` handler may return an object to tune **this press only**. For each key, the first handler that returns it
wins.

| Return | Effect |
| --- | --- |
| `{ holdMs: number }` | Use this hold delay for this press. |
| `{ holdMs: null }` | Never hold: this press can only be a tap or a drag (sliders, scrollbars). |
| `{ clickMs: number }` | Replace `clickMs` (the longest a tap may last) for this press. |
| `{ inside: (x, y) => boolean }` | Cancel the press when the pointer leaves an area (see below). |
| `{ sticky: true }` | While the press waits, moving neither disarms the hold nor starts a drag (for a trembling cursor); with `holdMs: null` it never holds and never drags. See [Holding without a button](virtual-pointer.md#holding-without-a-button). |
| `{ keepOnMultitouch: () => boolean }` | Asked when a second finger arrives on a press nobody owns yet: `true` keeps the press (the extra finger is ignored), no `cancel`, no multi-tap. A lifted source of [drag and drop](drag.md#several-items) uses it. |

```ts
gestures.on('press', (e) => (isSlider(e.target) ? { holdMs: null } : undefined))
gestures.on('press', (e) => (isDangerButton(e.target) ? { holdMs: 1200 } : undefined))
```

### Hold progress rings

While a press waits for its hold, a `holdProgress` event is emitted **every frame**: `phase` (`start` at the first
frame, `move`, then `end` exactly once), `progress` (`0..1`, `elapsed / holdMs`) and `elapsed` (ms since the press).
Draw the ring on `start` / `move`, remove it on `end`. No local timer, no `requestAnimationFrame` loop of your own.

```ts
gestures.on('holdProgress', (e) => {
  if (e.phase === 'end') return hideRing()
  if (e.elapsed >= 150) showRing(e.x0, e.y0, e.progress)   // only for a press that lasts
})
gestures.on('held', () => navigator.vibrate?.(10))
```

The `end` event carries `endReason`:

| `endReason` | Meaning |
| --- | --- |
| `held` | The hold deadline passed. |
| `tap` | Released as a tap. |
| `release` | Released without a tap (too slow, no hold). |
| `drag` | Left the tolerance: a drag started. |
| `disarmed` | Left the hold tolerance (`holdPx`) but still waiting. |
| `cancel` | Cancelled; `e.reason` says why. |

A press released before the first frame emits nothing. The ticker only runs while a press waits for its hold **and** a
`holdProgress` handler exists, so it costs nothing otherwise. Pass your own with `createGestures({ ticker })`
(`(cb) => cancel`, one shot like `requestAnimationFrame`).

### Cancel when leaving the target

For a button on a wall screen or a bubble in a game, a press that wanders off should not fire. Return `inside` from
`press`; on a move (or the release) where it returns `false`, the press is cancelled with reason `'leave'`: a pending
tap or hold is dropped and a drag ends with `cancelled: true`.

```ts
import { insideOf } from 'gesture-os'

gestures.on('press', (e) => ({ inside: insideOf(e.target as Element, 4) }))   // 4 px of slack
```

`insideOf(el, pad)` reads `el.getBoundingClientRect()` at each call, so it follows layout changes.

### Separate tolerances for the long press

By default the long press uses the tap tolerance. Three optional config keys decouple them (see
[Configuration](configuration.md#press)):

| Key | Default | Effect |
| --- | --- | --- |
| `holdPx` | `null` | Mouse tolerance of the long press. Leaving it **disarms** the hold (a later drag is a plain `drag`). |
| `holdTouchPx` | `null` | Same for touch and pen; falls back to `holdPx × touchFactor` when `holdPx` is set. |
| `holdDragPx` | `null` | After `held`, a `holdDrag` starts once the pointer is farther than this from where `held` fired. `0` = the first moved pixel. |

## The DOM adapter: `attach`

```ts
const detach = attach(element, gestures, {
  preventContextMenu: true,   // preventDefault on 'contextmenu' (right click and long-press menus), see below
  shiftNativeMenu: true,      // Shift + right click keeps the native menu (false: no exception)
  ctrlClickIsRight: isMac,    // Ctrl + left click becomes button 'right' (mods.ctrl stays true)
  capture: true,              // setPointerCapture on down: the drag follows outside the element
  escapeCancels: true,        // Escape cancels the press (window keydown)
  blurCancels: true,          // window blur cancels the press (reason 'blur')
  filter: (ev) => !ev.altKey, // return false to ignore a pointerdown entirely
  listenCapture: false,       // register pointer listeners in the capture phase
  track: 'element',           // 'window': follow move / up on the window instead of the element
  canvas: view3d,             // a presence canvas (places.canvas('view3d')): shown while the element is on screen, my pointer over it is my cursor
})
```

`attach` never calls `preventDefault` on pointer events: scrolling, focus and text selection stay yours (use CSS
`touch-action: none` on a canvas you drive entirely).

<details>
<summary><b>Options for crowded pages</b></summary>

- `listenCapture: true` registers the pointer listeners in the capture phase, so a later capture listener that calls
  `stopImmediatePropagation()` cannot hide events from GestureOS.
- `track: 'window'` listens to `pointermove` / `pointerup` / `pointercancel` on the window (capture phase with
  `listenCapture`), only for pointers that went down on the element, so a drag is followed outside it **without**
  pointer capture. Use it with `capture: false`.
- `blurCancels: false` does not bind the window `blur`; Escape (`escapeCancels`) is unchanged.
- `canvas` (a canvas of [`createPlaces`](presence.md#places), or anything with `show(on)` and `cursor(c)`) shows it while the element is rendered
  and in the window (an `IntersectionObserver` when there is one), publishes the pointer over the element as 0..1 of its box
  (`canvasPoint(ev, box)` replaces that, `null` publishes nothing) and clears the cursor on `pointerleave`; the listeners are passive,
  and the detach function hides the canvas. The same wiring without gestures is `attachCanvas` of `gesture-os/presence`.

</details>

### Without the DOM

`attach` is a thin adapter. Anything can feed a `Gestures` instance directly, which is how the
[virtual pointer](virtual-pointer.md) and the tests work:

```

The native menu is left alone (never prevented) with Shift held (`shiftNativeMenu`), on editable fields (text-like `input`, `textarea`, `select`, `contenteditable`) and inside an element marked `data-gos-native-menu`. `nativeMenuAllowed(ev)` in `src/menu-guard.ts` is the shared rule; `createViewNav` and `createPlaneNav` use it too.ts
gestures.pointerDown({ x: 10, y: 20 })
gestures.pointerMove({ x: 60, y: 20 })
gestures.pointerUp({ x: 60, y: 20 })
```

## Help tables

`gestures.describe()` lists every handler that has an `id`: `{ type, id, label, priority }[]`, sorted by type then
priority. Build your shortcut help from it so it never drifts from the real handlers:

```ts
const rows = gestures.describe().map((h) => `${h.type.padEnd(10)} ${h.label ?? h.id}`)
```

For bindings-level help (mouse, keys and hands together), use [`os.describe()`](commands.md#help-tables-and-introspection).

---

## API reference

### `createGestures(options?)`

```ts
function createGestures(options?: GesturesOptions): Gestures

interface GesturesOptions {
  config?: PressConfig | (() => PressConfig)      // a function is read at each use (live settings). Default DEFAULT_PRESS
  now?: () => number                              // clock in ms. Default performance.now
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void          // default setTimeout / clearTimeout
  ticker?: (cb: (t: number) => void) => () => void   // next-frame scheduler for holdProgress. Default requestAnimationFrame
}
```

### `Gestures`

| Member | Description |
| --- | --- |
| `on(type, handler, opts?)` | Register a handler. Returns the unsubscribe function. |
| `describe()` | Handlers with an `id`: `{ type, id, label, priority }[]`. |
| `pointerDown(input)` | Feed a pointer down: `{ x, y, pointerId?, kind?, button?, mods?, target?, native?, t? }`. Defaults: `pointerId` 1, `kind` `'mouse'`, `button` `'left'`, `mods` all false (it may be partial). |
| `pointerMove(input)` | Feed a move (same input; `button` and `kind` are not read). |
| `pointerUp(input)` | Feed a release (same input as a move). |
| `pointerCancel(pointerId, reason?)` | Feed a lost pointer. |
| `setMods(mods)` | The keyboard changed without a pointer event (keeps `e.mods` live). |
| `cancel(reason?)` | Cancel the active press, if any (default reason `'api'`). |
| `active` | `{ type: 'drag' \| 'holdDrag' \| null, owner?: string }`: the gesture owned now and its handler id. |
| `busy` | `true` while a drag or holdDrag is owned by a handler. |
| `pressed(pointerId?)` | `true` while a press is active; with a `pointerId`, only when that pointer owns it. |
| `destroy()` | Clear timers and handlers. |

### Handler types

```ts
type Handler = (e: GestureEvent) => boolean | void | PressOverrides

interface HandlerOptions {
  priority?: number
  id?: string
  label?: string
  when?: { button?: Button | Button[]; kind?: PointerKind | PointerKind[]; mods?: Partial<Mods> }
}

interface PressOverrides {
  holdMs?: number | null
  clickMs?: number
  inside?: (x: number, y: number) => boolean
  sticky?: boolean
  keepOnMultitouch?: () => boolean
}
```

### `attach(el, gestures, options?)` · `insideOf(el, pad?)`

```ts
function attach(el: HTMLElement, g: Gestures, opts?: AttachOptions): () => void
function insideOf(el: Element, pad?: number): (x: number, y: number) => boolean

interface AttachOptions {
  preventContextMenu?: boolean   // default true
  shiftNativeMenu?: boolean      // default true
  ctrlClickIsRight?: boolean     // default: true on macOS
  capture?: boolean              // default true
  escapeCancels?: boolean        // default true
  blurCancels?: boolean          // default true
  window?: Window                // default globalThis.window
  filter?: (ev: PointerEvent) => boolean
  listenCapture?: boolean        // default false
  track?: 'element' | 'window'   // default 'element'
  canvas?: CanvasLike            // see above
  canvasPoint?: (ev: PointerEvent, box: DOMRect) => { x: number; y: number; z?: number } | null
}
```

### The pure press machine

`press.ts` is a pure state machine with no DOM and no timers. You rarely need it, but it is exported for tests and for
porting the rules elsewhere: `pressDown`, `pressMove`, `pressUp`, `pressTick`, `pressCancel`, `isDouble`,
`nextDeadline`, `tolerance(kind, cfg)` and `holdTolerance(kind, cfg)`.

---

<div align="center">

[← Getting started](getting-started.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Virtual pointer →](virtual-pointer.md)

</div>
