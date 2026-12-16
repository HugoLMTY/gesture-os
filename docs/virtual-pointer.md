<div align="center">

<img src="media/brand/icons/virtual-pointer.svg" width="72" alt="" />

# Virtual pointer

**Anything with a position and a "press" can drive GestureOS: a game character, a gamepad, a hand, the eyes.**

<code>import { createVirtualPointer } from 'gesture-os'</code>

[Quick start](#quick-start) · [Game character](#a-game-character-as-the-cursor) · [Gamepad](#a-gamepad-cursor) · [Hands](#a-hand-as-the-cursor) · [Gaze](#gaze-concept) · [Holding without a button](#holding-without-a-button) · [API](#api-reference)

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
<td align="center"><sub>Gaze (concept): a fixation presses, the kit's hold delay and ring do the rest.</sub></td>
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
  virtual pointer. GestureOS has no two-pointer gestures yet.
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

## Gaze (concept)

Replace the character by where the eye looks: a fixation presses the virtual pointer, and the kit's hold delay,
progress ring and hold + drag do the rest. Looking away before the hold cancels it (return `{ inside }` from a `press`
handler, see [Gestures › cancel when leaving the target](gestures.md#cancel-when-leaving-the-target)).

```ts
const pointer = createVirtualPointer(gestures, { targetAt: pick })
const smooth = oneEuro()                                  // your filter: raw gaze is noisy

eyeTracker.on('sample', ({ x, y }) => {
  const p = smooth(x, y)
  pointer.move(p.x, p.y)
})
eyeTracker.on('fixationStart', () => pointer.down())
eyeTracker.on('fixationEnd', () => pointer.up())

gestures.on('press', (e) => ({ inside: insideOf(e.target as Element, 12) }))  // looking away cancels
```

> [!NOTE]
> The gaze pages of the demo are concepts, not a shipped feature. The two-hand pan / zoom / rotate seen next to the
> gaze is the example's own maths, built from two `Gestures` instances.

## Holding without a button

A hand or gaze cursor has no button, and it never stands still: it trembles. Three pieces make "stay on a target to
activate it" work with the usual events, no extra event type:

- **`sticky`**, returned from a `press` handler: while the press waits for its hold, moving neither disarms the hold nor
  starts a drag. The hold fires at `holdMs` wherever the cursor is. A move past the tap tolerance still forbids the tap.
  After the hold nothing changes (`holdDrag` follows the usual rules). `sticky` only matters with a `holdMs` that is not null.
- **`inside`**, as always: a move out of the target cancels the press with the reason `leave`. `sticky` + `inside`
  replaces a huge `holdPx`.
- **`createGauge({ fillMs, drainMs })`**: a pure 0..1 gauge. It fills while at least one id holds it, drains when nobody
  does, never faster with more holders, and has no timer: it advances when read.

```ts
import { createGestures, createVirtualPointer, createGauge, insideOf } from 'gesture-os'

const gestures = createGestures()
const cursor = createVirtualPointer(gestures)
const gauge = createGauge({ fillMs: 800, drainMs: 400 })   // one per target

gestures.on('press', (e) => ({ sticky: true, holdMs: 800, inside: insideOf(e.target as Element, 6) }))
gestures.on('press', () => gauge.hold('hand'))
gestures.on('cancel', () => gauge.release('hand'))          // left the target, or any other cancel
gestures.on('hold', () => { gauge.release('hand'); activate() })
gestures.on('tap', () => gauge.release('hand'))
gauge.on('full', () => ring.classList.add('done'))
gauge.on('empty', () => ring.classList.remove('done'))

const frame = () => { ring.style.setProperty('--p', String(gauge.read())); requestAnimationFrame(frame) }

// The tracker drives the cursor: cursor.move(x, y); cursor.down() when it lands on a target; cursor.up() when it leaves.
```

The gauge does not know `Gestures`: your code connects them, so several cursors can hold the same gauge (each with its
own id) and a ring can fade out after a release instead of snapping back to zero.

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

---

<div align="center">

[← Gestures](gestures.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Configuration →](configuration.md)

</div>
