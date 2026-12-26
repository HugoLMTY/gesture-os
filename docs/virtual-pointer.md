<div align="center">

<img src="media/brand/icons/virtual-pointer.svg" width="72" alt="" />

# Virtual pointer

**Anything with a position and a "press" can drive GestureOS: a game character, a gamepad, a hand, the eyes.**

<code>import { createVirtualPointer } from 'gesture-os'</code>

[Quick start](#quick-start) · [Game character](#a-game-character-as-the-cursor) · [Gamepad](#a-gamepad-cursor) · [Hands](#a-hand-as-the-cursor) · [On the page](#on-the-page-the-air-pointer) · [Gaze](#gaze-experimental) · [Holding without a button](#holding-without-a-button) · [Several pointers](#several-pointers-at-once) · [API](#api-reference)

</div>

---

A virtual pointer feeds a `Gestures` instance **through the same entry points as a mouse**. Your handlers do not know
the difference: they get the same `tap`, `hold`, `holdProgress` (the ring) and `holdDrag`, with the same timings and
tolerances, and nothing in your app needs a special case. It has no DOM and no timers of its own.

<table>
<tr>
<td width="50%"><img src="media/character.png" alt="A game character used as the cursor" /></td>
<td width="50%"><img src="media/gaze.png" alt="Gaze concept: eye tracking feeds a smoothed virtual pointer" /></td>
</tr>
<tr>
<td align="center"><sub>A flying character is the cursor: its action key presses, holding it opens the ring.</sub></td>
<td align="center"><sub>Gaze (<a href="gaze.md">experimental</a>): a look that stays presses, the hold delay and its ring do the rest.</sub></td>
</tr>
</table>

## Quick start

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })

gestures.on('tap', (e) => (e.target ? use(e.target) : false), { id: 'world.use', label: 'Use' })

pointer.move(x, y)   // every frame: where the cursor is
pointer.down()       // the "button" goes down
pointer.up()         // released: a tap, or a hold if it lasted holdMs
```

Three things to know:

- **`move` while up only stores the position.** Nothing is emitted until `down()`; the press starts where the pointer
  is at that moment.
- **`targetAt(x, y)` becomes `e.target`** at `down`. Use it to hit-test your scene (a mesh, a tile, an entity id): the
  handlers then read `e.target` exactly as they would read a DOM element.
- **One press per `Gestures` instance.** Two cursors (two hands, two players) are two instances, each with its own
  virtual pointer. GestureOS has no two-pointer gestures yet. A [pointer field](#several-pointers-at-once) makes and
  keeps those instances for you, one per actor.
- **`isDown` follows the real press.** GestureOS can end a press on its own (the pointer left `inside`, `gestures.cancel('escape')`);
  `isDown` is then false, `down()` opens a new press without an `up()` first, and a late `up()` or `cancel()` sends nothing.

## A game character as the cursor

The character's screen position is the pointer; its action key is the button. A short press uses what the character
stands on, a long one opens a menu, and the hold ring shows above the character's head.

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })

gestures.on('tap', (e) => (e.target ? interact(e.target) : false), { id: 'world.use', label: 'Use' })
gestures.on('holdProgress', (e) => (e.phase === 'end' ? hideBar() : showBar(player.x, player.y, e.progress)))
gestures.on('held', (e) => { if (e.target) openMenu(e.target) })

function frame(player: Player, keys: Keys) {
  pointer.move(player.screenX, player.screenY)        // the character is the cursor
  if (keys.action && !pointer.isDown) pointer.down()   // action key pressed
  if (!keys.action && pointer.isDown) pointer.up()     // released: tap, or hold if it lasted
  if (keys.escape) pointer.cancel()                    // reason 'api'
}
```

> [!TIP]
> Moving the character while the key is held turns the press into a `holdDrag` once the hold is reached (or a `drag`
> before it), so "hold to grab, walk to carry" comes for free.

## A gamepad cursor

A stick moves a cursor, a face button presses it. `mods` lets a shoulder button act as Shift, so the same handlers that
add to a selection with Shift + click work on the pad.

