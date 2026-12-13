# gesture-kit

One pointer press, three actions: **tap**, **hold**, **hold + drag** (plus plain **drag**). The kit turns raw
pointer input into events; your app handles them with its own conditions. For every event the handlers are asked
by priority and the first one that returns `true` takes the gesture (a single taker).

Zero runtime dependencies, no framework, ESM TypeScript. The core (`createGestures`) has no DOM; `attach` is a
thin PointerEvent adapter.

## Install

Git dependency for now (the `prepare` script builds `dist/`):

```sh
npm install github:<owner>/gesture-kit
```

## Quick start

```ts
import { createGestures, attach } from 'gesture-kit'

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
| `tap` | released within tolerance before `clickMs`, no hold |
| `doubleTap` | second tap close in time and space (instead of the second `tap`) |
| `hold` | hold reached, then released without moving |
| `drag` | left tolerance before the hold deadline; phases `start`/`move`/`end` |
| `holdDrag` | left tolerance after the hold deadline; phases `start`/`move`/`end` |
| `multiTap` | brief tap with 2+ touch fingers (`e.fingers`) |
| `cancel` | press cancelled (`multitouch`, `pointercancel`, `escape`, `blur`, `api`) |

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

## Priorities and `when`

`priority` (default 0, higher is asked first, ties by registration order) and `when` (`button`, `kind`, `mods`,
each a value or a list) pre-filter handlers cheaply. `on()` returns an unsubscribe function.

## Layered config

Defaults < `gesture-kit.config.json` at the app root (via the Vite plugin) < user settings.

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
import gestureKit from 'gesture-kit/vite'
export default { plugins: [gestureKit()] }   // optional { file }
```

```ts
// app (add "gesture-kit/virtual" to tsconfig "types" for the module declaration)
import app from 'virtual:gesture-kit-config'
import { createGestures, resolveConfig } from 'gesture-kit'

const gestures = createGestures({ config: () => resolveConfig(app, userPrefs).press })
```

`resolveConfig` never throws, drops unknown keys and falls back on non-finite or negative numbers;
`checkConfig(layer)` returns the warnings. The plugin logs them and reloads the page when the file changes.

## Selection rectangle

`marquee()` is the pure maths of a selection rectangle drawn during a `drag`/`holdDrag`. It never touches the DOM:
drawing and the objects' hit test stay in the app.

```ts
import { marquee, marqueeTakes, resolveConfig } from 'gesture-kit'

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

## Roadmap

- Two-finger view gesture module (pan, zoom, rotate) separate from press handlers.
- Trackpad wheel intent (scroll vs pinch-zoom).
- three.js layer (picking and camera helpers).

## License

MIT
