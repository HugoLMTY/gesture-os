<div align="center">

<img src="media/brand/icons/gestures.svg" width="72" alt="" />

# Gestures

**One press, three actions: tap, long press and hold-and-drag from a single pointer, with one clear owner per gesture.**

<code>import { createGestures, attach } from 'gesture-os'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

The core turns raw pointer input into a small set of named gestures and offers each one to your handlers in priority
order. It covers what canvas code usually rewrites by hand: the long-press timer, the "did it move too far?" check, the
larger tolerance for fingers, a menu that works on a tablet, and several features competing for one drag. It does not
move or draw anything, and it has no rotate or pinch gesture.

<a id="quick-start"></a>

## Minimal

<!-- example: gestures/minimal -->
```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)                  // mouse, finger, pen; Escape and lost focus cancel

gestures.on('tap', (e) => {
  select(e.x, e.y)                        // client pixels
  return true                             // true: "this one is mine"
})
```
<!-- /example -->

A canvas you drive entirely also needs `touch-action: none`, or the browser takes finger pans for scrolling.

## Step by step

### How a press is read

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/readme/press-dark.webp">
  <img src="media/readme/press-light.webp" alt="How a press is read: released quickly it is a tap, moved it is a drag, still pressed at holdMs it is held, then released it is a hold and moved it is a holdDrag; a second finger, Escape or a lost focus cancels" width="100%">
</picture></p>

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

- There is one active press at a time per instance. Other mouse or pen downs are ignored until it ends.
- With the defaults `holdMs` (300) comes before `clickMs` (450), so a press released after 300 ms without moving is a
  `hold`. `clickMs` only matters for a press with no hold, or with a longer one.
- Escape, window blur and `pointercancel` cancel the press. A drag in progress gets `end` with `cancelled: true`, so you
  can undo it; a press that was not dragging emits `cancel`.

### Long presses

Use `held` for feedback while the pointer is still down, `hold` for the action.

<!-- example: gestures/hold -->
```ts
gestures.on('tap', (e) => { select(e.x, e.y); return true })

// the delay has passed and the pointer is still down: say so
gestures.on('held', () => { navigator.vibrate?.(10) })

// released after the delay without having moved
gestures.on('hold', (e) => { openMenu(e.x, e.y); return true })
```
<!-- /example -->

### Double tap

The second of two close, quick taps with the same button is a `doubleTap`.

<!-- example: gestures/double-tap -->
```ts
gestures.on('tap', (e) => { select(e.x, e.y); return true })

// the second of two quick taps arrives here, and not as a second 'tap'
gestures.on('doubleTap', (e) => { rename(e.x, e.y); return true })
```
<!-- /example -->

- It replaces the second `tap` even when nothing listens to `doubleTap`: with only a `tap` handler, two quick taps run
  it once.

### Drags

Moving before the hold delay is a `drag`, moving after it is a `holdDrag`. Both arrive in phases `start`, `move` and
`end`, and the handler that returns `true` at `start` receives the rest.

<!-- example: gestures/drag -->
```ts
// move at once: pan the view
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true                  // true: the whole drag is mine
  if (e.phase === 'move') pan(e.dx, e.dy)               // travel since the press
  if (e.phase === 'end') e.cancelled ? resetPan() : keepPan()
})

// hold first, then move: carry an object
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)      // false: nothing under the press
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
})
```
<!-- /example -->

> [!IMPORTANT]
> An unclaimed `holdDrag` **does not fall back to `drag`**. If nobody claims a long press followed by a drag, nothing is
> dispatched, so "move this object" and "orbit the camera" never take each other's input. Someone who waits before
> moving gets `holdDrag`: register both types if the wait should not matter.

### Taking a gesture: priorities and `when`

`tap`, `doubleTap`, `hold` and `multiTap` go to handlers **in priority order until one returns `true`**. For `drag`,
`holdDrag` and `multiDrag`, the handler that returns `true` at `start` owns the gesture.

