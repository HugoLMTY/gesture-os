<div align="center">

# View

**Move a 3D view with a mouse, a trackpad or fingers, with one feel for every gesture. No renderer inside.**

<code>import { createViewNav } from 'gesture-os/view'</code>

[Minimal](#minimal) · [Steps](#step-by-step) · [Complete](#complete-example) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

Use `gesture-os/view` to let people orbit, pan and zoom a 3D scene, or pan and zoom a flat plan. It turns pointer, wheel
and Safari trackpad events on an element into camera poses (a position and the point it looks at). Your app keeps its
renderer and camera: it gives the controller a small adapter and applies the poses it receives.

| Input | What the view does |
| --- | --- |
| Left drag, one finger | `drag` of the config: `rotate` (about the point pressed) or `pan` (that point follows the pointer) |
| Right or middle drag, Shift + left drag, a press you `swap()` | The other one |
| Two fingers | They hold the scene: drag moves, turning yaws, pinching zooms, all at once |
| Three fingers or more | Pan by their centre |
| Wheel | Zoom about the point under the pointer, or your pivot |
| Trackpad pinch (wheel + ctrlKey) | Zoom, `pinchGain` times stronger |
| Trackpad scroll | Zoom, or pan with `padScroll: 'pan'` |
| Shift + wheel | The view moves up or down |
| Safari trackpad rotation | Yaw about the point under the pointer |

During a gesture the view follows the pointer exactly, without smoothing. A drag released while moving coasts and slows down;
a mouse wheel notch is eased, a trackpad's small steps are not. A press moves nothing until it leaves the click tolerance.

## Minimal

A three.js view. The adapter is four functions: read the pose, set it, the ray under a point, and the scene point under it.

<!-- example: view/minimal -->
```ts
import { createViewNav } from 'gesture-os/view'

function aim(x: number, y: number) {                    // x, y: a point of the window
  const box = canvas.getBoundingClientRect()
  raycaster.setFromCamera({ x: ((x - box.left) / box.width) * 2 - 1, y: -((y - box.top) / box.height) * 2 + 1 }, camera)
  return { origin: raycaster.ray.origin.toArray(), dir: raycaster.ray.direction.toArray() }
}

canvas.style.touchAction = 'none'

const nav = createViewNav(canvas, {
  pose: () => ({ pos: camera.position.toArray(), target: target.toArray() }),
  setPose: (p) => {
    camera.position.fromArray(p.pos)
    target.fromArray(p.target)
    camera.lookAt(target)
    camera.updateMatrixWorld()                          // so that the next ray sees the new pose
  },
  ray: aim,
  anchor: (x, y) => {                                   // the point the gesture holds: here, on the ground
    const { origin, dir } = aim(x, y)
    const t = dir[1] < 0 ? -origin[1] / dir[1] : 20
    return [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t]
  },
}, { onChange: () => renderer.render(scene, camera) })
```
<!-- /example -->

The element needs `touch-action: none` (set above, or in CSS), or the browser takes the fingers to scroll the page.

## Step by step

### What the pointer holds: `anchor`

Rotation, pan and zoom are all taken about the point returned by `anchor`, so it matters when there is nothing under the
pointer. Keep it close to the content.

<!-- example: view/anchor -->
```ts
import { bubbleOf, dot, normalize, pivotInBubble, rayAtDepth, sub } from 'gesture-os/view'

let depth = 20                                          // of the last surface held

function anchor(x: number, y: number): V3 {
  const { origin, dir } = camera.ray(x, y)
  const { pos, target } = camera.pose()
  const forward = normalize(sub(target, pos))

  const hit = pick(x, y)
  if (hit) {
    depth = dot(sub(hit, pos), forward)
    return hit
  }
  // nothing under the pointer: stay near the content, else at the last depth
  const bubble = bubbleOf(boxes, { grow: 1.25, pad: 2 })
  return bubble ? pivotInBubble(origin, dir, bubble) : rayAtDepth(pos, forward, dir, depth)
}

const full: ViewCamera = { ...camera, anchor }
```
<!-- /example -->

### Pivot and distances

To turn and zoom about a selection, or to stop the camera going too close or too far.

<!-- example: view/pivot -->
```ts
import { createViewNav } from 'gesture-os/view'

const nav = createViewNav(canvas, camera, {
  pivot: selectionCentre,          // turn and zoom about the selection; null: about the point pressed
  minDistance: () => 1,
  maxDistance: () => 200,
  up: [0, 1, 0],
})
```
<!-- /example -->

`pivot` applies to rotation, the wheel and Safari's rotation; a pan still holds the point pressed.

Without a `pivot`, a rotation turns about the point returned by `anchor` only when it is no further from the camera
than three times the distance to the target. Past that (the ground near the horizon, say) it turns about the target, so
the scene stays in view. Pan and zoom hold the point whatever its distance.

### Keeping a press for your app

When a drag on an object must move the object, not the view. `allow` vetoes a gesture before it starts; `cancel` takes back
one under way; `swap` changes what a drag does, for example after a long press.

<!-- example: view/press -->
```ts
import { attach, createGestures } from 'gesture-os'
import { createViewNav } from 'gesture-os/view'

const nav = createViewNav(canvas, camera, {
  // false: the view ignores this gesture until the pointer is released
  allow: (g) => !(g.kind === 'drag' && g.button === 0 && partUnder(g.x, g.y)),
})

const gestures = createGestures()
attach(canvas, gestures)

// held still: this drag does the other action (pan instead of rotate)
gestures.on('held', (e) => nav.swap(e.pointerId))

// your code takes the pointer after all: the view stops at once, without coasting
gestures.on('holdDrag', (e) => {
  if (e.phase !== 'start' || !partUnder(e.x0, e.y0)) return false
  nav.cancel(e.pointerId)
  startPartDrag(e.pointerId)
  return true
})
```
<!-- /example -->

- The view hears presses on the element and moves on the window, both in the bubble phase. A listener of yours that calls
  `stopPropagation` on them keeps them from the view; `listenCapture: true` makes the view hear presses first.

### Following the gestures

To render only when the view moves, and to hide hover effects meanwhile.

<!-- example: view/render -->
```ts
import { createViewNav } from 'gesture-os/view'

let queued = false
const draw = () => {
  if (queued) return
  queued = true
  requestAnimationFrame(() => { queued = false; render() })
}

const nav = createViewNav(canvas, camera, {
  onChange: draw,                                       // render on demand
  onStart: ({ action }) => { tooltip.hidden = true; canvas.dataset.gesture = action },
  onEnd: () => { delete canvas.dataset.gesture },
})

canvas.addEventListener('pointermove', () => {
  if (!nav.busy()) tooltip.hidden = false               // not while it moves, coasts or eases
})

function flyHome() {
  nav.stop()                                            // no coasting on top of your animation
  // …animate your camera
}
```
<!-- /example -->

### Config

The settings live under `view` in `gesture-os.config.json`, and can be merged with the user's own. Keys and defaults are in the
[reference](#config-keys).

<!-- example: view/config -->
```ts
import { resolveConfig } from 'gesture-os'
import { checkViewConfig, createViewNav, resolveViewConfig } from 'gesture-os/view'

const userSettings = { view: { drag: 'pan', inertiaMs: 0 } }
for (const warning of checkViewConfig(userSettings)) console.warn(warning)

createViewNav(canvas, camera, {
  config: () => resolveViewConfig(appConfig, userSettings),   // read at each gesture
  press: () => resolveConfig(appConfig).press,                // click tolerance
})
```
<!-- /example -->

### Flat plans: `createPlaneNav`

The same feel for a 2D view (a schematic, a map, a canvas). You own the transform `{ x, y, k }`
(screen = world × k + (x, y), in the element's pixels).

<!-- example: view/plane -->
```ts
import { createPlaneNav } from 'gesture-os/view'

const view = { x: 0, y: 0, k: 1 }                       // screen = world × k + (x, y)
svg.style.touchAction = 'none'

const nav = createPlaneNav(svg as unknown as HTMLElement, {
  get: () => view,
  set: (v) => {
    Object.assign(view, v)
    plan.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`)
  },
}, {
  config: () => ({ padScroll: 'pan' }),
  allow: (s) => !(s.kind === 'drag' && cardUnder(s.x, s.y)),   // that press is yours; x, y in the element
  minK: () => 0.1,
  maxK: () => 6,
})

