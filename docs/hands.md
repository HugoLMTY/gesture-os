<div align="center">

<img src="media/brand/icons/hands.svg" width="72" alt="" />

# Hands

**A webcam, an MJPEG stream or an iPhone in a corner: hand landmarks in, named gestures out. Same priorities, same bindings as the pointer.**

<code>import { createHands, createCameraSource, createMediaPipeDetector } from 'gesture-os/hands'</code>

[Quick start](#quick-start) · [Pipeline](#the-pipeline) · [Model files](#serving-the-model-yourself) · [Sources](#sources) · [Frames](#the-common-format-handframe) · [Roles](#roles-and-the-dominant-hand) · [Poses](#poses) · [Recognizers](#recognizers-and-events) · [Bindings](#bindings-hands-as-triggers) · [Viewfinder](#the-viewfinder-a-virtual-pointer) · [Config](#config) · [API](#api-reference)

</div>

---

<p align="center">
  <img src="media/teardown-hands.png" width="49%" alt="Two hands driving a 3D view" />
  <img src="media/homesku.png" width="49%" alt="A wall screen driven by hand gestures" />
</p>

`gesture-os/hands` turns hand landmarks (21 points per hand) into events named like every other trigger:
`hand:pinchDrag`, `offhand:fist`, `hands:spread`. Handlers take them with priorities, exactly like pointer gestures,
and [`bindHands`](#bindings-hands-as-triggers) sends them to your [commands](commands.md), so "menu" can be a right
click, a long press, `Shift+F10` **or a closed fist**, in one line of JSON.

- **No display.** No HUD, no Vue, no CSS: read the state and draw your own (or use Mastok's `MHandsHud`).
- **Zero runtime dependency.** `@mediapipe/tasks-vision` (1.4.0) is an **optional** peer, imported only at the first
  start of a MediaPipe source.
- **Private by design.** No picture ever leaves the page: frames are decoded locally, given to the detector and
  dropped. Only the points travel.

## Quick start

```sh
npm install gesture-os @mediapipe/tasks-vision
```

```ts
import { createHands, createCameraSource, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

const config = resolveHandsConfig(app, prefs)                    // optional: layers with a `hands` key
const hands = createHands({ config })
hands.use('wall')                                                // enable the recognizers you need

hands.on('hand:flick', (e) => { nextPage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { tapAt(e.x, e.y); return true })
hands.on('hand:thumbupHold', () => { toggleLights(); return true })

const detector = createMediaPipeDetector({ settings: config.mediapipe })   // nothing is loaded yet
const camera = createCameraSource({ detector })
hands.attach(camera)

button.onclick = () => camera.start()                            // the module, WASM and model load here
camera.onStatus((status, error, code) => showStatus(status, code))
```

> [!IMPORTANT]
> A camera needs **https or localhost**, and the browser asks for permission. Start it from a user action. When it is
> refused, `status` is `'error'` and `errorCode` says why (see [Sources](#sources)).

## The pipeline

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

Every source produces the same `HandFrame`, and the poses are always computed by GestureOS from the points, so a
webcam, a stream on a Raspberry Pi and an iPhone over the network go through **exactly the same code**.

## Serving the model yourself

By default nothing comes from the internet: the model and the WASM are read **relative to the page**.

```sh
mkdir -p public/mediapipe
cp -r node_modules/@mediapipe/tasks-vision/wasm public/mediapipe/wasm
curl -L -o public/mediapipe/hand_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
```

| `hands.mediapipe.` | Default |
| --- | --- |
| `modelUrl` | `"mediapipe/hand_landmarker.task"` |
| `recognizerModelUrl` | `"mediapipe/gesture_recognizer.task"` (only with `recognizer: true`) |
| `wasmUrl` | `"mediapipe/wasm"` |

Google's addresses are exported as `GOOGLE_MODELS` if you accept a request to Google at run time; they are never the
default.

## Sources

All sources are `HandSource`s: `start()`, `stop()`, `status`, `error`, `errorCode`, `onFrame(fn)`, `onStatus(fn)`.
`hands.attach(source)` listens to one and cancels the gestures in progress when it stops or fails.

```ts
// a webcam: a specific camera, at most 15 detections a second
createCameraSource({ detector, deviceId, maxFps: 15 })

// an MJPEG stream (ustreamer on a Pi, an ESP32-CAM): newest picture wins, retries by itself
createMjpegSource({ url: '/camera/stream', detector, maxFps: 15 })

// points received from elsewhere (a WebSocket, a peer, an iPhone)
const net = createNetworkSource()
socket.onmessage = (m) => net.push(JSON.parse(m.data))          // a HandFrame; malformed ones are dropped
hands.attach(net); net.start()
```

| Source | Options | Notes |
| --- | --- | --- |
| `createCameraSource` | `detector`, `deviceId?`, `constraints?`, `maxFps?`, `mirror?`, `flipped?` | A camera that is gone falls back to the default one, once. Your own `constraints` are used as they are. |
| `createMjpegSource` | `url`, `detector`, `mode?` (`'fetch'` \| `'img'`), `maxFps?`, `maxWidth?` (960), `graceMs?` (3000), `stallMs?` (4000), `intervalMs?` (66, `img` mode) | No picture within `graceMs` of starting or for `stallMs` while live: `errorCode: 'stalled'`. It keeps retrying and goes `live` again by itself. |
| `createNetworkSource` | `handedness?` (`'as-reported'` \| `'swap'`), `range?` | `push(frame)` for a `HandFrame`; `pushPhone(message, now)` for an iPhone's Vision message. |

`detector` can be a function: it is called at `start`, so MediaPipe loads only then.

**Status and errors.** `status` is `'off' | 'loading' | 'connecting' | 'live' | 'error'`. `errorCode` (and the
third argument of `onStatus`) is machine-readable; translate it rather than the English `error`:

| `errorCode` | Meaning |
| --- | --- |
| `denied` | Permission refused. |
| `no-camera` | No camera on this device. |
| `busy` | Another app holds the camera. |
| `insecure` | No camera API here: needs https or localhost. |
| `disconnected` | The track ended (unplugged). |
| `no-video` | The video does not play. |
| `detector` | Hand tracking failed to load. |
| `stalled` | The MJPEG stream sends nothing. |
| `failed` | Anything else. |

**MediaPipe** (`createMediaPipeDetector({ settings })`) uses `HandLandmarker`, or `GestureRecognizer` with
`mediapipe.recognizer: true` (its label then only **confirms** a pose, from `poses.categoryScore`; the fingers decide).
The GPU delegate falls back to the CPU. A failed load can be retried. **Any other detector** is just
`{ detect(image, t) }`, which is also how you test the sources: inject a fake.

**An iPhone as the camera.** Send Vision's 21 points (and the LiDAR depth of the wrist) from the phone, then
`net.pushPhone(message, Date.now())` on the receiver: `parsePhoneHands`, `keepsHand` (palm confidence ≥ 0.3, wrist
within `DEFAULT_HAND_RANGE` 0.5–3.5 m, `parseHandRange('0.5-3.5' | 'off')`) and `frameFromPhone` are exported for a
relay that filters on its side.

## The common format: `HandFrame`

`hands.push(frame)` is the only way in. `normalizeFrame` re-reads whatever arrives and drops what is malformed.

```ts
interface HandFrame {
  t: number                 // ms, increasing
  aspect: number            // picture width / height (points are 0..1, y down)
  mirror?: boolean          // the camera faces the user: x is flipped for them (default config.mirror = true)
  hands: Hand[]             // at most two (MAX_HANDS)
  source?: string           // 'camera', 'mjpeg', 'phone'…
}
interface Hand {
  points: { x: number; y: number; z?: number }[]   // 21, MediaPipe's order
  handedness: 'left' | 'right' | null              // the USER's real hand; null = unknown
  depth?: number | null                            // wrist distance in m (LiDAR)
  score?: number
  confidence?: number[]                            // per point (Vision)
  category?: { name: string; score: number }       // GestureRecognizer label
}
```

| Points | 0 | 1–4 | 5–8 | 9–12 | 13–16 | 17–20 |
| --- | --- | --- | --- | --- | --- | --- |
| Part | wrist | thumb | index | middle | ring | little |

Each finger runs from its knuckle to its tip (5 is the index knuckle, 8 its tip).

**Handedness.** MediaPipe's labels assume a mirrored (selfie) picture; our frames are the camera's own, so the label
is **swapped** (`frameOf`, or `flipped: true` if you really feed a flipped picture). Vision's chirality (iPhone) is the
real hand and is kept. `mirror` only flips x so the user's right is the larger x; it never changes the side.

## Roles and the dominant hand

Events never say "left" or "right" in their name: they use **roles**. `hand:` is the main hand, `offhand:` the other
one, `hands:` both together. The event's `hand` field says which side acted.

`hands.dominant` (settable at runtime, or `hands.dominant` in config):

| Value | Main hand |
| --- | --- |
| `'auto'` (default) | The first hand that makes an action pose (pinch, fist, L) is elected and **stays** while tracked, and for `graceMs` (800 ms) after it left the picture. Before any election, the hand seen is provisionally main. |
| `'right'` · `'left'` | That side. |
| `'nearest'` | Ignores handedness: the hand nearest to where the previous main hand was, else the larger one. |

## Poses

One classifier (`classifyPose`) reads every hand, from distances only (never the order of y), so a turned hand reads
the same. Each pose has a score: 0.4 at the threshold, 1 with `marginFull` to spare.

| Pose | Shape |
| --- | --- |
| `open` | Every finger out. |
| `fist` | Every finger folded. |
| `pinch` | Thumb tip on index tip, the index not folded, the other fingers out ("OK"). |
| `L` | Index and thumb out, ring and little folded. |
| `point` | The index alone. |
| `thumbup` | A thumbs-up. |
| `victory` | Index and middle out (V). |
| `other` | Nothing above `minScore`. |

`hands.pose('hand')` and `hands.poses()` give the current pose of each role: `{ pose, score, since, handedness, x, y,
size, pinch, depth }`.

## Recognizers and events

`hands.use(name, options?)` enables a recognizer and returns the function that disables it. With none enabled, only
poses are read.

```ts
hands.on(trigger, handler, { priority, when: { hand: 'right' }, id, label })   // '*' = every trigger
```

A discrete event goes to the first handler (by priority) that returns `true`. A continuous one (`phase: 'start' |
'move' | 'end'`) belongs to its first taker until the end, which may be `cancelled` (`hands.cancel()`, a lost source).

| Recognizer | Events | `detail` |
| --- | --- | --- |
| *always* | `<role>:fist` · `open` · `L` · `point` · `thumbup` · `victory` | `score`. Once, when the pose is entered (`holds.poseMs`). |
| *always* | `<role>:fistHold` · `openHold` · `LHold` · `pointHold` | Once, when the pose is held still for `holds.holdMs`. |
| `view` | `<role>:pinchDrag` · `<role>:fistDrag` | Move: `dx`, `dy` (rotate, pan). |
| | `hands:grab` | Move: `grip`, `from`, `to`, `scale`, `turn` (two-hand zoom and turn). |
| | `hands:spread` | Move: `ds` (two open hands apart). |
| | `<role>:threeDrag` · `<role>:dial` | Move: `ratio` (one-hand zoom, three fingers); `at` (the C-hand lever). |
| | `hands:still` · `hands:count` | Two open hands held still; `n` fingers counted. |
| `wall` | `<role>:pinch` | A quick pinch, at `x`, `y`. |
| | `<role>:pinchHold` | A long pinch, once. |
| | `<role>:grabTap` | An open hand that closes and opens again in place: a click, at `x`, `y` (where it closed). |
| | `<role>:grabHold` | The same fist held still after it grabbed (`wall.grabHoldMs`): the secondary click, once, at `x`, `y`. That fist then drags nothing. |
| | `<role>:fistDrag` · `<role>:pinchDrag` | Move: `axis`, `offset` (pages), `steps` (vertical steps). End: `committed` (the page changed). |
| | `<role>:flick` | `direction: 'left' \| 'right'`, `page: 'next' \| 'previous'`. |
| | `<role>:thumbupHold` · `<role>:victoryHold` | A held thumbs-up / V, once. |
| | `hands:fistsHold` | Two open hands that close and hold still (`wall.fistsMs`), once, at the middle of the two. |
| `finder` (or `view`'s `aim`) | *(drives the pointer)* | See [the viewfinder](#the-viewfinder-a-virtual-pointer). |

Every `HandEvent` carries `trigger`, `role`, `gesture`, `hand`, `hands`, `t`, optional `x`, `y` (0..1, mirrored for
the user), `phase`, `cancelled`, `detail`, and `data` (shared by the phases of one gesture).

**Events are typed by trigger.** With a known trigger (`'hand:flick'`, `'hands:grab'`…), `e.detail` has that gesture's
fields, and `e.x` / `e.y` are `number` when it always has a place (poses, the wall's presses, `flick`, `fistsHold`).
`pinchDrag` and `fistDrag` come from `view` (`dx`, `dy`, no position) or `wall` (`axis`, `offset`, `steps`, a position),
so their fields are optional. `'*'` and any other string give a `HandEvent`. The types are `HandTrigger`,
`HandEventOf<'hand:pinch'>` and `HandEventHandler<'hand:pinch'>`, for a handler written apart.

```ts
hands.use('view', { modes: ['rotate', 'pan', 'zoom'] })            // limit what the 3D reader starts
hands.use('wall', {
  roles: ['hand'],                                                 // the main hand only
  context: () => ({ fist: !onGamePage, pinchDrags: onGamePage }),  // a pinch pulls the pages where a fist is a game
})

hands.on('hand:fistDrag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'move') pageTrack.offset = e.detail.offset ?? 0      // the wall's field: undefined from `view`
  if (e.phase === 'end') e.cancelled ? pageTrack.reset() : pageTrack.settle()
})
```

**The fist is a grab, and a click.** One closed hand does three things on a wall, told apart by time and travel: it
opens again in place at once, a click (`grabTap`); it stays still, the secondary click (`grabHold`, a context menu,
the back of a card); it moves after it grabbed, the drag (`fistDrag`, as before). Two closed hands held still are a
gesture of their own (`hands:fistsHold`), since one fist is taken. **Only an open hand that closes counts** for the
click and for the two fists (seen open at most `wall.grabOpenMs` before, by a hand already followed): a hand that
comes into view already closed, or a second hand resting closed, still drags as it always did and never clicks.
`fist: false` in the context turns all of it off, as it does the fist drag.

**Drawing your own HUD.** `hands.wall(role)` gives the wall state (hold rings, pinch ring, the drag, `grabHold` 0..1
while a grabbed fist waits for its hold, and a hold of kind `fists`), `hands.view` the
3D reader's mode and hold, `hands.finder` the pointer. `hands.describe()` lists the handlers with an id, for a help
table.

## Bindings: hands as triggers

```ts
import { bindHands } from 'gesture-os/hands'
bindHands(hands, os)        // { priority?, screen?, toScreen?, actor? }
```

```json
{
  "bindings": {
    "menu": ["mouse:rightClick", "touch:hold", "hand:fist"],
    "explode": ["key:E", { "trigger": "hands:spread", "map": "distance" }],
    "panel.opacity": [{ "trigger": "hand:pinchDrag", "map": "x", "gain": 2 }]
  }
}
```

`bindHands` registers one catch-all handler (`'*'`, priority `opts.priority`, default 0): an app handler above it wins,
and a trigger nobody binds falls through to lower handlers. The command input is `source: 'hand'`, `id` = the role
(each hand runs its own continuous trigger), `args` = `detail`, and `at` = the event's position times the screen size.
A [value](commands.md#values) picks one of these **absolute** measures with `map`:

| Measure | Gestures | Meaning |
| --- | --- | --- |
| `x`, `y` | `pinchDrag`, `fistDrag` (view) | Travel since the start, in picture heights, `y` up. |
| `x`, `y` | `grab` | Travel of the grip's middle. |
| `x`, `y` | any event with a position (wall, poses) | The position, 0..1, `y` up. |
| `distance` | `spread` | Change of the gap between the hands. |
| `ratio` | `threeDrag` | Zoom ratio since the start (1 at the start). |
| `scale`, `turn` | `grab` | Gap ratio, turn in radians. |
| `offset`, `steps` | wall `fistDrag` / `pinchDrag` | Page offset in pages, volume steps summed. |
| `at` | `dial` | Lever position (moves only: bind `dial` to a command, not a value). |

## The viewfinder: a virtual pointer

`hands.use('finder')` (or `view` with the `aim` mode) drives a [virtual pointer](virtual-pointer.md): pointing the L hand
at the screen moves it (the turn of the hand plus a little of its travel: `view.aimTurnX`, `aimTurnY`, `aimMove`), and
lowering the index is a **real `tap`**. Two fingers out hold Shift. Your `gestures.on('tap')` handlers receive it like
any other tap.

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'
const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: pick })
const hands = createHands({ config, pointer, screen: () => ({ width: innerWidth, height: innerHeight }) })
hands.use('finder')
```

To point at what the page already draws (buttons, layout items, panels) instead, give it an
[air pointer](virtual-pointer.md#on-the-page-the-air-pointer): the lowered index is then a `click`. When the viewfinder
stops, the pointer's `leave()` is called, so nothing stays hovered.

```ts
import { createAirPointer } from 'gesture-os'
const hands = createHands({ config, pointer: createAirPointer({ slop: 8 }) })
hands.use('finder')
```

## Config

Under `hands` in the [config file](configuration.md). `resolveHandsConfig(...layers)` reads `layer.hands`;
`checkHandsConfig(layer)` returns the warnings (finite numbers, ratios and times in range, enums, unknown keys).

| Key | Default | |
| --- | --- | --- |
| `dominant` | `"auto"` | `left`, `right`, `nearest`. |
| `graceMs` | 800 | How long a lost main hand keeps its role. |
| `mirror` | `true` | The camera faces the user. |
| `poses` | see below | The classifier. |
| `holds` | `poseMs` 120, `holdMs` 1000, `holdSlop` 0.5, `gapMs` 150 | Pose-enter and held-pose events. |
| `wall` | `minScore` 0.5, `engageMs` 300, `pinchOn` 0.3, `pinchOff` 0.55, `pinchHoldMs` 600, `grabHoldMs` 700, `grabOpenMs` 600, `fistsMs` 1000, `pageCommit` 1/3, `flickSpeed` 3, `thumbsMs` 1000, `victoryMs` 1000, `holdCooldownMs` 3000, … | The wall reader (distances in hand sizes, times in ms). |
| `view` | `pinchIn` 0.3, `pinchOut` 0.45, `aimTurnX` 0.7, `aimTurnY` 0.5, `aimMove` 0.8, `holdMs` 1000, … | The 3D view reader. |
| `mediapipe` | see [Model files](#serving-the-model-yourself); `delegate` `"auto"`, `numHands` 2, `minDetection` 0.6, `minPresence` 0.6, `minTracking` 0.5 | The detector. |

| `hands.poses.` | Default | |
| --- | ---: | --- |
| `extended` / `folded` | 1.25 / 1.05 | A finger is out above, folded below (wrist-to-tip over wrist-to-PIP). |
| `indexOut` | 0.95 | The index is not folded (a fist is not a pinch). |
| `pinchOn` / `pinchOthers` | 0.3 / 1.05 | Pinch ratio below; the other fingers' ratio above. |
| `thumbOut` / `thumbUp` | 0.6 / 0.35 | Thumb reach, and how far above the index knuckle for a thumbs-up. |
| `minScore` / `categoryScore` | 0.5 / 0.5 | Below: `other`; a GestureRecognizer label believed from here. |
| `marginFull` | 0.3 | Ratio margin that scores 1. |

Every key of `DEFAULT_WALL` and `DEFAULT_VIEW` can be set; `defaultHandsConfig()` returns a fresh, complete copy to
browse.

> [!CAUTION]
> **Every threshold is a starting point.** They come from two apps tuned on their own cameras and rooms; tests use
> drawn hands. Expose the ones that matter in a settings page (the config can be a function, read at every frame).

## Testing without a camera

Push drawn frames yourself: no MediaPipe, no DOM. `frameOf` is a 25-line helper that draws an open hand, a fist or a
pinch (copy it from [Testing](testing.md#hands-without-a-camera)):

```ts
import { frameOf } from './drawn-hand.ts'

const hands = createHands()
hands.use('wall')
const seen: string[] = []
hands.on('*', (e) => { seen.push(e.trigger); return true })

for (let t = 0; t <= 1200; t += 67) {
  const x = t < 500 ? 0.5 : 0.5 - (t - 500) / 2000           // held still, then moved to the left
  hands.push(frameOf(t, x, 0.6, 'fist'))
}
// seen includes 'hand:fist' and 'hand:fistDrag'
```

A fake detector (`{ detect: () => [{ points, label: 'Right' }] }`) tests the sources the same way.

## API reference

### `createHands(options?)` → `Hands`

```ts
interface HandsOptions {
  config?: HandsConfig | (() => HandsConfig)        // a function is read at every frame
  pointer?: VirtualPointer                          // for the finder / view's aim
  screen?: () => { width: number; height: number }  // the pointer's surface. Default the window
}
```

| `Hands` member | Description |
| --- | --- |
| `push(frame)` | Feed one frame. |
| `on(trigger, handler, opts?)` | Take events (`'*'` for all). Returns the unsubscribe function. |
| `use('view' \| 'wall' \| 'finder', opts?)` | Enable a recognizer. Returns the function that disables it. |
| `attach(source)` | Listen to a source (its loss cancels gestures). Returns the unsubscribe function. |
| `dominant` | `'auto' \| 'left' \| 'right' \| 'nearest'`, settable. |
| `pose(role)` · `poses()` | Current pose of `hand` / `offhand`, or `null`. |
| `wall(role)` · `view` · `finder` | Recognizer states for your own display. |
| `cancel()` | End owned gestures as cancelled; forget poses and the elected hand. |
| `describe()` · `bus` · `destroy()` | Introspection, the underlying bus, teardown. |

### Sources and detectors

| Export | Purpose |
| --- | --- |
| `createCameraSource(opts)` · `createMjpegSource(opts)` · `createNetworkSource(opts?)` | Sources. |
| `createSourceBase(kind)` | Build your own source (listeners and status). |
| `createMediaPipeDetector({ settings?, load?, flipped? })` | `{ detect, ready(), loaded, flipped }`. |
| `frameOf(detected, t, aspect, { flipped?, mirror?, source? })` | Detector output → `HandFrame`. |
| `normalizeFrame(value)` · `MAX_HANDS` | Read an untrusted frame. |
| `createMjpegParser()` · `partHead` · `BOUNDARY` · `MJPEG_TYPE` · `MAX_FRAME` | MJPEG on both ends (a server can produce the stream). |
| `PHONE_ASPECT` · `DEFAULT_HAND_RANGE` · `MIN_POINT_CONFIDENCE` · `parsePhoneHands` · `parseHandRange` · `keepsHand` · `frameFromPhone` · `createPhoneHandReader` | iPhone relay. |
| `swapSide(side)` | Swap a MediaPipe-style label. |

### Reading hands

| Export | Purpose |
| --- | --- |
| `classifyPose(points, aspect, cfg?)` · `summarizeHand(hand, aspect, mirror, cfg?)` · `indexOut` · `fingerRatios` · `poseOfCategory` | The classifier. |
| `createRoles(opts?)` | The main / off hand election on its own. |
| `createWallReader(cfg?)` · `createViewReader(opts?)` · `readHand` · `pinches` · `oneEuro` · `boost` | The recognizers on their own. |
| `sampleOf` · `mainHand` · `summarizeFrame` · `parseHandSample` · `noHand` | `HandSample`, a compact one-hand-plus-other format for relays. |
| `createHandBus()` · `ANY` | The event bus. |
| `bindHands(hands, os, opts?)` · `handMeasures(e, sums)` | Commands. |

### Config

`DEFAULT_HANDS`, `DEFAULT_POSES`, `DEFAULT_HOLDS`, `DEFAULT_VIEW`, `DEFAULT_WALL`, `DEFAULT_MEDIAPIPE`,
`GOOGLE_MODELS`, `defaultHandsConfig()`, `resolveHandsConfig(...layers)`, `checkHandsConfig(layer)`, and the types
`HandsConfig`, `PoseConfig`, `HoldConfig`, `ViewConfig`, `WallConfig`, `MediaPipeConfig`.

---

<div align="center">

[← Grid](grid.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Layout →](layout.md)

</div>