```ts
const pointer = createVirtualPointer(gestures, { targetAt: pick })
let cx = innerWidth / 2, cy = innerHeight / 2

function poll() {
  const pad = navigator.getGamepads()[0]
  if (pad) {
    const [sx, sy] = pad.axes
    const dead = (v: number) => (Math.abs(v) < 0.15 ? 0 : v)
    cx = Math.min(innerWidth, Math.max(0, cx + dead(sx) * 14))
    cy = Math.min(innerHeight, Math.max(0, cy + dead(sy) * 14))
    pointer.move(cx, cy)

    const a = pad.buttons[0].pressed                    // A / Cross
    const shift = pad.buttons[4].pressed                // LB / L1
    if (a && !pointer.isDown) pointer.down({ mods: { shift } })
    if (!a && pointer.isDown) pointer.up()
    if (pad.buttons[1].pressed) pointer.cancel()        // B / Circle
  }
  requestAnimationFrame(poll)
}
poll()
```

## A hand as the cursor

You rarely drive the pointer by hand for hands: the [hands module](hands.md#the-viewfinder-a-virtual-pointer) does it.
`hands.use('finder')` aims the L-shaped hand at the screen to move a virtual pointer, and lowering the index is a real
`tap` (two fingers out hold Shift).

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: pick })
const hands = createHands({ pointer })
hands.use('finder')      // then feed it frames from a camera: see the hands guide
```

## On the page: the air pointer

A virtual pointer feeds **one `Gestures` instance of yours**. What is already drawn in the page (the items of a
[layout](layout.md), [panels](panels.md), a [grid](grid.md), [drag and drop](drag.md), a plain button) reads the DOM's
`PointerEvent`s, so it never hears it. `createAirPointer` is a cursor that acts on the page the way a mouse does: it
hit tests with `elementFromPoint`, sends real (synthetic) `PointerEvent`s with a `pointerId` of its own, keeps the
pressed element for the whole press, and sends the `click`. Nothing else needs a second input path. It has the shape of
a `VirtualPointer`, so what takes one takes it.

```ts
import { airLabel, createAirPointer } from 'gesture-os'

const air = createAirPointer({ slop: 8 })            // a hand trembles: a still press stays a tap

air.on('over', ({ control }) => {                    // what can be pressed under the cursor
  ring.classList.toggle('ready', control !== null)
  ring.textContent = airLabel(control)
})