zoomIn.onclick = () => nav.zoomBy(1.25, svg.clientWidth / 2, svg.clientHeight / 2)
```
<!-- /example -->

One pointer pans, two fingers zoom about their centre and the finger left after a pinch goes on panning. The wheel zooms about
the pointer and Shift + wheel pans sideways. Taps, double taps and selection boxes stay yours (GestureOS presses, `marquee`).

### Geometry

The functions behind the controller, for buttons, animations or your own input. They work on `[x, y, z]` arrays and return new
ones.

<!-- example: view/geometry -->
```ts
const pose: ViewPose = { pos: [0, 10, 10], target: [0, 0, 0] }

// a quarter turn about the target, for a button
const turned = orbit(pose, pose.target, Math.PI / 2, 0)

// the tilt is kept between the bounds
const flat = orbit(pose, pose.target, 0, 10, { maxPolar: Math.PI / 2 })
polarOf(flat)                                           // 1.5707…

// one zoom step toward a point, which stays where it is on screen
const [pos, target] = zoomAbout(pose.pos, pose.target, [2, 0, 0], -25)

// two points of the scene held at a and b are now under ha and hb
const plane = pickPlane(normalize(sub(pose.target, pose.pos)), [0, 0, 0])
const next = twoFingerPose(pose, { a: [-1, 0, 0], b: [1, 0, 0] }, { ha: [-2, 0, 0], hb: [2, 0, 0] }, plane)
next?.pos                                               // [0, 5, 5]: fingers twice as far apart, twice as close

