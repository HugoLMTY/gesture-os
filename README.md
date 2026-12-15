<div align="center">

# GestureOS

**One press, three actions.** Tap, long press and hold-and-drag from a single pointer, with one clear owner per gesture.

[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-ESM-3178c6.svg)
![framework free](https://img.shields.io/badge/framework-none-lightgrey.svg)

[![GestureOS demo](docs/media/demo.gif)](docs/media/demo.mp4)

<sub>Real apps, real gestures. [Watch the full video](docs/media/demo.mp4).</sub>

</div>

---

Every interactive canvas ends up re-implementing the same fragile code: a `pointerdown` listener, a long-press timer,
a "did it move too far?" check, a different tolerance for fingers, a right-click menu that also has to work on a
tablet, and three features fighting over the same drag. **GestureOS** turns raw pointer input into a small set of
well-defined gestures and lets your handlers decide, in priority order, who takes each one.

```ts
gestures.on('hold', (e) => openMenu(e.x, e.y) || true, { id: 'menu', label: 'Context menu' })
```

## Why

- **One press, three actions.** A press becomes a `tap`, a `hold` or a `holdDrag` (plus a plain `drag`), with the same
  thresholds everywhere in your app.
- **A single taker.** Handlers are asked by priority; the first one that returns `true` owns the gesture. No more
  `stopPropagation` wars between selection, camera and tools.
- **Mouse, touch and pen alike.** Larger tolerance for fingers, two-finger tap as right click, Ctrl+click on macOS,
  Escape and window blur cancel cleanly (drags get `cancelled: true` so you can undo).
- **Progress ring for free.** `holdProgress` streams `0..1` while a hold is pending, no local timer.
- **Not only a mouse.** A virtual pointer feeds the same events from a game character, a gamepad, a hand or the eyes.
- **Selection rectangle included.** Pure `marquee()` maths: drag rightward to take what is inside, leftward (or Shift)
  to take what it touches, switching live.
- **Self-documenting.** Handlers carry an `id` and a `label`; `describe()` builds your shortcut help so it never
  drifts from the code.
- **Tiny and testable.** Zero runtime dependencies, no framework, no DOM in the core. The press logic is a pure state
  machine with injected clock and timers, tested with plain `node --test`.
- **Configurable per app.** Defaults, then an optional `gesture-os.config.json` (hot reloaded by the Vite plugin),
  then user settings.

## Not only a mouse: the virtual pointer

Anything that has a position and a "press" can drive GestureOS: a game character, a gamepad, a hand tracker, an eye.
`createVirtualPointer` feeds the same entry points as a mouse, so the same handlers get the same `tap`, `hold`,
`holdProgress` (the ring) and `holdDrag`, with no special case in your app.

```ts
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })
pointer.move(player.x, player.y)   // every frame: the character is the cursor
pointer.down()                     // action key pressed
pointer.up()                       // released: a tap, or a hold if it lasted
```

**Gaze (concept).** Replace the character by where the eye looks: a fixation presses the virtual pointer, and the
kit's hold delay, progress ring and hold + drag do the rest. Looking away before the hold cancels it. In the demo the
raw gaze (pink dots) is drawn next to the pointer, which glides after a One Euro filter and a damped spring. On the
map, two hands join in, each one more virtual pointer with its own `Gestures` instance, and two grabs pan, zoom and
rotate the map. That two-hand transform is the example's own maths: GestureOS tracks one press per instance and has
no two-pointer gestures yet. These pages are concepts, not a shipped feature.

## Used in

| | |
| --- | --- |
| ![3D electronics lab](docs/media/teardown.png) | **3D electronics lab**: open the case, reframe and orbit with the mouse, spread two fingers to zoom on the electronics; the input can change at any moment. |
| ![Wire bundles](docs/media/teardown-wires.png) | **Wire bundles**: auto-group the wires with the mouse, then drag a bundle point by finger to reroute it. |
| ![Mouse and finger](docs/media/teardown-tablet.png) | **Mouse and finger, same session**: same handlers, no touch-specific code. |
| ![Two hands, exploded view](docs/media/teardown-hands.png) | **Hands in front of the camera**: pinch and move to orbit, two hands grab to zoom, open hands spread to explode the assembly, an L-shaped hand aims at a part and a bent finger isolates it. |
| ![Aim with the hand](docs/media/teardown-aim.png) | **Aim and pick by hand**: the same pick as a click or a tap, from a hand pose. |
| ![Breadboard bench](docs/media/banc.png) | **Breadboard bench**: an Arduino Nano, a button and an LED; a click or a tap on the button toggles the LED in the simulated run. |
| ![Smart-home wall](docs/media/homesku.png) | **Smart-home wall**: a long press flips the house widget; by hand, a held thumbs-up toggles every light (with the ring), a held fist pulled sideways changes board, a V plays or pauses the music. |
| ![3D game field](docs/media/connect.png) | **3D game field**: orbit, pan and zoom the map, then step inside a building and look around. |
| ![Floating bubbles](docs/media/character.png) | **Character as cursor** (example): a little character flies into floating control bubbles. The green one needs a press (`pointer.down`, a key) then a short confirm ring, the violet one only presence: staying fills the ring (`holdProgress`) and fires, leaving early cancels; staying then flying turns the volume (`holdDrag`). |
| ![Gaze](docs/media/gaze.png) | **Gaze** (concept): eye tracking feeds a smoothed virtual pointer (raw samples in pink), dwelling presses, and two hands grab the map to pan, zoom and rotate. |
| ![Floating panels](docs/media/panels.png) | **Floating panels** (`gesture-os/panels`): drag by the bar, collapse, resize, pin, snap to edges, save or revert the layout; mouse and finger alternate on the same layout, and it holds on a phone. |

## Install

```sh
npm install gesture-os
```

Node >= 22 for the tests; any modern browser at runtime.

## Quick start

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures)

gestures.on('tap', (e) => {
  if (!pick(e.x, e.y)) return        // not ours: let lower priorities try
  select(e.x, e.y, e.mods.shift)
  return true                        // we take the gesture
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true = we own this drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undo() : commit()
}, { id: 'part.move', label: 'Long press and drag to move a part', priority: 10 })

gestures.on('multiTap', (e) => e.fingers === 2 && openMenu(e.x, e.y), { id: 'menu.touch', label: 'Two-finger tap: menu' })
```

## How a press is read

```
pointer down ──► press                       (informational: set a per-press hold delay)
   │
   ├─ moves past tolerance before holdMs ──► drag      start / move / end
   ├─ released quickly, did not move ──────► tap       (or doubleTap)
   └─ holdMs reached ──────────────────────► held      (informational: ring, vibration)
         ├─ released without moving ───────► hold
         └─ moves ─────────────────────────► holdDrag  start / move / end

second finger ──► cancel (multitouch) ──► brief? ──► multiTap
Escape / blur / pointercancel ──► cancel, or drag end with cancelled: true
```

## Reference

### Events

| type | when |
| --- | --- |
| `press` | pointer went down (informational, never claimed) |
| `held` | the hold deadline passed within tolerance (informational: ring, vibration) |
| `holdProgress` | every frame while a press waits for its hold (informational: progress ring or bar), phases `start`/`move`/`end` |
| `tap` | released within tolerance before `clickMs`, no hold |
| `doubleTap` | second tap close in time and space (instead of the second `tap`) |
| `hold` | hold reached, then released without moving |
| `drag` | left tolerance before the hold deadline; phases `start`/`move`/`end` |
| `holdDrag` | left tolerance after the hold deadline; phases `start`/`move`/`end` |
| `multiTap` | brief tap with 2+ touch fingers (`e.fingers`) |
| `cancel` | press cancelled (`multitouch`, `pointercancel`, `escape`, `blur`, `api`, `leave`) |

Discrete events go to handlers in priority order until one returns `true`. For `drag`/`holdDrag` the handler that
returns `true` on phase `start` owns the gesture and alone gets `move` and `end` (`e.cancelled` on `end` means
undo). An unclaimed `holdDrag` does not fall back to `drag`. Modifiers are data: `e.mods` is live.

### Per-press hold delay

A `press` handler may return `{ holdMs }` (a number, or `null` for "never hold") to set the delay for that press:

```ts
gestures.on('press', (e) => (isSlider(e.target) ? { holdMs: null } : undefined))
```

A `press` handler may also return `{ clickMs }` (a finite number >= 0) to replace `clickMs` for that press only; the
first handler returning each key wins, independently of `holdMs`.

### attach options for crowded pages

- `listenCapture: true` registers the pointer listeners in the capture phase, so a later capture listener that calls
  `stopImmediatePropagation()` cannot hide events from the kit (default `false`).
- `track: 'window'` listens to `pointermove`/`pointerup`/`pointercancel` on the window (capture phase with
  `listenCapture`), only for pointers that went down on the element, so a drag is followed outside it without pointer
  capture (use with `capture: false`). Default `'element'`.
- `blurCancels: false` does not bind the window `blur` (default `true`: a blur cancels the press with reason `'blur'`).
  Escape (`escapeCancels`) is unchanged.

### Wall and virtual pointers

For a wall screen or a game, where a press is long, shows its progress, and may be driven by something other than a
mouse. Nothing here is active unless you register a `holdProgress` handler or return `inside`: without them,
behaviour and timers are those of 0.1.4.

#### Progress ring: `holdProgress`

While a press waits for its hold, a `holdProgress` event is emitted at every frame of an injectable ticker, with
`phase` (`start` at the first frame, `move`, then `end` exactly once), `progress` (0..1, `elapsed / holdMs`) and
`elapsed` (ms since the press). The `end` event carries `endReason`: `held` (the hold deadline passed), `tap`,
`release` (released without a tap), `drag` (left the tolerance), `disarmed` (left `holdPx` but still waiting) or
`cancel` (then `e.reason` says why). Draw the ring on `start`/`move`, remove it on `end`: no local timer.

```ts
gestures.on('holdProgress', (e) => {
  if (e.phase === 'end') return hideRing()
  if (e.elapsed >= 150) showRing(e.x0, e.y0, e.progress)   // a ring only for a press that lasts
})
gestures.on('held', () => flip())
```

A press released before the first frame emits nothing. The ticker only runs while a press waits for its hold and a
matching `holdProgress` handler exists. `createGestures({ ticker })` takes `(cb) => cancel` (one shot, like
`requestAnimationFrame`); the default uses `requestAnimationFrame`, else `setTimeout` 16 ms. The time the ticker passes
is ignored: events are stamped with the same clock as the rest of the kit (`now`).

#### Cancel when leaving the target

A `press` handler may return `{ inside }`, a function `(x, y) => boolean`; the first handler returning it wins, like
`holdMs`. On a move (or a release) where it returns `false` the press is cancelled with reason `'leave'`: a pending
hold or tap is dropped, and a drag in progress ends with `cancelled: true`. `insideOf(el, pad = 0)` builds it from
`el.getBoundingClientRect()` (read at each call).

```ts
gestures.on('press', (e) => ({ inside: insideOf(e.target as Element, 4) }))
```

#### Virtual pointer

`createVirtualPointer(gestures, { kind, pointerId, targetAt, now })` feeds the same entry points as `attach`, so a hand
cursor, a gamepad or a game character produces the same events as a mouse. `kind` defaults to `'mouse'`, `pointerId`
to `9001`, `targetAt(x, y)` gives `e.target` at `down`. It has no DOM.

`move(x, y)` (while up it only stores the position), `down({ button, mods })`, `up()`, `cancel()`, and the read-only
`x`, `y`, `isDown`.

A game character driving the pointer (its screen position, its action key):

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })
gestures.on('tap', (e) => (e.target ? interact(e.target) : false), { id: 'world.use', label: 'Use' })
gestures.on('holdProgress', (e) => (e.phase === 'end' ? hideBar() : showBar(player.x, player.y, e.progress)))
gestures.on('held', (e) => { if (e.target) openMenu(e.target) })

function frame(player: Player, keys: Keys) {
  pointer.move(player.screenX, player.screenY)       // the character is the cursor
  if (keys.action && !pointer.isDown) pointer.down()  // action key pressed
  if (!keys.action && pointer.isDown) pointer.up()    // released: tap, or hold if it lasted
  if (keys.escape) pointer.cancel()
}
```

#### Proposal: dwell (stop to activate), not implemented

A hand or gaze cursor has no button: it could activate by stopping on a target. Proposed, not built (the HomeSku mouse
does not use it): a `dwell` press config section (`dwellMs`, `dwellPx` for the stillness tolerance, off when `null`)
and a `dwell` event (informational) on the virtual pointer when its position stays within `dwellPx` for `dwellMs`,
together with `dwellProgress` (same shape as `holdProgress`) for the ring; `pointer.down()` / `up()` would be emitted
by the kit itself, so that tap and hold keep their usual handlers.

### Priorities and `when`

`priority` (default 0, higher is asked first, ties by registration order) and `when` (`button`, `kind`, `mods`,
each a value or a list) pre-filter handlers cheaply. `on()` returns an unsubscribe function.

### Layered config

Defaults < `gesture-os.config.json` at the app root (via the Vite plugin) < user settings.

```json
{ "press": { "holdMs": 400, "tapPx": 6, "touchFactor": 2.4 } }
```

Keys: `tapPx`, `touchFactor`, `clickMs`, `holdMs`, `doubleMs`, `doublePx`, `multiTapMs`, `multiTapPx`, plus three that default to `null` (absent):
`holdPx` / `holdTouchPx` (movement tolerance of the long press for mouse / touch and pen; `null` = the tap tolerance,
`holdTouchPx` falls back to `holdPx * touchFactor` when `holdPx` is set) and `holdDragPx` (after `held`, a `holdDrag`
starts once the pointer is farther than this from where `held` fired, `0` = first moved pixel; `null` = leave the tap
tolerance from the press origin). Leaving `tapPx` forbids the tap, leaving the hold tolerance disarms the hold, and a
`drag` starts past `tapPx` once the hold is disarmed or past the hold tolerance. A `marquee`
section (`crossing`, `minPx`) configures the selection rectangle.

```ts
// vite.config.ts
import gestureOS from 'gesture-os/vite'
export default { plugins: [gestureOS()] }   // optional { file }
```

```ts
// app (add "gesture-os/virtual" to tsconfig "types" for the module declaration)
import app from 'virtual:gesture-os-config'
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig(app, userPrefs).press })
```

