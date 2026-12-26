<div align="center">

<img src="media/brand/icons/configuration.svg" width="72" alt="" />

# Configuration

**Defaults, then your app's JSON file, then the user's own settings. Every layer is checked.**

<code>import { resolveConfig, checkConfig } from 'gesture-os'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

Each block reads its tunables from a layered config: delays, tolerances, thresholds. A layer only says what it changes, a
later one wins key by key, and a bad value is ignored so the layer below stays. The bindings live in the same file. The
[layout](layout.md) of buttons and docks does not: it has a spec of its own.

## Minimal

<!-- example: configuration/minimal -->
```ts
import { createGestures, attach, resolveConfig } from 'gesture-os'

const config = resolveConfig({ press: { holdMs: 500 } })   // every other key keeps its default

const gestures = createGestures({ config: config.press })
attach(canvas, gestures)
```
<!-- /example -->

## Step by step

### Three layers

```mermaid
flowchart LR
  D["Defaults"] --> A["gesture-os.config.json<br/><sub>your app</sub>"]
  A --> U["User settings<br/><sub>a settings page, localStorage</sub>"]
  U --> R(["resolveConfig(app, user)"])
```

`resolveConfig` never throws and always returns a complete, fresh object, so a hand-edited file or a stale preference
cannot leave the app without a value.

<!-- example: configuration/layers -->
```ts
import { resolveConfig } from 'gesture-os'

const appSettings = { press: { holdMs: 400, tapPx: 6 }, marquee: { crossing: 'leftward' as const } }
const userSettings = { press: { holdMs: 600 } }            // a settings page, localStorage…

const { press, marquee } = resolveConfig(appSettings, userSettings)
// press.holdMs 600, press.tapPx 6, press.doubleMs 320 (the default), marquee.crossing 'leftward'
```
<!-- /example -->

### The config file

One `gesture-os.config.json` at the root of your app. Every section is optional, and each block reads only its own.

```jsonc
{
  "press":    { "holdMs": 400, "tapPx": 6 },
  "marquee":  { "crossing": "leftward-or-shift" },
  "bindings": { "menu": ["mouse:rightClick", "touch:hold"] },
  "panels":   { "snapPx": 20 },
  "grid":     { "touchHoldMs": 250 },
  "pages":    { "idleMs": 60000 },
  "view":     { "drag": "pan" },
  "hands":    { "dominant": "right" }
}
```

