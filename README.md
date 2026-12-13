# GestureOS

One pointer press, three actions: **tap**, **hold**, **hold + drag** (plus plain **drag**). The kit turns raw
pointer input into events; your app handles them with its own conditions. For every event the handlers are asked
by priority and the first one that returns `true` takes the gesture (a single taker).

Zero runtime dependencies, no framework, ESM TypeScript. The core (`createGestures`) has no DOM; `attach` is a
thin PointerEvent adapter.

## Install

Git dependency for now (the `prepare` script builds `dist/`):

```sh
npm install github:<owner>/gesture-kit   # the repository keeps its historical name; the package is `gesture-os`
```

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

gestures.on('drag', (e) => {
  if (e.phase === 'start') return startMove(e.x0, e.y0)   // true = we own this drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undo() : commit()
}, { id: 'part.move', label: 'Move a part', priority: 10, when: { button: 'left' } })
```

## Events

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

## Per-press hold delay

A `press` handler may return `{ holdMs }` (a number, or `null` for "never hold") to set the delay for that press:

```ts
gestures.on('press', (e) => (isSlider(e.target) ? { holdMs: null } : undefined))
```

A `press` handler may also return `{ clickMs }` (a finite number >= 0) to replace `clickMs` for that press only; the
first handler returning each key wins, independently of `holdMs`.

## attach options for crowded pages

- `listenCapture: true` registers the pointer listeners in the capture phase, so a later capture listener that calls
  `stopImmediatePropagation()` cannot hide events from the kit (default `false`).
- `track: 'window'` listens to `pointermove`/`pointerup`/`pointercancel` on the window (capture phase with
  `listenCapture`), only for pointers that went down on the element, so a drag is followed outside it without pointer
  capture (use with `capture: false`). Default `'element'`.
- `blurCancels: false` does not bind the window `blur` (default `true`: a blur cancels the press with reason `'blur'`).
  Escape (`escapeCancels`) is unchanged.

## Wall and virtual pointers

For a wall screen or a game, where a press is long, shows its progress, and may be driven by something other than a
mouse. Nothing here is active unless you register a `holdProgress` handler or return `inside`: without them,
behaviour and timers are those of 0.1.4.

### Progress ring: `holdProgress`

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

### Cancel when leaving the target

A `press` handler may return `{ inside }`, a function `(x, y) => boolean`; the first handler returning it wins, like
`holdMs`. On a move (or a release) where it returns `false` the press is cancelled with reason `'leave'`: a pending
hold or tap is dropped, and a drag in progress ends with `cancelled: true`. `insideOf(el, pad = 0)` builds it from
`el.getBoundingClientRect()` (read at each call).

```ts
gestures.on('press', (e) => ({ inside: insideOf(e.target as Element, 4) }))
```

### Virtual pointer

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

### Proposal: dwell (stop to activate), not implemented

A hand or gaze cursor has no button: it could activate by stopping on a target. Proposed, not built (the HomeSku mouse
does not use it): a `dwell` press config section (`dwellMs`, `dwellPx` for the stillness tolerance, off when `null`)
and a `dwell` event (informational) on the virtual pointer when its position stays within `dwellPx` for `dwellMs`,
together with `dwellProgress` (same shape as `holdProgress`) for the ring; `pointer.down()` / `up()` would be emitted
by the kit itself, so that tap and hold keep their usual handlers.

## Priorities and `when`

`priority` (default 0, higher is asked first, ties by registration order) and `when` (`button`, `kind`, `mods`,
each a value or a list) pre-filter handlers cheaply. `on()` returns an unsubscribe function.

## Layered config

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

A top-level `panels` key (read by the panels layer, see [Panels](#panels)) is accepted without a warning; `resolveConfig`
ignores it and the Vite virtual module passes it through untouched.

`resolveConfig` never throws, drops unknown keys and falls back on non-finite or negative numbers;
`checkConfig(layer)` returns the warnings. The plugin logs them and reloads the page when the file changes.

## Selection rectangle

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

## Help tables

`gestures.describe()` lists handlers that have an `id`: `{ type, id, label, priority }[]`, sorted by type then
priority. Build the shortcut help from it so it never drifts from the real handlers.

## Testing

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

A press on a `button, a, input, select, textarea` or `[data-gos-no-drag]` inside the bar never starts a drag.
`isolate` (default `true`) stops `pointerdown` at the panel root so the gestures of the surface below do not fire.
Pass your own `gestures` to share one instance with the app; otherwise a private one is used, whose tap tolerance is
`panels.dragPx` (or `press.tapPx` when it is `null`).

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

## Roadmap

- Two-finger view gesture module (pan, zoom, rotate) separate from press handlers.
- Trackpad wheel intent (scroll vs pinch-zoom).
- three.js layer (picking and camera helpers).

## License

MIT
