<div align="center">

<img src="media/brand/icons/gaze.svg" width="72" alt="" />

# Gaze

**Experimental. Where someone looks becomes one more pointer: a glance does nothing, a dwell presses, and the hands keep the rest.**

<code>import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'</code>

[Where it stands](#where-it-stands) · [The idea](#the-idea) · [Four concepts](#four-concepts) · [Feeding the pointer](#feeding-the-pointer) · [Recipes](#recipes) · [Sizes for an eye](#sizes-for-an-eye) · [Where the gaze comes from](#where-the-gaze-can-come-from) · [Design notes](#design-notes) · [Testing](#testing-without-a-tracker)

</div>

---

> [!WARNING]
> **This page describes an experiment, not a feature.** GestureOS ships no eye tracker and has no `gesture-os/gaze`
> entry point. What follows is a way of using pieces that do ship (the virtual pointer, `sticky` presses, the pointer
> field) with a gaze you track yourself, plus the interaction concepts we tried with it. The recipes run on 0.8 and are
> checked against the library. The numbers were tuned on a simulated eye, not on a real tracker, so read them as a
> starting point.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/readme/gaze-dark.webp">
  <img src="media/readme/gaze-light.webp" alt="Three panels. A glance crosses a tile and nothing happens, a dwell fills a ring and presses. After a dwell on a lamp, staying still toggles it and looking up raises its level. On a map, the eye chooses a pin while two hands grab, move, zoom and rotate." width="100%">
</picture></p>

> [!TIP]
> Try it without a tracker: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open
> [`/examples/gaze/`](../examples/gaze/). The mouse plays the eye, with a tremor added, and two keyboard cursors play
> the hands. The three tabs are the three recipes of this page.

## Where it stands

| | |
| --- | --- |
| **Ships today** | Everything the recipes below import: [`createVirtualPointer`](virtual-pointer.md), `sticky` and `inside` presses, `holdProgress` for the ring, `hold` and `holdDrag`, [`createPointerField`](virtual-pointer.md#several-pointers-at-once) for an eye and two hands at once, `createGauge`. |
| **Yours to bring** | The tracker (a webcam model, a dedicated device, a headset), its calibration, and the smoothing of its samples. A filter you can copy is [further down](#feeding-the-pointer). |
| **Not built** | A gaze entry point, a dwell event, a WebXR or headset adapter, anything tested with real eyes. See [what is missing](#not-built-yet). |

The concepts on this page first appeared in the GestureOS promo film, under a "concept" tag. The eye and the hands of
that film were simulated by the page, as its caption says. Nothing here was measured with a person in front of a tracker.

## The idea

A press, for GestureOS, is a position and a state. A mouse gives both. An eye gives the position for free and has no
button, so the question a gaze interface must answer is when a look becomes a press.

The answer used here is the oldest one, the dwell: the eye rests on something, the press opens, and the long-press
delay of the library becomes the dwell time. From there the usual events do the work. `holdProgress` draws the ring
that tells the person something is about to happen, `held` is the activation, and looking away before the ring is full
cancels the press, which is what makes a glance harmless.

```mermaid
flowchart LR
  T[Your tracker<br/>webcam, device, headset]:::in --> F[Filter<br/>tremor and jumps removed]:::mod
  F --> P[Virtual pointer<br/>move · down · up]:::mod
  P --> G(Gestures<br/>press · holdProgress · held · hold · holdDrag · cancel)
  G --> A[Your handlers<br/>the same as for a mouse]:::app
  classDef in fill:#1e2440,stroke:#4ade80,color:#fff
  classDef mod fill:#14233b,stroke:#60a5fa,color:#fff
  classDef app fill:#0f2d2a,stroke:#2dd4bf,color:#fff
```

Your handlers do not learn that an eye is driving. A button that opens on `held` opens the same way for a finger held
down, a pinched hand or a look that stays.

## Four concepts

### 1. A glance does nothing, a dwell opens

The eye wanders over a row of tiles all day long, and none of them may react to that. Only a look that stays fills the
tile's ring, and the tile opens when the ring is full. If the eye leaves before that, the ring empties and nothing
happened. This is the answer to what eye-tracking people call the Midas touch, where everything you look at fires.

→ recipe: [dwell to activate](#dwell-to-activate)

### 2. Dwell, then look up or down

Once the dwell has fired, the eye is "holding" the object, and where it goes next can mean something. In the living
room concept, a dwell on a lamp followed by stillness toggles it. A dwell followed by a look upwards makes it brighter,
and downwards dimmer, by as much as the eye travels. It is a long press followed by a drag, done without a hand.

→ recipe: [dwell, then look](#dwell-then-look)

### 3. The eye chooses, the hands act

An eye is fast and imprecise, a hand is slow and exact. On a map with pins, the eye dwells on a pin and its card opens.
A pinched hand taps or grabs. Two hands pan, zoom and turn the map. Each input is a pointer of its own, with its own
press, on the same handlers.

### 4. Mix and match

The same map, with the roles spelled out. Nobody has to pick a mode: whichever input arrives takes its part.

| Input | Its part |
| --- | --- |
| **Eye** | Selects a pin by dwelling on it. Dwelling on the map itself and then looking aside makes the map glide that way, like a joystick whose centre is where the eye was when the ring filled. |
| **Hand** | Pinches and holds a pin to select it and carry the map along. |
| **Second hand** | Joins the first one to zoom and rotate, while the eye is free to pick another pin. |

One rule keeps them from fighting: while a hand holds the map, the eye no longer moves it.

→ recipe: [an eye and two hands](#an-eye-and-two-hands)

## Feeding the pointer

Raw gaze is not a cursor. Even when someone stares at a point, the eye trembles and makes small jumps, and a tracker
adds its own noise on top. Two things are needed before the samples reach a pointer.

**A filter.** The One Euro filter is a good fit because it smooths hard while the eye is still and lets go when the eye
jumps to another place. It is twenty lines:

```ts
/** One Euro filter for one axis. `t` is in milliseconds. */
function oneEuro({ minCutoff = 1, beta = 0.01, dCutoff = 1 } = {}) {
  let last: { x: number; dx: number; t: number } | null = null
  const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))
  return (x: number, t: number) => {
    if (!last) { last = { x, dx: 0, t }; return x }
    const dt = Math.max((t - last.t) / 1000, 0.001)
    const dx = last.dx + alpha(dCutoff, dt) * ((x - last.x) / dt - last.dx)
    const out = last.x + alpha(minCutoff + beta * Math.abs(dx), dt) * (x - last.x)
    last = { x: out, dx, t }
    return out
  }
}
```

With `minCutoff: 0.35` and `beta: 0.004`, on positions in pixels at 60 samples a second, a tremor of 60 px comes out as
about 16 px, and a jump of 500 px is followed to within 10 px in 200 ms. Those are the values of the concept pages,
measured on generated noise.

**One function that receives every sample.** It moves the pointer and decides when to press. The recipes below are all
variations of that function.

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const eye = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })
const fx = oneEuro({ minCutoff: 0.35, beta: 0.004 }), fy = oneEuro({ minCutoff: 0.35, beta: 0.004 })

tracker.onSample(({ x, y, t }) => onGaze(fx(x, t), fy(y, t)))   // `tracker` is yours: see "Where the gaze can come from"
```

Draw two things for the person: where the pointer is (a soft dot is enough), and the ring of the target being dwelled
on. Without them a gaze interface feels like it acts on its own.

## Recipes

### Dwell to activate

Three settings do the work. `sticky` keeps the tremble of the eye from being read as a drag while the press waits.
`inside` cancels the press as soon as the eye leaves the target, with a margin so that a look at the edge still counts.
`holdMs` is the dwell time.

```ts
import { createGestures, createVirtualPointer, insideOf, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig({ press: { holdMs: 800 } }).press })
const targetAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[data-gaze]') ?? null
const eye = createVirtualPointer(gestures, { targetAt })

gestures.on('press', (e) => ({ sticky: true, inside: insideOf(e.target as Element, 24) }))

// The ring: 0 → 1 while the eye stays, back to 0 when the press ends, whatever the reason.
gestures.on('holdProgress', (e) => {
  (e.target as HTMLElement).style.setProperty('--dwell', String(e.phase === 'end' ? 0 : e.progress))
})

let done: Element | null = null      // the target that just fired: the eye must leave it before it can fire again
gestures.on('held', (e) => {
  activate(e.target as Element)
  done = e.target as Element
  eye.up()                           // release at once, so the tremble does not become a holdDrag
})

function onGaze(x: number, y: number) {
  eye.move(x, y)
  const target = targetAt(x, y)
  if (target !== done) done = null
  if (target && !done && !eye.isDown) eye.down()
}
```

A glance opens a press and cancels it a moment later (`cancel`, reason `leave`), and the ring has barely started by
then. Without `done`, a person who keeps looking at a button they just activated would activate it again every 800 ms.

### Dwell, then look

Here the press is kept after `held`, and what the eye does next decides. If it stays where it is, the press is released
and `hold` fires. If it travels, `holdDrag` starts. An eye cannot let go of a button, so the release is a rule of yours:
here, half a second of rest.

```ts
const gestures = createGestures({ config: () => resolveConfig({ press: { holdMs: 800, holdDragPx: 36 } }).press })
const eye = createVirtualPointer(gestures, { targetAt })

let rest = { x: 0, y: 0, t: 0 }, held = false, done = false
let heldY = 0                                              // where the eye was when the ring filled

// Until the dwell is over, the eye must stay on the lamp, or a glance would switch it 800 ms later.
// After it, the eye is free to travel in the room, and looking outside the room cancels.
gestures.on('press', (e) => {
  const onLamp = insideOf(e.target as Element, 24), inRoom = insideOf(room, 0)
  return { sticky: true, inside: (x, y) => (held ? inRoom : onLamp)(x, y) }
})
gestures.on('held', (e) => { held = true; heldY = e.y; rest = { ...rest, t: performance.now() } })
gestures.on('cancel', () => { held = false })

gestures.on('hold', (e) => { toggle(e.target); return true })   // dwelled, then stayed still

let from = 0
gestures.on('holdDrag', (e) => {                                // dwelled, then looked up or down
  if (e.phase === 'start') from = level(e.target)
  // 3 px of travel for one percent, and the level it had if the eye left the room
  setLevel(e.target, e.cancelled ? from : clamp(from - (e.y - heldY) / 3))
  return true
})

// When is the eye at rest? When it has not moved more than 24 px for 500 ms.
function onGaze(x: number, y: number) {
  const t = performance.now()
  eye.move(x, y)
  if (Math.hypot(x - rest.x, y - rest.y) > 24) rest = { x, y, t }   // it moved: a new rest starts here
  const target = targetAt(x, y)
  if (!target) done = false
  if (target && !done && !eye.isDown) { held = false; eye.down() }
  else if (eye.isDown && held && t - rest.t >= 500) { held = false; done = true; eye.up() }
}
```

`holdDragPx: 36` is what separates "stayed still" from "looked up": under 36 px of travel after the dwell, the release
is a `hold`. Two details are easy to get wrong. `inside` changes once the dwell has fired: before, it is the lamp, so
that a glance followed by a rest elsewhere in the room switches nothing. And the travel is measured from where the eye
was at `held`, not with `e.dy`, which counts from where the press began. For a finger those are the same place. For an
eye the press began wherever it first touched the lamp on its way in.

### An eye and two hands

Each input is an actor of one [pointer field](virtual-pointer.md#several-pointers-at-once), so each has its own press
and the handlers are written once. `e.actor` tells them apart where the roles differ.

```ts
import { createPointerField } from 'gesture-os'

type Target = { pin: Pin } | { map: true }
// pinAt and distanceTo are your map's own. Give pins a generous radius: an eye is imprecise.
const targetAt = (x: number, y: number): Target => { const pin = pinAt(x, y); return pin ? { pin } : { map: true } }
const field = createPointerField<Target>({ targetAt })

let eyeOn: Target | null = null                         // what the eye's press is on
let rest = { x: 0, y: 0, t: 0 }, held = false, done = false
let heldAt = { x: 0, y: 0 }                             // where the eye was when the ring filled

field.on('press', (e) => {
  if (e.actor !== 'eye') return                         // the hands keep the ordinary press: a pinch is their button
  const target = (eyeOn = e.target as Target), x0 = e.x, y0 = e.y
  // Until the dwell is over the eye must stay where it began: on its pin, or within 48 px on the bare map.
  const stays = (x: number, y: number) => 'pin' in target
    ? distanceTo(target.pin, x, y) <= 60
    : Math.hypot(x - x0, y - y0) <= 48 && !pinAt(x, y)
  return { sticky: true, holdMs: 800, inside: (x, y) => held || stays(x, y) }
})

field.on('held', (e) => {
  if (e.actor !== 'eye') return
  held = true; heldAt = { x: e.x, y: e.y }; rest = { ...rest, t: performance.now() }
  const target = e.target as Target
  if ('pin' in target) { select(target.pin); done = true; field.up('eye') }   // the eye chooses
})
field.on('cancel', (e) => { if (e.actor === 'eye') held = false })

let grabbing = 0
let glide: { x: number; y: number } | null = null       // read by your render loop: the map moves that way
let from = { x: 0, y: 0 }
field.on('holdDrag', (e) => {
  if (e.actor === 'eye') {                              // dwelled on the map, then looked aside
    if (e.phase === 'end') { glide = null; return true }
    const x = e.x - heldAt.x, y = e.y - heldAt.y
    glide = Math.hypot(x, y) > 36 ? { x, y } : null     // a dead zone: the tremble alone starts the drag
    return true
  }
  if (e.phase === 'start') {                            // a hand pinched, held, and now carries the map
    grabbing++; from = map.offset()
    if (eyeOn && 'map' in eyeOn) field.cancel('eye')    // the eye lets go of the map
  }
  map.moveTo(from.x + e.dx, from.y + e.dy)
  if (e.phase === 'end') grabbing--
  return true
})

// Every frame: the eye from your tracker, the hands from gesture-os/hands or any other source.
function frame(gaze: { x: number; y: number }, hands: { side: string; x: number; y: number; pinched: boolean }[]) {
  field.sync([
    { actor: 'eye', x: gaze.x, y: gaze.y },             // no `down`: the eye's press is decided just below
    ...hands.map((h) => ({ actor: h.side, x: h.x, y: h.y, down: h.pinched })),
  ])
  const t = performance.now()
  if (Math.hypot(gaze.x - rest.x, gaze.y - rest.y) > 24) { rest = { ...gaze, t }; done = false }
  const eye = field.pointers().find((p) => p.actor === 'eye')!
  const target = targetAt(gaze.x, gaze.y)
  if (!eye.isDown && !done && ('pin' in target || grabbing === 0)) { held = false; field.down('eye') }
  else if (eye.isDown && held && t - rest.t >= 1200) { held = false; done = true; field.up('eye') }
}
```

The eye still picks pins while a hand carries the map, and it only steers the map when no hand does. Its glide lasts
as long as it keeps looking aside and ends after 1.2 s of rest, a longer rest than for the lamp so that the map has time
to travel. As with the lamp, the dwell only counts while the eye stays where it began. Without that rule, an eye that
crosses a pin on its way elsewhere would select it 800 ms later, and one that travels over the map before settling on a
pin would still be pressing the map. Zooming and turning with two hands is the application's own maths on the two hand positions. For a 3D camera,
[`gesture-os/view`](view.md) already holds a scene between two points.

One field has one press configuration. If the eye and the hands need different tolerances, give the eye its own
`createGestures({ config })` and its own virtual pointer, next to a field for the hands.

## Sizes for an eye

The defaults of the library are sized for a mouse (a tap tolerance of 5 px, a hold after 300 ms). An eye needs much
more room and more time. These are the values the concept pages settled on:

| Setting | With a mouse | For an eye | Why |
| --- | --- | --- | --- |
| `holdMs` (the dwell) | 300 | 800 to 850 | Under half a second, reading a label opens it. |
| Margin of `inside` | 4 to 6 px | 24 px or more | The pointer sits a little beside what the eye believes it looks at. |
| `holdDragPx` | the tap tolerance | 36 | After the dwell, the eye settles before it stays still. |
| `tapPx`, `holdPx` without `sticky` | 5 | 70 | Only if you do not use `sticky`, which makes both irrelevant while the press waits. |
| Rest before a release | none | 450 to 650 ms | An eye has no button to let go of. |
| Target size | any | as large as the layout allows | Two small targets side by side cannot be told apart by a look. |

They assume positions in CSS pixels on a screen seen from a desk. On a wall seen from three metres, or in a headset,
think in degrees of visual angle and convert.

## Where the gaze can come from

GestureOS does not care, as long as you can call a function with `x`, `y` and a time. What exists on the web today:

- **A webcam and a model.** [WebGazer.js](https://webgazer.cs.brown.edu/) infers where a visitor looks from an ordinary
  webcam and calibrates itself from their clicks and cursor movements. It is licensed GPLv3, and its authors say updates
  are no longer guaranteed. A face landmark model that gives the iris (MediaPipe's is one) can do the same with a
  calibration of your own, typically nine points to look at. Either way the accuracy depends on the camera, the light and
  how still the head is, and big targets are not optional.
- **A dedicated tracker.** Devices with their own cameras and infrared light are far more precise. They come with their
  own SDK, usually native, so the samples reach the page through a small local bridge, the way the hands of a phone
  reach `gesture-os/hands`.
- **A headset.** WebXR has a `gaze` target ray mode for inputs that follow the eyes or the head. Some headsets do not
  hand the gaze to pages at all, for privacy: on visionOS, Safari reports nothing until the person pinches, then a
  `transient-pointer` input whose ray starts where they were looking at that moment and follows the hand afterwards
  ([WebKit's note on it](https://webkit.org/blog/15162/introducing-natural-input-for-webxr-in-apple-vision-pro/)). That
  is concept 3 built into the system: the eye chooses, the hand acts, and the page never sees the eye move. There is
  no dwell to write in that case, and a pinch maps to `down` and `up` directly.

GestureOS has no adapter for any of the three yet.

## Design notes

- **Looking is not asking.** Nothing may happen on a glance, and nothing irreversible on a dwell alone. Keep deleting,
  paying and sending behind a confirmation, or behind a hand.
- **Always show the ring.** The person must see that a dwell has started, how far it is, and that looking away stops it.
- **One activation per look.** After a target fired, wait for the eye to leave it (`done` in the recipes).
- **Leave somewhere to rest.** A screen where every region reacts is tiring. Text to read and empty space must stay inert.
- **Do not make the eye work.** Dwell, then a short look up or down, is about as much as is comfortable. Long drags,
  precise paths and anything that asks the eye to stay off its target belong to a hand.
- **Gaze is personal data.** Where someone looks says what they read, what they hesitate on and how tired they are. Keep
  the samples on the device, feed the pointer and throw them away. If they must travel (a shared cursor through
  [presence](presence.md), for instance), say so and ask first.
- **Offer another way.** Glasses, light and fatigue all break eye tracking. Every dwell target should also answer to a
  tap, a key or a hand, which costs nothing here since the handlers are the same.

## Testing without a tracker

Because the eye is a virtual pointer, a test can script it. This is how the recipes of this page were checked: a fake
clock (the one of the [testing guide](testing.md)), a function that plays positions, and assertions on what fired. Test
the glances as much as the dwells: the first version of two of these recipes passed every dwell and still fired on a
glance, which only showed when the [example page](../examples/gaze/) was built on them.

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fakeClock } from './fake-clock.ts'
import { setup } from './dwell.ts'            // the "dwell to activate" recipe, taking the clock and returning onGaze and a log

test('a glance does nothing, a dwell opens once', () => {
  const clock = fakeClock()
  const { onGaze, log } = setup(clock)

  // 200 ms over the first tile, trembling by ±14 px, then away
  for (let t = 0; t <= 200; t += 16) { clock.advance(16); onGaze(50 + (t % 32 ? 14 : -14), 10) }
  clock.advance(16); onGaze(150, 10)
  assert.deepEqual(log, [])

  // 1.5 s over the second one
  for (let t = 0; t <= 1500; t += 16) { clock.advance(16); onGaze(250 + (t % 32 ? 14 : -14), 10) }
  assert.deepEqual(log, ['open lights'])
})
```

Pass the clock to `createGestures({ now, setTimer, clearTimer })` and to `createVirtualPointer(gestures, { now })`, and
a test of two seconds of looking runs in a millisecond. In the browser, the mouse with some noise added makes a
serviceable eye for trying a layout before any tracker is plugged in.

## Not built yet

- A `gesture-os/gaze` entry point that would hold the filter, the fixation test and the rest rule of this page.
- A dwell event of its own. Today the dwell is a long press with `sticky`, which is why the recipes release by hand.
- An adapter for a tracker, for WebXR or for a headset.
- Anything measured on people: dwell times, error rates, fatigue.

If you try one of these recipes with a real tracker, the [Discussions](https://github.com/HugoLMTY/gesture-os/discussions)
are the place to say how it went.

## See also

- [Virtual pointer](virtual-pointer.md): the pointer itself, `sticky`, `createGauge`, the pointer field
- [Gestures](gestures.md#long-presses): per-press overrides, the progress ring, cancelling when the target is left
- [Hands](hands.md): the other half of concepts 3 and 4
- [Testing](testing.md): the fake clock
- [`examples/gaze/`](../examples/gaze/): the three recipes, with the mouse as the eye
- [Status and limits](status.md)

---

<div align="center"><sub><a href="README.md">← All guides</a> · <a href="virtual-pointer.md">Virtual pointer</a> · <a href="hands.md">Hands</a></sub></div>