<!-- example: gestures/priorities -->
```ts
// asked first: it passes the tap on when there is no wire under it
gestures.on('tap', (e) => {
  const wire = wireAt(e.x, e.y)
  if (!wire) return false
  pickWire(wire)
  return true
}, { priority: 10, id: 'wire.pick', label: 'Pick a wire' })

gestures.on('tap', (e) => { selectPart(e.x, e.y, e.mods.shift); return true },
  { id: 'part.select', label: 'Select a part' })

// `when` is checked before the handler is called
gestures.on('tap', (e) => { duplicate(e.x, e.y); return true },
  { priority: 20, id: 'part.copy', label: 'Alt + click: duplicate', when: { button: 'left', mods: { alt: true } } })
```
<!-- /example -->

```mermaid
sequenceDiagram
  participant P as Press
  participant A as priority 10<br/>wire.pick
  participant B as priority 0<br/>part.select
  P->>A: tap
  A-->>P: false (not on a wire)
  P->>B: tap
  B-->>P: true (taken)
  Note over P: stops here
```

- The default priority is 0; equal priorities are asked in registration order.
- `when` takes `button` and `kind` (a value or a list) and `mods` (every listed key must match).
- `on()` returns an unsubscribe function. Call it when the owning component goes away.
- A handler that throws is caught (`console.error`) and counts as "not taken".
- `e.data` is one object per press: store things at `start`, read them at `end`.

### Mouse, finger and pen

`e.kind` and `e.button` say which was used, `e.mods` which keys are held.

<!-- example: gestures/inputs -->
```ts
// right click, and Ctrl + click on macOS
gestures.on('tap', (e) => { openMenu(e.x, e.y); return true }, { when: { button: 'right' } })

// a mouse or a pen draws a selection rectangle, a finger scrolls
gestures.on('drag', (e) => {
  if (e.phase !== 'start') selectBox(e.x0, e.y0, e.x, e.y, e.mods.shift)   // Shift is read live
  return true
}, { when: { button: 'left', kind: ['mouse', 'pen'] } })

gestures.on('drag', (e) => {
  if (e.phase === 'move') scrollBoard(e.dx, e.dy)
  return true
}, { when: { kind: 'touch' } })
```
<!-- /example -->

- Ctrl + click is `button: 'right'` on macOS (see `attach`).
- Touch and pen tolerances are the mouse ones multiplied by `touchFactor` (2.4).

> [!TIP]
> Modifiers are data, not events: there is no "Shift + drag" event. Use `when.mods` as a filter, and read `e.mods`
> inside a drag to switch behaviour while it runs.

### Two or more fingers

A brief touch with two or more fingers is a `multiTap`. Fingers travelling together are a `multiDrag`.

<!-- example: gestures/fingers -->
```ts
// a brief tap with two fingers; x, y is between them
gestures.on('multiTap', (e) => {
  if (e.fingers !== 2) return false
  openMenu(e.x, e.y)
  return true
})

// two fingers travelling together, upwards
gestures.on('multiDrag', (e) => {
  if (e.fingers !== 2) return false
  if (e.phase === 'start') return true                   // take it, decide on the way
  if (e.phase === 'move' && e.dy < -120 && !e.data.done) {
    e.data.done = true                                   // `data` lasts as long as the gesture
    openSwitcher()
  }
})
```
<!-- /example -->

- A second finger cancels a pending touch press (`cancel`, reason `multitouch`). Once a drag is owned, extra fingers
  are ignored and the owner keeps it. A press can also keep itself before that (`keepOnMultitouch`).
- A `multiDrag` starts once the fingers' middle has moved `multiTapPx` from where it was when the last finger landed,
  and only if every finger went that way: a pinch or a turn is not one. `x0` / `y0` is that starting middle.
- It is offered once a touch. It ends when a finger leaves, or is cancelled when one more lands (`multitouch`), and
  nothing more starts until every finger is up. It never starts while a handler owns the first finger's drag, or while
  that press keeps itself.