air.move(x, y)    // every frame, client px
air.down()        // pinch
air.up()          // release: pointerup, then click
air.leave()       // the hand is gone: the press is cancelled, nothing stays hovered
```

The page draws the cursor: the air pointer draws nothing. A runnable page is in `examples/air/` (build first: it
imports `dist/`).

A gesture of your own may go on after the pressed element left the page (a handle that takes its block away). Take the
press with `capturePointer(el, e.pointerId)` on an element that stays, not with `el.setPointerCapture`, which refuses
the air pointer's ids.

### The viewfinder of the hands

Give it to `createHands` as the pointer. A surface of your own (a 3D canvas) is often driven by a `Gestures` instance
and a plain virtual pointer already: `through` says which elements are that surface, `fallback` is who takes the press
there.

```ts
import { createAirPointer, createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const gestures = createGestures()                    // the 3D scene's
const air = createAirPointer({
  through: (el) => el === canvas,
  fallback: createVirtualPointer(gestures, { targetAt: pick }),
  slop: 8,
})
const hands = createHands({ pointer: air })
hands.use('finder')
```

The fallback gets every `move`, and the `down`, `up` and `cancel` of a press that began over a `through` element. When
the viewfinder stops (the hand leaves, the source is lost, `hands.cancel()`), `leave()` is called.

### Hover and pressed styles

`:hover` and `:active` do not follow synthetic events. The pointer writes `data-gos-air` on the hovered element and its
ancestors (not `body` nor `html`): `over`, or `down` on the pressed element and its ancestors while it is pressed. Add
it next to your pseudo-classes:

```css
.button:hover, .button[data-gos-air] { background: var(--hover) }
.button:active, .button[data-gos-air="down"] { background: var(--pressed) }
```

`marks: false` turns it off.

### Trembling, and what to leave alone

- **`slop`** (px): while pressed, moves this close to where the press began are not sent. The press then ends where it
  began, so it stays a tap and a click. Past it, every move is sent.
- **`data-gos-no-air`** (or your own `skip` selector): under such an element there is nothing. Put it on the cursor you
  draw if it does not have `pointer-events: none`, and on what a hand must never touch.

### What it cannot do

The events are synthetic (`isTrusted` is false), so the browser gives them less than a real mouse:

- no scrolling (no wheel, no scroll by dragging the page), no native `select` opened, nothing inside an `iframe`;
- no real `:hover` or `:active` (see above), no text selection, no HTML drag and drop (`draggable`);
- nothing that asks for a user's gesture: fullscreen, the clipboard, `window.open`, sound that must start from a click;
- of the native controls, only `input type="range"` is set by hand (`native: false` to leave it). A text field takes the
  focus, but no key is typed.

## Gaze (experimental)

Replace the character by where the eye looks. A look that stays on a target presses the virtual pointer, the hold delay
becomes the dwell time, and `holdProgress` draws the ring. Looking away before the ring is full cancels the press, so a
glance does nothing.

```ts
const eye = createVirtualPointer(gestures, { targetAt: pick })

gestures.on('press', (e) => ({ sticky: true, holdMs: 800, inside: insideOf(e.target as Element, 24) }))
gestures.on('held', (e) => { activate(e.target); eye.up() })

// Every sample of your tracker, once filtered: raw gaze trembles too much to be a cursor.
function onGaze(x: number, y: number) {
  eye.move(x, y)
  if (pick(x, y) && !eye.isDown) eye.down()
}
```

> [!NOTE]
> No eye tracker ships with GestureOS: the gaze is yours to track. As written above, a look that stays on a target
> activates it again every 800 ms. The [gaze guide](gaze.md) has the full recipes (a filter, one activation per look,
> dwell then look up or down, an eye and two hands on one map), the sizes that suit an eye, and what is not built yet.

## Holding without a button

A hand or gaze cursor has no button, and it never stands still: it trembles. Three pieces make "stay on a target to
activate it" work with the usual events, no extra event type:

- **`sticky`**, returned from a `press` handler: while the press waits, moving neither disarms the hold nor starts a
  drag. The hold fires at `holdMs` wherever the cursor is; with `holdMs: null` the press never holds and never drags, it
  lasts until its release or a cancel. A move past the tap tolerance still forbids the tap. After the hold, the
  tolerance before a `holdDrag` counts from where `held` fired, not from where the press began.
- **`inside`**, as always: a move out of the target cancels the press with the reason `leave`. `sticky` + `inside`
  replaces a huge `holdPx`.
- **`createGauge({ fillMs, drainMs })`**: a pure 0..1 gauge. It fills while at least one id holds it, drains when nobody
  does, never faster with more holders, and has no timer: it advances when read.

One cursor, one hold: `held` is the activation and `holdProgress` draws the ring.

```ts
import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'

const gestures = createGestures()
const cursor = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })

gestures.on('press', (e) => ({ sticky: true, holdMs: 800, inside: insideOf(e.target as Element, 6) }))
gestures.on('held', (e) => { activate(e.target); cursor.up() })   // releasing at once keeps the tremble from becoming a holdDrag
gestures.on('holdProgress', (e) => ring.style.setProperty('--p', String(e.phase === 'end' ? 0 : e.progress)))
```

Several cursors on one target, and a ring that fades instead of snapping back: one gauge per target, held by every
cursor that presses it. The press only keeps the cursor on the target (`holdMs: null`: no hold of its own); the gauge
decides.

```ts
import { createGestures, createVirtualPointer, createGauge, insideOf } from 'gesture-os'

const gauge = createGauge({ fillMs: 800, drainMs: 400 })   // one per target
gauge.on('full', () => activate(button))

function addCursor(id: string) {
  const gestures = createGestures()                        // one instance per cursor: each has its own press
  const cursor = createVirtualPointer(gestures)
  gestures.on('press', () => ({ sticky: true, holdMs: null, inside: insideOf(button, 6) }))
  // What the tracker calls every frame with this cursor's position.
  return (x: number, y: number, over: boolean) => {
    cursor.move(x, y)
    if (over && !cursor.isDown) cursor.down()
    if (cursor.isDown) gauge.hold(id); else gauge.release(id)   // isDown is false as soon as `inside` cancelled the press
  }
}