// a sphere around what is shown
const bubble = bubbleOf([{ min: [-1, 0, -1], max: [1, 2, 1] }], { grow: 1, pad: 0 })
bubble?.c                                               // [0, 1, 0]
```
<!-- /example -->

### Driving the view with hands

The [`view` recognizer of `gesture-os/hands`](hands.md) reads hands seen by a camera. It moves nothing itself: apply its
events to the camera. Each measure counts from the start of the gesture, so keep the pose you started from.

<!-- example: view/hands -->
```ts
import { add, cross, length, normalize, orbit, scale, sub, yawAbout } from 'gesture-os/view'

hands.use('view', { modes: ['rotate', 'pan', 'zoom', 'dolly', 'explode', 'reset'] })

// Every measure is the travel since the start of the gesture, so it applies to the pose it started from
let from: ViewPose = camera.pose()
const begin = () => { from = camera.pose(); return true }
// Each handler takes the gesture at 'start' and acts on 'move' only: 'end' carries no measure

/** The pose moved sideways and up by fractions of its distance. */
function shifted(p: ViewPose, right: number, up: number): ViewPose {
  const forward = normalize(sub(p.target, p.pos))
  const x = normalize(cross(forward, [0, 1, 0]))
  const y = cross(x, forward)
  const d = length(sub(p.target, p.pos))
  const move = add(scale(x, right * d), scale(y, up * d))
  return { pos: add(p.pos, move), target: add(p.target, move) }
}
const closer = (p: ViewPose, factor: number): ViewPose => ({ pos: add(p.target, scale(sub(p.pos, p.target), factor)), target: p.target })

hands.on('hand:pinchDrag', (e) => {                     // one pinching hand: orbit
  if (e.phase === 'start') return begin()
  if (e.phase !== 'move') return true
  const { dx = 0, dy = 0 } = e.detail                   // picture heights, y down
  camera.setPose(orbit(from, from.target, -dx * 2 * Math.PI, -dy * 2 * Math.PI))
  return true
})

hands.on('hand:fistDrag', (e) => {                      // one fist: pan
  if (e.phase === 'start') return begin()
  if (e.phase !== 'move') return true
  const { dx = 0, dy = 0 } = e.detail
  camera.setPose(shifted(from, -dx, dy))
  return true
})

let grip = 0
hands.on('hands:grab', (e) => {                         // two hands: zoom, turn and move together
  if (e.phase === 'start') { grip = 0; return begin() }
  if (e.phase !== 'move') return true
  const g = e.detail
  if (g.grip !== grip) { grip = g.grip; begin() }       // taken again: measures start over
  const moved = shifted(closer(from, g.scale), g.from.x - g.to.x, g.to.y - g.from.y)
  camera.setPose({ pos: yawAbout(moved.pos, moved.target, -g.turn), target: moved.target })
  return true
})

