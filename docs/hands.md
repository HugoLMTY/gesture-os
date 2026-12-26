<div align="center">

<img src="media/brand/icons/hands.svg" width="72" alt="" />

# Hands

**A webcam, an MJPEG stream or an iPhone in a corner: hand landmarks in, named gestures out. Same priorities, same bindings as the pointer.**

<code>import { createHands, createCameraSource, createMediaPipeDetector } from 'gesture-os/hands'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

<p align="center">
  <img src="media/teardown-hands.png" width="49%" alt="Two hands driving a 3D view" />
  <img src="media/homesku.png" width="49%" alt="A wall screen driven by hand gestures" />
</p>

`gesture-os/hands` turns 21 points per hand into triggers (`hand:pinchDrag`, `offhand:fist`, `hands:spread`) that your
handlers and [commands](commands.md) take. It draws nothing and has no runtime dependency: `@mediapipe/tasks-vision` (1.4.0) is an optional peer,
imported when a MediaPipe source first starts.

> [!NOTE]
> The fist's click and two fists need `gesture-os@next` (0.9). Typed events need 0.9.0-rc.17 or later.

## Minimal

```sh
npm install gesture-os @mediapipe/tasks-vision
mkdir -p public/mediapipe
cp -r node_modules/@mediapipe/tasks-vision/wasm public/mediapipe/wasm
curl -L -o public/mediapipe/hand_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
```

<!-- example: hands/minimal -->
```ts
import { createCameraSource, createHands, createMediaPipeDetector } from 'gesture-os/hands'

const hands = createHands()
hands.use('wall')                                             // no gesture recognizer is on by default

hands.on('hand:flick', (e) => { changePage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { pressAt(e.x, e.y); return true })      // 0..1, mirrored for the user

const camera = createCameraSource({ detector: createMediaPipeDetector() })   // nothing is loaded yet
hands.attach(camera)
startButton.addEventListener('click', () => { void camera.start() })         // module, WASM and model load here
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <div style="position: relative; height: 480px">
    <button @click="camera.start()">Start the camera</button>
    <MHandsHud :hands="hands" :source="camera" />  <!-- marks, hold rings, the camera's state -->
  </div>
</template>
```

</details>
<!-- /example -->

Your application serves the model and the WASM, read **relative to the page**. A camera needs **https or localhost**:
start it from a user action.

| `hands.mediapipe.` | Default |
| --- | --- |
| `modelUrl` | `"mediapipe/hand_landmarker.task"` |
| `recognizerModelUrl` | `"mediapipe/gesture_recognizer.task"` (read with `recognizer: true` only) |
| `wasmUrl` | `"mediapipe/wasm"` |

`GOOGLE_MODELS` holds Google's addresses, never used by default.

## Step by step

```mermaid
flowchart LR
  subgraph Sources
    C["Camera<br/><sub>getUserMedia</sub>"]
    J["MJPEG stream<br/><sub>ESP32 · Pi</sub>"]
    N["Network<br/><sub>points from a peer</sub>"]
    P["iPhone<br/><sub>Vision + LiDAR</sub>"]
  end
  C & J --> D["Detector<br/><sub>MediaPipe, or yours</sub>"]
  D --> F(["HandFrame<br/><sub>21 points × 2 hands</sub>"])
  N & P --> F
  F --> H["hands.push<br/><sub>poses · roles</sub>"]
  H --> R["Recognizers<br/><sub>view · wall · finder</sub>"]
  R --> B{{"hands.on<br/>one taker"}}
  B --> A["your handlers"]
  B --> K["bindHands → commands"]
  R -. finder .-> V["virtual pointer → tap"]
```

### Camera status and errors