const frame = () => { ring.style.setProperty('--p', String(gauge.read())); requestAnimationFrame(frame) }
```

The gauge does not know `Gestures`: your code connects them. `hold` and `release` do nothing when repeated, so calling
one of them every frame is fine. Read the gauge with one clock (pass `now` to `createGauge` when your inputs carry their
own times).

## Several pointers at once

Two hands, four players, a room full of people: each cursor is an **actor** (a name you choose) with its own press.
`createPointerField` keeps one `Gestures` instance and one virtual pointer per actor, creates them at the actor's first
contact and destroys them when the actor goes. Handlers are registered once, on the field, and reach every actor, those
already there and those who come later. Every event carries `e.actor`, and `e.target` is what `targetAt` gave at the
press: a handler given to `field.on` gets a `FieldEvent<T>`, with `actor: string` and `target: T | null`.

```ts
import { createPointerField } from 'gesture-os'

const field = createPointerField<Tile>({
  targetAt: (x, y, actor) => tileAt(x, y),     // becomes e.target at that actor's down; null: nothing there
})

const off = field.on('tap', (e) => (e.target ? choose(e.target, e.actor) : false), { id: 'tile.choose' })

// What your trackers, sockets or gamepads say, every frame: the whole list of cursors.
field.sync([
  { actor: 'ann', x: 120, y: 80, down: true },
  { actor: 'bob', x: 340, y: 200 },            // `down` omitted: the button is up
])

field.pressed()      // Set of the targets held now, all actors together (a target held by two actors is in it once)
field.pointers()     // [{ actor, x, y, isDown, inside }]
field.remove('bob')  // his press, if any, ends with a `cancel` (reason 'api')
field.destroy()      // every instance, press and timer
```

`sync` creates and moves the listed cursors and removes the absent ones. `down` is the **state of the actor's
button**, safe to repeat at every frame: a press opens when it goes from false to true (and the cursor is on the
surface), `false` or omitted releases: keep sending `down: true` to stay pressed. A press that ended on its own
(`field.cancel()`, an escape, the cursor leaving the surface) is not opened again while the button stays down: the actor releases first, as with a mouse. For one actor at a time
there are `move`, `down`, `up`, `cancel` and `remove`, with the same meaning as on a virtual pointer (`down()` is the
button going down: it always opens a press when none is active). The pointer ids are distinct, so a handler that keeps a stream per `e.pointerId` (the command layer
does) keeps one per actor.

**`actor` on gestures.** `createGestures({ actor })` stamps `e.actor` on every event of that instance. It is passed,
never interpreted. `createCommands({ gestures })` copies it into `CommandEvent.actor` (and the `ValueEvent` of the values
it writes), so a command knows who triggered it. Without the option nothing changes: the events have no `actor` field.

**A calibrated surface.** `map(x, y)` turns what the input says into the coordinates your handlers see, or returns
`null` when the point is not on the surface (a camera looking at a wall, a projected plane, a homography: the maths stay
yours). It is called at each `move`, `down` and `sync` entry. A cursor that goes off the surface cancels its press with
the reason `leave`, `inside` becomes false, `isDown` becomes false, and a `down` outside is ignored; coming back in
allows a new press (with `sync`, once the button has been released). `x` and `y` of `pointers()` are the mapped ones, the last inside while the cursor is outside.

**Time.** The field has no clock of its own: `now`, `setTimer`, `clearTimer` (and `ticker`) go to every instance, so a
game can give its own, and a test can drive all the actors with one.

```ts
// A target that fills while anyone holds it (see Holding without a button): a gauge fed from the field.
const gauge = createGauge({ fillMs: 800, drainMs: 400 })
const heldBy = new Map<string, unknown>()
field.on('press', (e) => { heldBy.set(e.actor, e.target); return { sticky: true, holdMs: null } })
function frame() {
  for (const p of field.pointers()) (p.isDown && heldBy.get(p.actor) === button ? gauge.hold(p.actor) : gauge.release(p.actor))
  ring.style.setProperty('--p', String(gauge.read()))
}
```

> [!NOTE]
> Still one press per instance: an actor has one button. Two-pointer gestures (pinch with two actors) are yours to build
> from `pointers()`. A runnable page is in `examples/field/` (build first: it imports `dist/`).

## Testing with a virtual pointer

A virtual pointer is also the easiest way to script a gesture in a test: inject a clock in both the `Gestures` instance
and the pointer, and advance it yourself.

```ts
let now = 0
const timers: Array<{ at: number; fn: () => void }> = []
const gestures = createGestures({
  now: () => now,
  setTimer: (fn, ms) => timers.push({ at: now + ms, fn }),
  clearTimer: () => {},
})
const pointer = createVirtualPointer(gestures, { now: () => now })