A top-level `panels` key (read by the panels layer, see [Panels](#panels)) and a `hands` key (see [Hands](#hands)) are accepted without a warning; `resolveConfig`
ignores them and the Vite virtual module passes it through untouched.

`resolveConfig` never throws, drops unknown keys and falls back on non-finite or negative numbers;
`checkConfig(layer)` returns the warnings. The plugin logs them and reloads the page when the file changes.

### Commands and bindings

Register a function once under a name. The config says which triggers call it: mouse, finger, key, hand, a layout
button, MCP.

```ts
import { createCommands, attachKeys, resolveBindings } from 'gesture-os'

const os = createCommands({ gestures, bindings: () => resolveBindings(app.bindings, userPrefs.bindings), state: () => ({ focus }) })
os.command('menu', (e) => openMenu(e.at))                                  // function = discrete
os.command('orbit', { start: (e) => canOrbit(), move: (e) => orbit(e.gesture!.dx, e.gesture!.dy), end: (e) => e.cancelled && undo() })
attachKeys(window, os)                                                     // keydown -> os.key(...)
```

```json
{
  "bindings": {
    "menu":  ["mouse:rightClick", "touch:hold", "touch2:tap", "hand:fist", "key:Shift+F10"],
    "orbit": ["mouse:drag", "touch:drag", "hand:pinchDrag"],
    "undo":  ["undo:tap", "key:Mod+Z", "touch3:tap"],
    "pick":  [{ "trigger": "mouse:tap", "when": "!tool:wire", "priority": 1 }]
  }
}
```

A trigger is `<origin>:<gesture>`. Each layer (defaults, app json, user settings) replaces the whole list of a name;
`null` or `[]` unbinds it. `resolveBindings(...layers)` merges, `checkBindings(layer)` returns the warnings (malformed
or unknown triggers, bad numbers, two names on the same trigger with no `when`). `checkConfig` runs it for the
`bindings` key, with the `bindings.` prefix, and `resolveConfig` ignores the key.

| Trigger | Meaning |
|---|---|
| `mouse:tap`, `doubleTap`, `hold`, `drag`, `holdDrag` | left button, mouse |
| `mouse:rightClick`, `rightDoubleTap`, `rightHold`, `rightDrag`, `rightHoldDrag` | right button (`middle...` the same; `tap` is written `Click`) |
| `touch:tap`, `doubleTap`, `hold`, `drag`, `holdDrag` | finger or pen |
| `touch2:tap` ... `touch5:tap` | a `multiTap` with that many fingers |
| `mouse:Shift+drag`, `mouse:Mod+tap` | modifiers before the gesture; unlisted modifiers are free |
| `key:E`, `key:Shift+E`, `key:Mod+Z`, `key:Escape`, `key:Space`, `key:ArrowUp` | keys. `Mod` is Meta on macOS, Ctrl elsewhere |
| `hand:...`, `hands:...`, `offhand:...` | fed by `os.trigger(...)`; opaque strings to the core |
| `undo:tap`, `layers:hold` | any other origin is a layout object, also opaque |

`normalizeTrigger('key:shift+mod+z')` gives `key:Mod+Shift+Z`. Keys match exactly: the same key and the same
modifiers, except that Shift is ignored for a printable symbol (`?`, `+`, `/`). A digit typed as a symbol on AZERTY is
read from `ev.code` (`Digit1`). A layout button `undo:tap` calls the command named `undo` with no binding line.

**One taker per trigger.** The candidates are ordered: more listed modifiers first, then `priority` (binding, else
registration), then the order of the bindings, then registration. A candidate is skipped when its `when` is false
(`"focus"`, `"!focus"`, `"mode:edit"`, `"!mode:edit"`, or a list where all must hold; for a registration also a
function) or when its value is held by someone else. A handler that returns `false` is not taken: the next one is
tried. A drag is owned by the command whose `start` did not return `false`; it alone gets `move` and `end`
(`cancelled` on Escape). If nothing takes a trigger, `trigger()` returns `false` and, on a Gestures instance, the
lower-priority raw handlers can still take the gesture. A `doubleTap` nobody binds is offered as a `tap`, so a
command bound only to `tap` loses no quick second tap. A `holdDrag` never falls back to `drag`.

```ts
os.run('menu', { at: { x: 10, y: 20 }, source: 'mcp' })   // true when taken
os.trigger('hand:fist', { source: 'hand', at })           // feed any other source
os.describe()   // [{ name, kind: 'command' | 'value' | 'toggle' | 'choice', label, triggers, options? }], for a help table
```

Keys: a command fires on auto-repeat only with `"repeat": true`; a value step fires on repeat unless `"repeat": false`.
`attachKeys(target, os, { preventDefault, filter, editable })` ignores IME composition, bare modifiers and fields you
type in (`input`, `textarea`, `select`, `contenteditable`) unless `editable` is `true`.

#### Values

A continuous setting (exploded view, opacity, zoom, volume) is a value. GestureOS owns its stream: a gesture, a key, a
slider and MCP all write through it, and everything that shows it watches it.

```ts
os.value('explode', {
  range: [0, 1], get: () => view.explode, set: (v) => { view.explode = v },
  commit: (from, to) => history.push({ explode: [from, to] }),   // one undo entry per change
  snap: [0, 0.5, 1], smooth: 120, label: 'Exploded view',
})
os.watch('explode', (v, e) => slider.value = v)                   // told after every set by GestureOS
os.notify('explode')                                              // after a change the app made itself (its undo)
```

```json
"explode": [
  { "trigger": "hands:spread", "map": "distance", "gain": 1.25 },
  { "trigger": "hand:pinchDrag", "map": "y", "when": "focus:explode" },
  { "trigger": "key:E", "step": 0.25 },
  { "trigger": "key:Shift+E", "step": -0.25 }
]
```

- Continuous: at `start` the value and the measure (`map`, default `y`) are noted; each `move` aims for
  `v0 + gain * (m - m0)`, clamped. `set` is called at most once per frame, only when the value changed; `smooth` (ms)
  eases towards the target. At the end the value snaps to the nearest `snap` point within `snapWithin` (default 5 % of
  the range) and `commit(v0, final)` is called once. A cancelled end puts `v0` back and commits nothing. Pointer
  measures are `x` and `y` in screen heights (`scale()`), up is positive; a hand source sends its own with
  `os.trigger(t, { phase, id, measures: { distance } })`. `id` tells two hands apart.
- Discrete: with `step` the value moves by it; without, it toggles between the ends.
- One holder: while a gesture or a slider holds a value, other continuous triggers skip it, `grab` returns `null` and
  `run` returns `false`. `os.holder('explode')` says who holds it.
- A slider: `const g = os.grab('explode', 'slider'); g.to(0.4); g.end()` (or `g.cancel()`).
- `os.run('explode', { to: 0.5 })`, `{ by: 0.1 }` or neither (toggle); `os.get`, `os.snapshot()` and `os.restore(s)`
  (clamped, watchers told, no commit) move the whole view as plain JSON.

#### Toggles and choices

An on/off switch or a one-of-a-list setting is owned the same way: same name rules, `when`, `ValueEvent`, watchers and
`notify` as a value, and it is part of `snapshot()`.

```ts
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v }, commit: (from, to) => history.push({ grid: [from, to] }) })
os.choice('units', { options: ['mm', 'cm', 'in'], get: () => view.units, set: (v) => { view.units = v } })   // options may be a function
os.run('grid')                    // flips; { to: true | false } sets (already there: no write, true)
os.run('units', { to: 'cm' })     // false when 'cm' is not an option
os.run('units')                   // next option, wrapping; { by: -1 } moves n steps, wrapping
os.watch<boolean>('grid', (on, e) => button.pressed = on)   // watch / get take the setting's type
os.watch('*', (v, e) => save(e.value, v))                    // any change of any setting, after its own watchers
```

- A discrete trigger bound to the name flips a toggle or moves a choice by the binding's `step` (default 1). A held key
  does not repeat a toggle unless the binding says `"repeat": true`; a choice repeats with a `step`, like a value.
  A toggle or a choice is not continuous: a `start` phase is not taken, so a drag binding never grabs it.
- One `commit(from, to)` per change; none when nothing changed. A `set` that throws is logged, tells no watcher and commits nothing.
- `os.snapshot()` is `{ values, toggles, choices }`. `os.restore(s)` takes any part; unknown names, wrong types, held
  values and a choice value outside its options are ignored. It calls `set` and tells the watchers (source `'restore'`)
  and never `commit`, like values.
- `os.onSettings(fn)` is called when a setting is registered or removed, for a view that lists them (the layout uses it).

### Selection rectangle

`marquee()` is the pure maths of a selection rectangle drawn during a `drag`/`holdDrag`. It never touches the DOM:
drawing and the objects' hit test stay in the app.

```ts
import { marquee, marqueeTakes, resolveConfig } from 'gesture-os'

const cfg = resolveConfig(app, userPrefs).marquee            // { crossing, minPx }
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  const m = marquee(e, cfg)                                  // recompute on every event: the mode switches live
  if (e.phase === 'end') return void (!e.cancelled && !m.empty && select(boxes.filter((b) => marqueeTakes(m, b))))
  draw(m, m.crossing ? 'dashed green' : 'solid')
})
```

Rightward = takes whole objects inside; leftward or Shift = takes what it touches (`marquee.crossing` in the config:
`'leftward-or-shift'` (default), `'leftward'`, `'shift'`, `'never'`, `'always'`). `m.empty` is true when the
rectangle is under `marquee.minPx` (default 1) in both width and height. `rectContains` / `rectIntersects` have
inclusive edges (touching counts).

### Help tables

`gestures.describe()` lists handlers that have an `id`: `{ type, id, label, priority }[]`, sorted by type then
priority. Build the shortcut help from it so it never drifts from the real handlers.

### Testing

`press.ts` is a pure state machine (no DOM, no timers) and `createGestures` takes injected `now`/`setTimer`, so
everything is tested with `node --test` on TypeScript files directly (Node >= 22). `attach` is tested with a tiny
fake element, no jsdom.

```sh
npm test && npm run typecheck && npm run build
```

## Panels

Draggable, collapsible, resizable floating windows over a host zone (a map, a canvas, a dashboard). Headless: no
component and no CSS are shipped. The controller moves and sizes your element, keeps it inside the host, avoids
overlaps between panels that have no chosen position, remembers the layout (draft vs saved) and exposes its state as
`data-gos-*` attributes. It is built on the core: a drag on a title bar is a `'panel.move'` handler of a Gestures
instance.

```ts
import { createPanels, localStorageStore } from 'gesture-os/panels'   // framework-free, no DOM access at import time
import 'gesture-os/panels/vue'                                        // optional Vue 3 composables (needs `vue`)
```

### Vanilla

```ts
const panels = createPanels({ store: localStorageStore('app.panels.v1') })
panels.setHost(document.querySelector('#stage'))      // default: the parent of the first mounted root

const logs = panels.define({ id: 'logs', width: 280, resize: 'xy', defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 } })
const unmount = logs.mount({
  root: el,                                           // gets transform, width/height, z-index, opacity, data-gos-*
  bar: el.querySelector('.bar'),                      // drag, double tap = collapse, arrows, Enter
  resize: el.querySelector('.grip'),                  // optional: drag, double tap = original size, arrows
  content: el.querySelector('.body'),                 // optional: used to measure minWidth: 'content'
})

logs.collapse(); logs.pin(); logs.hide(); logs.setOpacity(0.8)
panels.on('dirty', (d) => (saveButton.disabled = !d))
await panels.save(); panels.revert(); panels.rearrange()
```

`panels.relayout()` tells the panels that what automatic placement depends on changed: it re-measures the host and the
panels, re-reads `keepOut` (a keep-out zone that moved or appeared, a toolbar that opened) and places the automatic
panels again. A panel the user placed is never moved by it (it is only kept inside the host, as always), and nothing is
written to the draft. Call it instead of an empty `panel.update({})`.

**Width.** A panel is never wider than its host (minus the margins), whatever its content: a stored width is capped
with `max-width: calc(100% - 2 * margin)`, a resize and `minWidth` are capped by the host, and the `min-width:
min-content` floor that stops a saved width from making the content scroll sideways is released as soon as the content's
own minimum does not fit in the host (`min-width` beats `max-width`, so it is measured and switched off, and measured
again when the host or the panel resizes). A header that cannot shrink should still be written so that its text does
not count in its `min-content` (`min-width: 0` and an ellipsis).

**Stacking.** Bringing a panel to the front renumbers the orders `1..n` (nothing grows without bound; hiding or removing
a panel closes the gap), and `z-index` is `panels.zBase + order` (`zBase` 0 by default). The order is never saved.

**Leaving.** Unmounting a root that is about to disappear (the Vue composable does it for a `v-if` / `<Transition>` leave
and for a disposed component) keeps its inline position, size, z-index and `data-gos-*` attributes, so a leave transition
plays where the panel is instead of at (0, 0); only the dragging / resizing flags are cleared. A root replaced by another
element while the panel lives is cleaned. With the vanilla API, `unmount({ keepStyles: true })` does the same.

A press on a `button, a, input, select, textarea` or `[data-gos-no-drag]` inside the bar never starts a drag.
`isolate` (default `true`) stops `pointerdown` at the panel root so the gestures of the surface below do not fire.
Pass your own `gestures` to share one instance with the app; otherwise a private one is used, whose tap tolerance is
`panels.dragPx` (or `press.tapPx` when it is `null`).

**Refused requests.** A move, resize or grow that the engine cuts short (host edge, `maxSize`, minimum size) is
reported, so an app can show it (a bump, a nudge, a greyed button) instead of looking broken. What the engine allows is
unchanged: this only says what was not granted.

```ts
panels.on('refused', (r) => { /* r: PanelRefusal */ })
// { id: 'logs', kind: 'grow', edge: 'bottom', reason: 'edge', source: 'key', requested: 40, granted: 0, fresh: true }
```

| Field | Values |
| --- | --- |
| `kind` | `move` (a position), `resize` (an absolute size: handle drag, `resizeTo`), `grow` (a relative step: `panel.grow(dw, dh)`, the arrow keys on the handle) |
| `edge` | `left`, `top`, `right`, `bottom`: the side that was pushed (for a size, the panel's own right / bottom side) |
| `reason` | `edge` (the host's edge, margin included), `max` (`maxSize`), `min` (config / `minWidth` / measured content) |
| `source` | `pointer` (a drag), `key` (arrows), `api` (a direct call) |
| `requested` / `granted` | px asked and given along that axis (`granted < requested`, 0 when nothing moved) |
| `fresh` | for a pointer drag, `true` on the first refusal of a contact with an edge, `false` while it stays held there (so a feedback plays once, not on every pointer move); always `true` for keys and calls |

One event per refused axis (a move into a corner reports `left` and `top`). A partial grant (a grow cut short) is
reported too. `panel.grow(dw, dh = 0)` is the relative step the handle's arrow keys use. `panel.state.canGrow`
(`{ right, bottom }`) says whether the panel can still get bigger at its place (host edge and `maxSize` only; pinned and
collapsed are not counted), so a button can be greyed, not hidden.

### Vue

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { usePanel } from 'gesture-os/panels/vue'
const root = ref<HTMLElement | null>(null), bar = ref<HTMLElement | null>(null), grip = ref<HTMLElement | null>(null)
const { panel, state } = usePanel({ id: 'logs', width: 280, resize: 'xy' }, { root, bar, resize: grip })
</script>

<template>
  <section v-if="state.visible" ref="root" class="panel">   <!-- mounted whenever `root` exists -->
    <header ref="bar">Logs <button @click="panel.hide()">x</button></header>
    <div class="body"><slot /></div>
    <button v-if="!state.collapsed && !state.pinned" ref="grip" class="grip" aria-label="Resize" />
  </section>
</template>
```

Once, in a parent: `providePanels({ store, autosave: false })` (provide/inject; destroyed with the scope). It must be an ancestor: a component cannot `providePanels` and `usePanel` itself, since Vue's `inject` does not see its own `provide`. Toolbars use
`const { panels, dirty, canRearrange, list } = usePanels()` (refs refreshed on change). The `v-if` on the root is
fine: the panel is unmounted and mounted again with it, and changes of `bar` / `resize` / `content` do not remount
the root.

### Config

Tunables live under `panels` in the layered config (`resolvePanelsConfig(defaults, appJson, user)`, never throws,
`checkPanelsConfig` lists warnings). The core `resolveConfig` ignores this key.

| Key | Default | Meaning |
| --- | --- | --- |
| `margin` | 8 | Gap kept between a panel and the host edge (px) |
| `snapPx` | 16 | Edge snapping distance at the end of a drag |
| `gap` | 8 | Space left between automatically placed panels |
| `cascadePx` | 24 | Cascade offset when nothing fits |
| `dragPx` | null | Drag threshold on the bar; `null` = `press.tapPx` |
| `keyStep` | 10 | Keyboard move/resize step (px) |
| `keyFastFactor` | 4 | Step multiplier with Shift |
| `minOpacity` / `opacityStep` | 0.4 / 0.05 | Opacity floor and slider step |
| `minWidth` / `minHeight` | 120 / 96 | Floors of a stored size |
| `maxSize` | 4000 | Ceiling of a stored size |
| `resizeHeightPx` | 6 | Vertical travel before a resize also changes the height (`'xy'` only) |
| `zBase` | 0 | The z-index of a panel is `zBase + order`: orders are 1..n (the bottom panel is `zBase + 1`) |
| `animateMs` | 240 | Duration of position/size transitions (use it in your CSS) |

`PanelDef`: `id`, `defaultPosition: { anchor, x, y }`, `arrangeOrder` (smaller = placed first), `width`,
`fit` (`true` or `{ max }`), `resize: 'none' | 'x' | 'xy'` (default `'x'`), `minWidth` (number, `'content'` or
`(root) => number`), `clamp` (`'full'` or `{ grip }`), `initial`, `meta`. Zones to avoid when placing automatically:
`keepOut` (array or function of the host box), empty by default.

### Persistence

`createPanels({ store, scope, autosave })`. A store has `load(scope)` and `save(scope, changed)` (`'saved' | 'offline'`).

- `localStorageStore(key)`: `{ [scope]: { [id]: layout } }`. `localStorageStore(key, { layout: 'flat' })` reads and
  writes `{ [id]: layout }` (one scope), for caches that predate scopes.
- `layeredStore(cache, remote, { retryMs })`: instant local cache in front of an authoritative remote; unconfirmed
  saves are sent again every `retryMs`, and win over the remote answer at load.
- Your own adapter: implement `PanelStore` (optional `loadCached`, `onSynced`).

With `autosave: true` (default) every change is saved when the gesture ends. With `autosave: false` the draft is
only saved by `panels.save()`; `panels.dirty`, `revert()` (back to the saved layout) and `rearrange()` (forget the
chosen positions) give a "Save / Reset / Rearrange" toolbar. The stacking order is never saved. The pure helpers
(`sanitizeLayout`, `defaultLayout`, `sameLayout`, `mergeLayouts`, `clampPosition`, `snapToEdges`, `arrangePanels`...)
are exported for a server to validate layouts.

### Snapshot

`panels.snapshot()` captures the whole arrangement as plain JSON and `panels.restore(snapshot)` applies it, here or on
another screen (also on the object returned by `createPanels`, so `usePanels()` in Vue has it too).

- A snapshot is `{ v: 1, host, panels }`. `host` is the size of the host zone (or `null`). Each panel has its layout
  (`x`, `y`, `pinned`, `collapsed`, `visible`, `opacity`, `width`, `height`; the draft as displayed now, so clamped),
  its stacking `order`, and `fx` / `fy`: the position as a share (0..1) of the travel the panel has in its host,
  0 = flush left / top, 1 = flush right / bottom. They are `null` for an automatically placed panel, or when the host or
  the panel's size is not known.
- `restore` is lenient: an unknown version or garbage does nothing and never throws, and every field is validated like
  a stored layout (config bounds). When both shares are present the position is recomputed from them in the current
  host, then clamped like any move, so a panel flush right stays flush right on a smaller or larger screen. Without
  shares the absolute `x` / `y` are clamped. `null` stays automatic. Sizes stay within the bounds and the host.
- It is a change like any other: draft, `change` / `move` / `resize` / `show` / `hide` events, `dirty`, autosave when
  enabled. It never emits `refused`. The stacking order of the listed panels follows `order`; the others keep theirs.
- A panel in the snapshot that is not defined yet gets its entry when it is defined (until the next `restore`); a
  defined panel the snapshot does not list is left alone. If the host or a panel's size is not measured yet, the
  panel's position waits for them (its other fields apply at once) and is placed from the shares as soon as they are known.

```ts
const snap = JSON.stringify(panels.snapshot())   // send it with the view
// ... on the other screen, whatever the size of its host:
panels.restore(JSON.parse(snap))
```

### Panel commands

```ts
import { panelCommands } from 'gesture-os/panels'
panelCommands(panels, os)   // prefix 'panel' by default
```

`panel.pin` and `panel.collapse` (toggle, or `{ on: true | false }`), `panel.close`, `panel.open` (`{ id }`), `panel.toggle`
(`{ id }`), `panel.reset` (position and size), `panels.save`, `panels.revert`, `panels.rearrange`, and the value
`panel.opacity` (range `[minOpacity, 1]`; a skin slider uses `os.grab('panel.opacity', 'slider')`). The target is
`args.id`, else the active panel: the visible one with the highest stacking order. No default bindings: the app binds
them, for example `"panel.pin": ["key:Alt+L"]`.

### Styling with `data-gos-*`

The controller writes these on the root (present = true, absent = false) and never sets `display` or `visibility`:
`data-gos-ready` (measured; hide the panel until then to avoid a flash), `data-gos-animate` (two frames after
ready: enable your `transition: transform ...`), `data-gos-dragging`, `data-gos-resizing`, `data-gos-collapsed`,
`data-gos-pinned`, `data-gos-visible`. Whether a hidden panel is rendered is up to the app.

```css
.panel:not([data-gos-ready]) { visibility: hidden }
.panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }
.panel[data-gos-pinned] .bar { cursor: default }
.panel[data-gos-collapsed] .body { display: none }
```

### Theme

GestureOS ships no CSS. The demo (and any skin built on `gesture-os/panels`, such as the Mastok `MFloat` component to
come) reads CSS variables with a fallback, e.g. `background: var(--card, #2a3142)`. The names are the shadcn names that
the `shadcn` preset of anubis-ui generates, so the panels take the colours of the host app. The demo uses:

| Variable | Role |
| --- | --- |
| `--background`, `--foreground` | page background and text |
| `--card`, `--card-foreground` | panel surface and its text |
| `--border` | panel border |
| `--muted` | title bar |
| `--accent`, `--accent-foreground` | bar button on hover |
| `--muted-foreground` | resize grip |
| `--ring` | focus outline of the bar |
| `--sidebar`, `--sidebar-foreground` | toolbar |

The "Palette" select in the demo toolbar sets these variables on `<html>` (Teardown light and dark); "Default" removes
them and the fallbacks apply.

Icons come from [Lucide](https://lucide.dev) only, in the demo and in any skin: the demo inlines `lock`, `lock-open`
and `x` (ISC licence), so it needs no package.

## Hands

`gesture-os/hands` turns hand landmarks into the same kind of events as the pointer: named `<origin>:<gesture>`, taken
through `on()` with priorities and `when`. **No display**: no HUD, no Vue, no CSS. Hand gestures reach the
commands and bindings layer through `bindHands` (see [Bindings](#bindings-hands-as-triggers)); an app may also take
them directly with `on()`. Zero runtime dependency; `@mediapipe/tasks-vision` (1.4.0) is an
**optional** peer dependency, imported dynamically at the first start of a MediaPipe source and never otherwise.

```ts
import { createHands, createCameraSource, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

const config = resolveHandsConfig(app, userPrefs)            // layers with a `hands` key, like resolveConfig
const hands = createHands({ config, pointer })               // pointer = createVirtualPointer(gestures), for the viewfinder
hands.use('wall')                                            // enable the recognizers you want: 'view', 'wall', 'finder'
hands.on('hand:pinchDrag', (e) => { if (e.phase === 'move') pan(e.detail.dx as number, e.detail.dy as number); return true })
hands.on('hands:spread', (e) => { explode(e.detail.ds as number); return true }, { priority: 1 })

const detector = createMediaPipeDetector({ settings: config.mediapipe })   // nothing is loaded yet
const camera = createCameraSource({ detector })
hands.attach(camera)
await camera.start()                                         // the module and the model load here
```

### Bindings: hands as triggers

`bindHands(hands, os, opts?)` offers every hand event to `os.trigger(...)`, so a hand gesture is bound like any other
trigger, with no hand-specific mechanism in the config (`"explode": ["explode:tap", "key:E", "hands:spread"]`). The core
never imports it. It registers one catch-all handler (`hands.on('*', ...)`, id `commands`, priority `opts.priority`,
default 0): an app handler above it wins, and a trigger nobody binds returns `false` so lower handlers still get it.
Bindings are read at each dispatch, so a live function works. Returns the function that stops forwarding.

```ts
import { bindHands } from 'gesture-os/hands'
bindHands(hands, os)   // { priority, screen, toScreen, actor }
```
```json
{ "bindings": {
    "explode": ["explode:tap", "key:E", { "trigger": "hands:spread", "map": "distance" }],
    "panel.opacity": [{ "trigger": "hand:pinchDrag", "map": "x", "gain": 2 }],
    "menu": ["hand:fist"]
} }
```

The input is `source: 'hand'`, `phase` / `cancelled` as on the event, `id` = the role (`hand`, `offhand`, `hands`, so each
hand can run its own continuous trigger), `args` = `detail`, `native` = the event, `at` = the event's `x`, `y` times the
screen size in px (`opts.screen`, default the window; `opts.toScreen` replaces it; unset when there is no position).
`measures` are **absolute** (a value uses the change since the start; `y` is up like the pointer's); pick one with `map`:

| Measure | Gestures | Meaning |
| --- | --- | --- |
| `x`, `y` | `pinchDrag`, `fistDrag`, `threeDrag` (view) | travel since the start in picture heights, 0 at the start |
| `x`, `y` | `grab` | travel of the grip's middle since it began |
| `x`, `y` | any event with a position (wall recognizer, poses) | position in the picture, 0..1, `y` = `1 - y` |
| `distance` | `spread` | change of the gap between the hands (0 at the start) |
| `ratio` | `threeDrag` | zoom ratio since the start (1 at the start) |
| `scale`, `turn` | `grab` | gap ratio (1 at the start), turn in radians (0 at the start) |
| `offset`, `steps` | wall `fistDrag` | page track offset in pages, volume steps summed since the start |
| `at` | `dial` | lever position; sent on moves only (not at the start), so bind `dial` to a command, not a value |

Not possible: composite triggers such as `offhand:fist+hand:pinch` stay opaque strings (the parser only reads modifiers
on `mouse`, `touch` and `key`), and no recognizer emits them yet.

### The common format: `HandFrame`

Every source produces the same thing and `hands.push(frame)` is the only way in (`normalizeFrame` re-reads whatever
arrives and drops what is malformed):

```ts
interface HandFrame {
  t: number                 // ms, increasing
  aspect: number            // picture width / height (points are 0..1 in the picture, y down)
  mirror?: boolean          // the picture is the camera's own and the user faces it: x is flipped for the user (default config.mirror = true)
  hands: Hand[]             // at most two
  source?: string
}
interface Hand {
  points: { x: number; y: number; z?: number }[]   // 21, MediaPipe's order: 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 little
  handedness: 'left' | 'right' | null              // the USER's real hand, after the camera mirror is accounted for; null = unknown
  depth?: number; score?: number; confidence?: number[]; category?: { name: string; score: number }
}
```

GestureOS computes the per-hand summary itself (`summarizeHand`: palm centre mirrored for the user, `size` = wrist to
middle knuckle in picture heights, `pinch` = thumb tip to index tip over `size`, `pose`, `score`), so an iPhone building
a frame from Vision's points (`createPhoneHandReader`, `frameFromPhone`) goes through exactly the same path as the camera.
`HandSample` (HomeSku's main hand + `other`) is still available (`sampleOf`, `parseHandSample`) for relays.

### Sources

All are `HandSource`s (`start()`, `stop()`, `status`, `error`, `onFrame`, `onStatus`); `hands.attach(source)` listens to
one and cancels gestures in progress when it stops or fails.

| Source | What | Notes |
| --- | --- | --- |
| `createCameraSource({ detector, deviceId?, maxFps? })` | `getUserMedia` into a hidden `<video>` | needs https or localhost; says why when refused (`status: 'error'`, `error`, `errorCode`) |
| `createMjpegSource({ url, detector, mode, maxFps?, maxWidth?, graceMs?, stallMs? })` | an MJPEG stream (an ESP32, ustreamer on a Pi): `'fetch'` (default, stream reader, newest picture wins) or `'img'` (an `<img>` drawn to a canvas) | retries by itself, and says when it is stalled; `createMjpegParser` is exported |
| `createNetworkSource()` | `source.push(frame)` for frames received from elsewhere; `source.pushPhone(message, now)` for an iPhone's Vision message | the same `normalizeFrame` path; `{ handedness: 'swap' }` for a sender that reports MediaPipe-style labels |

**Frame rate.** `maxFps` (camera and MJPEG, both modes) skips the pictures that arrive faster, before the detector
(default: no cap). **Camera choice.** `deviceId` asks for `{ deviceId: { exact } }` merged into the default video
constraints; if that camera is gone (`NotFoundError` / `OverconstrainedError`) the device's default camera is used
instead, once. Your own `constraints` are used as they are, with no fallback.

**Errors have a code.** `source.errorCode` (`''` when not in error) and the third argument of `onStatus(fn(status, error,
code))` are one of `SourceErrorCode`: `denied` (permission refused), `no-camera`, `busy` (taken by another app),
`insecure` (no camera API: needs https or localhost), `disconnected` (the track ended), `no-video` (the video does not
play), `detector` (hand tracking failed to load), `stalled` (below), `failed` (anything else). The English `error` message is
unchanged; translate by code.

**A stalled MJPEG stream is told.** No picture within `graceMs` (3000) of starting, or none for `stallMs` (4000) while
live, sets `status: 'error'`, `errorCode: 'stalled'` ("Camera stream stalled"). The source keeps retrying and goes `live`
again by itself when pictures come back. In `'img'` mode a stream that ends is noticed by the `<img>`'s error; one that stays open
but sends nothing new cannot be seen (the image keeps its last picture). **`maxWidth`** (960) bounds the picture given to the
detector in both modes: `'img'` draws to a canvas that wide, `'fetch'` scales a wider decoded image down (an `OffscreenCanvas`
or a canvas where there is one; the `env.scale` hook replaces it), and the frame carries the scaled size.

**MediaPipe** is a `Detector` (`createMediaPipeDetector({ settings })`): `HandLandmarker` by default, `GestureRecognizer`
with `mediapipe.recognizer: true` (its label then only *confirms* a pose when its score is at least `poses.categoryScore`;
the fingers decide otherwise). The package, the WASM and the model are fetched **at the first `detect`/`start`**, once;
a failed load can be retried. The GPU delegate falls back to the CPU. Any other detector is `{ detect(image, t) }`, which
is also how the sources are tested (inject a fake).

**Serving the model yourself (the default).** `mediapipe.modelUrl` is `mediapipe/hand_landmarker.task` and `wasmUrl` is
`mediapipe/wasm`, relative to the page: copy `node_modules/@mediapipe/tasks-vision/wasm/` to `public/mediapipe/wasm/` and
download `hand_landmarker.task` (and `gesture_recognizer.task` if you use it) into `public/mediapipe/`. Nothing then
comes from the internet. Google's addresses exist as an option (`GOOGLE_MODELS`), never the default.

**Privacy.** No image ever leaves the page: the camera, MJPEG and `<img>` pictures are decoded locally, given to the
detector and dropped; only the 21 points per hand leave a source, and `normalizeFrame` keeps nothing else. Keep it so
when you relay frames (send points, not pictures).

**Handedness.** MediaPipe labels assume a mirrored (selfie) picture; our frames are the camera's own, so the label is
**swapped** (`frameOf`, `flipped: true` if you really feed a flipped picture). Vision's chirality (iPhone) is the real
hand and is kept. A source that cannot tell gives `null`; roles still work. `frame.mirror` only flips x (the user's right
is the larger x), it never changes the side.

### Poses

One classifier (`classifyPose`, from the landmarks only; distances, never the order of y, so a turned hand reads the same):
`pinch` (thumb tip on index tip, the index not folded, the other fingers out: "OK"), `fist`, `open`, `L` (index out, ring
and little folded, thumb out), `point` (index alone), `thumbup`, `victory`, `other`. Each has a score (0.4 at the
threshold, 1 with `poses.marginFull` to spare). Thresholds are ratios of wrist-to-tip over wrist-to-PIP:

| `hands.poses.` | default | |
| --- | --- | --- |
| `extended` / `folded` | 1.25 / 1.05 | a finger is out above, folded below |
| `indexOut` | 0.95 | the index is not folded (a fist is not a pinch) |
| `pinchOn` / `pinchOthers` | 0.3 / 1.05 | pinch ratio below; the other fingers' ratio above |
| `thumbOut` / `thumbUp` | 0.6 / 0.35 | thumb reach from the index knuckle, and how far above it for a thumbs-up |
| `minScore` / `categoryScore` | 0.5 / 0.5 | a pose below is `other`; a GestureRecognizer label is believed from here |
| `marginFull` | 0.3 | ratio margin that scores 1 |

### Recognizers and events

`hands.use(name)` enables a recognizer (returns the function that disables it); with none enabled only poses are read.
Events are offered to `hands.on(trigger, handler, { priority, when, id, label })`: the first handler (by priority) that
returns `true` takes a discrete event; a continuous gesture (`phase: 'start' | 'move' | 'end'`) belongs to its first taker
until the end. `when: { hand: 'left' }` filters by side. Every `HandEvent` has `trigger`, `role`, `gesture`, `hand`
(`'left' | 'right' | null`), `hands`, `t`, optional `x`, `y`, `phase`, `cancelled` (end only: `hands.cancel()` or a lost
source), `detail`.

Origins: `hand:` the main hand, `offhand:` the other, `hands:` both. Roles never say left or right; the event's `hand`
does. Wall events exist for both roles (`hand:` and `offhand:`).

| Recognizer | Event | Payload (`detail`) |
| --- | --- | --- |
| always (poses) | `<role>:fist`, `open`, `L`, `point`, `thumbup`, `victory` | `score`; once when the pose is entered (`holds.poseMs`) |
| always | `<role>:fistHold`, `openHold`, `LHold`, `pointHold` | once, when the pose is held still `holds.holdMs` |
| `view` (Teardown) | `<role>:pinchDrag` start / move / end | move: `dx`, `dy` (rotate) |
| | `<role>:fistDrag` | move: `dx`, `dy` (pan) |
| | `hands:grab` | move: `grip`, `from`, `to`, `scale`, `turn` (two-hand grab: zoom, turn) |
| | `hands:spread` | move: `ds` (two open hands apart) |
| | `<role>:threeDrag`, `<role>:dial` | move: `dx`/`dy`; `at` (the C-hand lever) |
| | `hands:still` | two open hands held still |
| | `hands:count` | `n`, fingers counted |
| `view` or `finder` | (the pointer) | `aim` moves the virtual pointer, a lowered index taps it |
| `wall` (HomeSku) | `<role>:pinch` | a quick pinch press, `x`, `y` |
| | `<role>:pinchHold` | a long pinch, once |
| | `<role>:fistDrag` / `pinchDrag` | move: `axis`, `offset` (pages), `steps` (vertical grab steps) |
| | `<role>:flick` | `direction: 'left' \| 'right'`, `page: 'next' \| 'previous'` |
| | `<role>:thumbupHold`, `victoryHold` | a held thumbs-up / V, once |

`view`'s `modes` option limits what it reads (`hands.use('view', { modes: ['rotate', 'aim'] })`); `wall` takes a `roles` list (`hands.use('wall', { roles: ['hand'] })`: readers for the main hand only; `hands.wall('offhand')`
is then `null` and no `offhand:*` wall event is emitted; default both) and a `context`
(`{ pinchDrags, fist }`: a pinch pulls the pages on a page with no widgets). `hands.pose(role)` / `hands.poses()` give the
current pose of each role (`pose`, `score`, `since`, `handedness`, `x`, `y`, `size`, `pinch`, `depth`), `hands.wall(role)`
the wall state (hold ring, pinch ring, drag) and `hands.view` / `hands.finder` the view state, for an app's own display.
`hands.cancel()` (also called when an attached source stops, fails or reconnects) forgets the poses and the elected main
hand too: `hands.pose(role)` is `null` until the next frame with hands.
Bindings of a composite such as `offhand:fist+hand:pinch` are for the command layer, not for this package.

### The dominant hand

`hands.dominant` (and `hands.dominant = 'left'` at runtime, or `hands.dominant` in config) is `'right'`, `'left'`,
`'nearest'` or `'auto'` (the default). `'nearest'` ignores handedness: the main hand is the one nearest to where the
previous main hand was (kept for `graceMs`), else the larger hand (`size`, wrist to middle knuckle). With a side, the main hand (`hand`) is the user's right (left) hand. With `'auto'` the first hand
that makes an action pose (pinch, fist, L) becomes the main hand and **stays** while it is tracked, and for
`graceMs` (800) after it left the picture, so one lost frame does not swap the roles; before any election the hand seen is
provisionally main, so a lone open hand is `hand`.

### The viewfinder: a virtual pointer

`hands.use('finder')` (or `view` with the `aim` mode) drives a `createVirtualPointer(gestures)`: pointing the L hand
at the screen moves the pointer (turn of the hand, plus a little of its travel: `view.aimTurnX`, `aimTurnY`, `aimMove`),
and lowering the index is a **real `tap`** (move, down, up; two fingers out holds Shift, to deselect). The app's `on('tap')`
handlers receive it like any other tap, and `view.*` holds every threshold (`aimFrames`, `clickFrames`, `crookMin`…).

### Config

`hands` is a top-level section of `gesture-os.config.json` (the core `checkConfig` accepts it; `checkHandsConfig(layer)`
checks it, with the same rules as the others: finite numbers at least zero, ratios and times in range, enums, unknown keys
warned, bad values replaced by the default). `resolveHandsConfig(...layers)` never throws. Defaults:

- `dominant` `"auto"` (or `left`, `right`, `nearest`), `graceMs` 800, `mirror` true.
- `poses`: the table above.
- `holds`: `poseMs` 120, `holdMs` 1000, `holdSlop` 0.5, `gapMs` 150.
- `wall` (HomeSku's reader, times in ms, distances in hand sizes): `minScore` 0.5, `engageMs` 300, `lostMs` 500, `pinchOn` 0.3,
  `pinchOff` 0.55, `pinchMs` 150, `pinchHoldMs` 600, `pageTravel` 4, `pageCommit` 1/3, `axisLock` 0.35, `axisRatio` 1.3,
  `flickSpeed` 3, `flickMin` 0.6, `flickMs` 200, `regainMs` 700, `regainMin` 0.8, `headingMin` 0.25, `grabMs` 300,
  `grabStep` 0.25, `thumbsMs` 1000, `victoryMs` 1000, `holdDrainMs` 1000, `holdScore` 0.7, `holdCooldownMs` 3000,
  `holdSlop` 0.5, `poseGapMs` 150, `aspect` 16/9.
- `view` (Teardown's reader, flat): `pinchIn` 0.3, `pinchOut` 0.45, `aimTurnX` 0.7, `aimTurnY` 0.5, `aimMove` 0.8, `holdMs` 1000, … (every
  key of `DEFAULT_VIEW`; the old `GESTURE.aimTurn.x` is `aimTurnX`).
- `mediapipe`: `modelUrl` `"mediapipe/hand_landmarker.task"`, `recognizerModelUrl` `"mediapipe/gesture_recognizer.task"`,
  `wasmUrl` `"mediapipe/wasm"`, `recognizer` false, `delegate` `"auto"` (`"GPU"`, `"CPU"`), `numHands` 2, `minDetection` 0.6,
  `minPresence` 0.6, `minTracking` 0.5.

**Every threshold is a guess to tune in front of a real camera**: the ratios and times come from two apps' tuning on their
own setups; the tests use drawn hands and made-up samples.

## Layout

`gesture-os/layout` is the data side of an app's menus. The app describes its dock, rail, strips, floating panels,
launcher and sheet in JSON; GestureOS reads and checks it, works out **what to show** (modes, conditions, narrow
screens, the user's moves), turns what the user does into triggers `<item>:<gesture>` for the commands layer, drives the
navigation by keyboard or hand, and keeps floating panels out of the docked zones. It draws nothing: a renderer (Mastok's
`MLayout`, your own components) reads `layout.view()`. It is framework-free; a thin DOM layer and a thin Vue helper sit on top.

```ts
import { createLayoutCore, parseLayout, checkLayout } from 'gesture-os/layout'     // no DOM
import { createLayout } from 'gesture-os/layout'                                   // + measuring and pointer gestures
import { provideLayout, useLayout, useLayoutItem, useLayoutZone } from 'gesture-os/layout/vue'

const layout = createLayout(host, json, {
  state: () => appState,                       // for show / when / active / modified / badge
  actions: { undo: () => store.undo() },       // the same as os.command('undo', fn)
  panels,                                      // optional: createPanels(...)
})
layout.on('wire:tap', (e) => { /* ... */ })    // or os.command('wire', ...) / a binding `wire:tap`
layout.subscribe((view) => render(view))
```

### The format

```json
{
  "version": 1,
  "narrow": 600,
  "zones": {
    "bottom": { "kind": "dock",  "items": ["views", "explode", "|", "xray"] },
    "right":  { "kind": "rail",  "items": [["undo", "redo"], "layers"] },
    "strip":  { "kind": "strip", "items": [] },
    "float":  { "kind": "panels", "items": ["layers-window"], "narrow": { "kind": "sheet" } },
    "stack":  { "kind": "launcher", "items": ["save"], "collapsed": true }
  },
  "items": {
    "views":  { "type": "tool", "icon": "eye", "label": "Views", "key": "V", "strip": "strip" },
    "undo":   { "type": "action", "icon": "undo", "label": { "fr": "Annuler", "en": "Undo" }, "key": "Mod+Z", "when": "canUndo" }
  },
  "modes": { "bench": { "bottom": ["wire"], "right": null } }
}
```

A zone is a list of `items`: an item id, `"|"` (a separator) or a list of ids (a group, drawn together, one level deep).
Ids (zones, items, modes) become trigger origins, so they match `[A-Za-z][A-Za-z0-9_.-]*` and are not a reserved origin
(`mouse`, `key`, `hand`...) nor `layout`. Icons are kebab-case names, drawn by the renderer.

| Zone field | Meaning |
|---|---|
| `kind` | `dock`, `rail`, `panels`, `strip`, `launcher` or `sheet` |
| `items` | the items, `"\|"` and groups |
| `label` | text (string, or `{ <lang>: string }`) |
| `side` | `top`, `bottom`, `left`, `right`; default by kind (`dock` bottom, `rail` right, `launcher` left; `panels` none) |
| `collapsible`, `collapsed` | a collapse toggle (default for a `launcher`) and the initial state |
| `keepOut` | floating panels keep away from it; default true for `dock`, `rail`, `strip`, `launcher` |
| `narrow` | `false` hides the zone on a narrow screen; `{ kind?, items? }` replaces its kind and items there |
| `insets` | the zone counts in `layout.insets()`; default true for `dock`, `rail`, `strip`, `sheet`, false for `launcher`, `panels` |
| `detents`, `detent` | sheets: the stops (`[0.5, 1]`, 1 to 4: shares of the host's height, ascending; `"header"` first, `"content"` last, `{ share?, header?, px? }` between, see *Sheets with stops*) and the index it opens at (default 0). No `detents`: one free height, as before |
| `detentMax` | sheets with a `"content"` stop: the most it may take, as a share of the host's height (above 0, at most 1; default 0.92) |
| `fit` | `"end"` on a rail, dock, strip or launcher: when its items do not fit the room along its axis, the last ones are left out until the rest fits (see *Dropping the items that do not fit*) |
| `modified` | a condition (like an item's): the zone's `modified` is on while it holds, besides any of its items being modified. It marks the zone (a folded launcher's dot) without marking an item |

| Item field | Meaning |
|---|---|
| `type` | `tool` (one active per zone, shows its `strip`), `toggle`, `action`, `panel` (opens a panel), `value` (a commands value) |
| `icon`, `label` | required; `activeIcon`, `activeLabel` replace them while the item is active or armed; `title` is the tooltip and `activeTitle` replaces it the same way (without it the tooltip does not change). The renderer's `aria-label` is the `label` (unless `ariaLabel` is set), so all three follow the state |
| `ariaLabel`, `activeAriaLabel` | text (string or `{ <lang>: string }`, like `label`): the spoken name, when it must differ from the short visible `label`. `ItemView.ariaLabel` carries `activeAriaLabel` while the item is active or armed (else `ariaLabel`); null when the spec gives none: the renderer says `label` |
| `key` | a shortcut in `key:` syntax with `Mod` (`Mod+Z`); stored canonical |
| `strip` | tools: the strip zone shown while the tool is active (a strip is visible only then) |
| `panel`, `value` | the panel id or value name (default: the item id) |
| `setting` | `toggle` items: the name of a commands toggle (default: the item id). When one is registered under it, the item is active while it is on (an explicit `active` still wins) and a tap nobody took flips it, with no app state. With none registered the item reads `state[id]` as before; registering or removing one later is followed |
| `choice`, `option` | `toggle` items, together, exclusive with `setting`: active while the commands choice equals `option`; an untaken tap sets it. Mutually exclusive items share one `choice` |
| `show` | `evalWhen` condition on the app state: false removes the item |
| `when` | false greys it out (drawn, `enabled: false`, emits nothing) |
| `active`, `modified` | conditions for the active state and the "changed" dot |
| `badge` | name of a state key holding a number or text |
| `badgeColor` | a colour name for the badge, written and read like `color` (`ItemView.badgeColor`; null: the renderer's own) |
| `confirm` | the first tap arms it, a second within `confirmMs` (3 s) runs it; folding its zone drops the pending first tap |
| `color`, `compact` | passed to the renderer (`danger`...) |
| `tint` | `active` (default) or `always`: with `always` the renderer tints the item with its `color` at rest too (softly), and fills it while active |
| `expands` | the item says "expanded" (`aria-expanded`) instead of "pressed". Always the case for a tool with a `strip`; set it on a toggle or panel that opens a band the app draws itself (`ItemView.expands`) |
| `drag` | `true`: the item is a handle. Pressing it and moving past the tap tolerance starts the continuous gesture `drag` (see *Triggers and the order of emit*); a plain tap still taps. Without it the item has no drag listener at all (`ItemView.drag`) |
| `hideBelow` | px: the item is left out while the host is shorter than this along its zone's axis (see *Hiding by available length*) |
| `keep` | `true`: the zone's `fit` never leaves this item out |

`modes` give, per mode, the items of a zone (replacing the zone's list) or `null` (the zone is hidden). Which list a zone
uses: the user's own arrangement, else the mode's list, else `narrow.items` (when narrow), else `items`. An item is placed
at most once per context (base, each mode, wide and narrow, all zones counted), with one exception: **a `panel` item can be
placed once as a button (`dock`, `rail`, `launcher`, `strip`) and once as its window (a `panels` or `sheet` zone)**, under
the same id, so one item serves both. (Two ids that share `"panel"` also work.) Each placement has its own `ItemView`
(same label, state and `panel`); `emit` takes the one of the zone it is told (`zone`), else the first visible zone.
`moveItem` of such an item moves the placement of the kind of the target zone and leaves the other.

`checkLayout(json, { bindings })` never throws and returns `{ errors, warnings }` (unknown ids, placed twice, bad
conditions, a key bound to another command, unknown fields...). `parseLayout(json)` returns the normalized `LayoutSpec` or
throws a `LayoutError` with every error; it is idempotent.

### Triggers and the order of emit

An item used by anything calls `layout.emit(item, gesture, input)`: gestures `tap`, `hold`, `doubleTap` (pointer), and
`open`, `close`, `collapse`, `pin`, `opacity`, `move` (window gestures, panel items only), and `drag` (continuous, items with
`drag: true` only, see below). Order:

1. guards: a hidden or disabled item emits nothing;
2. a `confirm` item arms on its first tap and stops there; the second tap goes on;
3. the `layout.on('<item>:<gesture>', handler, { priority, when })` handlers (patterns `wire:tap`, `*:tap`, `wire:*`, `*`;
   the most specific first, one taker, return `false` to pass);
4. `commands.trigger('<item>:<gesture>')`: the bindings (so `"wire:tap"` can be rebound, and a command named like the item
   is the fallback for the origin);
5. for a `tap` still not taken, the command named like the item;
6. the built-in: a tool sets or clears the zone's active tool, a panel item toggles its panel, a toggle item that follows a commands toggle flips it (a `choice` item sets its option).

`emit` returns true when something took it. The built-ins are commands registered with `fallback: true`: an app command of
the same name, registered before or after, wins silently, and the built-in comes back when that command is removed.

**The drag stream.** `layout.emit(item, 'drag', { phase, at, dx, dy, mods, id, cancelled })` is `start`, then `move`s, then
`end` (`cancelled: true` when it was cut short: Escape, a pointer cancel, a second finger, the element leaving). `at` is the
pointer (client px), `dx` / `dy` the travel since the press went down (the DOM layer starts the stream on the move that leaves the tap tolerance, so `start` already carries some). The stages above run for `start` only: the guards
(an item that is hidden or disabled when it starts emits nothing), then the handlers, then `commands.trigger('<item>:drag',
{ phase: 'start' })`. Whoever takes `start` **owns the stream**: `move` and `end` go to that handler, or to that command's
`move` and `end` (a `ContinuousCommand`), and to nobody else, even if the item is disabled meanwhile, so that a stream that
started always ends. If nobody takes `start`, `move` and `end` emit nothing and `emit` returns false; the press is not a
drag then, and `emit(item, 'tap')` still works. `id` (the DOM layer passes the pointer id) keeps two streams of one item
apart; a second `start` on a stream that is still open ends the first as cancelled, and `destroy()` ends them all. A
command gets `dx` and `dy` in `e.args`, next to `item`, `zone` and `mode`. The DOM layer starts the drag on the first move
past the tap tolerance (so that move is the `start`); a press that moved that far is no longer a tap, whether somebody took
the drag or not. A hold that was already reached and then moved is a drag too. `activate()` (the keyboard) emits `tap` only.

```ts
layout.on('send:drag', (e) => {                 // an item { "type": "action", ..., "drag": true }
  if (e.phase === 'start') ghost.show(e.at)
  else if (e.phase === 'move') ghost.moveBy(e.dx!, e.dy!)
  else e.cancelled ? ghost.hide() : sendTo(screenAt(e.at))   // 'end'
})
// or bound: { "pull": ["send:drag"] } with os.command('pull', { start, move, end })
```

A handler takes the trigger unless it returns `false`, as everywhere in gesture-os: a handler that only watches (a log,
an analytics hook) must `return false`, or it silently stops the commands and the built-ins. To follow what is shown
rather than what is pressed, use `layout.subscribe`.

`setTool(zone, item | null)` takes the zone that **holds** the tool (`'bottom'`), not its strip zone. A confirm item that
is armed shows its `activeLabel` / `activeIcon` (« Confirmer ? »): `ItemView.label` and `icon` already carry them.

### Commands, keys, navigation

`createLayoutCore` makes its own commands instance, or takes yours (`commands`). The items' `key`s are not baked into a
bindings layer: `layout.bindings()` lists the items shown and enabled right now, so read it at each dispatch:

```ts
const os = createCommands({
  state: () => ({ ...appState, ...layout?.layoutState() }),                  // layout.navigating, layout.mode, layout.narrow
  bindings: () => resolveBindings(layout?.bindings(), LAYOUT_BINDINGS, mine),
})
layoutCommands(layout, os)                                                    // layout:focus / next / prev / zone / activate / exit
```

Navigation moves a focus over the enabled items of the visible zones. A collapsed zone counts as its own toggle
(`focus.item === ZONE_TOGGLE`). `next` and `prev` wrap, `nextZone` / `prevZone` cycle the zones, `activate` emits a tap
(with the source of the command), `exit` ends it. The focus follows changes: a hidden item moves it on, a zone that goes
away passes it to the next one. Default bindings (`LAYOUT_BINDINGS`):

| Command | Hand (`LAYOUT_NAV_BINDINGS`) | Keys, only while `layout.navigating` |
|---|---|---|
| `layout:focus` | `hand:fistHold`, `hand:pinchHold` | |
| `layout:next` | `hand:moveRight`, `hand:moveDown` | Arrow right, down |
| `layout:prev` | `hand:moveLeft`, `hand:moveUp` | Arrow left, up |
| `layout:zone` | `hand:flick` | Tab (Shift+Tab goes back) |
| `layout:activate` | `hand:pinch` | Enter, Space |
| `layout:exit` | `hand:open` | Escape |

Outside the navigation all of them but `layout:focus` return `false`, so `hand:pinch` and `Escape` still reach the app.
The hand names are plain trigger strings; `gesture-os/hands` has to emit them.

### Panels and keepOut

`createLayoutCore(json, { panels })` (or `layout.attachPanels(panels)`) lights up `panel` items while their panel is
visible and toggles it on tap. The renderer reports each zone's rectangle (`layout.setZoneRect(id, rect | null)`, relative to the
host; the DOM layer measures it for you), and `layout.keepOut(host)` returns the rectangles of the visible zones with
`keepOut`. Pass it to the panels, whichever is created first:

```ts
let layout
const panels = createPanels({ keepOut: layoutKeepOut(() => layout) })
layout = createLayout(host, json, { panels })
```

The layout calls `panels.relayout()` (once per microtask) when those rectangles change.

### Hiding by available length

`hideBelow: 700` on an item leaves it out of the view (like a failed `show`: no entry, separators tidy up) while **the room its
zone has along its axis** is under 700 px. The axis is the height for a zone on the left or the right (rail, launcher) and
the width for a zone on the top or the bottom (dock, strip, sheet); a `panels` zone has no axis, so `hideBelow` does nothing
there. The room is:

> the host's length along the axis, minus what the other zones cover of that axis where they overlap this zone's span.

Exactly: the *other* zones that count in `insets` (their `insets` field, by default docks, rails, strips and sheets) and
are anchored across the axis (a top, bottom or sheet zone for a vertical axis; a left or right zone for a horizontal one)
cover from their edge to the far side of their box: their live cover (`setZoneCover`, a `data-gos-cover` box) when there is
one, else their measured box. A zone only counts if its box overlaps this zone's span across the axis by more than 0 px
(touching is not overlapping); this zone's span is its own measured box, or the whole host while it has none. The largest
cover from each end counts, and the room is never negative. A rail with a sheet over its bottom has the host's height minus
the sheet's height, **live while the sheet opens, closes or is dragged** (the view is re-read at every change of a box or a
cover, and a subscriber is told when an item comes or goes); a dock beside the rail, not under it, takes nothing from it.

Until a host size is known nothing is hidden. Items drop in the order of their thresholds, so the most important ones carry
the lowest (or no) `hideBelow`. `layout.setHostSize(width, height)` gives the size; `createLayout` measures the host (with
the zones, once per frame, on resize). **`createLayout(host, spec, { hostSize })`** takes the size yourself, for an app whose
host is not the box that matters: a `{ width, height }` or a function returning one (or null for the host's own), read at
each measure and used for `hideBelow`, `insets()` and the narrow flag; zone boxes stay relative to the host's top left; call
`layout.measure()` when it changes.

### Obstacles: what is over the view and is not a zone

An app often has its own things over the view: a bottom sheet, a band. They are not zones, but they take room from them.
`layout.setObstacle(id, rect | null, { edge?, insets? })` gives one: `rect` is in host coordinates (like `setZoneRect`), `null`
removes it. **It counts exactly like a zone's cover** on the edge it covers, in `hideBelow`, `fit`, `layout.room(zone)` and
(unless `insets: false`) `insets()` / `subscribeInsets`, only where it overlaps the zone's span across its axis. `edge` is
`top`, `right`, `bottom` or `left`; by default the edge it sits against (a rectangle that spans the host's width and not its
height is a top or bottom one, the reverse a left or right one, any other the pair its longer side says, then the nearer of
the two). **Give `edge` whenever the element is not flush against a host edge** (a band floating above a bottom bar, a card
inset from the side, a wrapper whose box is taller than what it draws): the default only sees the box, and "the nearer edge"
is the half of the host its centre is in, so a box that reaches far above what it shows is taken for a top one and a rail
keeps almost no room. Explicit `edge` always wins:

```ts
layout.trackObstacle('band', bandEl, { edge: 'bottom' }) // floats 12 px above the bottom bar
```

Nothing is told when nothing changed; a non-finite value is ignored; a rect with no size covers nothing.

`layout.room(zone)` is what `hideBelow` and `fit` compare with (null while unknown): the room the zone has along its axis.

With the DOM layer, **`layout.trackObstacle(id, element, options?)`** measures the element relative to the host (when it
resizes, when a `style` or `class` attribute changes in it, and every frame while a CSS transition or animation runs in it, as
for a `data-gos-cover` box) and removes the obstacle when the element leaves the document; it returns the function that stops.
In Vue, `useLayoutObstacle(id, elementRef, options?)` (from `gesture-os/layout/vue`) tracks while mounted and the ref is set.

### Dropping the items that do not fit

`"fit": "end"` on a rail, dock, strip or launcher leaves out **the last items, in order, until the rest fits** in the room
the zone has along its axis (the same `room` as `hideBelow`, which applies first: the items it hides take no room). An item
with `"keep": true` is never left out (if the `keep` items alone overflow, nothing more is dropped). The core cannot measure,
so the renderer reports lengths: `layout.setItemExtents(zone, { <itemId>: px }, { gap, groupGap, groupPadding, separator, padding })`:

- the length of each item along the axis; an id not listed **keeps its last value**, so an item that is left out (it is not
  drawn, so it cannot be measured) stays known; an item never measured counts as the average of the others, and nothing is
  left out while none is known. `null` forgets everything (the zone shows all its items again);
- `gap` between two entries (an item, a group or a separator), `groupGap` between the items of a group, `separator` the length
  of a separator entry itself, `padding` everything else along the axis: the zone's own padding and border and its margins to
  the host's edges (the room is counted from the host's edges, not from the zone's box). Each keeps its last value (`groupPadding`: a group's own padding and border).

A group that loses its last item is gone, and a separator never leads, trails or doubles (as for `show`). An item comes back
only when it fits with `FIT_SPARE` (6) px to spare, so a size at the limit does not flicker. The room never depends on the
zone's own box along its axis, only on the host, the other zones and the obstacles, so dropping items cannot feed back into it.
A tool that `fit` leaves out stays the zone's active tool, for when it is drawn again (its strip is not shown meanwhile).

### Insets: what the zones cover

`layout.insets()` is `{ top, right, bottom, left }` in px: for each edge, the distance from the edge of the host to the far
side of the visible zones anchored to it (docks, strips and sheets go along the top or the bottom; a rail or a launcher
along a side; `insets: false` / `true` on the zone overrides the default). A bottom dock under a sheet gives the sheet's top.
Keep a 3D model centred in the host minus those insets. `layout.subscribeInsets(fn)` is called once per change (rounded to 0.1 px).
A zone's rectangle is the one measured for `keepOut`; for a block that opens, closes or is dragged (its own box does not
move), mark the animated box (usually the wrapper that clips it) with `data-gos-cover`: `createLayout` measures that box
for the insets instead, and again every frame while a CSS transition or animation runs in the zone and when a `style` or
`class` attribute changes in it. Without the DOM layer, report it with `setZoneCover(zone, rect | null)`; a cover with no
size covers nothing.

### Sheets with stops (detents)

`"detents": [0.5, 1]` on a `sheet` zone (or on a `panels` zone whose `narrow.kind` is `sheet`) gives it stop heights, as shares
of the host's height, and `"detent": 0` the stop it opens at. A stop can also be **`"header"`** (the sheet's header and grab
bar only; first in the list) or **`"content"`** (the content's natural height, capped by `detentMax`, a share of the host's
height, 0.92 by default; last in the list), mixed with shares in ascending order: `["header", 0.5, "content"]`. The renderer
measures them (the core knows no sizes): at a `"content"` stop the sheet follows the content's height while it changes, and the
stop is never below the one before it. `ZoneView.detents` (numbers and the two words), `ZoneView.detentMax` and
`ZoneView.detent` (the index) carry them; `layout.setDetent(zone, index)` moves the sheet (an index out of range, or a zone
with no detents, is ignored) and the choice is in `snapshot()` (`detents: { <zone>: index }`). Dragging, snapping and the
keyboard are the renderer's. The all-numbers form is unchanged.

A stop can also be **the larger of several measures**: `{ "share": 0.52, "header": 90 }` is `max(52 % of the host's height,
the height of the "header" stop + 90 px)`, and `"px"` is a fixed height; at least one field, `share` above 0 and at most 1,
`header` and `px` above 0 and finite. Use it for a half stop that must show the header and a little content on a small screen
(`Detent` is `number | "header" | "content" | DetentLargestOf`). Such a stop sits anywhere between `"header"` and `"content"`;
the strictly-ascending check only compares the plain shares (a measure in px cannot be compared without a screen), and the
renderer never puts a stop under the one before it.

### Snapshot

`layout.snapshot()` is plain JSON: `{ v: 1, mode, collapsed, tools, overrides }`, with no app state. `overrides` are the
user's arrangement from `layout.moveItem(item, zone, index)` (per mode and per narrow) until `layout.resetItems(zone?)`.
`restore()` is lenient: unknown zones, items and modes are ignored, never thrown.

### The view model

`layout.view()` returns the same object until something visible changes; `layout.subscribe(fn)` is called once per change.
`LayoutView = { mode, narrow, lang, navigating, focus, zones }`; each `ZoneView` has `id`, `kind` (after `narrow`),
`side`, `label`, `visible`, `collapsible`, `collapsed`, `keepOut`, `owner` (the tool that shows a strip), `focused`,
`toggleFocused`, `modified` (any shown item of the zone is modified, or the zone's own `modified` condition holds), `badge` (the shown items' badges as one number: numbers
add up, a text badge counts 1; null when 0), `detents`, `detentMax`, `detent` (sheets) and `entries`: `{ type: 'item', item }`, `{ type: 'separator' }` or `{ type: 'group', items }`. An
`ItemView` has `id`, `type`, `icon`, `label` (the language chosen by `setLang`), `ariaLabel`, `title`, `key`, `enabled`, `active`,
`modified`, `armed`, `focused`, `badge`, `badgeColor`, `expands`, `strip`, `panel`, `value`, `color`, `tint`, `compact`. Hidden zones are listed with
`visible: false` so a renderer can animate them away; separators never lead, trail or double up.

### DOM layer and Vue

`createLayout(host, spec, opts)` is the core plus: the narrow flag measured from the host's width (or `narrow: true | false`),
`layout.zone(el, zoneId)` (measures the element into `keepOut`, returns cleanup), `layout.item(el, itemId, zoneId?)` (one
`createGestures` per item: tap, hold, doubleTap, with a doubleTap nobody takes falling back to a tap, and drag for the
items with `drag: true`), `measure()` and
`destroy()`. Nothing touches the DOM at import time. In Vue, `provideLayout(layout)`, `useLayout()` (`{ layout, view }`),
`watchLayoutState(source)` (calls `refresh()`), `useLayoutZone(zone, elRef)` and `useLayoutItem(item, elRef, zone?)`.

### What a renderer must do

- Draw `view.zones`, nothing else; keep hidden zones in the tree if it animates them.
- Register zone and item elements (`useLayoutZone` / `useLayoutItem`); do not also call `emit` from a mouse or touch `click`.
- For keyboard activation of a native button, call `layout.emit(item, 'tap', { source: 'key' })` on a `click` whose `detail` is `0`.
- Show `armed` (usually the `activeLabel`), `modified`, `badge` and `focused`; grey out `enabled: false`.
- Call `layout.refresh()` when the app state changes and `setLang` when the language does.

## Handoff

`gesture-os/handoff` takes a view and sends it to another screen (a browser tab, a window, a device running the app),
where it reappears as an exact copy. By default it is *moved*: the source closes it once the target confirmed. It can be
*copied*: the source keeps it. The core is pure (no DOM, no network at import time); the link between screens is an
injected `Transport` (`gesture-os/transport`, re-exported by `gesture-os/handoff`).

```ts
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })          // the tabs and windows of this browser
const handoff = createHandoff({ transport, os, layout, panels })     // each part given travels, nothing else to declare

handoff.register(boardEl, {                                           // the element you gave to attach(), or any object
  kind: 'board',                                                      // a screen only receives the kinds it registered
  serialize: () => board.toJSON(),                                    // the content is yours (JSON)
  hydrate: (content) => board.load(content),                          // may be async; a throw refuses the transfer
  close: () => board.hide(),                                          // 'move' only, after the target confirmed
})

handoff.on('targets', (list) => renderChips(list))                    // { id, name, kind, kinds, meta? }[]
const result = await handoff.send(list[0].id)                         // or handoff.copy(id); { ok: true } or { ok: false, reason }
```

What travels, and who owns it: the **content** is the app's (`serialize` / `hydrate`); the **settings** are `os`
(`os.snapshot()`: the values of `createCommands()`); the **menus** are `layout` (mode, collapsed zones, active tools); the
**windows** are `panels`. A part is any object with `snapshot()` and `restore()`. On the target the content is hydrated
first, then the settings, the layout and the panels: what the content creates must exist before it is set. `handoff.capture()`
and `handoff.apply(state)` do the same without a transport (save a view, restore it).

- **Move or copy.** `send(id)` moves, `send(id, { mode: 'copy' })` and `copy(id)` copy. On a move the source's `close()` is
  called only after the target applied the view and answered; on a refusal, a timeout (`timeoutMs`, 8 s), a `cancel()` or a
  failed send nothing is closed and the result says why (`refused`, `timeout`, `cancelled`, `unsupported-kind`, `failed`,
  `too-big`, `busy`, `no-target`, `no-view`). A view is sent once at a time. `cancel()` stops a transfer the target has not
  applied yet; one it applied stays there (the source then keeps its own view too).
- **Who may send.** `accept(offer)` decides on the target; the default accepts the screens of your own account or browser
  (peers of kind `'own'`) and of an open bridge (kind `'bridge'`, see *Bridges* in the Relay section). A bridge exists only
  after the person on the receiving side agreed to it, and while it is open its screens accept transfers without another
  question. Before this default, `'bridge'` peers were refused; pass `accept` to ask each time (or to keep refusing).
- **Through a bridge.** The other screen does not share your account: it cannot open a link into your storage and may not
  be allowed to see everything you can. `serialize(ctx)` gets `ctx.target` (a `Peer` with `kind`): when `ctx.target.kind` is
  `'bridge'`, send the content by value, not a reference (an id, a URL that needs your session), and send a restricted
  version if the document has parts that are yours alone. On the other side `hydrate(content, ctx)` sees `ctx.source.kind`
  and can treat a document that came from a bridge as a copy. `targets()` lists bridge screens with `kind: 'bridge'`, so the
  UI can mark them. The move or copy goes both ways: the guest can send back.
- **Commands.** With `os` (or `commands`) `handoff.send` (`{ to?, mode? }`), `handoff.copy` and `handoff.cancel` are
  registered (the spatial controller adds `handoff.throw`, see below), so a key, a gesture or a hand pose can start a transfer; with a single target `to` is optional.
- **Events.** `handoff.on('targets' | 'transfer' | 'received' | 'sent', fn)`: `transfer` reports every state change on both
  sides (`offering`, `receiving`, `done`, `failed`, `cancelled`; a failure has `reason` and, when known, `message`, the same free
  text as the result's, for the app to show or not), `received` fires on the target after the view is applied,
  `sent` on the source after the ack.

Transports that exist today: `createMemoryHub()` (in-process, for tests and demos) and `broadcastTransport()` (the tabs and
windows of one browser, over BroadcastChannel; a tab that closes or crashes leaves the target list). The account relay,
for screens on other devices, is a separate entry, `gesture-os/relay`, documented in its own section. The wire protocol is
in [SPEC.md](SPEC.md), and a runnable page is in `examples/handoff/` (open it in two tabs).

**Sending to several chosen peers.** `send({ channel, type, to, body })` takes `to` as one peer id, absent (every reachable peer),
or an array of ids (`to?: string | readonly string[]`): exactly those peers, **as one message** (one envelope for the size limit,
one for the relay's rate limits, not one per recipient). In an array duplicates and this screen's own id are dropped, every id
must be a non-empty string, and there are at most `MAX_RECIPIENTS` (64). An array that is empty once cleaned, or too long, makes
`send()` return `false` and sends nothing: it never falls back to a broadcast. A one-element array is the string form. Ids that
are unknown or not reachable are skipped; when none is reachable `send()` answers as for an unknown single `to`. Each recipient
receives an envelope whose `to` is **its own id**: the other recipients are not disclosed to it, and `Envelope.to` stays
`string | undefined` for handlers. All the transports do it (the memory hub, `broadcastTransport`, `relayTransport` and the relay,
`directTransport`, which sends direct to the listed peers that have an open channel and the rest in one message through its base).
`cleanRecipients(to, selfId)` and `WireEnvelope` are exported for whoever writes a transport (`createTransportBase`'s `post`
now gets a `WireEnvelope`, whose `to` may be an array of two or more ids).

### Placing devices and dragging to an edge

Chips are the base. On top of them the person can place their devices on a plan once (a few millimetres off is fine), and
then drag the view towards a screen edge that has a neighbour: the edge lights, the neighbour shows the card coming in
at the right height in real time, and a release (or a throw) sends the view there. The library provides the model, the
maths, the protocol and the progress values; **it draws nothing**, a component library does.

```ts
import { createHandoffSpatial, trackHandoffSpatial, approxSizeMm } from 'gesture-os/handoff'

const spatial = createHandoffSpatial({
  handoff, transport,
  device: 'studio-laptop',                                // this screen's stable id: the app keeps it across reloads
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
  store: { load: () => JSON.parse(localStorage.gosPlan ?? 'null'), save: (a) => { localStorage.gosPlan = JSON.stringify(a) } },
})
spatial.place({ x: 0, y: 0, ...approxSizeMm(innerWidth, innerHeight) })                  // this screen, on the plan
spatial.place({ x: 330, y: 40, width: 70, height: 150 }, 'phone')                         // a neighbour to its right
trackHandoffSpatial(host, spatial)                                                         // data-gos-handoff* and --gos-handoff-*

layout.on('card:drag', (e) => {                           // an item { "type": "action", ..., "drag": true }
  const at = { x: e.at!.x - hostLeft, y: e.at!.y - hostTop }                               // host coordinates
  if (e.phase === 'start') spatial.start(at)
  else if (e.phase === 'move') spatial.move(at)
  else if (e.cancelled) spatial.cancel()
  else void spatial.end(at)                               // sent, or null: the card springs back
})
```

- **The plan** is `Arrangement`: `{ v: 1, t, screens: { [device]: { x, y, width, height } } }` in millimetres, origin top
  left, y down. Pure functions in `gesture-os/handoff`: `place`, `unplace`, `neighbours(a, device, { gap })` (facing edges
  within `gap`, 30 mm, whose spans overlap: the span of my edge that touches, and `map(pos)` from my position along the edge to
  the neighbour's), `neighbourAt`, `snap(a, device, rect, { within })` (for the placement screen: touches or aligns with the
  screens nearby, never overlaps), `approxSizeMm`, `isArrangement` (a lenient, bounded reader for what comes from a
  network or a storage). A device that is not placed has no neighbour: it stays a chip.
- **Screens that do not touch.** `neighbours(a, device, { reach: 'direction' })`, and `createHandoffSpatial({ neighbours:
  { reach: 'direction' } })` for the controller, make an edge lead to every screen that lies in its direction, however
  far, and even to one that overlaps this one (the windows of one desktop are rarely tiled; an overlapping window counts
  for the one direction its centre mostly lies in). An edge with a screen in its direction leads somewhere over its whole
  length; where along the edge only chooses between several screens: the nearest takes the part of the edge it faces, a
  farther one what still shows either side of it, and the parts that face nothing go to the span next to them. A screen
  beyond a corner gets the free end of both edges of that corner (`corner`, a share of the edge, 0.25; 0 leaves such
  screens out). The controller then reads the plan without the screens that are offline, which would hide the ones
  behind them. The default (`touch`) is unchanged.
- **Screens behind another one.** In a row of three, the third stands wholly behind the second: no edge leads to it, so
  it has no span and is listed in `behind` of the span in front of it (nearest first; so is the diagonal of a grid of
  four, behind both screens of its corner). The controller reaches them by staying: once the card has been aimed at one
  span, at least half way, for `passMs` (800 ms; 0 turns it off), the target moves on to the next screen behind, then
  the next, then back to the nearest. `aim.passed` says how many screens were passed over and `aim.behind` how many
  stand behind the nearest one (to draw "2 of 3"); the `aim` event fires at each change, the screen that is left gets
  the end of its preview and the new one sees the card come. Aiming at another span starts again from the nearest, and
  backing off under half way stops the count. A throw from further away, and `throwTo`, go to the nearest.
- **The plan is shared.** `setArrangement` / `place` / `unplace` save to `store`, and send the plan to the other screens of
  the account; the last change wins (`t`, the larger text on a tie), also for a screen that joins later. It never goes
  through, nor comes from, a bridge peer. `spatial.screens()` lists the known devices (placed ones, online or not, and online
  ones not placed yet) for the placement screen; `spatial.neighbours()` the ones of this screen, with `peer: null` when
  the device is offline (not a drop target).
- **Aiming.** While the card is dragged, `spatial.aim` (and `on('aim')`, at every move) says the edge within `edgeZone` (72 px)
  that has an *online* neighbour at that position, `pos` along it, `progress` from 0 (outside the zone) to 1 (at the edge) and
  the `target`. A finger cannot pass the physical edge, so the zone starts before it and the speed counts: `velocity` is
  smoothed from the last moves.
- **The neighbour sees it coming.** Up to `previewHz` (30) times a second the target gets a preview; `on('incoming')`
  there gives `{ id, from, edge, pos, progress, mode, kind, image }`: `edge` is *its own* edge the card comes through and `pos`
  the mapped position along it. `image` is the view's `preview()` (a `data:image/` URL of at most 64 KB, asked once at the
  start of the drag, never waited for) or null. `null` ends it: the card left, the drag was cancelled or dropped, the sender
  disappeared, or 2 s passed without news.
- **Release.** `end()` sends (`handoff.send` with the edge it comes through) when the aim is at least half way, or the
  speed towards that edge is at least `flingSpeed` (1.2 px/ms); a throw from further away counts too when the line lands
  on an edge that has an online neighbour. Otherwise it resolves `null`. `on('drop')` always fires, with the result.
  The target's `received` and `transfer` events carry `via: { edge, pos }` so the card can enter through the right edge.
- **What a renderer reads.** `trackHandoffSpatial(el, spatial)` sets `data-gos-handoff` (`idle` | `aiming` | `incoming`),
  `data-gos-handoff-edge`, `data-gos-handoff-mode` and the custom properties `--gos-handoff-progress`, `--gos-handoff-pos`
  (0..1), `--gos-handoff-x`, `--gos-handoff-y` (the pointer, px, aiming only), `--gos-handoff-vx`, `--gos-handoff-vy` (px/ms),
  and returns a cleanup. No styles: light the edge, draw the ghost, spring the card back on a `null` drop.
- **What is approximate.** The sizes (`approxSizeMm` assumes 96 CSS px per inch; a phone's real density differs) and the
  placement (by eye), so a neighbour is "about there"; a gap of a few centimetres is tolerated on purpose. The mapped
  position is proportional to the edge span, not to the physical distance. `pos` is a hint to draw with, never an address.

### Pairing by dragging across

Placing devices by hand is the fallback. The plan can also fill itself: a drag that leaves one screen through an edge and
comes in at another one a moment later says that the two are neighbours across those edges. No hardware, it works
everywhere, and it is precise enough for a plan that is approximate anyway. It only ever *proposes*: the person decides.

```ts
const spatial = createHandoffSpatial({ handoff, transport, device, size, store,
  sizeMm: () => ({ width: 70, height: 150 }),             // optional: the real size in mm (default approxSizeMm(size()))
  // autoAccept: true,                                    // optional: no question, the proposal is applied at once
})
watchEdgeEntries(host, spatial)                           // the other half: a pointer coming in through an edge

spatial.on('pairing', (e) => {
  if (e.phase === 'proposed') showQuestion(e, () => spatial.acceptPairing(e.id), () => spatial.declinePairing(e.id))
  else closeQuestion(e)                                   // 'accepted' | 'declined' | 'expired' (after pairTtl, 15 s)
})
```

- **Source.** A drag released (or thrown) through an edge that has no placed neighbour at that position sends an `exit`
  notice to the other screens of the account (`own` peers only; never a bridge) and emits `{ phase: 'exit', id, edge, pos }`
  so a renderer can say "bring it to the other screen". Nothing is transferred: there was no target. An exit through an
  edge that has a neighbour, online or not, is the normal transfer.
- **Target.** `watchEdgeEntries(el, spatial, { edgeZone, inward })` (DOM, passive listeners, never `preventDefault`) reports
  `spatial.entered({ edge, pos })` for a pointer, mouse, finger or pen, whose first position on `el` is within `edgeZone`
  (72 px) of an edge and that then moves `inward` (6 px) in. Without the helper, call `entered` yourself. It is ignored
  (returns `false`) unless another screen's drag left within `pairWindow` (2500 ms). The window is measured on the
  receiving screen's own clock, from the time the notice *arrived*, so screens whose clocks differ still pair. Several
  screens may report an entry for one exit: the first one the source gets wins.
- **The proposal.** The source computes it and both screens get the same `{ phase: 'proposed', id, from, to, edge, entryEdge,
  rects, moves }`: `from` is the screen the drag left and `to` the one it entered, each `{ device, peer, name }`; `edge` is the
  source's edge, `entryEdge` the edge of the other one (not `opposite(edge)` when that screen is turned: it is placed across
  `edge` all the same, rotation is not modelled, and a renderer may warn); `rects` the two screens as they would be placed
  (mm); `moves` the device that was already placed and would move (both were placed), else `null`. Neither placed: the source
  goes to the origin and the other next to it. One placed: the other goes next to it. Both: the entering one moves. In all
  cases the exit position and the entry position face each other. `acceptPairing(id)` on either screen applies it through
  the normal plan change (saved, synced, last change wins) and tells the other (`accepted`); `declinePairing(id)` says
  `declined`; nobody answering in `pairTtl` is `expired`. `spatial.pairing` is the proposal waiting, or `null`.
- **The geometry alone.** `pairPlacement(arrangement, { from: { device, edge, pos, mm }, to: { device, edge, pos, mm } })`
  returns `{ rects, moves }`, pure.
- **Limits.** Everything received is validated and bounded (one pending exit per peer, sizes, numbers); a malformed or
  stale message is dropped; the source accepts one entry per exit.

**Windows of one computer.** Two windows of the same computer can read where they are (`screenX`, `outerWidth`...). Give
the controller a `desktop` key that is the same for the windows of one computer (an id the app keeps in `localStorage`,
which the windows of one browser profile share): it travels in the `device` message. Then
`trackWindowPlacement(spatial, { intervalMs: 1000 })` places *this* window on the plan from its position and follows it
(no event reports a window move, so it polls at a low rate) as soon as an online screen announced the same key; it stops
on `spatial.destroy()` or when you call the function it returns. Other devices are never moved by it.
`windowPlacement(win?, { ppi?, content? })` is the reading alone (the rectangle in mm, or `null`; it never throws).
It lives in its own file (`spatial-window.ts`), takes `win` as an argument and feature-detects what it reads. The
Window Management API (`getScreenDetails()`) could refine it with the true size and position of each monitor; it is not used.

**The hand throws.** With `os` (or `commands`, as for `createHandoff`) the controller registers `handoff.throw`
`{ edge: 'left' | 'right' | 'top' | 'bottom', pos?: 0.5, mode?: 'move' | 'copy', view? }` and `handoff.throwCopy`: they send the
view to the *online* neighbour across that edge at that position, with the same `via`, `aim` and `drop` as a released
drag (a renderer animates them like a thrown card), and return `false` when there is none, so a binding falls through.
`spatial.throwTo(edge, opts)` is the same without a command. A binding line has no arguments of its own: the command
gets the trigger's. So there are two ways to say the edge without code. `handoff.throwLeft`, `handoff.throwRight`,
`handoff.throwTop`, `handoff.throwBottom` (and `handoff.throwCopyLeft`...) fix it, and `handoff.throw` reads `direction`
(`'left'` or `'right'`) when there is no `edge`, which is what the wall recognizer's `hand:flick` carries in its `detail`:

```json
{ "bindings": {
    "handoff.throw": ["hand:flick"],
    "handoff.throwRight": ["key:Mod+Alt+ArrowRight"],
    "handoff.throwLeft": ["key:Mod+Alt+ArrowLeft"]
} }
```

`hands.use('wall')` and `bindHands(hands, os)` are all that is needed on the hand side. A flick to the *right* of the
picture (as the recognizer reports it: check it on your camera, a mirrored one swaps the sides) sends the view to the
right neighbour. There is no separate swipe trigger: `hand:flick` is the one that exists today, and it needs the `wall`
recognizer. Another hand trigger (`hand:fist`, a held pose) fits a fixed edge the same way:
`"handoff.throwRight": ["hand:thumbupHold"]`.

## Presence

`gesture-os/presence` lets several people look at the same view from different screens: who is there, in what role,
where their pointer is, whose view to follow, which settings are shared, and the operations the app sends to everybody.
It is the multiplayer core: no DOM, no network, only a `Transport` (tabs, the account relay, the in-memory hub) and
injected clocks. Everything travels on the channel `presence`.

```ts
import { createPresence, broadcastTransport } from 'gesture-os/presence'

const transport = broadcastTransport({ name: 'Studio tab' })          // or relayTransport('/api/gos', { name }) for other devices
const presence = createPresence({ transport, session: 'board-42', name: 'Ada', os })   // `os`: createCommands(), optional

presence.on('participants', (list) => renderAvatars(list))            // { id, name, user?, color, role, owner, self, cursor, following, kind, meta? }[]
presence.on('cursor', ({ id, cursor }) => moveRemoteCursor(id, cursor))
board.onpointermove = (e) => presence.cursor({ x: e.offsetX / board.clientWidth, y: e.offsetY / board.clientHeight })
board.onpointerleave = () => presence.cursor(null)

presence.view({ x: camera.x, y: camera.y, zoom: camera.zoom })        // what my view shows (JSON, yours)
presence.follow(list[1].id)                                           // then `view` events come from that person only
presence.on('view', ({ state }) => camera.set(state))

presence.op('shape:add', shape)                                       // an operation of the app, to everybody; false if my role forbids it
presence.on('op', ({ from, type, body, role }) => apply(type, body))
```

Only screens of the same `session` see each other. Participants are listed self first, then by name; `participants()` is
the same array until someone comes, leaves or changes (name, user, color, role, owner, following, meta), and never changes for a
cursor (`participant.cursor` is updated in place and the `cursor` event says so). `name` is what the screen says about itself;
`user` is the display name of the account behind it as your server vouches for it (`Peer.user`, from the relay's `authenticate`;
`transport.self.user` for self; absent on other transports), never read from a presence message: show it next to a bridged
guest's `name`, but it is a hint for people, not an identity to trust in the browser. The cursor is sent at most `cursorHz`
times a second (20), the latest position wins, and `cursor(null)` goes at once; `view` is throttled the same way (`viewHz`,
15) and the last view is given to newcomers. `follow(id)` shows `following` to everybody; the `view` event only fires for the
person you follow (once at the start of following, with their last view), and following ends when they leave. The
position's `x` and `y` are in your own unit (usually 0..1 of the view), `space` says what they are relative to; a view onto a
3D model may add `z`, a third coordinate (finite number, else dropped without dropping the cursor), so that every screen points at
the same point of the model and projects it with its own camera. Drawing the
cursors, avatars and follow badges is the job of a component library, not of this core.

**Roles.** One rule, computed the same way on every screen. A participant is an *owner* in my eyes when it claims `owner` and
I trust it (`trust(peer)`, by default the peers of kind `own`: your own tabs and devices), or it is me and my `owner` option
is true. Its effective role is the last role an owner gave it with `setRole(id, role)`, else the role it claims when it is
an owner, else `guestRole` (default `observer`). Assignments travel in a `role` message and in the `hello` of every owner, so
a newcomer learns them. The sender checks its own role (the call returns `false`) and every receiver checks the sender's
(the message is dropped and `refused` is emitted), so a modified client gains nothing.

| Role | Cursor, view, follow | Ops | Settings |
| --- | --- | --- | --- |
| `full` | yes | all | yes |
| `comment` | yes | only types that start with `comment:` | no |
| `observer` | yes | no | no |

Tabs and devices of one account need nothing: everybody is owner and `full`. For a host and a guest, join through a bridge,
with the host as owner, the guest told whom to believe, and **each side naming the other in `audience`** (see below):

```ts
const host = createPresence({
  transport: hostLink, name: 'Host',                                  // owner, full
  audience: (peer) => peer.kind === 'own' || invited.has(peer.id),    // host side: own screens plus the invited bridge peer ids
})
const guest = createPresence({
  transport: guestLink, name: 'Guest', owner: false,
  trust: (peer) => peer.kind === 'own' || peer.id === hostId,        // the guest believes the host's claims
  audience: (peer) => peer.kind === 'own' || peer.id === hostId,     // guest side: the host's peer id
})                                                                    // observer on both screens until...
host.setRole(guest.self.id, 'comment')                                // ...the host says otherwise; both screens agree
```

**Who is in a session.** `audience(peer)` says who is let in at all; `trust(peer)` says whose claims of role and ownership are
believed: two different questions. By default the audience is `peer.kind === 'own'` (this account's screens), so a screen of
another account linked by a bridge, even with the same `session` id, is not part of it: presence messages (hello included),
and those of everything built on it (`presence.extend`, `createShared`), are sent **only** to the peers of the audience, each
time addressed (one message listing them, never a broadcast), and whatever comes from any other peer is ignored as if it had not
arrived (it never becomes a participant, raises no `refused`). A bridge is a link accepted by hand so that chosen things can be
sent, not an invitation to every session: to let a bridged screen in, **both sides** name each other. The predicate is asked
when the transport's peers change and on `presence.refresh()`, and the answer is kept: never per message (a throw counts as
`false`). When the answer changes for a reason the transport does not report (the app invited somebody), call `presence.refresh()`:
the peers that entered get this screen's hello and current view as a newcomer would (and answer with theirs), the peers that left
are told this screen is gone from the session (as `destroy()` tells), forgotten here (out of `participants()` at once, cursor and
view dropped, no longer followed) and sent nothing afterwards, shared document included. `presence.audience()` lists the ids in
it now. With an empty audience nothing is sent (`op()` and `extend().send()` return `false`); an audience of more than 64 peers is
sent in several messages.

**Shared settings.** With `os` (a `createCommands()`), a change made here to a value, toggle or choice is sent as
`setting`, at most `settingsHz` times a second (20) per name, with the latest value winning and the last one always sent;
a setting received is applied with `os.restore()` and never sent back. `settings` chooses which are shared: `true` (all, the
default with `os`), `false`, a list of names, or a predicate. Unknown names and wrong types are ignored, and only `full`
may change settings.

**Simulation.** `createSimulation({ hub, participants })` (same entry) plays scripted participants on a memory hub, for a demo
or a test without a second device. Each one joins with its own `createPresence` and plays steps at times in ms:
`{ at, cursor }`, `{ at, view }`, `{ at, op: [type, body] }`, `{ at, setting: [name, value] }`, `{ at, follow }`, `{ at, leave: true }`;
`loop: true` plays the script again. A scripted participant of another account is let in by `audience` like any other (its own
`audience` option, default its account's screens). The clocks are injectable (`now`, `setTimer`, `clearTimer`).

```ts
const hub = createMemoryHub()
const sim = createSimulation({ hub, participants: [{ name: 'Grace', steps: [
  { at: 0, cursor: { x: 0.2, y: 0.2 } }, { at: 800, cursor: { x: 0.6, y: 0.4, down: true } }, { at: 1500, op: ['comment:add', { text: 'here?' }] },
], loop: true }] })
sim.start()
```

### Shared document

For several people editing the same thing live, `createShared` (same entry) gives a replicated key/value document on top of
a presence: you describe your data as keyed JSON values and get live two-way editing, a late joiner's catch-up and repair of
lost messages, without inventing ordering, merging or syncing yourself.

```ts
import { createPresence, createShared } from 'gesture-os/presence'

const presence = createPresence({ transport, session: 'board-42' })
const shared = createShared({ presence, name: 'board:42' })    // screens that pass the same name share the document

shared.on('change', ({ changes, local }) => { for (const c of changes) render(c.key, c.value) })   // value undefined: deleted
shared.set('note/a1/text', 'hello')                            // any JSON value; false when refused here (role, limits, bad key)
shared.set('note/a1/pos', { x: 10, y: 20 })
shared.batch(() => { shared.delete('note/a1/pos'); shared.set('note/a2/text', 'two') })   // one message, one event
shared.keys('note/a1/')                                        // sorted live keys under a prefix; also get, has, entries, size
shared.seed(savedNotes, savedAt)                               // load a document you stored at `savedAt` (ms): see below
localStorage.board = JSON.stringify(shared.snapshot())         // and shared.load(JSON.parse(localStorage.board)) to keep it between sessions
```

The rules, in plain words:

- **One key, one value, last writer wins.** Writes are ordered by a hybrid logical clock (the writer's wall clock, then a
  counter, then its replica id as the last tie-break; it never goes backwards and jumps past any clock it sees). Replicas
  that have seen the same writes hold exactly the same entries, whatever the order or duplication of delivery. A deletion is
  a *tombstone* with a clock, so a late write older than the deletion does not bring the key back. Tombstones are kept;
  `compact(before)` forgets those older than `before`, and is safe only when every replica is past that time (a screen that
  was away and still holds the value would bring it back).
- **A write from the future is refused.** A received clock more than `maxDriftMs` (5 minutes) ahead of this screen's clock is
  dropped (`refused`, reason `drift`): one such write would otherwise make the key lose every later write until that time.
- **Joining.** A newcomer asks one participant for the state (a synced one, with the power to write, is preferred; another is
  tried after a timeout or when the source leaves), receives it in chunks that respect `chunkBytes`, and `synced` turns true
  (and the `synced` event fires; again after a reconnection that was not a resume). Writes arriving meanwhile are merged, not
  lost. Alone, `synced` is true from the start.
- **Repair.** The relay is at most once: replicas also exchange a small digest (count and an order-independent hash of
  key and clock) when someone joins and, a bounded number of times, after their own writes; replicas whose digests differ
  send each other what they hold. Two connected replicas end up equal even if a message was lost. Nothing is sent while idle.
- **The audience is the presence's.** Every message of the document (writes, digests, state) is sent only to the presence's
  audience and read only from it: a bridged screen that was not let in never receives a write and cannot ask for the state or
  inject one; a screen let in later with `presence.refresh()` is brought up to date, one taken out receives nothing more.
- **Roles are the presence's.** By default `full` may write every key, `comment` only keys that start with `comment:`, `observer`
  none; every receiver checks the sender's role as it sees it, and the sender checks its own (`set` returns false). A refused
  write is dropped and raises `refused`. `canWrite(role, key)` replaces the default rule. State offered during a sync or a
  repair is accepted per key from a sender who may write that key, and a participant only offers keys its own role may write:
  an observer reads everything but never serves state, so a newcomer needs someone who can write to catch up.
- **Seeding.** `seed(entries, t)` merges a saved document as writes made at time `t`: two replicas that seed the same saved copy
  agree, and an older copy never undoes a live edit or a newer seed. Seeding what is already there changes nothing and sends no
  state. `load(snapshot)` merges a `snapshot()` (clocks included) and never replaces what is newer here.
- **Limits** (`SHARED_LIMITS`): a key is 1..512 characters (not `__proto__`, `constructor`, `prototype`), a value at most 32 KiB of
  JSON, 10 000 keys (tombstones included), 200 entries per message, a name 200 characters. What is invalid or too big is dropped
  without throwing, on send and on receive. Values are plain JSON: treat what `get` returns as immutable.

What it is not: there is **no text merging inside a value** (two people typing in the same string: the last write wins, so
give each independently edited thing its own key), **no history** and **no undo**, and it is not a database (everything is
in memory on every screen). Use it for boards, forms, settings, lists; for a text document use an editor-grade CRDT.

Not in this lot: declaring which roles a command allows (an op is judged by its type prefix only), comments and pins on the
view, recording and replaying a session, and the rendering of cursors and avatars. The wire protocol is in [SPEC.md](SPEC.md).

## Use it with an AI coding agent

The package ships a skill, [`skill/SKILL.md`](skill/SKILL.md), with the rules an agent should follow before adding a
gesture: go through `on()`, read `describe()` first to avoid overlaps, keep thresholds in config, return `true` only
when taking the gesture. Copy it into your agent's skills folder (for Claude Code, `.claude/skills/gesture-os/`).

## Relay

Screens signed in to the same account, on different networks, see each other and exchange small JSON messages
(handoff, presence, your own `app:<name>` channels) in near real time. The relay is the piece you add to your own API
server to make that work, on any host that can keep a response open. It is **not** a hosted service, not an account
system (your app authenticates each request), not storage (it keeps no message, and never reads a body), and not
WebRTC or WebSocket (it is plain HTTP: Server-Sent Events down, POST up).

```js
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/relay'

const relay = createRelay({
  // Called for every request. Return who it is, or null for a 401. Only `account` is required.
  // `user` is optional: the display name of the account's holder, vouched by your server (see "Who is asking" under Bridges).
  authenticate: async (req) => { const user = await mySession(req); return user ? { account: user.id, user: user.displayName } : null },
})
const mount = relay.http('/api/gos')                 // bare node:http, or app.use(mount) in Express / Connect
createServer((req, res) => { if (!mount(req, res)) myOtherRoutes(req, res) }).listen(8080)
```

In the page, on the same origin so the session cookie goes along:

```js
import { relayTransport } from 'gesture-os/transport'
const link = relayTransport('/api/gos', { name: 'Living-room tablet', meta: { width: innerWidth } })
link.onPeers((peers) => console.log(peers.map((p) => p.name)))
link.send({ channel: 'app:notes', type: 'opened', body: { id: 42 } })
```

`link` is a normal `Transport` (same as the in-memory hub): `peers()`, `send`, `on(channel)`, `onStatus`, `update`,
`close`, and `maxBytes` (see *Limits*). It is `connecting` until the server says hello, and again after a lost stream. It then reconnects at once,
and after that with a growing delay (`retryMs`, up to 15 s); the messages sent meanwhile wait in a queue of 64. While the
relay's grace period lasts (see "Short drops" below) the peers, the bridges and the incoming requests stay as they were:
`connecting` can come with peers still listed, and a reconnection that the relay recognises puts the status back to `open`
with nothing else to tell. Without a grace period (or when it ends first) the peers are emptied, the bridges end
(`closed`, reason `left`) and the requests `expired`. `close()` tells the relay (`POST /leave`, also on `pagehide`;
`leaveOnPageHide: false` turns that off) so the other screens do not wait.
`EventSource` cannot set headers: authentication rides on cookies, or on a token your app puts in the URL
(`relayTransport('/api/gos?token=...')`; the query string is sent on the stream and on every POST). `headers` adds
headers to the POSTs only. Pass `fetch` and `EventSource` to run it outside a browser or in a test.

Server side, `relay.core` gives `stats()` (`accounts`, `devices`, `detached`, `bridges`, `codes`, `requests`) and
`bridge(peerA, peerB)` to let two screens of different accounts reach each other without asking them (the screens ask
each other with the bridges below); `relay.close()` ends every stream. `createRelayCore` is the same logic without HTTP, for tests or another adapter. Its `core.connect({ account, device, name, meta, address, user })` takes the vouched `user` (cleaned by the exported `cleanUser`), and `connection.nearbyAvailable` tells whether it has an address. The wire protocol is in
[SPEC.md](SPEC.md).

**Short drops.** A phone sleeps, Wi-Fi blips, a proxy closes an idle stream: the stream is lost without the screen having
left. For `resumeMs` (default 10 s; `createRelay({ resumeMs })`, 0 turns it off) the relay keeps that screen as it
was: same peer id, still in the other screens' lists (they notice nothing), same bridges, pending requests and `nearby`
flag. What was sent to it meanwhile (messages and bridge events, up to 256 items and 4 times `maxBytes`) is queued and
delivered, in order, right after its `hello`. When the same account and device connects again in time, it resumes
(`hello.resumed`); past the limit or after the queue overflows the screen is dropped as if it had left (the others are
told, its bridges end with `left`) and the next connection is a new screen. The client takes the server's value
(`hello.resume`). Only a stream that ended without a `POST /leave` is kept: `transport.close()` and a `pagehide` leave at
once. A message that the server had already written to the dead stream is lost, as before: a protocol that needs
delivery acknowledges. The relay cannot tell a stale stream from a live one before its own write fails (up to a heartbeat), and a screen
usually notices first (a phone wakes up, its `EventSource` errors and reconnects at once). So the client offers the peer id
it was given as `resume=<peer id>` on every reconnection (never on the first connection, and not once it forgot the state):
when the relay still holds the old stream as attached and the id is that screen's, it resumes in place (same id and
bridges, `hello.resumed`) and ends the old response (`closed`, `resumed`). What it had written to the dead stream is lost
(no queue in this case: at-most-once). The id is not a credential: other screens know it, and it only chooses between "same
screen" and "another screen, replace it" for a connection that is already authenticated for that account and device. Without
a matching id (a duplicated tab with a copied device id, for example) an attached stream is replaced and the new screen has a new id.

**Limits.** A message is at most 256 KiB once serialized (`maxBytes`), and 120 messages per second per device
(`rate`; a message to several peers counts once); an account has at most 32 devices (`maxDevicesPerAccount`). Over them the message is refused (413, 429).
A name is at most 200 characters, a meta at most 4096 bytes.

*Message size.* `createRelay({ maxBytes })` raises or lowers the limit, and the client follows it: the relay announces it in
every `hello` and `link.maxBytes` (an optional member of `Transport`; the memory hub's, the broadcast one's and
`directTransport`'s have it too) becomes that value, so a message over it makes `send()` return `false` on the client
instead of failing at the server. `relayTransport(url, { maxBytes })` can only lower it: the limit is the smaller of the
option and the relay's value (before the first `hello` it is the option, else 256 KiB; a relay that does not announce one
leaves the option or the default). **What is measured** is the whole envelope as JSON text
(`JSON.stringify({ v, channel, type, from, to?, body, t })`), not the `body`: the envelope costs about 100 characters plus the
channel and type names (and a 36-character id more per addressed peer: all of them when `to` is an array, up to 64), and the body's own JSON escapes (quotes, newlines) count.
The client counts characters (`.length`), the relay counts UTF-8 bytes: for text that is not ASCII a character can cost up to 3.
So to refuse a content with a clear message before sending, keep a margin:
`JSON.stringify(body).length + 1024 > link.maxBytes` (and 3 times the characters for non-ASCII text). Two things outside the relay
can still refuse a bigger message: a body parser mounted before `relay.http()` has its own cap (Express' `json()` defaults to 100 kB; it
must allow `maxBytes` plus 1 KiB, the wrapper of the POST), and the reverse proxy's. A stream whose unsent output passes 8 MiB is cut, so keep
`maxBytes` well under that. `directTransport` uses the wrapped transport's limit for what it receives and for what it sends on both routes.

**What the host must allow.** One long-lived response per open screen: no short request timeout, no response
buffering (the relay sets `Cache-Control: no-store` and `X-Accel-Buffering: no`; with another proxy, turn buffering
off for the path), and enough open connections. Platforms that kill a request after seconds (some serverless
functions) cannot host it. A heartbeat comment every 15 s (`heartbeatMs`) keeps idle streams alive.

**Who the account is (`user`).** `authenticate` may also return `user`, the display name of the account's holder ("Ann") as
your server vouches for it. It is optional and absent by default. The relay stamps it as `Peer.user` on every peer it describes
(the account's own screens, and bridge peers) and as `from.user` of a bridge request, and **never takes it from a client**
(query string, `/update`, `meta`): only your server knows who an account is. It is cleaned (control characters removed, trimmed) and
ignored, without an error, when it is not a string, is empty or is over 80 characters. It is read again at each connection, so a
screen that resumes after a short drop takes the label of its new `authenticate` call, and the others are told if it changed.
`nearby()` does not disclose it (a nearby entry stays `{ handle, name }`). On other transports `Peer.user` is absent.

**Security.**
- Authenticate every request in `authenticate`, on the stream and on the POSTs; the relay trusts it entirely. Check the
  `Origin` header there if the API accepts cookies from other sites: a page elsewhere could open a stream as the user.
- The relay routes only inside an account, or across a bridge that the two screens agreed to (or that the server opened). A peer id is random per
  connection and cannot be guessed, and `from` is stamped by the server, never taken from the client.
- `Peer.user` is a label to show people, vouched by the relay for the asked person's eyes: it is not proof of anything in the
  browser, and a client cannot set it.
- Bodies are opaque to it: it does not read, log or keep them. Any confidentiality between screens is the app's (the
  traffic is as private as your HTTPS). Names and meta are shown to the other screens of the account.
- Size, rate and device limits bound what one client can cost.
- It is one process with its state in memory. Several instances (or a restart) split the screens into islands: they
  need a shared store, which is not built yet. Clients reconnect by themselves after a restart.

Try it: `npm run build`, then `node examples/relay/server.mjs` (a fake authentication, for the example only).

### Bridges

A bridge is a temporary link between **two screens that do not share an account**: a guest's phone and your wall
display, two colleagues' laptops. It opens only after the person on the receiving side accepts. While it is open, each
screen appears among the other's targets (`kind: 'bridge'`) and either can send to the other, so a handoff goes both ways
(see *Handoff*). It links those two screens and nothing else: neither sees the other account's other devices, and
envelopes reach only peers that reach each other. It is a mark you draw (`bridge.open()` and the `opened` / `closed`
events tell when), because the person should always see that a stranger's screen is connected.

A bridge does not put the other screen into a presence session: presence (and the shared document) talks only to its `audience`,
by default the account's own screens, so both sides must name each other there (see *Who is in a session*).

There are two ways to ask. Nothing travels between the screens before the acceptance.

**By code (or QR).** The screen that wants to be reached asks for a short code and shows it; the other types or scans it.

```js
// Screen A (the one that wants to be reached)
const link = relayTransport('/api/gos', { name: 'Wall display' })
const offer = await link.bridge.offer()                       // { ok: true, code: 'K7M2QX', expires }
show(offer.code)                                              // as text, or as a QR of bridgeLink(location.href, offer.code)
link.bridge.on('request', ({ id, from }) => ask(`${from.user ?? from.name} wants to connect`, (yes) => yes ? link.bridge.accept(id) : link.bridge.decline(id)))

// Screen B (another account)
import { readBridgeCode } from 'gesture-os/handoff'
const code = readBridgeCode(typed)                            // tolerant: 'k7m 2qx', a pasted link, a scanned QR
const r = code && await other.bridge.join(code)               // { ok: true, id } or { ok: false, reason }
other.bridge.on('opened', ({ peer }) => showBridgeMark(peer.name))
other.bridge.on('declined', () => say('They said no'))
```

A code has 6 characters from an alphabet without `0 O 1 I L`, lives 5 minutes, and a screen has one at a time (a new
`offer()` replaces it). It works once: when someone joins with it, it is gone, and if that person is declined the screen
offers a new one. Case, spaces and dashes do not matter. A wrong or expired code only ever answers `unknown`, and a screen
may try 5 times a minute (`attempts`): the asker learns nothing about a code's owner before the acceptance, and the owner
sees only the asker's name and meta, and the `user` the relay vouches for (below).

**Who is asking.** `from.name` is what the asking screen says about itself ("Chrome on Mac"), which anybody can type. When your
`authenticate` returns a `user`, the request also carries `from.user`, the name of the asker's account as your server knows it, and
the peers of an open bridge carry `peer.user`. The person who accepts can then be shown "Ann is asking" or "Project of Ann", and the
screen name as a detail. Show it as what it is: a label your server stamped, never something the client chose. It is absent when
your server gave none, so keep the fallback to `from.name`. It appears only in the request and in the bridge's peers, never in `nearby()`:
a stranger on the same network learns nothing more than a screen name.

**Nearby.** A screen that turned on "visible nearby" can be listed by the screens that reach the relay through the same
public address. The asker picks one; that screen sees who is asking and accepts or declines.

```js
tv.bridge.setNearby(true)                                     // off by default; follows the screen across reconnections
const near = await phone.bridge.nearby()                      // [{ handle, name }]: other accounts, flag on, same address
const r = await phone.bridge.ask(near[0].handle)              // the TV is told: request { id, from: { name, user? } }
```

Nearby may be unavailable for a connection (see below: the relay has no usable address for it). The relay's `hello` says so and the client
exposes it: `bridge.canNearby()` is `true` until a `hello` says otherwise (a relay that does not say, an older one, behaves as before) and the bridge
event `nearby` (`{ type: 'nearby', available }`) fires when it changes, so a UI hides a switch that would do nothing.
`setNearby(true)` while it is unavailable is harmless (the flag is sent, and nothing ever lists the screen).

```js
phone.bridge.on('nearby', ({ available }) => nearbySwitch.hidden = !available)
nearbySwitch.hidden = !phone.bridge.canNearby()
```

What "nearby" can and cannot prove: the relay groups screens by the address their requests come from. That is usually
one home network, but also a whole office, a campus, a mobile carrier's shared address or a VPN, and it can be wrong the
other way (a phone on mobile data and a TV on Wi-Fi). So it is only a hint to **propose** a bridge, never a reason to open
one: the acceptance is what opens it, and the list shows names only. A `handle` is opaque, belongs to the asker, works
once and for a few minutes. `nearby()` is rate limited too, and a screen with no known address is listed nowhere.

**Behind a reverse proxy** the address of every request is the proxy's, and everyone would be "nearby". Pass a function that
reads the header your proxy sets and that you trust (only that one; a client can send any other), or `() => undefined` to
switch nearby off for that connection (its `hello` then says `nearby: false`, which is also what an address that cannot be read gives):

```js
createRelay({ authenticate, address: (req) => req.headers['x-real-ip'] })   // default: req.socket.remoteAddress
```

IPv4-mapped IPv6 (`::ffff:1.2.3.4`) becomes IPv4, and other IPv6 addresses are reduced to their /64, because a home gives
each device its own full address.

**The client** (`relayTransport(...).bridge`):

| call | gives |
|---|---|
| `offer()` | `{ ok: true, code, expires }` or `{ ok: false, reason }` |
| `join(code)` | `{ ok: true, id }` or `{ ok: false, reason }` (`unknown`, `rate`, `own`, `already`, `busy`, `limit`, `closed`, `offline`, `invalid`) |
| `nearby()` / `ask(handle)` | `[{ handle, name }]` / as `join` |
| `accept(id)` / `decline(id)` / `close(peerId)` | `true` when done |
| `setNearby(on)` | nothing; the flag is sent and sent again after a reconnection |
| `canNearby()` | `false` when the relay said "nearby" does not work for this connection (`true` until then) |
| `requests()` / `open()` | the requests waiting for my answer `{ id, from: { name, meta?, user? }, t }` / the bridge peers |
| `on(type, fn)` | `request`, `opened`, `closed` (`reason`: `closed`, `left`, `idle`), `declined`, `expired`, `nearby`; returns unsubscribe |

**Events and the peers list.** Inside a listener of `opened`, the peer **is** in `bridge.open()` and `transport.peers()`; inside a
listener of `closed` it is **not**, and an `onPeers` listener has been called before, once, for that change (the relay's own `peers`
event that follows changes nothing, so it does not call it again). That holds for a bridge closed by either side, a screen that
left, an idle timeout, and the loss of the state after a lost stream (`left`). After `bridge.close(peerId)` resolves `true`, `open()` no
longer has the peer. The client does this itself, whatever the order of the events the relay sent.

**Closing.** Either side closes with `bridge.close(peerId)`; both are told (`closed`, reason `closed`). A bridge also ends
when a screen disconnects (the other side gets reason `left`) and after 10 minutes without an envelope through it
(`idleMs`; any message between the two, either way, counts; reason `idle`). A bridge lives as long as the screen: a
stream that drops and comes back within the grace period (`resumeMs`, 10 s) keeps it, with nothing to tell either side. Past
it, or after `close()`, the screen is gone: both sides get `closed` with reason `left` and the bridge has to be asked
again. While a screen is away the bridge still idles out and can be closed by the other side (the screen is told when it
is back). A request nobody answers expires after 60 s (`expired`, on both sides).

**Limits** (`createRelayCore({ bridge: { ... } })`, `createRelay({ core })`): `codeMs` 5 min, `requestMs` 60 s, `handleMs`
5 min, `idleMs` 10 min, `attempts` 5 per minute (join and ask), `listings` 20 per minute, `maxRequests` 8 waiting for one
screen, `maxOutgoing` 4 waiting from one screen, `maxBridges` 8 open per screen, `maxNearby` 20 names per list. The
attempt budget is kept per device across reconnections, and a detached screen keeps its budgets. The core has no timer: `core.sweep()` applies the expiries (the
HTTP adapter calls it on its heartbeat, and the core also applies them when it is used). A bridge opened with
`core.bridge()` on the server does not idle out.

Using a bridge is up to the app: keep the two people informed (a visible mark, a way to disconnect), and decide what the
guest may receive in `serialize`. The relay never reads a body.

### Direct path

Through the relay every message makes a trip to the server and back: fine for a transfer (one message), slow for what
follows a gesture (a live preview at 30 messages a second, cursors). `directTransport` wraps the relay's transport and,
for each other screen, tries to open a WebRTC data channel to it. The relay carries the introduction (offer, answer and
ICE candidates, in the reserved channel `signal`); once the channel is open, the messages between those two screens go
straight across. When it cannot open (another network, a firewall, no WebRTC), everything stays on the relay: nothing
changes for the layers above.

```js
import { directTransport, relayTransport } from 'gesture-os/transport'
const link = directTransport(relayTransport('/api/gos', { name: 'Living-room tablet' }))   // a Transport, as before
link.onRoute((peerId, route) => console.log(peerId, route))   // 'direct' | 'relay'
link.route(peerId)                                            // now
link.routes()                                                 // { [peerId]: 'direct' | 'relay' }
```

- **What goes direct.** An addressed message goes direct when that peer's channel is open, the channel is allowed
  (`channels`: a list, or a function; default every channel) and the message is at most `maxDirectBytes` (default
  60 KiB); otherwise through the relay. A broadcast is one relay message while no peer has a direct path; as soon as one
  has, it goes direct to those and, addressed, through the relay to the others. Each screen gets it exactly once.
  `on(channel)` hears each message once, whatever the route; the `signal` channel is never delivered, and `send` refuses it.
- **Who is tried.** `kinds` (default `['own']`): a screen reached through a bridge is not tried unless you add `'bridge'`.
  The screen with the smaller id offers, so two screens never both do.
- **`iceServers`.** Default `[]`: only the addresses of the screen itself ("host candidates"), so the path opens
  between screens on the same network. Add `{ urls: 'stun:...' }` to let two screens behind ordinary home routers find
  each other. There is no TURN server (nothing relays media or data for you): the relay is the fallback.
- **Failure.** An attempt that fails or is not open after `connectTimeoutMs` (default 8 s) stays on the relay and is
  tried again after `retryMs` (default 30 s). A closed channel or a peer that leaves falls back at once. While the relay
  transport is resuming a lost stream (`connecting`, peers still listed) the open channels stay up; after a reconnection
  that is not a resume (the ids change) it starts again. `close()` closes every channel and the relay.
- **Order.** Each route keeps its order, but when a route changes, two messages sent one after the other can arrive in
  the other order (the first still on the relay, the second already direct). The protocols above acknowledge and
  tolerate it; an app channel that cannot should number its messages.
- **In tests and outside a browser,** pass `RTCPeerConnection` in the options; without any, it is `base` unchanged.

Try it: `npm run build`, then `node scripts/check-direct.mjs` (headless Chromium, needs Playwright installed on the
machine: it opens two pages of `examples/direct/` on the example relay and checks that both show `direct`), or
`node examples/relay/server.mjs` and open `http://127.0.0.1:8787/direct/?account=ann` in two tabs.

## Roadmap

- Two-finger view gestures (pan, zoom, rotate) as a separate module.
- Dwell (stop on a target to activate) for virtual pointers.
- Several simultaneous pointers (two hands).
- Trackpad wheel intent (scroll vs pinch-zoom).
- three.js layer (picking and camera helpers).
- MCP controls: let an AI agent drive and inspect gestures through the Model Context Protocol.

## Contributing

Issues and pull requests are welcome. Run `npm test && npm run typecheck && npm run build` before opening one;
[`SPEC.md`](SPEC.md) is the source of truth for the behaviour.

## Publishing

Bump `version` in `package.json` and move the CHANGELOG's *Unreleased* notes under that version, in a pull request. Once
it is merged on main, the *CI and publish* workflow ([`release.yml`](.github/workflows/release.yml)) publishes the
version to npm, tags the commit `v<version>` and makes a GitHub release from its CHANGELOG section; pull requests get the
same checks (typecheck, tests) without publishing. A version with a hyphen (`0.6.0-rc.1`) goes out under the dist-tag
`next`: an app tries it with `npm install gesture-os@next` before the release, and a range like `^0.5.3` never picks it.
A published version can never be replaced: fix forward with the next one.

The workflow holds no npm token: it is the package's *trusted publisher* (npm, OIDC). The package's very first version is
published by hand (`npm publish` from a clone of main, with two-factor authentication); then, on the package's npm page,
*Settings* → *Trusted publishing*: GitHub Actions, owner `HugoLMTY`, repository `gesture-os`, workflow `release.yml`.

## License

[MIT](LICENSE)
