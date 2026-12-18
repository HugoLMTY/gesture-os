# View

**Move a 3D view with a mouse, a trackpad or fingers, with one feel for every gesture. No renderer inside.**

<code>import { createViewNav } from 'gesture-os/view'</code>

`gesture-os/view` turns pointer, wheel and Safari trackpad events on an element into camera poses (a position and the
point it looks at). Your app keeps its renderer and its camera; it gives the controller a small adapter and applies the
poses it receives.

| Input | What the view does |
| --- | --- |
| Left drag, one finger | `drag` of the config: `rotate` (about the point pressed) or `pan` (the point pressed follows the pointer) |
| Right or middle drag, Shift + left drag, a press you `swap()` | the other one |
| Two fingers | they hold the scene: drag moves, turning yaws, pinching zooms, all at once (`twoFingers: 'pin'`) |
| Three fingers or more | pan by their centre |
| Wheel | zoom about the point under the pointer (or your pivot) |
| Trackpad pinch (wheel + ctrlKey) | zoom, `pinchGain` times stronger |
| Trackpad scroll | zoom, or pan with `padScroll: 'pan'` |
| Shift + wheel | the view moves up or down |
| Safari trackpad rotation | yaw about the point under the pointer |

**One feel.** During a gesture the view follows the pointer exactly: no smoothing, no lag. Released while moving, a drag
coasts and slows down (`inertiaMs`). A mouse wheel notch eases over `wheelMs`; a trackpad's small deltas follow at once.
A press only moves the view once it leaves the click tolerance of the core press config, so clicks never move it.

## Quick start (three.js)

```ts
import { createViewNav } from 'gesture-os/view'

const v = new THREE.Vector3()
const nav = createViewNav(canvas, {
  pose: () => ({ pos: camera.position.toArray(), target: target.toArray() }),
  setPose: ({ pos, target: t }) => { camera.position.fromArray(pos); target.fromArray(t); camera.lookAt(target); camera.updateMatrixWorld() },
  ray: (x, y) => { setRayFromClient(x, y); return { origin: ray.origin.toArray(), dir: ray.direction.toArray() } },
  anchor: (x, y) => pickUnder(x, y) ?? pointAtLastDepth(x, y),
}, {
  config: () => ({ ...appConfig.view, ...userSettings.view }),
  press: () => resolveConfig(appConfig).press,
  allow: (g) => !draggingAPart,           // veto any gesture
  pivot: () => selection.size ? selectionCentre() : null,
  onChange: () => requestRender(),
})
```

Give the element `touch-action: none`. Presses are heard on the element (bubble phase unless `listenCapture`), moves on the
window in the bubble phase: a listener of yours that stops a press's or a move's propagation keeps it from the view. With camera-controls, turn its own inputs off (`mouseButtons.*` and `touches.*` to
`ACTION.NONE`), set poses with `setLookAt(…, false)` then `update(0)`, and keep it for animated framing.

## The adapter

| Member | |
| --- | --- |
| `pose()` | the camera now |
| `setPose(p)` | put it there at once; `ray` must see the new pose right away |
| `ray(x, y)` | the ray under a client point, unit `dir` |
| `anchor(x, y)` | the scene point a gesture holds: the surface under it, or a sensible point in the void (`pivotInBubble`, `rayAtDepth`) |
| `stop?()` | stop your own camera animation |

## Options

`config`, `press` (read at each gesture), `allow(start)` (`kind`: `drag`, `pin`, `multi`, `wheel`, `pad-rotate`;
`action`: `rotate`, `pan`, `pin`, `zoom`, `elevate`, `yaw`), `pivot()`, `retarget` (default true: the target goes on the
line of sight at the depth of the point held, the image does not move), `minDistance()`, `maxDistance()`, `up`,
`listenCapture`, `preventContextMenu`, `menuGuardMs`, `window`, `frame`, `now`, `onChange`, `onStart`, `onEnd`.

The native context menu is blocked on the element (Shift, editable fields and `data-gos-native-menu` keep it; `preventContextMenu: false` turns it off), so a right-drag never ends in a menu. While a pointer is held and for `menuGuardMs` (default 400) after its release, `contextmenu` is also blocked on the window (Shift and editable fields still pass there), since the release may happen outside the element.

The controller: `swap(id, on?)`, `cancel(id?)` (the app took the pointer: stop at once, no coasting), `stop()`, `busy()`,
`active()`, `destroy()`.

## Config

Under `view` in `gesture-os.config.json` (`resolveViewConfig(app, user)`, `checkViewConfig(layer)`):

| Key | Default | |
| --- | --- | --- |
| `drag` | `'rotate'` | what a left drag or one finger does (`'rotate'` or `'pan'`) |
| `rotateTurns` | `1` | full turns for a drag across the element's height |
| `minPolarDeg`, `maxPolarDeg` | `1`, `179` | how far the view may look straight down or up |
| `inertiaMs` | `140` | coasting time constant after a release; `0` = none |
| `wheelMs` | `90` | easing of a mouse wheel notch |
| `wheelStep` | `25` | the deltaY of one ×0.95 zoom step |
| `pinchGain` | `8` | trackpad pinch strength |
| `padScroll` | `'zoom'` | a trackpad scroll zooms, or pans (`'pan'`) |
| `elevateRate` | `0.0015` | Shift + wheel speed |
| `twoFingers` | `'pin'` | two fingers hold the scene; `'zoom-pan'`: their centre pans and their spread zooms; `'off'`: yours |
| `pinKMin`, `pinKMax` | `0.3`, `3` | scale bounds of one two-finger move |
| `grazingDeg` | `13` | below it, two fingers hold a plane facing the camera |
| `idleMs` | `250` | a wheel event after this long takes a new point under the pointer |

## Geometry

Pure functions on `[x, y, z]` triplets, usable on their own: `orbit`, `polarOf`, `zoomAbout`, `panToKeep`, `axisTarget`,
`rayAtDepth`, `yawAbout`, `planeHit`, `pickPlane`, `facingPlane`, `twoFingerPose`, `similarity`, `bubbleOf`,
`pivotInBubble`, `rotateAbout`.

## Flat plans: `createPlaneNav`

The same feel for a 2D view (a schematic, a map, a canvas). The app owns the transform `{ x, y, k }`
(screen = world × k + (x, y), in the element's pixels) and gives `get` / `set`:

```ts
import { createPlaneNav } from 'gesture-os/view'

const nav = createPlaneNav(svg, { get: () => view, set: (v) => Object.assign(view, v) }, {
  config: () => ({ padScroll: 'zoom' }),
  allow: (s) => !(s.kind === 'drag' && draggingACard),  // the app may keep a press for itself
  minK: () => 0.1, maxK: () => 6,
})
```

One pointer pans (the point pressed stays under it, past the click tolerance) and coasts when released; two fingers keep
the point under their centre and zoom with their spread, and the finger left after a pinch carries on panning; the wheel
zooms about the pointer (same `wheelStep`, `pinchGain`, `wheelMs` easing as the 3D view), Shift + wheel pans sideways and
`padScroll: 'pan'` makes a trackpad scroll pan. `zoomBy(factor, x, y)` zooms at once (buttons, keys). `allow`, `cancel`,
`stop`, `busy`, `active`, `destroy` as in `createViewNav`, and so are `preventContextMenu` and `menuGuardMs`. Taps, double taps and selection boxes stay the app's own
(GestureOS presses, `marquee`).