pointer.move(10, 10)
pointer.down()
now = 400; timers.filter((t) => t.at <= now).forEach((t) => t.fn())   // past holdMs (300)
pointer.up()                                                           // → hold
```

More in [Testing](testing.md).

## API reference

### `createVirtualPointer(gestures, options?)`

```ts
function createVirtualPointer(g: Gestures, opts?: VirtualPointerOptions): VirtualPointer

interface VirtualPointerOptions {
  kind?: PointerKind                            // 'mouse' | 'touch' | 'pen'. Default 'mouse'
  pointerId?: number                            // default 9001 (unlikely to clash with real pointers)
  targetAt?: (x: number, y: number) => unknown  // becomes e.target at down
  now?: () => number                            // timestamps of the inputs. Default: the Gestures clock
}
```

`kind` picks the tolerances: `touch` and `pen` multiply the tap tolerance by `touchFactor` (a shaky hand or gaze cursor
may want `'touch'`).

### `VirtualPointer`

| Member | Description |
| --- | --- |
| `move(x, y)` | Move the cursor. While up it only updates the position. |
| `down({ button?, mods? })` | Press at the current position (`button` default `'left'`). Ignored while already down; opens a new press if GestureOS ended the last one. |
| `up()` | Release at the current position. Ignored while up. |
| `cancel()` | Cancel the press (reason `'api'`). Ignored while up. |
| `x`, `y` | Current position (read-only). |
| `isDown` | Whether the button is down **and** its press is still the active one (read-only): false after GestureOS ended the press itself (`leave`, `escape`, `cancel()` on the instance…). |

### `createAirPointer(options?)`

```ts
function createAirPointer(o?: AirPointerOptions): AirPointer

interface AirPointerOptions {
  document?: { elementFromPoint(x: number, y: number): Element | null }   // default: the global document
  window?: Window                     // the `view` of the events and their constructors. Default: the global window
  pointerId?: number                  // default 9500, then 9501… (of two with one id, the last created is captured)
  kind?: PointerKind                  // pointerType of the events. Default 'mouse'
  skip?: string                       // under these, nothing. Default '[data-gos-no-air]'
  controls?: string                   // what counts as something to press. Default AIR_CONTROLS
  through?: (el: Element) => boolean  // the app's own surface
  fallback?: VirtualPointer           // takes the presses over `through`, and every position
  slop?: number                       // px a press may move before moves are sent. Default 0
  marks?: boolean                     // data-gos-air. Default true
  focus?: boolean                     // focus at the press. Default true
  mouse?: boolean                     // the compatibility mouse events. Default: kind === 'mouse'
  native?: boolean                    // set `input type="range"`. Default true
  now?: () => number                  // clock of the double click
  event?: (type: string, init: AirEventInit, kind: 'pointer' | 'mouse' | 'plain') => Event
}
```

`AirPointer` is a `VirtualPointer` (`move`, `down`, `up`, `cancel`, `x`, `y`, `isDown`) with:

| Member | Description |
| --- | --- |
| `leave()` | The cursor is gone: a press is cancelled, nothing is hovered, the marks go. `fallback.leave?.()` too. |
| `over` | The element under the cursor. `null`: nothing, a skipped or `through` element, or gone. |
| `control` | The nearest thing to press at or above `over` (`controls`). `null`: none, or disabled. |
| `target` | The element that holds the press. `null` while up, and while the press is the fallback's. |
| `capture` | The element that took the capture with `capturePointer`. `null`: none, or it left the page. |
| `isDown` | The button is down **and** a press exists: false after a press over nothing. |
| `pointerId` | The id of its events. |
| `on('over', (now, was) => …)` | `{ el, control }` when either changed. Returns the unsubscribe. |
| `on('down' \| 'up' \| 'click' \| 'cancel', (e) => …)` | `{ x, y, target, button, mods, fallback }`. |
| `destroy()` | `leave()`, then nothing answers. |

`airLabel(el)` is a short name for what is under the cursor: the nearest `aria-label`, else `title`, else the control's
own text (one line, 40 characters), else `''`. It does not look above the control.

Three functions stand for the DOM's capture methods, and work with the real pointers too. None of them throws.

| Function | Description |
| --- | --- |
| `capturePointer(el, pointerId)` | `el.setPointerCapture`. `true` when `el` holds the pointer. |
| `releasePointer(el, pointerId)` | `el.releasePointerCapture`. |
| `holdsPointer(el, pointerId)` | `el.hasPointerCapture`. |

The events, in order. All are `bubbles`, `cancelable` and `composed` (the `enter` and `leave` ones neither bubble nor
cancel). Each mouse event (with `mouse`) comes right after its pointer twin. Open shadow roots are looked into.

| When | Events |
| --- | --- |
| `move`, up | If the element changed: `pointerout`, `pointerleave` on each element left, `pointerover`, `pointerenter` on each gained. Then `pointermove`. |
| `down` | The boundary events if the page changed, `pointerdown`, `mousedown`, focus, `input` on a range. |
| `move`, pressed | `pointermove` on the captor or the pressed element (past `slop`), `input` on a range whose value changed. No boundary events. |
| `up` | `pointerup`, `mouseup`, `lostpointercapture` (with a capture), `click` (and `dblclick`), `change` on a range, then the boundary events. |
| `cancel` | `pointercancel`, `lostpointercapture` (with a capture), then the boundary events. No `mouseup`, no click. |

- **The capture.** Moves, up and cancel go to the element that took the capture, else to the pressed element, else
  (once it left the page) to its document. `setPointerCapture` refuses synthetic ids, so take it with
  `capturePointer`. It works for an air pointer only during a press of the page (not the `fallback`'s). As in a browser,
  `gotpointercapture` and `lostpointercapture` are sent before the next event of the pointer, and
  `lostpointercapture` after `pointerup` or `pointercancel`. A captor that left the page loses the capture and is told
  nothing. The DOM modules of GestureOS all capture this way.
- **The click** goes to the common ancestor of the pressed element and the one under the release; none over nothing, a
  skipped or `through` element, or a disabled native control. With a capture, the captor stands for the element under
  the release, as in Chrome: a captor around the pressed element gets the click, and there is none once the pressed
  element left the page. A `touch` or `pen` pointer only clicks if it travelled 15 px (`AIR_TAP_PX`) at most.
- **Double click**: less than 500 ms and 6 px after the previous one, on the same element: `detail` 2, then `dblclick`.
  Then back to 1.
- **Other buttons**: right sends `contextmenu` then `auxclick`, middle `auxclick`. No `click`.
- **A prevented `pointerdown`** sends no mouse events, gives no focus and leaves a range alone, as with a mouse.

### `createPointerField(options?)`

```ts
function createPointerField<T = unknown>(o?: PointerFieldOptions<T>): PointerField<T>

