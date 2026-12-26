<div align="center">

<img src="media/brand/icons/configuration.svg" width="72" alt="" />

# Configuration

**Defaults, then your app's JSON file, then the user's own settings. Every layer is checked, none can break the app.**

<code>import { resolveConfig, checkConfig } from 'gesture-os'</code>

[Layers](#three-layers) · [The file](#the-config-file) · [Vite plugin](#the-vite-plugin) · [Live settings](#live-settings) · [press](#press) · [marquee](#marquee) · [Other sections](#other-sections) · [Validation](#validation) · [API](#api-reference)

</div>

---

## Three layers

```mermaid
flowchart LR
  D["Defaults<br/><sub>DEFAULT_PRESS, DEFAULT_MARQUEE…</sub>"] --> A["gesture-os.config.json<br/><sub>your app, hot reloaded</sub>"]
  A --> U["User settings<br/><sub>a settings page, localStorage…</sub>"]
  U --> R(["resolveConfig(app, user)"])
```

Each layer only says what it changes. A later layer wins key by key; a key that is missing, of the wrong type, not
finite or negative is ignored and the layer below is kept. `resolveConfig` **never throws** and always returns a
complete, fresh object, so a hand-edited file or a stale preference can never leave the app without a value.

## The config file

One JSON file at the root of your app, `gesture-os.config.json`. Every section is optional, and each module reads only
its own.

```jsonc
{
  "press":    { "holdMs": 400, "tapPx": 6 },             // the press machine (this page)
  "marquee":  { "crossing": "leftward-or-shift" },       // the selection rectangle (this page)
  "bindings": { "menu": ["mouse:right", "touch:hold"] }, // which triggers call which command
  "panels":   { "snapPx": 20 },                          // floating panels
  "grid":     { "touchHoldMs": 250 },                    // tile grid
  "pages":    { "idleMs": 60000 },                       // pages and their idle return
  "hands":    { "dominant": "right" }                    // hand tracking
}
```

| Section | Read by | Guide |
| --- | --- | --- |
| `press` | `createGestures`, every module that reads a press | [below](#press) |
| `marquee` | `marquee(e, cfg)` | [below](#marquee) · [Selection rectangle](marquee.md) |
| `bindings` | `createCommands` (`resolveBindings` to merge layers) | [Commands › bindings in JSON](commands.md#bindings-in-json) |
| `panels` | `createPanels` through `resolvePanelsConfig` | [Panels › config](panels.md#config) |
| `grid` | `createGrid` through `resolveGridConfig` | [Grid › config](grid.md#config) |
| `pages` | `createPages` through `resolvePagesConfig` | [Pages › config](pages.md#config) |
| `hands` | `createHands` through `resolveHandsConfig` | [Hands › config](hands.md#config) |

The layout of buttons and docks is **not** in this file: it is a spec of its own, see [Layout](layout.md).

## The Vite plugin

The plugin turns the file into a virtual module, logs its warnings in the terminal, and reloads the page when the file
changes, appears or goes away. It has no dependency on the `vite` package.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import gestureOS from 'gesture-os/vite'

export default defineConfig({
  plugins: [gestureOS()],                       // or gestureOS({ file: 'config/gestures.json' })
})
```

```ts
// your app
import app from 'virtual:gesture-os-config'    // {} when the file is missing
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig(app, userPrefs).press })
```

Add the module declaration to your `tsconfig.json`:

```json
{ "compilerOptions": { "types": ["gesture-os/virtual"] } }
```

> [!TIP]
> **Without Vite**, import the JSON with your bundler (`import app from './gesture-os.config.json'`) or `fetch` it at
> start-up, then pass it to `resolveConfig` the same way. Call `checkConfig(app)` yourself to see the warnings.

## Live settings

Every module that takes a config also takes **a function**, read at each use. Pass a function and a settings page can
change a delay or a tolerance while the app runs, with no re-creation:

```ts
let prefs = loadPrefs()                                    // e.g. { press: { holdMs: 500 } }
const gestures = createGestures({ config: () => resolveConfig(app, prefs).press })

settings.on('change', (next) => { prefs = next })          // the next press reads it
```

## `press`

How a pointer press is read. All values are numbers ≥ 0; times in milliseconds, distances in CSS pixels.

| Key | Default | Meaning |
| --- | ---: | --- |
| `tapPx` | `5` | Movement tolerance of a tap for a mouse. Leaving it forbids the tap (and starts a `drag` before the hold). |
| `touchFactor` | `2.4` | Multiplier of every tolerance for touch and pen: a finger is not a mouse (`5 × 2.4 = 12 px`). |
| `clickMs` | `450` | A release later than this is not a tap (it may still be a `hold`). |
| `holdMs` | `300` | Delay before `held`: the press becomes a long press. |
| `doubleMs` | `320` | Maximum gap between two taps for a `doubleTap`. |
| `doublePx` | `40` | Maximum distance between two taps for a `doubleTap`. |
| `multiTapMs` | `450` | Window to put several fingers down for a `multiTap`. |
| `multiTapPx` | `14` | Movement tolerance of each finger in a `multiTap`; past it, fingers travelling together are a `multiDrag`. |
| `holdPx` | `null` | Movement tolerance of the long press for a mouse. `null` = `tapPx`. |
| `holdTouchPx` | `null` | Same for touch and pen. `null` = `holdPx × touchFactor` if `holdPx` is set, else `tapPx × touchFactor`. |
| `holdDragPx` | `null` | After `held`, a `holdDrag` starts once the pointer is farther than this from where `held` fired (`0` = the first moved pixel). `null` = leave the tap tolerance from the press origin. |

**How the tolerances combine.** Leaving the tap tolerance forbids the tap. Leaving the hold tolerance **disarms** the
hold (the ring stops with `endReason: 'disarmed'`). A `drag` starts past `tapPx` once the hold is disarmed, or past the
hold tolerance. So a generous hold tolerance with a tight tap tolerance gives "a finger may tremble during a long
press, but a tap must be clean":

```json
{ "press": { "tapPx": 5, "holdTouchPx": 24, "holdDragPx": 8 } }
```

> [!NOTE]
> A `press` handler can also change `holdMs` and `clickMs` **for one press** (a slower hold on a big tile, no hold at
> all on a button). See [Gestures › per-press overrides](gestures.md#per-press-overrides).

## `marquee`

The selection rectangle ([guide](marquee.md)).

| Key | Default | Meaning |
| --- | --- | --- |
| `crossing` | `"leftward-or-shift"` | When the rectangle takes what it **touches** instead of what lies **entirely inside**: `"leftward-or-shift"` (drawn right to left, or Shift held), `"leftward"`, `"shift"`, `"never"`, `"always"`. |
| `minPx` | `1` | Under this size in **both** width and height (px), the rectangle is `empty` and takes nothing. |

## Other sections

Each module has its own resolver and checker, with the same rules (never throws, unknown keys warned, bad values
replaced by the default). The panels, grid and hands resolvers take **whole layers** and read their own key in each;
`resolveBindings` takes the `bindings` sections themselves (`createCommands` also takes one section as it is, so it is
only needed to merge layers):

```ts
import app from 'virtual:gesture-os-config'
import { resolveConfig, resolveBindings } from 'gesture-os'
import { resolvePanelsConfig } from 'gesture-os/panels'
import { resolveGridConfig } from 'gesture-os/grid'
import { resolvePagesConfig } from 'gesture-os/pages'
import { resolveHandsConfig } from 'gesture-os/hands'

const core     = resolveConfig(app, prefs)                    // { press, marquee }
const bindings = resolveBindings(app.bindings, prefs.bindings) // takes the section itself
const panels   = resolvePanelsConfig(app, prefs)              // each reads its own key of the layers
const grid     = resolveGridConfig(app, prefs)
const pages    = resolvePagesConfig(app, prefs)
const hands    = resolveHandsConfig(app, prefs)
```

`resolveConfig` ignores the `bindings`, `panels`, `grid`, `pages` and `hands` keys (they are not its business) and the virtual
module passes them through untouched.

## Validation

`checkConfig(layer)` returns human-readable warnings, `[]` when the layer is clean. It knows the top-level sections and
also runs `checkBindings` on `bindings`. The Vite plugin prints them prefixed with `[GestureOS]`.

```ts
checkConfig({ press: { holdMs: -1, tapPxx: 4 }, colours: {} })
// [
//   'unknown key "colours"',
//   '"press.holdMs" must be a finite number >= 0 (got -1); default used',
//   'unknown key "press.tapPxx"',
// ]
```

Run it in a test so a typo in the file fails CI instead of silently using a default:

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

## API reference

### Core config

```ts
function resolveConfig(...layers: (DeepPartial<GestureOSConfig> | null | undefined)[]): GestureOSConfig
function checkConfig(layer: unknown): string[]

interface GestureOSConfig { press: PressConfig; marquee: MarqueeConfig }

interface PressConfig {
  tapPx: number; touchFactor: number; clickMs: number; holdMs: number
  doubleMs: number; doublePx: number; multiTapMs: number; multiTapPx: number
  holdPx?: number | null; holdTouchPx?: number | null; holdDragPx?: number | null
}

interface MarqueeConfig { crossing: Crossing; minPx: number }
type Crossing = 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }
```

| Constant | Value |
| --- | --- |
| `DEFAULT_PRESS` | `{ tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14 }` (frozen) |
| `DEFAULT_MARQUEE` | `{ crossing: 'leftward-or-shift', minPx: 1 }` (frozen) |
| `DEFAULT_CONFIG` | `{ press: DEFAULT_PRESS, marquee: DEFAULT_MARQUEE }` (frozen) |
| `DEFAULT_BINDINGS` | `{}`: GestureOS binds nothing by itself. |

`GestureKitConfig` is the deprecated old name of `GestureOSConfig`.

### Vite plugin: `gesture-os/vite`

```ts
import gestureOS from 'gesture-os/vite'

function gestureOS(opts?: { file?: string }): GestureOSPlugin   // file: relative to the Vite root. Default 'gesture-os.config.json'
```

The virtual module `virtual:gesture-os-config` exports the parsed file as `default` (`{}` when missing or not valid
JSON). Its types come from `gesture-os/virtual`.

### Module resolvers

| Function | Entry point | Returns |
| --- | --- | --- |
| `resolveBindings(...layers)` / `checkBindings(layer)` | `gesture-os` | [`Bindings`](commands.md#api-reference) |
| `resolvePanelsConfig(...layers)` / `checkPanelsConfig(layer)` | `gesture-os/panels` | [`PanelsConfig`](panels.md#api-reference) |
| `resolveGridConfig(...layers)` / `checkGridConfig(layer)` | `gesture-os/grid` | [`GridConfig`](grid.md#api-reference) |
| `resolvePagesConfig(...layers)` / `checkPagesConfig(layer)` | `gesture-os/pages` | [`PagesConfig`](pages.md#api-reference) |
| `resolveHandsConfig(...layers)` / `checkHandsConfig(layer)` | `gesture-os/hands` | [`HandsConfig`](hands.md#api-reference) |

---

<div align="center">

[← Virtual pointer](virtual-pointer.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Commands →](commands.md)

</div>