- Use `touch-action: none` where a `multiDrag` is read: with `pan-y` or `auto` the browser takes a two-finger pan and
  sends `pointercancel`.

### Per-press overrides

A `press` handler may return an object that tunes this press only.

<!-- example: gestures/overrides -->
```ts
gestures.on('press', (e) => {
  const el = e.target as Element
  // never a long press, and a slow release is still a tap: tap or drag
  if (el.closest('.slider')) return { holdMs: null, clickMs: 60_000 }
  if (el.closest('.danger')) return { holdMs: 1200 }      // a long press that takes longer
  return undefined                                        // the configured delays
})
```
<!-- /example -->

For each key, the first handler that returns it wins.

| Return | Effect |
| --- | --- |
| `{ holdMs: number }` | The hold delay of this press. |
| `{ holdMs: null }` | Never hold: only a tap or a drag (sliders, scrollbars). A press released after `clickMs` without moving gives neither: raise `clickMs` too if it should still tap. |
| `{ clickMs: number }` | The longest a tap may last. Ignored unless finite and ≥ 0. |
| `{ inside: (x, y) => boolean }` | Cancel the press when the pointer leaves an area. |
| `{ sticky: true }` | While the press waits, moving neither disarms the hold nor starts a drag (a trembling cursor). With `holdMs: null` it never holds and never drags. See [Holding without a button](virtual-pointer.md#holding-without-a-button). |
| `{ keepOnMultitouch: () => boolean }` | Asked when a second finger lands on a press nobody owns yet: `true` keeps the press, with no `cancel` and no multi-tap. A lifted source of [drag and drop](drag.md#several-items) uses it. |

### Hold progress rings

While a press waits for its hold, `holdProgress` is emitted every frame: `start` at the first frame, `move`, then `end`
exactly once. No timer of your own is needed.

<!-- example: gestures/progress -->
```ts
gestures.on('holdProgress', (e) => {
  if (e.phase === 'end') { ring.hidden = true; return }  // held, released, moved away, cancelled
  if (e.elapsed! < 150) return                           // only for a press that lasts
  ring.hidden = false
  ring.style.translate = `${e.x0}px ${e.y0}px`
  ring.style.setProperty('--p', String(e.progress))      // 0..1
})
```
<!-- /example -->

The `end` event says why the wait ended, in `endReason`:

| `endReason` | Meaning |
| --- | --- |
| `held` | The hold delay passed. |
| `tap` | Released as a tap. |
| `release` | Released without a tap. |
| `drag` | Left the tolerance: a drag started. |
| `disarmed` | Left the hold tolerance (`holdPx`) but still waiting. |
| `cancel` | Cancelled; `e.reason` says why. |

A press released before the first frame emits nothing. Frames are only requested while a press waits and a
`holdProgress` handler exists when it goes down. Pass your own scheduler with `createGestures({ ticker })`: it takes a
callback, runs it once like `requestAnimationFrame`, and returns a cancel function.

### Cancel when leaving the target

A button on a wall screen or a target in a game should not fire when the press wanders off. Return `inside` from
`press`: where it returns `false`, the press is cancelled with reason `'leave'`, a pending tap or hold is dropped and a
drag ends with `cancelled: true`.

<!-- example: gestures/leave -->
```ts
import { insideOf } from 'gesture-os'

// a press that wanders 4 px out of its button is cancelled (reason 'leave')
gestures.on('press', (e) => {
  const button = (e.target as Element).closest('button')
  return button ? { inside: insideOf(button, 4) } : undefined
})
gestures.on('tap', (e) => {
  const button = (e.target as Element).closest('button')
  if (button) fire(button)
  return button !== null
})
```
<!-- /example -->

`insideOf(el, pad)` reads `el.getBoundingClientRect()` at each call, so it follows layout changes.

### The DOM adapter: `attach`

`attach(el, gestures, options)` feeds an element's pointer events to the instance and returns a detach function.
Cancelling and tearing down are three separate calls.

<!-- example: gestures/dispose -->
```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures)
const off = gestures.on('tap', (e) => { select(e.x, e.y); return true })

off()                  // this handler only: a tool that is switched off
gestures.cancel()      // the press in progress: its owner gets `end` with `cancelled: true`

// the view goes away
detach()               // the listeners on the element and the window
gestures.destroy()     // the timers and the handlers; the owner of a drag gets `end`, cancelled
```
<!-- /example -->

- `destroy()` ends a drag in progress as `cancel()` does: the owner of a `drag`, `holdDrag` or `multiDrag` gets `end` with
  `cancelled: true` and reason `'api'`.
- `attach` never calls `preventDefault` on pointer events: scrolling, focus and text selection stay yours.
- The native menu is prevented (`preventContextMenu`), except with Shift held (`shiftNativeMenu`), on editable fields
  (text-like `input`, `textarea`, `select`, `contenteditable`) and inside an element marked `data-gos-native-menu`.
  `createViewNav` and `createPlaneNav` follow the same rule.
- On a crowded page, `listenCapture: true` keeps a later capture listener that calls `stopImmediatePropagation()` from
  hiding events. `track: 'window'` follows the move and release on the window, for pointers that went down on the
  element, so a drag continues outside it without pointer capture: use it with `capture: false`.
- `canvas` takes a canvas of [`createPlaces`](presence.md#places), or anything with `show(on)` and `cursor(c)`. It is
  shown while the element is rendered and in the window, gets the pointer as 0..1 of the element's box (`canvasPoint`
  replaces that; `null` publishes nothing), loses the cursor on `pointerleave` and is hidden on detach. The same wiring
  without gestures is `attachCanvas` of `gesture-os/presence`.

### One instance for several blocks

Blocks that accept a `gestures` option share the one press and the priorities of your instance, so a canvas and a
[drag and drop](drag.md) list next to it cannot both react to the same pointer.

<!-- example: gestures/sharing -->
```ts
import { createGestures, attach } from 'gesture-os'
import { createDrag } from 'gesture-os/drag'

const gestures = createGestures()                // one press at a time for both
attach(canvas, gestures)
const drag = createDrag(library, {
  gestures,                                      // it attaches `library` itself
  onDrop: (e) => remove(e.source.dataset.id!),
})

gestures.on('tap', (e) => {
  if (!canvas.contains(e.target as Node)) return false
  select(e.x, e.y)
  return true
}, { id: 'canvas.select', label: 'Select' })

console.log(gestures.describe())                 // canvas.select and drag.press, drag.drag…
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { attach, createGestures } from 'gesture-os'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const gestures = createGestures()                // one press at a time for both
const canvas = useTemplateRef('canvas')
let detach = () => {}
onMounted(() => { detach = attach(canvas.value!, gestures) })
onBeforeUnmount(() => { detach(); gestures.destroy() })

gestures.on('tap', (e) => {
  if (!canvas.value?.contains(e.target as Node)) return false
  select(e.x, e.y)
  return true
}, { id: 'canvas.select', label: 'Select' })

const dropped = (e: MDragEvent) => remove((e.source as { id: string }).id)
</script>

<template>
  <div ref="canvas" style="height: 320px; touch-action: none" />

  <MDrag :gestures="gestures" @drop="dropped">
    <ul>
      <li v-for="file in files" :key="file.id" v-drag-source="{ id: file.id }">{{ file.name }}</li>
    </ul>
    <div v-drop-target="{ id: 'bin' }">Bin</div>
  </MDrag>
</template>
```

</details>
<!-- /example -->

- `createDrag` still attaches its own root unless you pass `attach: false`. Its handlers have priority 10, and a tap on
  a source is passed on.
- Shared, its mouse threshold is the instance's `tapPx` (5) instead of its `startPx` (6).
- The grid and the panels accept `gestures` too.

### Without the DOM

`attach` is a thin adapter: anything can feed an instance directly, which is how the
[virtual pointer](virtual-pointer.md) and tests work. This one needs no page:

<!-- example: gestures/feed -->
```ts
import { createGestures } from 'gesture-os'

const gestures = createGestures()
gestures.on('drag', (e) => { console.log(e.phase, e.dx); return true })

gestures.pointerDown({ x: 10, y: 20 })        // pointerId 1, mouse, left button
gestures.pointerMove({ x: 60, y: 20 })        // start 50
gestures.pointerUp({ x: 60, y: 20 })          // end 50
```
<!-- /example -->

### Help tables

`describe()` lists the handlers that have an `id`, so a shortcut help built from it cannot drift from the code.

<!-- example: gestures/help -->
```ts
// only the handlers that have an `id`, sorted by type then priority
for (const { type, id, label } of gestures.describe()) {
  const row = table.appendChild(document.createElement('li'))
  row.textContent = `${type}: ${label ?? id}`
}
```
<!-- /example -->

For help across mouse, keys and hands, use [`os.describe()`](commands.md#help-tables-and-introspection).

## Complete example

A board: select with Shift to add, rename with a double click, a menu by right click, long press or two fingers, move a
shape with undo on cancel, a selection rectangle, a hold ring and settings saved in `localStorage`
([Configuration](configuration.md)).

<!-- example: gestures/complete -->
```ts
import {
  attach, createGestures, marquee, marqueeTakes, resolveConfig,
  type GestureEvent,
} from 'gesture-os'

const gestures = createGestures({
  // read at each use, so a settings page applies at once
  config: () => resolveConfig(JSON.parse(localStorage.getItem('gestures') ?? 'null')).press,
})
const detach = attach(board, gestures)

gestures.on('tap', (e) => {
  const shape = shapeAt(e.x, e.y)
  if (!e.mods.shift) selected.clear()
  if (shape) selected.add(shape.id)
  draw()
  return true
}, { id: 'select', label: 'Select (Shift adds)' })

gestures.on('doubleTap', (e) => {
  const shape = shapeAt(e.x, e.y)
  if (shape) rename(shape)
  return shape !== null
}, { id: 'rename', label: 'Double click: rename' })

const menu = (e: GestureEvent) => { openMenu(e.x, e.y); return true }
gestures.on('tap', menu, { priority: 10, id: 'menu', label: 'Right click: menu', when: { button: 'right' } })
gestures.on('hold', menu, { id: 'menu.hold', label: 'Long press: menu' })
gestures.on('multiTap', menu, { id: 'menu.fingers', label: 'Two-finger tap: menu' })

function move(e: GestureEvent): boolean {
  if (e.phase === 'start') {
    const shape = shapeAt(e.x0, e.y0)
    if (!shape) return false                    // pass it on to the rectangle
    e.data.shape = shape
    e.data.from = { x: shape.x, y: shape.y }
    return true
  }
  const shape = e.data.shape as Shape
  const from = e.data.from as { x: number; y: number }
  const back = e.phase === 'end' && e.cancelled === true
  shape.x = back ? from.x : from.x + e.dx
  shape.y = back ? from.y : from.y + e.dy
  draw()
  if (e.phase === 'end' && !back) save()
  return true
}

function rectangle(e: GestureEvent): boolean {
  const box = marquee(e)                        // leftward or Shift: takes what it touches
  if (e.phase !== 'end') { draw(box); return true }
  if (!e.cancelled && !box.empty) {
    selected.clear()
    for (const s of shapes) if (marqueeTakes(box, s)) selected.add(s.id)
  }
  draw()
  return true
}

// both drag types: a person who waits before moving gets `holdDrag`, not `drag`
for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, move, { priority: 10, id: `${type}.move`, label: 'Move a shape', when: { button: 'left' } })
  gestures.on(type, rectangle, { id: `${type}.select`, label: 'Select a rectangle', when: { button: 'left' } })
}

gestures.on('holdProgress', (e) => {
  ring.hidden = e.phase === 'end' || e.elapsed! < 150
  ring.style.translate = `${e.x0}px ${e.y0}px`
  ring.style.setProperty('--p', String(e.progress))
})

export function destroy(): void {
  gestures.cancel()
  detach()
  gestures.destroy()
}
```
<!-- /example -->

## With Mastok

| Component | What it draws |
| --- | --- |
| [`MDrag`](https://mastok.gesture-os.com/) | Drag and drop over this core: it takes your instance in its `gestures` prop. |

The canvas, its handlers and any hold ring stay yours. The Mastok version is in the "With Mastok" block under
[One instance for several blocks](#one-instance-for-several-blocks).

## Reference

### `createGestures(options?)`

| Option | Default | Meaning |
| --- | --- | --- |
| `config` | `DEFAULT_PRESS` | A `PressConfig`, or a function read at each use. |
| `now` | `performance.now` | Clock in ms. |
| `setTimer`, `clearTimer` | `setTimeout`, `clearTimeout` | Timer of the hold delay. |
| `ticker` | `requestAnimationFrame`, else 16 ms | Next-frame scheduler for `holdProgress`. |
| `actor` | none | Who the instance acts for, stamped on every event as `e.actor`. |

| Member | Meaning |
| --- | --- |
| `on(type, handler, opts?)` | Register. Returns the unsubscribe function. |
| `describe()` | `{ type, id, label, priority }[]` of the handlers with an `id`. |
| `pointerDown(input)` | `{ x, y, pointerId?, kind?, button?, mods?, target?, native?, t? }`. Defaults: 1, `'mouse'`, `'left'`, all up. |
| `pointerMove(input)`, `pointerUp(input)` | Same input; `kind` and `button` are only read at down. |
| `pointerCancel(pointerId, reason?)` | A lost pointer. Default reason `'pointercancel'`. |
| `setMods(mods)` | The keyboard changed with no pointer event. |
| `cancel(reason?)` | Cancel the active press and drags. Default `'api'`. |
| `active` | `{ type: 'drag' \| 'holdDrag' \| null, owner? }`: what is owned now, and the owner's id. |
| `busy` | `true` while a `drag` or `holdDrag` is owned. |
| `pressed(pointerId?)` | Whether a press is active (for that pointer). |
| `destroy()` | End a drag in progress (as `cancel()`), clear timers and handlers; later input is ignored. |

Handler options: `priority`, `id`, `label`, `when: { button?, kind?, mods? }`.

### Events

| Type | When | Claimable |
| --- | --- | :---: |
| `press` | The pointer went down. May return overrides. | no |
| `held` | The hold delay passed, still within tolerance. | no |
| `holdProgress` | Every frame while a press waits for its hold (`start` / `move` / `end`). | no |
| `tap` | Released within tolerance, before `clickMs`, no hold reached. | yes |
| `doubleTap` | A second close tap, instead of the second `tap`. | yes |
| `hold` | The hold was reached, then released without moving. | yes |
| `drag` | Left the tolerance before the hold delay (`start` / `move` / `end`). | at `start` |
| `holdDrag` | Left the tolerance after it (`start` / `move` / `end`). | at `start` |
| `multiTap` | A brief touch with 2+ fingers; `x` / `y` their middle. | yes |
| `multiDrag` | 2+ fingers travelling together (`start` / `move` / `end`). | at `start` |
| `cancel` | A press that was not dragging was cancelled. | no |

### The event object

| Field | Meaning |
| --- | --- |
| `type` | The event type. |
| `phase` | `'start' \| 'move' \| 'end'`: `drag`, `holdDrag`, `multiDrag`, `holdProgress`. |
| `cancelled` | On `end`: ended by a cancel. |
| `reason` | `multitouch`, `pointercancel`, `escape`, `blur`, `api` or `leave`. |
| `x`, `y` · `x0`, `y0` · `dx`, `dy` | Current position, position at down, travel (client px). |
| `t`, `t0` | Now and at down, ms. |
| `kind` · `button` | `'mouse' \| 'touch' \| 'pen'` · `'left' \| 'middle' \| 'right'`. |
| `mods` | `{ shift, ctrl, alt, meta }`, as of this event. |
| `fingers` | Touch pointers down (1 for mouse and pen); the most for `multiTap`; those of a `multiDrag`. |
| `pointerId` | The pointer's id. |
| `target` · `native` | What the adapter passed at down (the DOM target with `attach`) · the DOM event. |
| `data` | A scratch object shared by every event of one press. |
| `actor` | The instance's `actor`, when set. |
| `progress`, `elapsed`, `endReason` | `holdProgress` only: 0..1, ms since the press, why it ended. |

### `attach(el, gestures, options?)`

| Option | Default | Meaning |
| --- | --- | --- |
| `preventContextMenu` | `true` | Prevent the native menu (exceptions above). |
| `shiftNativeMenu` | `true` | Shift + right click keeps the native menu. |
| `ctrlClickIsRight` | on macOS | Ctrl + left click is `right`; `mods.ctrl` stays true. |
| `capture` | `true` | `setPointerCapture` on down. |
| `escapeCancels` · `blurCancels` | `true` | Escape · window blur cancels. |
| `filter` | none | `(ev) => false` ignores a `pointerdown`. |
| `listenCapture` | `false` | Listen in the capture phase. |
| `track` | `'element'` | `'window'` follows move and release there. |
| `window` | `globalThis.window` | The window for keys and blur. |
| `canvas` · `canvasPoint` | none | A presence canvas, and how to place the pointer in it. |

### Press settings

Keys of `PressConfig` ([Configuration](configuration.md#press)).

| Key | Default | Meaning |
| --- | --- | --- |
| `tapPx` | 5 | Movement tolerance of a click, mouse. |
| `touchFactor` | 2.4 | Multiplier for touch and pen. |
| `holdMs` | 300 | Long-press delay. |
| `clickMs` | 450 | Longest tap when no hold was reached. |
| `doubleMs` · `doublePx` | 320 · 40 | Longest gap and distance of a double tap. |
| `multiTapMs` · `multiTapPx` | 450 · 14 | Longest multi-finger tap, and the travel past which it is not one. |
| `holdPx` | `null` | Mouse tolerance of the long press. Leaving it disarms the hold: a later move is a `drag`. |
| `holdTouchPx` | `null` | The same for touch and pen; else `holdPx × touchFactor`. |
| `holdDragPx` | `null` | After `held`, distance from that point that starts a `holdDrag`. `0`: the first moved pixel. |

### Other exports

| Export | Meaning |
| --- | --- |
| `insideOf(el, pad?)` | `(x, y) => boolean` for `inside`. |
| `DEFAULT_PRESS` | The default settings. |
| `pressDown`, `pressMove`, `pressUp`, `pressTick`, `pressCancel` | The pure press machine (no DOM, no timers), for tests and ports. |
| `isDouble`, `nextDeadline`, `tolerance`, `holdTolerance` | Its helpers. |
| `GestureEvent`, `GestureType`, `Handler`, `HandlerOptions`, `PressOverrides`, `AttachOptions`, `GesturesOptions`, `PointerInput` | Types. |

Every signature is in the [API reference](https://gesture-os.com/docs/#/core).

## Rules and limits

- Several people or cursors each need their own instance:
  [Several pointers at once](virtual-pointer.md#several-pointers-at-once).
- A handler must return exactly `true` to take a gesture.
- `attach` ignores mouse buttons other than left, middle and right.

---

<div align="center">

[← Getting started](getting-started.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Virtual pointer →](virtual-pointer.md)

</div>