interface PointerFieldOptions<T> {
  config?: PressConfig | (() => PressConfig)
  targetAt?: (x: number, y: number, actor: string) => T | null
  map?: (x: number, y: number) => { x: number; y: number } | null   // null: off the surface
  kind?: PointerKind                                                 // default 'mouse'
  now?: () => number
  setTimer?: GesturesOptions['setTimer']
  clearTimer?: GesturesOptions['clearTimer']
  ticker?: GesturesOptions['ticker']
}
```

| Member | Description |
| --- | --- |
| `on(type, handler, opts?)` | Registers on every instance, present and future. The handler gets a `FieldEvent<T>` (`actor: string`, `target: T \| null`). The returned function unregisters everywhere. |
| `move(actor, x, y)` | Moves the cursor (created at first contact). While up it only updates the position. |
| `down(actor, { button?, mods? })` | Presses at the current position (0, 0 for an actor that never moved). Ignored while down or off the surface. |
| `up(actor)` · `cancel(actor?)` | Releases; cancels one press, or all of them when no actor is given (reason `'api'`). |
| `sync(cursors)` | The whole list at once: `{ actor, x, y, down? }`. `down` is the button's state (a press opens when it goes from false to true, `false` or omitted releases); absent actors are removed. |
| `remove(actor)` | Cancels its press (reason `'api'`) and destroys its instance. |
| `pointers()` | `{ actor, x, y, isDown, inside }` of every cursor. |
| `pressed()` | The set of targets held now, every actor together. |
| `gesturesOf(actor)` | The actor's `Gestures` (for `createCommands`, `describe()`…), or `undefined`. |
| `destroy()` | Removes every actor; later calls do nothing. |

---

<div align="center">

[← Gestures](gestures.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Configuration →](configuration.md)

</div>