hands.on('hand:threeDrag', (e) => {                     // three fingers up or down: zoom
  if (e.phase === 'start') return begin()
  if (e.phase !== 'move') return true
  camera.setPose(closer(from, e.detail.ratio ?? 1))
  return true
})

hands.on('hands:spread', (e) => {                       // two open hands moving apart
  if (e.phase === 'move') explode(e.detail.ds ?? 0)
  return true
})

hands.on('hands:still', () => { recentre(); return true })
```
<!-- /example -->

| Gesture | Event | `detail` on `move` |
| --- | --- | --- |
| One hand pinching | `<role>:pinchDrag` | `dx`, `dy` (picture heights, y down) |
| One fist | `<role>:fistDrag` | `dx`, `dy` |
| Two hands pinching or in fists | `hands:grab` | `grip`, `from`, `to`, `scale` (distance factor), `turn` (radians) |
| Three fingers up | `<role>:threeDrag` | `ratio` (distance factor, up is closer) |
| Two open hands apart | `hands:spread` | `ds` (change of the gap) |
| C hand turning | `<role>:dial` | `at` (lever position) |
| Two open hands held still | `hands:still` | none |
| Fingers counted on one hand | `hands:count` | `n` |

`<role>` is `hand` or `offhand`. The recognizer also has an `aim` mode that drives a
[virtual pointer](virtual-pointer.md). `modes` limits what may start: `rotate`, `pan`, `zoom` (two hands), `dolly` (three
fingers), `explode`, `reset`, `aim`, `project`, `dial`.

## Complete example

A view with saved settings and pose, a pan toggle, a reset button, objects that keep their own drag and a selection pivot.

<!-- example: view/complete -->
```ts
import { bubbleOf, checkViewConfig, createViewNav, dot, normalize, pivotInBubble, rayAtDepth, resolveViewConfig, sub, type V3 as Point } from 'gesture-os/view'

const HOME: ViewPose = scene3d.pose()

// --- settings and pose, kept between visits
const read = <T>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null }
}
const write = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private mode, full */ }
}
const settings = read<{ view?: { drag?: 'rotate' | 'pan' } }>('view.settings') ?? {}
for (const warning of checkViewConfig(settings)) console.warn(warning)
const saved = read<ViewPose>('view.pose')
if (saved) scene3d.setPose(saved)

// --- the point a gesture holds
let depth = 20
function anchor(x: number, y: number): Point {
  const { origin, dir } = scene3d.ray(x, y)
  const { pos, target } = scene3d.pose()
  const forward = normalize(sub(target, pos))
  const hit = scene3d.pick(x, y)
  if (hit) {
    depth = dot(sub(hit.point, pos), forward)
    return hit.point
  }
  const bubble = bubbleOf(scene3d.boxes())
  return bubble ? pivotInBubble(origin, dir, bubble) : rayAtDepth(pos, forward, dir, depth)
}

canvas.style.touchAction = 'none'
const nav = createViewNav(canvas, { pose: scene3d.pose, setPose: scene3d.setPose, ray: scene3d.ray, anchor }, {
  config: () => resolveViewConfig(settings),
  allow: (g) => !(g.kind === 'drag' && g.button === 0 && scene3d.pick(g.x, g.y)?.movable),
  pivot: () => scene3d.selection(),
  maxDistance: () => 500,
  onChange: () => scene3d.render(),
  onEnd: () => write('view.pose', scene3d.pose()),
})

panToggle.checked = resolveViewConfig(settings).drag === 'pan'
panToggle.onchange = () => {
  settings.view = { ...settings.view, drag: panToggle.checked ? 'pan' : 'rotate' }
  write('view.settings', settings)
}
resetButton.onclick = () => {
  nav.stop()
  scene3d.setPose(HOME)
  scene3d.render()
  write('view.pose', HOME)
}
addEventListener('pagehide', () => write('view.pose', scene3d.pose()))   // the wheel calls no onEnd

