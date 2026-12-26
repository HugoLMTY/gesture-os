<div align="center">

<img src="media/brand/icons/virtual-pointer.svg" width="72" alt="" />

# Virtual pointer

**Anything with a position and a "press" can drive GestureOS: a game character, a gamepad, a hand, the eyes.**

<code>import { createVirtualPointer } from 'gesture-os'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

A virtual pointer feeds a [`Gestures`](gestures.md) instance through the same entry points as a mouse, so your handlers
get the same `tap`, `hold`, `holdProgress` and `holdDrag`, with the same timings. It has no DOM and no timers, and draws
nothing: you draw the cursor. To press what is already in the page, use the
[air pointer](#on-the-page-the-air-pointer); for several cursors at once, the
[pointer field](#several-pointers-at-once).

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

<a id="quick-start"></a>

## Minimal

<!-- example: virtual-pointer/minimal -->
```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })

gestures.on('tap', (e) => {
  if (!e.target) return false             // what `targetAt` returned at the press
  use(e.target)
  return true
})

pointer.move(120, 80)                     // where the cursor is
pointer.down()                            // the "button" goes down
pointer.up()                              // released: a tap, or a hold if it lasted holdMs
```
<!-- /example -->

`move` while the button is up only stores the position: the press starts where the pointer is at `down()`. `targetAt`
is asked then, and its answer is `e.target`, so it can be a mesh, a tile or an id.

## Step by step

### A game character as the cursor

The character's screen position is the pointer and its action key is the button: a short press uses what it stands on, a
long one opens a menu, and the ring shows above its head.

<!-- example: virtual-pointer/character -->
```ts
gestures.on('tap', (e) => (e.target ? (interact(e.target), true) : false))
gestures.on('held', (e) => { if (e.target) openWheel(e.target) })
gestures.on('holdProgress', (e) => (e.phase === 'end' ? hideBar() : showBar(player.screenX, player.screenY, e.progress!)))

function frame() {
  pointer.move(player.screenX, player.screenY)          // the character is the cursor
  if (keys.action && !pointer.isDown) pointer.down()    // the action key is the button
  if (!keys.action && pointer.isDown) pointer.up()
  if (keys.escape) pointer.cancel()                     // reason 'api'
  requestAnimationFrame(frame)
}
frame()
```
<!-- /example -->

> [!TIP]
> Moving the character while the key is held turns the press into a `drag` (before the hold delay) or a `holdDrag`
> (after it), so "hold to grab, walk to carry" needs no extra code.

### A gamepad cursor

A stick moves the cursor and a face button presses it. `mods` given to `down` let a shoulder button act as Shift, so
handlers written for Shift + click work on the pad.

<!-- example: virtual-pointer/gamepad -->
```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: objectAt })
let x = innerWidth / 2, y = innerHeight / 2
let wasPressed = false
const dead = (v = 0) => (Math.abs(v) < 0.15 ? 0 : v)

function poll() {
  const pad = navigator.getGamepads()[0]
  if (pad) {
    x = Math.min(innerWidth, Math.max(0, x + dead(pad.axes[0]) * 14))
    y = Math.min(innerHeight, Math.max(0, y + dead(pad.axes[1]) * 14))
    pointer.move(x, y)
    drawCursor(x, y)

    const pressed = pad.buttons[0]!.pressed                    // A / Cross
    if (pressed && !wasPressed) pointer.down({ mods: { shift: pad.buttons[4]!.pressed } })   // LB is Shift
    if (!pressed && wasPressed) pointer.up()
    wasPressed = pressed
    if (pad.buttons[1]!.pressed) pointer.cancel()              // B / Circle
  }
  requestAnimationFrame(poll)
}
poll()
```
<!-- /example -->

- The modifiers are read at `down` and stay those of the whole press.

### A hand as the cursor

The [hands module](hands.md#the-viewfinder-a-virtual-pointer) drives the pointer for you: the `finder` recognizer aims
the L-shaped hand at the screen, lowering the index is a `tap`, and two fingers out hold Shift.

<!-- example: virtual-pointer/finder -->
```ts
import { createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const pointer = createVirtualPointer(gestures, { targetAt: objectAt })
const hands = createHands({ pointer })
hands.use('finder')            // the L-shaped hand aims; lowering the index is a tap
hands.attach(camera)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'
import { MHandsAim } from 'mastok/hands'

const pointer = createVirtualPointer(gestures, { targetAt: objectAt })
const hands = createHands({ pointer })
hands.use('finder')
const detach = hands.attach(camera)
onBeforeUnmount(() => { detach(); hands.destroy() })
</script>

<template>
  <!-- the viewfinder: a ring where the hand points, and a pulse at each press -->
  <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
</template>
```

</details>
<!-- /example -->

### On the page: the air pointer

A virtual pointer feeds one instance of yours. What is already in the page (a [layout](layout.md),
[panels](panels.md), a [grid](grid.md), [drag and drop](drag.md), a button) reads DOM `PointerEvent`s and never hears
it. `createAirPointer` acts on the page as a mouse does: it hit tests with `elementFromPoint`, sends synthetic
`PointerEvent`s with its own `pointerId`, keeps the pressed element for the whole press and sends the `click`. It has
the shape of a `VirtualPointer`, so what takes one takes it.

<!-- example: virtual-pointer/air -->
```ts
import { createAirPointer, airLabel } from 'gesture-os'

const air = createAirPointer({ slop: 8 })        // a hand trembles: a still press stays a click

air.on('over', ({ control }) => {                // what can be pressed under the cursor
  ring.classList.toggle('ready', control !== null)
  ring.textContent = airLabel(control)
})

air.move(x, y)    // every frame
air.down()        // pinch
air.up()          // release: pointerup, then click, sent to the page
air.leave()       // the hand is gone: a press is cancelled, nothing stays hovered
```
<!-- /example -->

A runnable page is in `examples/air/` (build first: it imports `dist/`).

- **Hover and pressed styles.** `:hover` and `:active` ignore synthetic events. The pointer writes `data-gos-air` on the
  hovered element and its ancestors (not `body` nor `html`): `over`, or `down` while pressed. `marks: false` turns it
  off.

```css
.button:hover, .button[data-gos-air] { background: var(--hover) }
.button:active, .button[data-gos-air="down"] { background: var(--pressed) }
```

- **`slop`** (px): while pressed, moves this close to where the press began are not sent, so a trembling press stays a
  tap and a click. Past it, every move is sent.
- **`data-gos-no-air`** (or your own `skip` selector): under such an element there is nothing. Put it on your drawn
  cursor if it takes pointer events, and on what a hand must never touch.

### A surface of your own under the air pointer

A 3D canvas is often driven by a `Gestures` instance and a plain virtual pointer already. `through` says which elements
are that surface, and `fallback` takes the presses there, so one hand works both.

<!-- example: virtual-pointer/page-hands -->
```ts
import { createAirPointer, createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const gestures = createGestures()                // the scene's
gestures.on('tap', (e) => { open(e.target); return true })

const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene,                 // over the scene…
  fallback: createVirtualPointer(gestures, { targetAt: pick }),   // …this one presses
})
const hands = createHands({ pointer: air })
hands.use('finder')
hands.attach(camera)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { createAirPointer, createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'
import { MHandsAim } from 'mastok/hands'

const scene = useTemplateRef('scene')
const gestures = createGestures()                // the scene's
gestures.on('tap', (e) => { open(e.target); return true })

const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene.value,
  fallback: createVirtualPointer(gestures, { targetAt: pick }),
})
const hands = createHands({ pointer: air })
hands.use('finder')
const detach = hands.attach(camera)
onBeforeUnmount(() => { detach(); hands.destroy(); air.destroy() })
</script>

<template>
  <canvas ref="scene" />
  <button type="button">A button of the page</button>
  <!-- with an air pointer the ring names what is under it and turns primary over a control -->
  <MHandsAim :hands="hands" :source="camera" :pointer="air" />
</template>
```

</details>
<!-- /example -->

The fallback gets every `move`, and the `down`, `up` and `cancel` of a press that began over a `through` element. When
the viewfinder stops (the hand leaves, the source is lost, `hands.cancel()`), `leave()` is called.

### A press that outlives its element

A gesture may go on after the pressed element left the page (a handle that removes its block). Take the press with
`capturePointer` on an element that stays: `el.setPointerCapture` refuses the air pointer's ids.

<!-- example: virtual-pointer/capture -->
```ts
import { capturePointer, holdsPointer } from 'gesture-os'

tray.addEventListener('pointerdown', (e) => {
  if (e.target !== pill) return
  pill.remove()                                  // the pressed element leaves the page…
  capturePointer(tray, e.pointerId)              // …so an element that stays takes the press
})
tray.addEventListener('pointermove', (e) => { if (holdsPointer(tray, e.pointerId)) follow(e.clientX, e.clientY) })
tray.addEventListener('pointerup', (e) => { if (holdsPointer(tray, e.pointerId)) drop(e.clientX, e.clientY) })
```
<!-- /example -->

### Holding without a button

A hand or a gaze has no button and never stands still. Three pieces make "stay on a target to activate it" work with
the usual events:

- **`sticky`**, returned from `press`: moving neither disarms the hold nor starts a drag, so the hold fires at `holdMs`
  wherever the cursor is. With `holdMs: null` the press never holds nor drags; it lasts until release or cancel. A move
  past the tap tolerance still forbids the tap. After the hold, the tolerance before a `holdDrag` counts from where
  `held` fired.
- **`inside`**: leaving the target cancels the press (reason `leave`). With `sticky` it replaces a very large `holdPx`.
- **`createGauge`**: a 0..1 value that fills while at least one id holds it and drains when none does, never faster with
  more holders. It has no timer and advances when read.

With one cursor, `held` is the activation and `holdProgress` draws the ring:

<!-- example: virtual-pointer/sticky -->
```ts
import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'

const gestures = createGestures()
export const cursor = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })

gestures.on('press', (e) => ({
  sticky: true,                                   // trembling neither drags nor disarms the hold
  holdMs: 800,
  inside: insideOf(e.target as Element, 6),       // leaving the target cancels
}))
gestures.on('held', (e) => { activate(e.target); cursor.up() })    // releasing at once keeps it from becoming a holdDrag
gestures.on('holdProgress', (e) => ring.style.setProperty('--p', String(e.phase === 'end' ? 0 : e.progress)))
```
<!-- /example -->

With several cursors on one target, or a ring that drains instead of snapping back, give the target a gauge. The press
only keeps each cursor on it, and the gauge decides:

<!-- example: virtual-pointer/gauge -->
```ts
import { createGestures, createVirtualPointer, createGauge, insideOf } from 'gesture-os'

const gauge = createGauge({ fillMs: 800, drainMs: 400 })    // one per target
gauge.on('full', () => activate())

export function addCursor(id: string) {
  const gestures = createGestures()                         // one per cursor: each has its own press
  const cursor = createVirtualPointer(gestures)
  gestures.on('press', () => ({ sticky: true, holdMs: null, inside: insideOf(button, 6) }))

  // call this every frame with the cursor's position, and whether it is over the button
  return (x: number, y: number, over: boolean) => {
    cursor.move(x, y)
    if (over && !cursor.isDown) cursor.down()
    if (cursor.isDown) gauge.hold(id)
    else gauge.release(id)                                  // false as soon as `inside` cancelled
  }
}

function frame() {
  ring.style.setProperty('--p', String(gauge.read()))      // reading it is what makes it advance
  requestAnimationFrame(frame)
}
frame()
```
<!-- /example -->

- `hold` and `release` do nothing when repeated, so calling one every frame is fine.
- `full` and `empty` fire once, on the read (or `hold` / `release`) that notices them.
- Read with one clock: pass `now` to `createGauge` when your inputs carry their own times.

### Gaze (experimental)

A look that stays presses the pointer, the hold delay is the dwell time and `holdProgress` draws the ring. Looking away
before it is full cancels, so a glance does nothing.

<!-- example: virtual-pointer/gaze -->
```ts
import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'

const gestures = createGestures()
const eye = createVirtualPointer(gestures, { targetAt: pick })

gestures.on('press', (e) => ({ sticky: true, holdMs: 800, inside: insideOf(e.target as Element, 24) }))
gestures.on('held', (e) => { activate(e.target); eye.up() })

// every sample of your tracker, once filtered: raw gaze trembles too much to be a cursor
export function onGaze(x: number, y: number) {
  eye.move(x, y)
  if (pick(x, y) && !eye.isDown) eye.down()
}
```
<!-- /example -->

> [!NOTE]
> No eye tracker ships with GestureOS: tracking is yours. As written, a look that stays activates again every 800 ms.
> The [gaze guide](gaze.md) has the full recipes (a filter, one activation per look, dwell then look up or down, an eye
> and two hands on one map), the sizes that suit an eye, and what is not built.

### Several pointers at once

Two hands, four players, a room of people: each cursor is an **actor**, a name you choose, with its own press.
`createPointerField` keeps one `Gestures` instance and one virtual pointer per actor, creates them at first contact and
destroys them when the actor goes. Handlers are registered once, on the field, and reach present and future actors.

<!-- example: virtual-pointer/field -->
```ts
import { createPointerField } from 'gesture-os'

export const field = createPointerField<Tile>({ targetAt: (x, y) => tileAt(x, y) })

field.on('tap', (e) => {
  if (!e.target) return false          // Tile | null
  choose(e.target, e.actor)            // who tapped
  return true
}, { id: 'tile.choose' })

// every frame: the whole list of cursors (hands, players, sensors), in client pixels
const box = board.getBoundingClientRect()
field.sync([
  { actor: 'ann', x: 120, y: 80, down: true },
  { actor: 'bob', x: box.right - Math.min(64, box.width / 2), y: box.top + 200 },   // no `down`: the button is up
])
```
<!-- /example -->

- In a `field.on` handler, `e.actor` is a string and `e.target` is `T | null`, what `targetAt` gave at the press.
- `sync` creates and moves the listed actors and removes the absent ones. `down` is the **state** of the button, safe to
  repeat: a press opens when it goes from false to true, and `false` or omitted releases. Send `down: true` for as long
  as the press lasts.
- A press that ended on its own (`field.cancel()`, an escape, the cursor leaving the surface) does not reopen while the
  button stays down.

### One actor at a time

When your source sends one message per cursor, use `move`, `down`, `up` and `remove`, which mean what they do on a
virtual pointer.

<!-- example: virtual-pointer/field-one -->
```ts
// messages for one actor at a time
socket.onMessage((m) => {
  if (m.type === 'leave') return field.remove(m.id)    // a press in progress is cancelled
  field.move(m.id, m.x, m.y)
  if (m.type === 'down') field.down(m.id)
  if (m.type === 'up') field.up(m.id)
})

function frame() {
  for (const p of field.pointers()) drawCursor(p.actor, p.x, p.y, p.isDown)
  light(field.pressed())                              // every target held now, by anyone
  requestAnimationFrame(frame)
}
frame()
```
<!-- /example -->

A runnable page is in `examples/field/` (build first: it imports `dist/`).

### A calibrated surface

`map(x, y)` turns what the input says into the coordinates your handlers see, or returns `null` off the surface (a
camera on a wall, a projected plane: the maths stay yours). It is called at each `move`, `down` and `sync` entry.

<!-- example: virtual-pointer/field-map -->
```ts
import { createPointerField } from 'gesture-os'

export const wall = createPointerField<string>({
  map: (x, y) => {                                   // camera coordinates -> the wall's
    const p = project(x, y)
    return p.x >= 0 && p.y >= 0 && p.x <= WIDTH && p.y <= HEIGHT ? p : null   // null: off the wall
  },
  targetAt: objectAt,                                // gets mapped coordinates
  kind: 'touch',                                     // larger tolerances for a shaky cursor
})
```
<!-- /example -->

- Leaving the surface cancels the press with reason `leave`, and `inside` and `isDown` become false. A `down` outside is
  ignored. Coming back allows a new press (with `sync`, after a release).
- `pointers()` gives mapped coordinates, the last inside while the cursor is outside.

### Commands, and who acted

Each actor's instance is created with `actor`, which stamps `e.actor`. `createCommands` copies it into
`CommandEvent.actor` (and into the `ValueEvent` of values it writes), so a command knows who triggered it.

<!-- example: virtual-pointer/field-commands -->
```ts
import { createCommands } from 'gesture-os'

// each actor has a Gestures instance of its own: give it to a command layer
const commands = new Map<string, ReturnType<typeof createCommands>>()

export function watch(actor: string) {
  if (commands.has(actor)) return
  field.move(actor, 0, 0)                              // makes the actor's instance
  const os = createCommands({
    gestures: field.gesturesOf(actor)!,
    bindings: { 'seat.claim': [{ trigger: 'mouse:hold' }] },
  })
  os.command('seat.claim', (e) => claim('front', e.actor!))    // who held
  commands.set(actor, os)
}

export function unwatch(actor: string) {
  commands.get(actor)?.destroy()
  commands.delete(actor)
  field.remove(actor)
}
```
<!-- /example -->

`createGestures({ actor })` does the same without a field. The pointer ids of a field are distinct, so what keeps a
stream per `e.pointerId` (the command layer does) keeps one per actor.

### Script a gesture in a test

Give the instance and the pointer the same clock and advance it yourself. More in [Testing](testing.md).

<!-- example: virtual-pointer/test -->
```ts
import assert from 'node:assert/strict'
import { createGestures, createVirtualPointer } from 'gesture-os'

let now = 0
let timers: { at: number; fn: () => void }[] = []
const advance = (ms: number) => {
  now += ms
  const due = timers.filter((t) => t.at <= now)
  timers = timers.filter((t) => t.at > now)
  due.forEach((t) => t.fn())
}
const gestures = createGestures({
  now: () => now,
  setTimer: (fn, ms) => timers.push({ at: now + ms, fn }),
  clearTimer: () => {},
})
const pointer = createVirtualPointer(gestures, { now: () => now })

const seen: string[] = []
gestures.on('hold', () => { seen.push('hold'); return true })

pointer.move(10, 10)
pointer.down()
advance(400)                     // past holdMs (300)
pointer.up()
assert.deepEqual(seen, ['hold'])
```
<!-- /example -->

A field takes `now`, `setTimer`, `clearTimer` and `ticker` and gives them to every instance, so one clock drives all its
actors.

## Complete example

One person drives the page by hand, with a map of their own gestures; people in the room send one cursor each through a
server; and a button fills while several of them hold it.

<!-- example: virtual-pointer/complete -->
```ts
import { createAirPointer, createGauge, createGestures, createPointerField, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

// 1. the person at the screen: a hand acts on the whole page, and on the map through its own gestures
const gestures = createGestures()
gestures.on('tap', (e) => { inspect(e.target); return true })
const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene,
  fallback: createVirtualPointer(gestures, { targetAt: seatAt }),
})
const hands = createHands({ pointer: air })
hands.use('finder')
hands.attach(camera)

// 2. the people in the room: one cursor each, sent by a server
const field = createPointerField<Seat>({ targetAt: seatAt, kind: 'touch' })
field.on('tap', (e) => (e.target ? (claim(e.target, e.actor), true) : false))
socket.onMessage((list) => field.sync(list.map((c) => ({ actor: c.id, x: c.x, y: c.y, down: c.down }))))

// 3. a button that several of them hold together
const gauge = createGauge({ fillMs: 1500, drainMs: 500 })
gauge.on('full', start)
const onButton = (x: number, y: number) => startButton.contains(document.elementFromPoint(x, y))

function frame() {
  const cursors = field.pointers()
  for (const p of cursors) (p.isDown && onButton(p.x, p.y) ? gauge.hold(p.actor) : gauge.release(p.actor))
  ring.style.setProperty('--p', String(gauge.read()))
  draw(cursors)
  requestAnimationFrame(frame)
}
frame()

export function destroy(): void {
  hands.destroy()
  air.destroy()
  field.destroy()
  gestures.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { createAirPointer, createGauge, createGestures, createPointerField, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'
import { MHandsAim, MHandsChip } from 'mastok/hands'

const scene = useTemplateRef('scene')
const startButton = useTemplateRef('startButton')
const ring = useTemplateRef('ring')

// 1. the person at the screen: a hand acts on the whole page, and on the map through its own gestures
const gestures = createGestures()
gestures.on('tap', (e) => { inspect(e.target); return true })
const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene.value,
  fallback: createVirtualPointer(gestures, { targetAt: seatAt }),
})
const hands = createHands({ pointer: air })
hands.use('finder')

// 2. the people in the room: one cursor each, sent by a server
const field = createPointerField<Seat>({ targetAt: seatAt, kind: 'touch' })
field.on('tap', (e) => (e.target ? (claim(e.target, e.actor), true) : false))
socket.onMessage((list) => field.sync(list.map((c) => ({ actor: c.id, x: c.x, y: c.y, down: c.down }))))

// 3. a button that several of them hold together
const gauge = createGauge({ fillMs: 1500, drainMs: 500 })
gauge.on('full', start)
const onButton = (x: number, y: number) => !!startButton.value?.contains(document.elementFromPoint(x, y))

let raf = 0
function frame() {
  const cursors = field.pointers()
  for (const p of cursors) (p.isDown && onButton(p.x, p.y) ? gauge.hold(p.actor) : gauge.release(p.actor))
  ring.value?.style.setProperty('--p', String(gauge.read()))
  draw(cursors)
  raf = requestAnimationFrame(frame)
}

let detach = () => {}
onMounted(() => { detach = hands.attach(camera); frame() })
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  detach()
  hands.destroy()
  air.destroy()
  field.destroy()
  gestures.destroy()
})
</script>

<template>
  <!-- the camera's status; a press starts and stops it (a mouse or a finger: a browser asks for a click) -->
  <MHandsChip :hands="hands" :source="camera" manage />
  <MHandsAim :hands="hands" :source="camera" :pointer="air" />

  <canvas ref="scene" />
  <button ref="startButton" type="button">Hold together to start</button>
  <div ref="ring" />
</template>
```

</details>
<!-- /example -->

## With Mastok

| Component | What it draws |
| --- | --- |
| [`MHandsAim`](https://mastok.gesture-os.com/) | The viewfinder ring of the hands, with a pulse at each press; with an air pointer it names the control under it. It needs a `hands` instance. |
| [`MHandsChip`](https://mastok.gesture-os.com/) | The status of the hand source; `manage` starts and stops it on a press. |
| [`MHandsHud`](https://mastok.gesture-os.com/) | The overlay of the other hand gestures: marks, rings, notices. |

Cursors that are not hands (a character, a gamepad, a field) are yours to draw. The Mastok versions are in the "With Mastok"
blocks under [A hand as the cursor](#a-hand-as-the-cursor),
[A surface of your own](#a-surface-of-your-own-under-the-air-pointer) and the [complete example](#complete-example).

## Reference

### `createVirtualPointer(gestures, options?)`

| Option | Default | Meaning |
| --- | --- | --- |
| `kind` | `'mouse'` | `'mouse' \| 'touch' \| 'pen'`: picks the tolerances. |
| `pointerId` | 9001 | The id of its input. |
| `targetAt(x, y)` | none | Becomes `e.target` at `down`. |
| `now` | the instance's clock | Timestamps of the inputs. |

| Member | Meaning |
| --- | --- |
| `move(x, y)` | Move. While up, only stores the position. |
| `down({ button?, mods? })` | Press here (`'left'`). Ignored while down. |
| `up()` · `cancel()` | Release · cancel (reason `'api'`). Ignored while up. |
| `x`, `y` | Current position. |
| `isDown` | Down **and** its press still active: false once GestureOS ended it (`leave`, `escape`, `cancel()`). |

### `createAirPointer(options?)`

| Option | Default | Meaning |
| --- | --- | --- |
| `document`, `window` | the globals | What is hit tested; the `view` and constructors of the events. |
| `pointerId` | 9500, 9501… | With two of one id, the last created is captured. |
| `kind` | `'mouse'` | `pointerType` of the events. |
| `skip` | `'[data-gos-no-air]'` | Under these, nothing. |
| `controls` | `AIR_CONTROLS` | What counts as something to press. |
| `through(el)` | none | Your own surface. |
| `fallback` | none | A `VirtualPointer` for the presses over `through`; gets every position. |
| `slop` | 0 | px a press may move before moves are sent. |
| `marks` | `true` | Write `data-gos-air`. |
| `focus` | `true` | Focus at the press. |
| `mouse` | `kind === 'mouse'` | Also send the mouse events. |
| `native` | `true` | Set `input type="range"` by hand. |
| `now` | a clock | Clock of the double click. |
| `event` | the DOM constructors | `(type, init, kind) => Event`, for tests. |

An `AirPointer` has the members of a `VirtualPointer`, and:

| Member | Meaning |
| --- | --- |
| `leave()` | The cursor is gone: press cancelled, hover and marks cleared, `fallback.leave?.()` called. |
| `over` | Element under the cursor; `null` for nothing, a skipped or `through` element, or gone. |
| `control` | Nearest thing to press at or above `over`; `null` if none or disabled. |
| `target` | Element holding the press; `null` while up or when the fallback has it. |
| `capture` | Element that took it with `capturePointer`; `null` if none or removed. |
| `isDown` | A press exists: false after a press over nothing. |
| `pointerId` | The id of its events. |
| `destroy()` | `leave()`, then nothing answers. |

| `on(…)` | When | Handler gets |
| --- | --- | --- |
| `'over'` | `over` or `control` changed. | `(now, was)`, each `{ el, control }` |
| `'down'`, `'up'`, `'click'`, `'cancel'` | At that step of a press. | `{ x, y, target, button, mods, fallback }` |

`on` returns an unsubscribe function.

| Export | Meaning |
| --- | --- |
| `airLabel(el)` | The nearest `aria-label`, else `title`, else the control's text (one line, 40 characters), else `''`. Does not look above the control. |
| `capturePointer(el, id)` | `setPointerCapture`; `true` when `el` holds the pointer. |
| `releasePointer(el, id)` · `holdsPointer(el, id)` | `releasePointerCapture` · `hasPointerCapture`. |
| `AIR_CONTROLS`, `AIR_TAP_PX` (15) | The default `controls` selector; the travel a finger click allows. |

The three capture functions work with real pointers too, and never throw.

### DOM events of the air pointer

All bubble, are cancelable and composed, except `enter` and `leave`. Each mouse event follows its pointer event. Open
shadow roots are looked into.

| When | Events |
| --- | --- |
| `move`, up | If the element changed: `pointerout`, `pointerleave` on each element left, `pointerover`, `pointerenter` on each entered. Then `pointermove`. |
| `down` | Boundary events if the page changed, `pointerdown`, `mousedown`, focus, `input` on a range. |
| `move`, pressed | `pointermove` on the captor or pressed element (past `slop`), `input` on a changed range. No boundary events. |
| `up` | `pointerup`, `mouseup`, `lostpointercapture`, `click` (and `dblclick`), `change` on a range, boundary events. |
| `cancel` | `pointercancel`, `lostpointercapture`, boundary events. No `mouseup`, no click. |

- **Capture.** Moves, up and cancel go to the captor, else the pressed element, else (once removed) its document.
  `capturePointer` works for an air pointer only during a press of the page, not the fallback's. As in a browser,
  `gotpointercapture` and `lostpointercapture` are sent before the pointer's next event, and `lostpointercapture` after
  `pointerup` or `pointercancel`. A captor that left the page loses the capture and is told nothing.
- **Click.** It goes to the common ancestor of the pressed element and the one under the release; none over nothing, a
  skipped or `through` element, or a disabled native control. A captor stands for the element under the release, as in
  Chrome: one around the pressed element gets the click, and there is none once the pressed element left the page. A
  `touch` or `pen` pointer only clicks if it travelled 15 px at most.
- **Double click:** within 500 ms and 6 px of the previous one, on the same element: `detail` 2, then `dblclick`, then
  back to 1.
- **Other buttons:** right sends `contextmenu` then `auxclick`, middle `auxclick`. No `click`.
- **A prevented `pointerdown`** sends no mouse events, gives no focus and leaves a range alone.

### `createPointerField(options?)`

| Option | Default | Meaning |
| --- | --- | --- |
| `config` | the defaults | `PressConfig` or a function, for every instance. |
| `targetAt(x, y, actor)` | none | `T \| null`, becomes `e.target` at the press. |
| `map(x, y)` | identity | Surface coordinates, or `null` off it. |
| `kind` | `'mouse'` | Tolerances of every cursor. |
| `now`, `setTimer`, `clearTimer`, `ticker` | as `createGestures` | Given to every instance. |

| Member | Meaning |
| --- | --- |
| `on(type, handler, opts?)` | Register on every instance, present and future; returns the unregister function. |
| `move(actor, x, y)` | Move, creating the actor. |
| `down(actor, { button?, mods? })` | Press (at 0, 0 if it never moved). Ignored while down or off the surface. |
| `up(actor)` | Release. |
| `cancel(actor?)` | Cancel one press, or all (reason `'api'`). |
| `sync(cursors)` | The whole list: `{ actor, x, y, down? }`. |
| `remove(actor)` | Cancel its press (reason `'api'`) and destroy its instance. |
| `pointers()` | `{ actor, x, y, isDown, inside }` of each. |
| `pressed()` | Set of the targets held now, `null` excluded. |
| `gesturesOf(actor)` | Its `Gestures`, or `undefined`. |
| `destroy()` | Remove every actor; later calls do nothing. |

### `createGauge({ fillMs, drainMs, now? })`

| Member | Meaning |
| --- | --- |
| `hold(id)` · `release(id)` | Add or remove a holder. |
| `read(t?)` | Advance and return the value, 0..1. |
| `value`, `full`, `holders` | The value now, whether it is full, how many hold it. |
| `reset()` | Empty it and forget the holders. |
| `on('full' \| 'empty', fn)` | Once per fill or drain; returns an unsubscribe function. |

`now` defaults to `Date.now`; an invalid duration counts as 0.

Types: `VirtualPointer`, `VirtualPointerOptions`, `AirPointer`, `AirPointerOptions`, `AirPress`, `AirHit`,
`PointerField`, `PointerFieldOptions`, `FieldPointer`, `FieldEvent<T>`, `FieldHandler<T>`, `Gauge`. Every signature is
in the [API reference](https://gesture-os.com/docs/#/core).

## Rules and limits

- One press per instance, so one button per cursor. A field has no two-pointer gestures: build a pinch between two
  actors from `pointers()`.
- A press GestureOS ended itself leaves `isDown` false: `down()` opens a new one without an `up()` first, and a late
  `up()` or `cancel()` sends nothing.
- `kind: 'touch'` or `'pen'` multiplies the tolerances by `touchFactor`; a shaky hand or gaze often wants it.
- The air pointer's events are synthetic (`isTrusted` false). It cannot scroll, open a native `select`, reach inside an
  `iframe`, trigger real `:hover` or `:active`, select text or run HTML drag and drop (`draggable`).
- Nothing that asks for a user's gesture works from it: fullscreen, the clipboard, `window.open`, sound.
- Of native controls only `input type="range"` is set. A text field takes the focus, but nothing is typed.

---

<div align="center">

[← Gestures](gestures.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Configuration →](configuration.md)

</div>