| Section | Read by | Keys |
| --- | --- | --- |
| `press` | `createGestures`, every block that reads a press | [`press`](#press) |
| `marquee` | [`marquee(e, cfg)`](marquee.md) | [`marquee`](#marquee) |
| `bindings` | [`createCommands`](commands.md#bindings-in-json) | [Commands](commands.md#binding-fields) |
| `panels` | [`createPanels`](panels.md#config) | [`panels`](#panels) |
| `grid` | [`createGrid`](grid.md#config) | [`grid`](#grid) |
| `pages` | [`createPages`](pages.md#config) | [`pages`](#pages) |
| `view` | `createViewNav`, `createViewPlane` ([View](view.md)) | [`view`](#view) |
| `hands` | [`createHands`](hands.md#config) | [`hands`](#hands) |

### The Vite plugin

The plugin turns the file into the virtual module `virtual:gesture-os-config`, prints its warnings in the terminal, and
reloads the page when the file changes, appears or goes away.

<!-- example: configuration/vite -->
```ts
// vite.config.ts
import gestureOS from 'gesture-os/vite'

export default {
  plugins: [gestureOS()],                       // or gestureOS({ file: 'config/gestures.json' })
}
```
<!-- /example -->

<!-- example: configuration/virtual -->
```ts
import app from 'virtual:gesture-os-config'     // the parsed file, {} when there is none
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: resolveConfig(app).press })
```
<!-- /example -->

The module's types need one line in your `tsconfig.json`:

```json
{ "compilerOptions": { "types": ["gesture-os/virtual"] } }
```

### Without Vite

Import the JSON with your bundler or `fetch` it at start-up, then pass it on the same way. You print the warnings.

<!-- example: configuration/fetch -->
```ts
// without Vite: load the file yourself, and print its warnings yourself
import { createGestures, resolveConfig, checkConfig } from 'gesture-os'

const response = await fetch('/gesture-os.config.json')
const app = response.ok ? await response.json() : {}

for (const warning of checkConfig(app)) console.warn(`gesture-os.config.json: ${warning}`)
const gestures = createGestures({ config: resolveConfig(app).press })
```
<!-- /example -->

### Each block's section

Each block has its own resolver and checker with the same rules. The resolvers take whole layers and read their own key
in each.

<!-- example: configuration/blocks -->
```ts
import { resolvePanelsConfig, createPanels } from 'gesture-os/panels'
import { resolveGridConfig, createGrid } from 'gesture-os/grid'
import { resolvePagesConfig, createPages } from 'gesture-os/pages'
import { resolveHandsConfig, createHands } from 'gesture-os/hands'
import { resolveViewConfig } from 'gesture-os/view'

// each resolver takes the whole layers and reads its own key in every one
const panels = createPanels({ config: resolvePanelsConfig(app, userSettings) })
const grid = createGrid({ limits: { columns: 6, rows: 8 }, tiles: boardTiles, config: resolveGridConfig(app, userSettings) })
const pages = createPages({ config: resolvePagesConfig(app, userSettings) })
const hands = createHands({ config: resolveHandsConfig(app, userSettings) })
const view = resolveViewConfig(app, userSettings)          // for createViewNav({ config: view })
```
<!-- /example -->

`bindings` is merged with `resolveBindings`, which takes the sections themselves:
`resolveBindings(app.bindings, userSettings.bindings)`. See [Commands](commands.md#bindings-in-json).

### Changing values while the app runs

Gestures, panels, grid, hands and the view accept a function as their config, read at each use, so a settings page
applies at once. Pages takes a value: call `pages.configure`.

<!-- example: configuration/live -->
```ts
import { createGestures, resolveConfig } from 'gesture-os'
import { createPanels, resolvePanelsConfig } from 'gesture-os/panels'
import { createPages, resolvePagesConfig } from 'gesture-os/pages'

let user: Record<string, unknown> = {}

// a function is read at each use: nothing is created again
const gestures = createGestures({ config: () => resolveConfig(app, user).press })
const panels = createPanels({ config: () => resolvePanelsConfig(app, user) })
const pages = createPages({ config: resolvePagesConfig(app, user) })   // pages takes a value

settings.on('change', (next) => {
  user = next                                    // the next press and the next drag read it
  pages.configure(resolvePagesConfig(app, user))
})

panels.config.snapPx                             // what is in use now
pages.config.idleMs
```
<!-- /example -->

A [`press` handler](gestures.md#per-press-overrides) can also change `holdMs` and `clickMs` for one press, such as a
slower hold on a big tile.

### Checking a config at start

Checkers return readable warnings, `[]` when clean. `checkConfig` covers the section names, `press`, `marquee` and
`bindings`; each other section has its own checker. The Vite plugin runs `checkConfig` only.

<!-- example: configuration/check -->
```ts
import { checkConfig } from 'gesture-os'
import { checkPanelsConfig } from 'gesture-os/panels'
import { checkGridConfig } from 'gesture-os/grid'
import { checkPagesConfig } from 'gesture-os/pages'
import { checkHandsConfig } from 'gesture-os/hands'
import { checkViewConfig } from 'gesture-os/view'

// checkConfig: the section names, press, marquee and bindings. The others check their own section.
const checks = [checkConfig, checkPanelsConfig, checkGridConfig, checkPagesConfig, checkHandsConfig, checkViewConfig]
for (const warning of checks.flatMap((check) => check(app))) console.warn(`[config] ${warning}`)
```
<!-- /example -->

```text
unknown key "colours"
"press.holdMs" must be a finite number >= 0 (got -1); default used
unknown key "press.tapPxx"
```

Run it in a test, so that a typo in the file fails your CI instead of silently using a default.

<!-- example: configuration/test -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkConfig } from 'gesture-os'
import { checkPanelsConfig } from 'gesture-os/panels'

test('gesture-os.config.json is clean', () => {
  const app = JSON.parse(readFileSync('gesture-os.config.json', 'utf8'))
  assert.deepEqual([...checkConfig(app), ...checkPanelsConfig(app)], [])
})
```
<!-- /example -->

## Complete example

The app's file from the Vite module, the user's settings from `localStorage`, warnings, and live changes for gestures,
panels and commands.

<!-- example: configuration/complete -->
```ts
import app from 'virtual:gesture-os-config'
import { createGestures, attach, createCommands, resolveConfig, resolveBindings, checkConfig } from 'gesture-os'
import { createPanels, resolvePanelsConfig, checkPanelsConfig } from 'gesture-os/panels'

const defaults = { menu: ['mouse:rightClick', 'touch:hold'] }
let user: Record<string, unknown> = {}
try { user = JSON.parse(localStorage.getItem('settings') ?? '{}') } catch { /* a damaged preference */ }

// the plugin already prints the app file's warnings in the terminal; this is for the user's own
for (const warning of [...checkConfig(user), ...checkPanelsConfig(user)]) console.warn(warning)

let core = resolveConfig(app, user as object)
let panelsConfig = resolvePanelsConfig(app, user)
let bindings = resolveBindings(defaults, app.bindings, user.bindings as never)

const gestures = createGestures({ config: () => core.press })
attach(canvas, gestures)
const panels = createPanels({ config: () => panelsConfig, press: () => core.press })
const os = createCommands({ gestures, bindings: () => bindings })

openSettings((next) => {
  user = next
  localStorage.setItem('settings', JSON.stringify(user))
  core = resolveConfig(app, user as object)                  // read at the next use
  panelsConfig = resolvePanelsConfig(app, user)
  bindings = resolveBindings(defaults, app.bindings, user.bindings as never)
})
```
<!-- /example -->

## Reference

All values are numbers of 0 or more unless said; times in milliseconds, distances in CSS pixels.

### `press`

| Key | Default | Meaning |
| --- | ---: | --- |
| `tapPx` | `5` | Movement tolerance of a tap for a mouse. Leaving it forbids the tap |
| `touchFactor` | `2.4` | Multiplies every tolerance for touch and pen (`5 × 2.4 = 12 px`) |
| `clickMs` | `450` | A later release is not a tap (it may still be a `hold`) |
| `holdMs` | `300` | Delay before `held`: a long press |
| `doubleMs` | `320` | Maximum gap between two taps of a `doubleTap` |
| `doublePx` | `40` | Maximum distance between them |
| `multiTapMs` | `450` | Window to put several fingers down for a `multiTap` |
| `multiTapPx` | `14` | Tolerance of each finger; past it, fingers travelling together are a `multiDrag` |
| `holdPx` | `null` | Tolerance of the long press for a mouse. `null`: `tapPx` |
| `holdTouchPx` | `null` | For touch and pen. `null`: `holdPx × touchFactor` if `holdPx` is set, else `tapPx × touchFactor` |
| `holdDragPx` | `null` | After `held`, a `holdDrag` starts past this distance from where `held` fired (`0`: the first moved pixel). `null`: leaving the tap tolerance from the press origin |

Leaving the tap tolerance forbids the tap. Leaving the hold tolerance disarms the hold (the ring stops with
`endReason: 'disarmed'`). A `drag` starts past `tapPx` once the hold is disarmed, or past the hold tolerance. So this
lets a finger tremble during a long press while a tap must stay clean:

```json
{ "press": { "tapPx": 5, "holdTouchPx": 24, "holdDragPx": 8 } }
```

### `marquee`

| Key | Default | Meaning |
| --- | --- | --- |
| `crossing` | `"leftward-or-shift"` | When the rectangle takes what it touches instead of what is entirely inside: `leftward-or-shift` (drawn right to left, or Shift held), `leftward`, `shift`, `never`, `always` |
| `minPx` | `1` | Under this size in both width and height, the rectangle is `empty` and takes nothing |

### `panels`

`dragPx`, `obstaclePassPx` and `escapeMs` accept `null`.

| Key | Default | Meaning |
| --- | ---: | --- |
| `margin` | `8` | Gap kept between a panel and the host's edge |
| `snapPx` | `16` | Edge snapping distance at the end of a drag |
| `obstaclePassPx` | `48` | How far a drag pushes into an obstacle before the panel goes behind it; `null`: never |
| `gap` | `8` | Space between automatically placed panels |
| `cascadePx` | `24` | Cascade offset when nothing fits |
| `dragPx` | `null` | Drag threshold on the title bar; `null`: `press.tapPx` |
| `keyStep` | `10` | Keyboard move and resize step |
| `keyFastFactor` | `4` | Step multiplier with Shift |
| `minOpacity` | `0.4` | Lowest opacity, at most 1 |
| `opacityStep` | `0.05` | Opacity step |
| `minWidth` | `120` | Floor of a stored width |
| `minHeight` | `96` | Floor of a stored height |
| `maxSize` | `4000` | Ceiling of a stored size |
| `resizeHeightPx` | `6` | Vertical travel before a resize also changes the height |
| `zBase` | `0` | Panels stack from `zBase + 1` to `zBase + n` |
| `animateMs` | `240` | Duration of the position and size transition |
| `escapeMs` | `400` | Escape again within this time: twice collapses the panels, three times closes those the app can reopen; `null`: off |

### `grid`

| Key | Default | Meaning |
| --- | ---: | --- |
| `gap` | `8` | Space between two cells |
| `dragPx` | `6` | Movement before a press becomes a drag; `null`: `press.tapPx` |
| `touchHoldMs` | `220` | A finger stays still this long on a tile before it follows (else the page scrolls) |
| `edgeScrollZone` | `72` | Distance from the scroller's edge where a drag scrolls it |
| `edgeScrollSpeed` | `18` | Pixels per frame |
| `placeMargin` | `24` | A tray drag counts as over the grid up to this far outside it |
| `clickGuardMs` | `350` | The browser's click after a drag is swallowed this long |

### `pages`

| Key | Default | Meaning |
| --- | ---: | --- |
| `loop` | `true` | `next()` after the last page goes to the first. A drag never loops |
| `idleMs` | `null` | Without `touch()` this long, go to `idlePage`; `null` or `0`: never |
| `idlePage` | `null` | `null`: the first page shown; else a page id |
| `idleInApp` | `false` | `false`: with `apps` given, the idle return waits while an app is in front |
| `dragPx` | `12` | Movement along the axis before a page drag |
| `dragShare` | `0.12` | Share of a page to pass to change page (0 to 1) |
| `flickSpeed` | `0.5` | Pages per second; a faster release changes page whatever the distance |
| `edgeResistance` | `0.3` | Past the first or last page the track follows by this share (0 to 1) |

### `view`

| Key | Default | Meaning |
| --- | ---: | --- |
| `drag` | `'rotate'` | What a left drag or one finger does (`rotate`, `pan`); right or middle drag, Shift + drag and a swapped press do the other |
| `rotateTurns` | `1` | Turns for a drag across the element's height |
| `minPolarDeg` | `1` | Closest to looking straight down, degrees |
| `maxPolarDeg` | `179` | Closest to looking straight up |
| `inertiaMs` | `140` | Coasting time constant after release; `0`: stops at once |
| `wheelMs` | `90` | A mouse wheel notch eases over this; trackpad deltas follow at once |
| `wheelStep` | `25` | `deltaY` of one ×0.95 zoom step |
| `pinchGain` | `8` | A trackpad pinch zooms this many times a wheel's `deltaY` |
| `padScroll` | `'zoom'` | Two-finger trackpad scroll: `zoom` or `pan` |
| `elevateRate` | `0.0015` | Shift + wheel raises the view by `deltaY × distance ×` this |
| `twoFingers` | `'pin'` | `pin` (move, turn, pinch at once), `zoom-pan` (no turn), `off` (the app handles them) |
| `pinKMin` | `0.3` | Smallest two-finger scale applied in one move |
| `pinKMax` | `3` | Largest |
| `grazingDeg` | `13` | Below this angle over the horizon, two fingers hold a plane facing the camera |
| `idleMs` | `250` | A wheel event after this long starts a new gesture, with a new anchor |

### `hands`

| Key | Default | Meaning |
| --- | ---: | --- |
| `dominant` | `'auto'` | Main hand: `auto` (the first to pinch, fist or L), `left`, `right`, `nearest` (nearest to the previous main hand, else the largest) |
| `graceMs` | `800` | The main hand stays main this long after it left the picture |
| `mirror` | `true` | Cameras face the person |

The thresholds are first guesses to tune in front of your screen. Ratios and travels of the classifier and the wall
recognizer are in hand sizes, those of the view recognizer in image heights.

<details>
<summary>`hands.poses`: the pose classifier</summary>

| Key | Default | Meaning |
| --- | ---: | --- |
| `extended` | `1.25` | A finger at or above this ratio is out |
| `folded` | `1.05` | At most this is folded; in between is undecided |
| `indexOut` | `0.95` | The index counts as not folded above this |
| `marginFull` | `0.3` | How far past its threshold the least clear finger must be for a score of 1 |
| `thumbOut` | `0.6` | Thumb tip this far from the index knuckle is out |
| `thumbUp` | `0.35` | …and this far above it: thumbs-up |
| `pinchOn` | `0.3` | Thumb tip to index tip under this: pinch |
| `pinchOthers` | `1.05` | A pinch also needs the other three fingers this far out (0: not required) |
| `minScore` | `0.5` | Below it, roles and held poses do not trust a pose |
| `categoryScore` | `0.5` | A recognizer category below this does not override the fingers |

</details>

<details>
<summary>`hands.holds`: held poses</summary>

| Key | Default | Meaning |
| --- | ---: | --- |
| `poseMs` | `120` | A pose stays this long before `<role>:<pose>` is emitted |
| `holdMs` | `1000` | A pose held still this long emits `<role>:<pose>Hold`, once |
| `holdSlop` | `0.5` | Travel tolerated during a hold, in hand sizes |
| `gapMs` | `150` | A pose missing up to this long does not restart a hold |

</details>

<details>
<summary>`hands.view`: the view recognizer</summary>

| Key | Default | Meaning |
| --- | ---: | --- |
| `pinchIn` | `0.3` | Thumb-index gap under this share of the palm pinches |
| `pinchOut` | `0.45` | …released above this |
| `pinchOpen` | `1.1` | The other three fingers out to start a pinch |
| `pinchKeep` | `0.95` | …and to keep it |
| `firm` | `0.36` | A pinch tighter than this drives the view |
| `dead` | `0.015` | Dead zone at the start of a gesture |
| `accelSlow` | `0.15` | Below this speed (image heights/s) a step counts `accelLo` times |
| `accelFast` | `1.5` | Above this, `accelHi` times |
| `accelLo` | `0.9` | Gain of a slow step |
| `accelHi` | `2.5` | Gain of a fast step |
| `curl` | `1` | Fist: each tip closer to the wrist than its knuckle × this |
| `pinchFrames` | `2` | Frames before a pinch or fist is believed |
| `openFrames` | `3` | Frames before a hand is open |
| `grace` | `300` | A lost hand keeps its gesture this long (ms) |
| `graceHeld` | `600` | …during a grab or an open pair |
| `findFar` | `1` | A lost hand is looked for this far (image heights); a tracked one up to 0.5 |
| `maxSpeed` | `4` | A faster step (image heights/s) is a tracker glitch |
| `thumbOut` | `0.6` | L pose: thumb tip this far from the index knuckle |
| `up` | `40` | A finger is up under this angle to the palm (degrees) |
| `down` | `75` | …down over this |
| `folded` | `60` | Ring and little finger folded over this angle |
| `aimFrames` | `3` | Frames of L held before aiming |
| `clickFrames` | `2` | Frames with the index lowered for a click |
| `aimLeave` | `6` | Frames without an L before the finder is left |
| `crookMin` | `35` | C hand: fingers curved at least this much to enter (degrees) |
| `crookKeep` | `25` | …to stay |
| `crookFold` | `80` | …none folded into the palm over this angle |
| `leverStart` | `0.21` | C hand: turn (rad) before it does anything |
| `leverEnds` | `0.26` | Within this of up or down (rad): gathered or fully exploded |
| `leverFlat` | `0.5` | Pointing at the camera under this axis share: the lever stays |
| `settleMs` | `250` | Two open hands still this long may recenter |
| `calm` | `0.02` | Movement under this counts as stopped |
| `twistDead` | `0.1` | Two-hand grab turns only past this angle (rad) |
| `thumbIn` | `0.6` | Counting: thumb folded into the palm |
| `pickMs` | `700` | A number of fingers held this long picks it |
| `dolly` | `2.5` | One-hand zoom: rising by an image height multiplies distance by e^-dolly |
| `clickBack` | `90` | A click aims where the finder was this long before the finger went down (ms) |
| `aimTurnX` | `0.7` | Hand turn (rad) that crosses the screen width |
| `aimTurnY` | `0.5` | …the screen height |
| `aimMove` | `0.8` | Share of the screen a hand crosses without turning |
| `aimKeep` | `1500` | An L made again within this time restarts from the finder’s place (ms) |
| `holdMs` | `1000` | Open hands held this long recenter (ms) |
| `settle` | `180` | A pose is held this long before its gesture starts (ms) |
| `settleSpeed` | `0.6` | …with the hand slower than this |
| `frameMargin` | `0.02` | Points this close to the border are guesses |
| `crookOpen` | `0.8` | C hand: thumb tip far from index tip (palm sizes) |
| `still` | `0.05` | Open hands moving less than this are still |

</details>

<details>
<summary>`hands.wall`: the wall recognizer</summary>

| Key | Default | Meaning |
| --- | ---: | --- |
| `minScore` | `0.5` | Minimal pose confidence |
| `engageMs` | `300` | A pose held this long before the hand is followed |
| `lostMs` | `500` | A hand missing this long is lost |
| `pinchOn` | `0.3` | Thumb-index over hand size under this: pinch |
| `pinchOff` | `0.55` | …under this to stay pinched |
| `pinchMs` | `150` | A pinch holds this long, hand still, to count |
| `pinchHoldMs` | `600` | Held this much longer: `pinchHold` |
| `pageTravel` | `4` | Hand travel that makes a whole page |
| `pageCommit` | `1 / 3` | Share of a page past which releasing changes page |
| `axisLock` | `0.35` | Travel that fixes the axis of a drag |
| `axisRatio` | `1.3` | Minimal ratio between the winning axis and the other |
| `flickSpeed` | `3` | Flick speed, hand sizes/s over `flickMs` |
| `flickMin` | `0.6` | …after this travel from the grab |
| `flickMs` | `200` | Window of the flick speed |
| `regainMs` | `700` | A lost fist is waited for this long |
| `regainMin` | `0.8` | Seen again this far to the side: the page changes |
| `headingMin` | `0.25` | Lost while going sideways this far: the page changes at once |
| `grabMs` | `300` | A fist held still this long grabs |
| `grabStep` | `0.25` | Vertical travel per volume step |
| `thumbsMs` | `1000` | Thumbs-up held still |
| `victoryMs` | `1000` | V held still |
| `grabOpenMs` | `600` | A fist is a click only if an open hand was seen this long before (0: any) |
| `grabTapMs` | `120` | A shorter fist is not a `grabTap` |
| `grabHoldMs` | `700` | Held still this much longer after grabbing: `grabHold` |
| `grabReleaseMs` | `400` | The open hand must be seen within this for a `grabTap` |
| `fistsMs` | `1000` | Two fists held still together |
| `holdDrainMs` | `1000` | A full ring empties in this time |
| `holdScore` | `0.7` | Minimal score for a held thumbs-up or V |
| `holdCooldownMs` | `3000` | After a held pose fired, nothing fills this long |
| `holdSlop` | `0.5` | Travel tolerated in a hold, pinch or fist |
| `poseGapMs` | `150` | A pose in doubt this long cuts nothing |
| `aspect` | `16 / 9` | Image width / height when the sample does not say |

</details>

<details>
<summary>`hands.mediapipe`: the detector</summary>

| Key | Default | Meaning |
| --- | ---: | --- |
| `modelUrl` | `'mediapipe/hand_landmarker.task'` | The hand model, served by the app |
| `recognizerModelUrl` | `'mediapipe/gesture_recognizer.task'` | Read only when `recognizer` is true |
| `wasmUrl` | `'mediapipe/wasm'` | Folder of the WASM files |
| `recognizer` | `false` | Use GestureRecognizer (adds pose labels) |
| `delegate` | `'auto'` | `auto`, `GPU` or `CPU`; `auto` falls back to the CPU |
| `numHands` | `2` | 1 or 2 |
| `minDetection` | `0.6` | 0 to 1 |
| `minPresence` | `0.6` | 0 to 1 |
| `minTracking` | `0.5` | 0 to 1 |

</details>

`defaultHandsConfig()` returns a fresh copy of the defaults. `GOOGLE_MODELS.handLandmarker` and
`.gestureRecognizer` are Google's addresses of the models, for an app that accepts the request.

### Functions and types

| Export | From | Meaning |
| --- | --- | --- |
| `resolveConfig(...layers)` / `checkConfig(layer)` | `gesture-os` | `{ press, marquee }`; warnings |
| `resolveBindings(...layers)` / `checkBindings(layer)` | `gesture-os` | [`Bindings`](commands.md#binding-fields) |
| `resolvePanelsConfig` / `checkPanelsConfig` | `gesture-os/panels` | `PanelsConfig` |
| `resolveGridConfig` / `checkGridConfig` | `gesture-os/grid` | `GridConfig` |
| `resolvePagesConfig` / `checkPagesConfig` | `gesture-os/pages` | `PagesConfig` |
| `resolveViewConfig` / `checkViewConfig` | `gesture-os/view` | `ViewConfig` |
| `resolveHandsConfig` / `checkHandsConfig` | `gesture-os/hands` | `HandsConfig` |
| `DEFAULT_PRESS`, `DEFAULT_MARQUEE`, `DEFAULT_CONFIG`, `DEFAULT_BINDINGS` | `gesture-os` | Frozen defaults; `DEFAULT_BINDINGS` is `{}` |
| `GestureOSConfig`, `PressConfig`, `MarqueeConfig`, `Crossing`, `DeepPartial` | `gesture-os` | Types; `GestureKitConfig` is the deprecated old name of `GestureOSConfig` |

### The Vite plugin: `gesture-os/vite`

| Item | Meaning |
| --- | --- |
| `gestureOS({ file })` | `file` is relative to the Vite root; default `gesture-os.config.json` |
| `virtual:gesture-os-config` | The parsed file as `default`; `{}` when missing, not valid JSON or not an object |
| Warnings | Prefixed `[GestureOS] <file>:` |
| `gesture-os/virtual` | Types of the virtual module |

The plugin does not depend on the `vite` package. Generated reference: <https://gesture-os.com/docs/#/core> and
<https://gesture-os.com/docs/#/vite>

## Rules and limits

- A key that is missing, of the wrong type, not finite or negative is ignored, and the layer below is kept. `null` is a
  value only where the reference says so.
- `resolveConfig` ignores `bindings`, `panels`, `grid`, `pages`, `view` and `hands`; the virtual module passes them
  through untouched.
- Unknown top-level keys and unknown keys in a section are warnings, never errors.
- The types of `gesture-os/virtual` do not declare `view`: read it as `(app as { view?: unknown }).view`, or pass the
  whole `app` to `resolveViewConfig`.

---

<div align="center">

[← Virtual pointer](virtual-pointer.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Commands →](commands.md)

</div>