// --- leaving: nav.destroy()
```
<!-- /example -->

## Reference

### `createViewNav(element, camera, options)`

| `ViewCamera` member | Meaning |
| --- | --- |
| `pose()` | The camera now: `{ pos, target }`. |
| `setPose(pose)` | Put it there at once; `ray` must see the new pose right away. |
| `ray(x, y)` | `{ origin, dir }` under a client point, `dir` a unit vector. |
| `anchor(x, y)` | The point a gesture holds: the surface, or a sensible point in the void. A rotation ignores one more than three times as far as the target. |
| `stop?()` | Stop your own camera animation; called when a gesture takes the camera. |

| Option | Default | Meaning |
| --- | --- | --- |
| `config` | defaults | Partial `ViewConfig` or a function, read at each gesture. |
| `press` | core press config | `tapPx`, `touchFactor` (touch and pen), read at each press. |
| `allow(start)` | all | `false`: the gesture does not start. |
| `pivot()` | none | A fixed pivot, or `null` for the point pressed. |
| `retarget` | `true` | Before a gesture without pivot, move the target to the depth of the point held, without moving the image. |
| `minDistance()` | 2 (wheel), 0 (two fingers) | How close a zoom comes to its point; the wheel then pushes through. |
| `maxDistance()` | ∞ | Farthest from the target a zoom goes. |
| `up` | `[0, 1, 0]` | The world's up. The plane two fingers hold is always horizontal (+y). |
| `listenCapture` | `false` | Hear presses in the capture phase. |
| `preventContextMenu` | `true` | Block the context menu. |
| `menuGuardMs` | 400 | Keep blocking it on the window this long after a release. |
| `window`, `frame`, `now` | the browser's | For tests and other documents. |
| `onChange()` | none | The pose changed: render. |
| `onStart`, `onEnd` | none | `({ kind, action })`. Not called for the wheel. |

`start` is `{ kind, action, pointerIds, pointerType, button, x, y, native }`. `kind`: `drag`, `pin`, `multi`, `wheel`,
`pad-rotate`. `action`: `rotate`, `pan`, `pin`, `zoom`, `elevate`, `yaw`. `button` is -1 except for a drag.

| Method | Meaning |
| --- | --- |
| `swap(pointerId, on = true)` | That press does the other action; a drag under way restarts from where it is. |
| `cancel(pointerId?)` | Stop that gesture, or all, without coasting; the pointer is ignored until released. |
| `stop()` | Stop coasting and wheel easing; the gesture goes on. |
| `busy()` | A gesture, coasting or easing is under way. |
| `active()` | `{ kind, action, pointerIds }` or `null`. |
| `destroy()` | Remove the listeners. |

### `createPlaneNav(element, { get, set }, options)`

Options: `config`, `press`, `allow`, `listenCapture`, `preventContextMenu`, `menuGuardMs`, `window`, `frame`, `now` as above,
plus:

| Option | Default | Meaning |
| --- | --- | --- |
| `allow(start)` | all | `kind` is `drag`, `pinch` or `wheel`; `action` is `pan` or `zoom`; `x`, `y` are in the element's pixels. |
| `minK()`, `maxK()` | 0.05, 20 | Zoom bounds. |
| `onChange(view)` | none | After each `set`. |
| `onStart`, `onEnd` | none | `({ kind, action })`. A wheel event calls both. |

Methods: `cancel(pointerId?)`, `stop()`, `busy()`, `active()` (`{ kind, pointerIds }` or `null`), `zoomBy(factor, x, y)` (at
once, about a point of the element), `destroy()`.

Of the config, a plane uses `inertiaMs`, `wheelMs`, `wheelStep`, `pinchGain` and `padScroll`. Any mouse button pans and Shift
does not change that.

### Config keys

| Key | Default | Meaning |
| --- | --- | --- |
| `drag` | `'rotate'` | What a left drag or one finger does: `'rotate'` or `'pan'`. |
| `rotateTurns` | `1` | Turns for a drag across the element's height. |
| `minPolarDeg`, `maxPolarDeg` | `1`, `179` | How far the view may look straight down or up. |
| `inertiaMs` | `140` | Coasting time constant after a release; `0`: none. |
| `wheelMs` | `90` | Easing of a mouse wheel notch. |
| `wheelStep` | `25` | The deltaY of one ×0.95 zoom step. |
| `pinchGain` | `8` | Trackpad pinch strength. |
| `padScroll` | `'zoom'` | A trackpad scroll zooms, or pans (`'pan'`). |
| `elevateRate` | `0.0015` | Shift + wheel speed. |
| `twoFingers` | `'pin'` | `'pin'`: they hold the scene; `'zoom-pan'`: centre pans, spread zooms, no turn; `'off'`: yours. |
| `pinKMin`, `pinKMax` | `0.3`, `3` | Scale bounds of one two-finger move. |
| `grazingDeg` | `13` | Below this view angle, two fingers hold a plane facing the camera. |
| `idleMs` | `250` | A wheel event after this pause takes a new point under the pointer. |

`resolveViewConfig(...layers)` reads each layer's `view` (later layers win, invalid values are ignored) and returns a complete
object. `checkViewConfig(layer)` lists unknown keys and bad values as text. `DEFAULT_VIEW` holds the defaults. Types:
`ViewConfig`, `DragAction`, `PadScroll`, `TwoFingers`.

### Geometry functions

| Function | Returns |
| --- | --- |
| `orbit(pose, pivot, yaw, pitch, { up, minPolar, maxPolar })` | The pose turned about the pivot (radians); a positive pitch lowers the camera. |
| `polarOf(pose, up?)` | 0 looking straight down, π straight up. |
| `zoomAbout(pos, target, at, dy, min = 2, step = 25)` | `[pos, target, at]`, one wheel step toward `at`; within `min` it pushes through. |
| `panToKeep(pos, dir, anchor, normal)` | The move that puts `anchor` back under the ray; zero if the ray misses. |
| `axisTarget(pos, forward, point, min = 0.5)` | A target on the line of sight at the point's depth. |
| `rayAtDepth(pos, forward, dir, depth)` | The point of the ray at that depth. |
| `yawAbout(point, pivot, angle)` | The point turned about the vertical through the pivot. |
| `planeHit(pos, dir, p0, normal, max?)` | Where the ray meets the plane, or `null`. |
| `facingPlane(forward, anchor)`, `pickPlane(forward, anchor, grazingDeg = 13)` | A `Plane` facing the camera; or horizontal unless the view is grazing. |
| `twoFingerPose(pose, { a, b }, { ha, hb }, plane, options?)` | The pose that brings the held points `a`, `b` under `ha`, `hb`; the tilt is kept; `null` if degenerate. |
| `similarity(a, b, ha, hb, options?)` | `{ k, turn, from, to }` of that move in the plane (`options.n`: its normal), or `null`. |
| `bubbleOf(boxes, { grow = 1.25, pad = 25 })` | A sphere `{ c, r }` around the boxes, or `null`. |
| `pivotInBubble(origin, dir, bubble)` | The point of the bubble nearest the ray. |
| `add`, `sub`, `scale`, `dot`, `cross`, `length`, `normalize`, `rotateAbout(v, axis, angle)` | Vector helpers. |

`DEFAULT_PIN` is `{ kMin: 0.3, kMax: 3, grazingDeg: 13, minSpan: 1e-6 }` (`PinOptions`). Types: `V3`, `ViewPose`, `Plane`,
`PlaneKind`, `Bubble`, `BoxLike`, `Similarity`.

Module page: <https://gesture-os.com/docs/#/view>

## Rules and limits

- Nothing touches the DOM at import; the geometry is pure. The controller never calls `preventDefault` on pointer events; it
  does on the wheel and Safari gesture events it uses.
- A wheel event with the meta key is left to the browser. A window blur cancels the gesture.
- Shift pressed or released during a left drag switches between rotate and pan. Alt held at the press turns that off.
- When a two-finger gesture ends with one finger left, that finger goes on as a drag.
- A `false` from `allow` on a two-finger gesture ignores every finger until released.
- Safari's trackpad rotation is ignored while fingers are on the screen.
- The context menu is blocked on the element, so a right drag does not end in a menu; Shift, editable fields and
  `data-gos-native-menu` keep it. While a pointer is held and for `menuGuardMs` after, it is also blocked on the window (Shift
  and editable fields still pass).
- With camera-controls, turn its inputs off (`mouseButtons.*` and `touches.*` to `ACTION.NONE`), set poses with
  `setLookAt(…, false)` then `update(0)`, and keep it for animated framing.
- Not built: fly or walk controls, roll, double tap to zoom, keyboard navigation.