Translate [`errorCode`](#status-and-error-codes), not the English `error`.

<!-- example: hands/status -->
```ts
const messages: Partial<Record<SourceErrorCode, string>> = {
  denied: 'Allow the camera in the browser settings.',
  insecure: 'The camera needs https or localhost.',
  busy: 'Another app is using the camera.',
}

camera.onStatus((status, error, code) => {
  showStatus(status === 'error' ? (code && messages[code]) ?? error ?? 'Camera unavailable' : status)
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <!-- `manage`: a click starts and stops the source; its errors unfold under the pill -->
  <MHandsChip v-model:enabled="enabled" :source="camera" :hands="hands" manage dominant />
</template>
```

</details>
<!-- /example -->

### Recognizers and events

Poses are always read; `use` enables `wall`, `view` or `finder`.

<!-- example: hands/events -->
```ts
import type { HandEventHandler } from 'gesture-os/hands'

// a handler written apart: `e.x`, `e.y` and `e.detail` are typed from the trigger
const press: HandEventHandler<'hand:pinch'> = (e) => { pressPage(e.x, e.y); return true }
hands.on('hand:pinch', press, { id: 'press', label: 'Press' })     // `id` / `label`: listed by describe()

// asked first; `false` passes the pinch on to `press`
hands.on('hand:pinch', (e) => {
  if (!dialog.open) return false
  dialog.press(e.x, e.y)
  return true
}, { priority: 10 })

hands.on('hand:fist', () => { lock(); return true }, { when: { hand: 'left' } })   // the user's left hand only

// every trigger, asked before the others; it returns nothing, so it takes none
hands.on('*', (e) => { console.info(e.trigger, e.hand, e.detail) }, { priority: 100 })
```
<!-- /example -->

A continuous gesture (`phase` `'start'`, `'move'`, `'end'`) belongs to whoever returns `true` at `'start'`.

### Pages, presses and drags: `wall`

For a screen read from a distance.

<!-- example: hands/wall -->
```ts
hands.use('wall', {
  roles: ['hand'],                                   // the main hand only; default: both
  context: () => ({ fist: !game.open, pinchDrags: game.open }),   // read at every frame
})

hands.on('hand:fistDrag', (e) => {
  if (e.phase === 'start') return true                // take it: the moves and the end follow
  if (e.phase === 'move') {
    track.follow(e.detail.offset ?? 0)                // pages since the grab, negative towards the next
    if (e.detail.steps) volume(e.detail.steps)        // a vertical drag: up is positive
  } else track.settle()                               // the end, cancelled or not: back to rest
})
// every page change: a quick swipe, or a drag released far enough (after its 'end')
hands.on('hand:flick', (e) => { track.go(e.detail.page === 'next' ? 1 : -1); return true })

// the secondary click: a long pinch, or a fist that grabbed and stayed still
hands.on('hand:pinchHold', (e) => { openMenu(e.x, e.y); return true })
hands.on('hand:grabHold', (e) => { openMenu(e.x, e.y); return true })
```
<!-- /example -->


| The hand | Event |
| --- | --- |
| Closes and opens again in place | `grabTap`, a click |
| Closes and stays still (`wall.grabHoldMs`) | `grabHold`, the secondary click; that fist then drags nothing |
| Closes and moves | `fistDrag` |
| Two close and stay still | `hands:fistsHold` |

- Clicks and two fists need an open hand that closes; one that arrives closed only drags.
- `fist: false` also turns off the fist drag. With `pinchDrags: true` there is no `pinch` or `pinchHold`.

### Which hand

Triggers name roles, not sides: `hand:` is the main one, `offhand:` the other, `hands:` both; `e.hand` is the side.

<!-- example: hands/roles -->
```ts
hands.dominant = 'right'                             // 'auto' (default) | 'left' | 'right' | 'nearest'

hands.on('offhand:fist', () => { lightsOff(); return true })     // the other hand

hands.attach(camera)
camera.onFrame(() => {                               // after `attach`, so the poses are up to date
  const main = hands.pose('hand')                    // null when no hand holds the role
  show(main ? `${main.pose} (${Math.round(main.score * 100)} %) for ${Math.round(main.since)} ms` : 'no hand')
})
```
<!-- /example -->

| `dominant` | Main hand |
| --- | --- |
| `'auto'` (default) | The first hand to make an action pose (pinch, fist, L), kept while tracked and `graceMs` after. Until then, the hand seen. |
| `'right'` · `'left'` | That side. |
| `'nearest'` | The hand nearest to where the main hand was, else the larger; sides are ignored. |

### A 3D view: `view`

<!-- example: hands/view -->
```ts
hands.use('view', { modes: ['rotate', 'zoom', 'explode', 'reset'] })     // omit `modes` for all, aiming included

let at = { dx: 0, dy: 0 }
hands.on('hand:pinchDrag', (e) => {
  if (e.phase === 'start') at = { dx: 0, dy: 0 }
  else if (e.phase === 'move') {
    const { dx = 0, dy = 0 } = e.detail               // the path since the start, in picture heights
    scene.rotate(dx - at.dx, dy - at.dy)
    at = { dx, dy }
  }
  return true
})
hands.on('hands:grab', (e) => {                       // two pinches: scale and turn since the start
  if (e.phase === 'move') scene.zoom(e.detail.scale, e.detail.turn)
  return true
})
hands.on('hands:spread', (e) => {                     // two open hands moving apart
  if (e.phase === 'move') scene.explode(e.detail.ds)
  return true
})
hands.on('hands:still', () => { scene.recenter(); return true })   // two open hands held still ('reset' mode)
```
<!-- /example -->

| `modes` | Gesture | Event |
| --- | --- | --- |
| `rotate` · `pan` | One pinch · a fist | `pinchDrag` · `fistDrag` |
| `zoom` · `explode` | Two pinches · two open hands apart | `hands:grab` · `hands:spread` |
| `dolly` · `dial` | Three fingers up, raised or lowered · a C hand turned | `threeDrag` · `dial` |
| `reset` · `project` | Two open hands held still · one open, 1 to 4 fingers on the other | `hands:still` · `hands:count` |
| `aim` | An L (the viewfinder) | drives the pointer |

### The viewfinder: a virtual pointer

The L hand aims a [virtual pointer](virtual-pointer.md), lowering the index is a real `tap`, two fingers out hold
Shift.

<!-- example: hands/finder -->
```ts
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const gestures = createGestures()
gestures.on('tap', (e) => { select(e.target); return true })   // the same handler as for a finger

const pointer = createVirtualPointer(gestures, { targetAt: pick })
const hands = createHands({ pointer, screen: () => ({ width: innerWidth, height: innerHeight }) })
hands.use('finder')
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <!-- the ring at the finder's place; a click sends a ring out of it -->
  <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
</template>
```

</details>
<!-- /example -->

To act on what the page draws instead, give it an [air pointer](virtual-pointer.md#on-the-page-the-air-pointer): the
lowered index is a `click`.

<!-- example: hands/air -->
```ts
import { createAirPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const hands = createHands({ pointer: createAirPointer({ slop: 8 }) })
hands.use('finder')                     // the L hand aims; lowering the index clicks what is under the ring
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <!-- with an air pointer the ring also names and colours the control it is over -->
  <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
</template>
```

</details>
<!-- /example -->

When the viewfinder stops, it calls the pointer's `leave()`.

### An MJPEG stream

The newest picture wins.

<!-- example: hands/mjpeg -->
```ts
import { createMediaPipeDetector, createMjpegSource } from 'gesture-os/hands'

// a stream from a Raspberry Pi (ustreamer) or an ESP32-CAM
const stream = createMjpegSource({ url: '/camera/stream', detector: createMediaPipeDetector(), maxFps: 15 })
hands.attach(stream)
void stream.start()
```
<!-- /example -->

### Points from the network, or an iPhone

<!-- example: hands/network -->
```ts
import { createNetworkSource } from 'gesture-os/hands'

const net = createNetworkSource()
hands.attach(net)
void net.start()                                     // frames pushed before this are ignored

socket.onmessage = (message) => {
  const data = JSON.parse(String(message.data))
  if (data.type === 'hands') net.pushPhone(data, Date.now())   // an iPhone's Vision message
  else net.push(data)                                 // a HandFrame; a malformed one is dropped
}
```
<!-- /example -->

`pushPhone` drops a hand with palm confidence under 0.3 or a wrist outside `DEFAULT_HAND_RANGE` (0.5–3.5 m). A relay
can do the same with `parsePhoneHands`, `parseHandRange('0.5-3.5' | 'off')`, `keepsHand` and `frameFromPhone`.

### Bindings: hands as triggers

<!-- example: hands/bind -->
```ts
import { createCommands } from 'gesture-os'
import { bindHands } from 'gesture-os/hands'

const os = createCommands({
  bindings: {
    menu: ['mouse:rightClick', 'touch:hold', 'hand:fist'],
    explode: ['key:E', { trigger: 'hands:spread', map: 'distance' }],
    'panel.opacity': [{ trigger: 'hand:pinchDrag', map: 'x', gain: 2 }],
  },
})
let opacity = 1
os.command('menu', () => { console.info('menu'); return true })
os.value('panel.opacity', { range: [0.2, 1], get: () => opacity, set: (v) => { opacity = v } })

bindHands(hands, os)                                  // { priority?, screen?, toScreen?, actor? }
```
<!-- /example -->

| Command input | |
| --- | --- |
| `source`, `id` | `'hand'`, and the role: each hand runs its own continuous trigger. |
| `args`, `at` | The `detail`; the event's position times the screen size. |
| `map` | The [measure](#measures) a [value](commands.md#values) reads. |

It is one `'*'` handler of priority 0, so yours above it wins and unbound triggers fall through.

### Config

Under `hands` in the [config file](configuration.md).

<!-- example: hands/config -->
```ts
import { checkHandsConfig, createHands, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

for (const warning of checkHandsConfig(appFile)) console.warn(warning)

let config = resolveHandsConfig(appFile, userSettings)        // defaults < app file < user
const hands = createHands({ config: () => config })            // a function: read again as frames arrive
const detector = createMediaPipeDetector({ settings: config.mediapipe })

export function applySettings(next: unknown): void {
  config = resolveHandsConfig(appFile, next)
  hands.dominant = config.dominant                             // `dominant` is read only once, at creation
}
```
<!-- /example -->

> [!CAUTION]
> Every threshold is a starting point, tuned on other cameras and rooms. Expose the ones that matter in a settings page.

### Draw the state yourself

<!-- example: hands/hud -->
```ts
camera.onFrame(() => {
  const wall = hands.wall('hand')                    // null until use('wall')
  mark.hidden = !wall?.engaged                       // engaged: the hand is followed
  if (!wall) return
  mark.style.translate = `${wall.x * innerWidth}px ${wall.y * innerHeight}px`
  mark.toggleAttribute('data-pinched', wall.pinched)
  ring.style.setProperty('--progress', String(wall.hold?.progress ?? wall.pinchHold))
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <!-- `unit` scales it for a screen read from far; `holds-off` hides the rings where a fist is a game -->
  <MHandsHud :hands="hands" :source="camera" :unit="28" :notice="notice" :holds-off="false" />
</template>
```

</details>
<!-- /example -->

Also: `hands.view`, `hands.finder`, and `hands.describe()` (handlers with an `id` or `label`, for a help table).

### A camera preview

<!-- example: hands/preview -->
```ts
const pen = canvas.getContext('2d')!

camera.onFrame((frame) => {
  pen.clearRect(0, 0, canvas.width, canvas.height)
  for (const hand of frame.hands) {
    for (const point of hand.points) {                // 0..1, not mirrored: flip x for a mirror view
      pen.fillRect((1 - point.x) * canvas.width - 2, point.y * canvas.height - 2, 4, 4)
    }
  }
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <div style="position: relative; height: 480px">
    <MFloat id="preview" title="Camera">
      <MHandsPreview :source="camera" :hands="hands" mode="Wall" />  <!-- pass `image` to draw a picture behind -->
    </MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

### Testing without a camera

Push drawn frames, with [Testing](testing.md#hands-without-a-camera)'s `frameOf`.

<!-- example: hands/fake -->
```ts
import { createHands } from 'gesture-os/hands'
import { frameOf } from '../testing/drawn-hand.ts'        // see Testing

const hands = createHands()
hands.use('wall')
const seen: string[] = []
hands.on('*', (e) => { seen.push(e.trigger) })

// one frame every 67 ms: the frames' own `t` is the only clock
for (let t = 0; t <= 1200; t += 67) {
  const x = t < 500 ? 0.5 : 0.5 - (t - 500) / 2000        // held still, then moved to the left
  hands.push(frameOf(t, x, 0.6, 'fist'))
}
console.log(seen)                                        // 'hand:fist', then 'hand:fistDrag' and 'hand:flick'
```
<!-- /example -->

## Complete example

A wall of pages with saved settings and commands shared with the keyboard.

<!-- example: hands/complete -->
```ts
import { createCommands } from 'gesture-os'
import { bindHands, createCameraSource, createHands, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

const STORE = 'app.hands.v1'
const saved = (): unknown => {
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') } catch { return {} }
}
const config = resolveHandsConfig(saved())
const hands = createHands({ config })
hands.use('wall')

// pages and presses are the app's own gestures; everything named is a command
hands.on('hand:flick', (e) => { changePage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { pressAt(e.x, e.y); return true })
const os = createCommands({ bindings: { lights: ['hand:thumbupHold', 'key:L'], play: ['hand:victoryHold', 'key:Space'] } })
let lights = false
os.command('lights', () => { lights = !lights; return true })
os.command('play', () => { console.info('play / pause'); return true })
const unbind = bindHands(hands, os)

const camera = createCameraSource({ detector: createMediaPipeDetector({ settings: config.mediapipe }), maxFps: 15 })
const detach = hands.attach(camera)
camera.onStatus((status, _error, code) => { statusLine.textContent = code ?? status })
startButton.addEventListener('click', () => { void camera.start() })

sideSelect.value = config.dominant
sideSelect.addEventListener('change', () => {
  hands.dominant = sideSelect.value === 'left' || sideSelect.value === 'right' ? sideSelect.value : 'auto'
  localStorage.setItem(STORE, JSON.stringify({ hands: { dominant: hands.dominant } }))
})

export function dispose(): void {
  camera.stop(); detach(); unbind(); hands.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
</script>

<template>
  <div style="position: relative; height: 480px">
    <MHandsChip v-model:enabled="enabled" :source="camera" :hands="hands" manage dominant @update:dominant="dominant" />
    <p>Page {{ page }}</p>
    <MFloat id="preview" title="Camera"><MHandsPreview :source="camera" :hands="hands" /></MFloat>
    <MHandsHud :hands="hands" :source="camera" :enabled="enabled" :show-source="false" :notice="notice" />
    <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

[`mastok/hands`](https://mastok.gesture-os.com/) draws hand tracking in Vue.

| Component | Draws |
| --- | --- |
| `MHandsHud` | A mark per hand, hold rings, press ripples, drag chevrons, a notice, the camera's state (a click toggles it). |
| `MHandsChip` | A status pill with the source's errors and, with `dominant`, the main-hand choice. |
| `MHandsPreview` | The 21 points per hand, over a picture you pass in. |
| `MHandsAim` | The viewfinder's ring, naming the control under an air pointer. |

You still create `hands` and handle the gestures. With Vite, put `mastok`, `mastok/hands` and `mastok/layout` in
`optimizeDeps.exclude`.

## Reference

### `createHands(options?)`

| Option | |
| --- | --- |
| `config` | `HandsConfig`, or a function returning it. Default: the defaults. |
| `pointer` | The pointer `finder` and `view`'s aim drive. |
| `screen` | `() => ({ width, height })` of its surface. Default: the window, else 1000 × 1000. |

| Member | |
| --- | --- |
| `push(frame)` | Feed one frame. |
| `on(trigger, handler, opts?)` | `'*'` for all. `opts`: `priority` (0), `when: { hand }` (by side), `id`, `label`. Returns the unsubscribe. |
| `use('view', { modes? })` | Default: every mode. |
| `use('wall', { context?, roles? })` | `context`: `{ fist?, pinchDrags? }` or a function. `roles` default both. |
| `use('finder', { pointer?, screen? })` | The viewfinder alone. |
| `attach(source)` | Push its frames; cancel gestures when it stops, fails or reconnects. Returns the unsubscribe. |
| `dominant` | `'auto'`, `'left'`, `'right'`, `'nearest'`; settable. |
| `pose(role)` · `poses()` | `{ pose, score, since, handedness, x, y, size, pinch, depth }` or `null`. |
| `wall(role)` | `{ engaged, x, y, pose, hold, drag, pinched, pinchHold, grabHold, other }` or `null`; `hold.kind` is `thumbsUp`, `victory` or `fists`. |
| `view` · `finder` | `{ mode, hold, pick }` · `{ active, x, y, two }`. |
| `cancel()` | End owned gestures as `cancelled`; forget poses and the elected hand. |
| `describe()` · `bus` · `destroy()` | Listed handlers, the event bus, teardown. |

### Events

Every event has `trigger`, `role`, `gesture`, `hand`, `hands`, `t`, `detail`, `data` (shared by the phases of one
gesture), and when they apply `x`, `y` (0..1, mirrored for the user), `phase`, `cancelled`.

| Trigger | From | When; `detail` |
| --- | --- | --- |
| `<role>:fist` `open` `L` `point` `thumbup` `victory` | always | The pose is entered (`holds.poseMs`); `score`. Has `x`, `y`. |
| `<role>:fistHold` `openHold` `LHold` `pointHold` | always | Held still for `holds.holdMs`, once. Has `x`, `y`. |
| `<role>:pinch` · `pinchHold` | `wall` | A quick pinch · a long one, once. `x`, `y`. |
| `<role>:grabTap` · `grabHold` | `wall` | The fist's click · secondary click. `x`, `y`. |
| `<role>:fistDrag` · `pinchDrag` | `wall` | Continuous, with `x`, `y`. Move: `axis`, `offset` (pages, −1..1), `steps` (volume, up positive). End: `committed`. |
| `<role>:flick` | `wall` | Every page change: quick swipe, drag released past `wall.pageCommit`, fist lost going sideways. `direction` `left`/`right`, `page` `next`/`previous`. `x`, `y`. |
| `<role>:thumbupHold` · `victoryHold` | `wall` | A held thumbs-up · V, once. `x`, `y`. |
| `hands:fistsHold` | `wall` | Two fists held (`wall.fistsMs`), once; `x`, `y` their middle. |
| `<role>:pinchDrag` · `fistDrag` | `view` | Continuous, no position. Move: `dx`, `dy` since the start, picture heights. |
| `hands:grab` | `view` | Continuous. Move: `grip`, `from`, `to`, `scale`, `turn`. |
| `hands:spread` | `view` | Continuous. Move: `ds`. |
| `<role>:threeDrag` · `dial` | `view` | Continuous. Move: `ratio` · `at`. |
| `hands:still` · `hands:count` | `view` | Once. `count`: `n`. |

Types: `HandTrigger`, `HandEventOf<'hand:pinch'>`, `HandEventHandler<'hand:pinch'>`, `HandEventMap`. Both readers emit
`pinchDrag` and `fistDrag`, so their `detail` fields are optional. `'*'` and other strings give a `HandEvent`.

### Poses

Read from distances only, so a turned hand reads the same. A score is 0.4 at the threshold, 1 with `marginFull` to
spare.

| Pose | Shape |
| --- | --- |
| `open` · `fist` | Every finger out · folded. |
| `pinch` | Thumb tip on index tip, the index not folded, the others out ("OK"). No pose event. |
| `L` | Index and thumb out, ring and little folded. |
| `point` · `victory` | The index alone · index and middle. |
| `thumbup` | A thumbs-up. |
| `other` | Nothing above `minScore`. |

### Sources

A `HandSource` has `kind`, `start()`, `stop()`, `status`, `error`, `errorCode`, `onFrame(fn)`, `onStatus(fn)` (status,
error, code).

| Source | Options |
| --- | --- |
| `createCameraSource` | `detector`, `deviceId?` (gone: the default camera), `constraints?` (used as they are), `maxFps?`, `mirror?`, `flipped?` |
| `createMjpegSource` | `url`, `detector`, `mode?` (`'fetch'`, `'img'`), `maxFps?`, `maxWidth?` 960, `graceMs?` 3000, `stallMs?` 4000, `intervalMs?` 66 (`img`), `mirror?`, `flipped?` |
| `createNetworkSource` | `handedness?` (`'as-reported'`, `'swap'`), `range?`; `push(frame)`, `pushPhone(message, now)`, both `boolean` |

A `detector` given as a function is called at `start`.

### Status and error codes

`status`: `'off'`, `'loading'`, `'connecting'`, `'live'`, `'error'`.

| `errorCode` | Meaning |
| --- | --- |
| `denied` | Permission refused. |
| `no-camera` | No camera on this device. |
| `busy` | Another app holds it. |
| `insecure` | No camera API: needs https or localhost. |
| `disconnected` | The track ended (unplugged). |
| `no-video` | The video does not play. |
| `detector` | Hand tracking failed to load. |
| `stalled` | No picture from the stream within `graceMs`, or for `stallMs`. It keeps retrying and goes `live` again. |
| `failed` | Anything else. |

| Detector | |
| --- | --- |
| `createMediaPipeDetector({ settings?, load?, flipped? })` | `HandLandmarker`; `GestureRecognizer` with `recognizer: true`, whose label only confirms a pose. GPU, else CPU. A failed load can be retried. |
| `{ detect(image, t) }` | Any detector of yours, or a fake for tests. |

### `HandFrame`

`push` is the only way in and drops what is malformed.

| Field | |
| --- | --- |
| `t` | ms, increasing; the only clock. |
| `aspect` | Picture width / height. |
| `mirror?` | The camera faces the user (default `config.mirror`). |
| `hands` | At most `MAX_HANDS` (2). |
| `source?` | A label: `camera`, `mjpeg`, `phone`… |
| `hands[].points` | 21 `{ x, y, z? }` in 0..1, y down: 0 wrist, 1–4 thumb, 5–8 index, 9–12 middle, 13–16 ring, 17–20 little, knuckle to tip. |
| `hands[].handedness` | The user's real hand, `'left'`, `'right'` or `null`. |
| `hands[].depth?` · `score?` · `confidence?` · `category?` | Wrist in m · hand score · per point (Vision) · `{ name, score }` (GestureRecognizer). |

`frameOf` swaps MediaPipe's labels, which assume a mirrored picture (`flipped` keeps them). `mirror` flips x, never
the side.

### Measures

| `map` | Gesture | Value (absolute, since the start) |
| --- | --- | --- |
| `x`, `y` | `view`'s drags | Travel in picture heights, y up. |
| `x`, `y` | `grab` | Travel of the grip's middle. |
| `x`, `y` | events with a position | The position, 0..1, y up. |
| `distance` | `spread` | Change of the gap. |
| `ratio` | `threeDrag` | Zoom ratio, 1 at the start. Its `x` and `y` stay 0: bind it with `map: 'ratio'`. |
| `scale`, `turn` | `grab` | Gap ratio; radians. |
| `offset`, `steps` | `wall`'s drags | Pages; volume steps summed. |
| `at` | `dial` | Lever position, moves only: bind it to a command, not a value. |

### Config keys

| Key | Default | |
| --- | --- | --- |
| `dominant` | `"auto"` | `left`, `right`, `nearest`. |
| `graceMs` | 800 | A lost main hand keeps its role. |
| `mirror` | `true` | The camera faces the user. |
| `holds` | `poseMs` 120, `holdMs` 1000, `holdSlop` 0.5, `gapMs` 150 | Pose and held-pose events. |
| `mediapipe` | the three addresses of [Minimal](#minimal); `recognizer` false, `delegate` `"auto"`, `numHands` 2, `minDetection` 0.6, `minPresence` 0.6, `minTracking` 0.5 | The detector. |

| `poses.` | Default | |
| --- | ---: | --- |
| `extended` / `folded` | 1.25 / 1.05 | A finger is out above, folded below (wrist-to-tip over wrist-to-PIP). |
| `indexOut` | 0.95 | The index is not folded (a fist is not a pinch). |
| `pinchOn` / `pinchOthers` | 0.3 / 1.05 | Pinch ratio below; the other fingers above. |
| `thumbOut` / `thumbUp` | 0.6 / 0.35 | Thumb reach; height above the index knuckle for a thumbs-up. |
| `minScore` / `categoryScore` | 0.5 / 0.5 | Below: `other`; a recognizer label is believed from here. |
| `marginFull` | 0.3 | Margin that scores 1. |

<details>
<summary>Every <code>wall.</code> key (distances in hand sizes, times in ms)</summary>

| Key | Default | |
| --- | ---: | --- |
| `minScore` | 0.5 | minimal pose confidence to count |
| `engageMs` | 300 | a deliberate pose for this long before the hand is followed (ignores passers-by) |
| `lostMs` | 500 | a hand missing (or a gap between samples) beyond this is lost |
| `pinchOn` | 0.3 | thumb-index over hand size under this to pinch |
| `pinchOff` | 0.55 | ... under this to stay pinched |
| `pinchMs` | 150 | a pinch must hold this long, hand still, to count |
| `pinchHoldMs` | 600 | a pinch held this much longer is a pinchHold |
| `pageTravel` | 4 | hand travel that makes a whole page |
| `pageCommit` | 1/3 | share of a page past which releasing changes page |
| `axisLock` | 0.35 | travel that fixes the axis of a drag |
| `axisRatio` | 1.3 | minimal ratio between the winning axis and the other |
| `flickSpeed` | 3 | hand sizes a second over `flickMs` |
| `flickMin` | 0.6 | ... after this much travel from the grab |
| `flickMs` | 200 | window the flick speed and heading are measured over |
| `regainMs` | 700 | a lost fist is waited for this long |
| `regainMin` | 0.8 | seen again this far to the side, the page changes |
| `headingMin` | 0.25 | lost while going sideways at least this far in `flickMs`: the page changes at once |
| `grabMs` | 300 | a fist held still this long grabs |
| `grabStep` | 0.25 | one volume step per this much vertical travel |
| `grabOpenMs` | 600 | a fist is a click (grabTap, grabHold) only when an open hand was seen at most this long before it closed; 0: any fist |
| `grabTapMs` | 120 | a fist shorter than this is not a grabTap |
| `grabHoldMs` | 700 | a fist held still this much longer after it grabbed is a grabHold |
| `grabReleaseMs` | 400 | after the fist, the open hand must be seen in place within this for a grabTap |
| `fistsMs` | 1000 | two fists held still together |
| `thumbsMs` | 1000 | thumbs-up held still |
| `victoryMs` | 1000 | V held still |
| `holdDrainMs` | 1000 | a full ring empties in this time when the pose is missing or the hand moves |
| `holdScore` | 0.7 | minimal score for a held thumbs-up or V |
| `holdCooldownMs` | 3000 | after a held pose fired, nothing fills for this long |
| `holdSlop` | 0.5 | travel tolerated since the start of a hold, a pinch or a fist |
| `poseGapMs` | 150 | a pose or score in doubt for at most this long cuts nothing |
| `aspect` | 16/9 | width / height of the image when the sample does not say |

</details>

<details>
<summary>Every <code>view.</code> key (distances in image heights, angles in degrees unless said)</summary>

| Key | Default | |
| --- | ---: | --- |
| `pinchIn` | 0.3 | thumb-index gap under this share of the palm pinches; released above `pinchOut` (hysteresis) |
| `pinchOut` | 0.45 | gap above which a pinch is released |
| `pinchOpen` | 1.1 | the other three fingers out (tip farther than the middle joint x this) to start a pinch |
| `pinchKeep` | 0.95 | ... and to keep it (a finger relaxing a little does not release; folded does) |
| `firm` | 0.36 | a pinch tighter than this drives the view; looser, the gesture disengages |
| `dead` | 0.015 | dead zone at the start of a gesture: pinching without moving does not rotate |
| `accelSlow` | 0.15 | below this speed (image heights a second) each step counts `accelLo` times |
| `accelFast` | 1.5 | above it `accelHi` times; a smooth curve between |
| `accelLo` | 0.9 | step factor at slow speed |
| `accelHi` | 2.5 | step factor at high speed |
| `curl` | 1 | fist: each tip closer to the wrist than its knuckle x this |
| `pinchFrames` | 2 | frames in a row before a pinch (or a fist) is believed |
| `openFrames` | 3 | ... before a hand is open |
| `grace` | 300 | a lost hand keeps its gesture this long (ms) |
| `graceHeld` | 600 | ... during a grab or an open pair |
| `findFar` | 1 | a lost hand is looked for up to this far (image heights); a tracked one up to 0.5 |
| `maxSpeed` | 4 | faster than this (image heights a second) a step is a tracker glitch, not a gesture |
| `thumbOut` | 0.6 | L: the thumb tip this far from the index knuckle (palm sizes) |
| `up` | 40 | a finger is up under this angle to the palm |
| `down` | 75 | ... down over this |
| `folded` | 60 | ring and little finger are folded over this |
| `aimFrames` | 3 | frames to aim (the L held), to count |
| `clickFrames` | 2 | frames with the index lowered for a click |
| `aimLeave` | 6 | frames without an L before the finder is left |
| `crookMin` | 35 | C hand: fingers curved on themselves by at least this to enter |
| `crookKeep` | 25 | ... to stay |
| `crookFold` | 80 | ... none folded into the palm over this angle |
| `leverStart` | 0.21 | the C hand does nothing before it has turned this much |
| `leverEnds` | 0.26 | fingers within this of up or down: gathered or fully exploded |
| `leverFlat` | 0.5 | pointing at the camera (axis share in the image plane under this): the lever stays where it is |
| `settleMs` | 250 | two open hands that stop this long (within `calm`) may recenter |
| `calm` | 0.02 | movement that still counts as stopped |
| `twistDead` | 0.1 | the two-hand grab only turns past this angle |
| `thumbIn` | 0.6 | counting: the thumb folded into the palm (tip near the little finger knuckle x palm) |
| `pickMs` | 700 | a finger count is held this long before `hands:count` |
| `dolly` | 2.5 | one-hand zoom: rising by an image height multiplies the distance by e^-dolly |
| `clickBack` | 90 | the click aims where the finder was this long (ms) before the finger went down |
| `aimTurnX` | 0.7 | turning the hand this much crosses the screen in width (40 degrees) |
| `aimTurnY` | 0.5 | ... in height (29 degrees) |
| `aimMove` | 0.8 | a hand crossing the image without turning moves the finder by this share of the screen |
| `aimKeep` | 1500 | an L made again within this long (ms) restarts from where the finder was, else from the middle |
| `holdMs` | 1000 | recenter: open hands held this long (ms) within `still` |
| `settle` | 180 | a gesture starts only after its pose is held this long (ms), the hand slower than `settleSpeed`, whole in the image |
| `settleSpeed` | 0.6 | a gesture starts only with the hand slower than this |
| `frameMargin` | 0.02 | a hand whose points are within this of the border (or beyond) has guessed points |
| `crookOpen` | 0.8 | C hand: thumb tip far from the index tip (palm sizes) |
| `still` | 0.05 | open hands that move less than this do not count as moving |

</details>

### Other exports

| Export | |
| --- | --- |
| `createSourceBase(kind)` | Write your own source. |
| `frameOf(detected, t, aspect, { flipped?, mirror?, source? })` · `normalizeFrame` | Detector output, or an untrusted value, to a `HandFrame`. |
| `createMjpegParser` · `partHead` · `BOUNDARY` · `MJPEG_TYPE` · `MAX_FRAME` | MJPEG on both ends. |
| `createPhoneHandReader` · `PHONE_ASPECT` · `MIN_POINT_CONFIDENCE` · `swapSide` | iPhone relay. |
| `classifyPose` · `summarizeHand` · `indexOut` · `fingerRatios` · `poseOfCategory` | The classifier. |
| `createRoles` · `createWallReader` · `createViewReader` · `readHand` · `pinches` · `oneEuro` · `boost` | Roles and recognizers on their own. |
| `sampleOf` · `mainHand` · `summarizeFrame` · `parseHandSample` · `noHand` | `HandSample`, a compact format for relays. |
| `createHandBus` · `ANY` · `handMeasures` | The bus, the measures of an event. |
| `resolveHandsConfig` · `checkHandsConfig` · `defaultHandsConfig` · `DEFAULT_HANDS` / `POSES` / `HOLDS` / `VIEW` / `WALL` / `MEDIAPIPE` | Layers read `layer.hands`; the check warns about bad values and unknown keys. |

Full signatures: [the API page](https://gesture-os.com/docs/#/hands).

## Rules and limits

- No recognizer is on by default.
- `dominant`, `graceMs` and the roles' `poses.minScore` are read once: later, set `hands.dominant`.
- `createHands` does not read `mediapipe`: pass it to the detector.
- `attach` does not start a source, and `destroy()` does not stop one.
- The camera and MJPEG sources take `flipped` from their own options, else from the detector's.
- A handler that throws is logged and skipped.
- Pictures never leave the page; only points travel.

---

<div align="center">

[← Grid](grid.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Layout →](layout.md)

</div>
