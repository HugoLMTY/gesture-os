<div align="center">

<img src="media/brand/icons/marquee.svg" width="72" alt="" />

# Selection rectangle

**The maths of a rubber-band selection: direction, Shift and edge cases. Your app draws it and knows its objects.**

<code>import { marquee, marqueeTakes } from 'gesture-os'</code>

[Quick start](#quick-start) · [Window or crossing](#window-or-crossing) · [Drawing it](#drawing-it-in-the-dom) · [With other drags](#sharing-the-drag-with-other-features) · [In 3D](#in-a-3d-scene) · [API](#api-reference)

</div>

---

`marquee()` turns a drag (`x0, y0` → `x, y`, plus Shift) into a rectangle and tells whether it takes what it
**touches** or only what lies **entirely inside**, the convention of CAD tools. It never touches the DOM: drawing the
rectangle and hit-testing your objects stay in your app, so it works the same over a DOM list, a canvas, an SVG or a
three.js scene.

Rectangles are `{ x, y, width, height }`. The old `left, top, right, bottom` still work, on results and arguments, and are deprecated.

## Quick start

```ts
import { createGestures, attach, marquee, marqueeTakes, resolveConfig } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)
const cfg = resolveConfig(app, prefs).marquee                  // { crossing, minPx }

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true                         // we own the drag
  const m = marquee(e, cfg)                                    // recompute on every event: the mode follows live
  if (e.phase === 'end') {
    hideRect()
    if (!e.cancelled && !m.empty) select(boxes.filter((b) => marqueeTakes(m, b)))
    return
  }
  drawRect(m, m.crossing ? 'dashed' : 'solid')
}, { id: 'select.rect', label: 'Drag to select' })
```

A `GestureEvent` can be passed as is: `marquee` only reads `x0`, `y0`, `x`, `y` and `mods.shift`.

## Window or crossing

| `marquee.crossing` | Takes what it **touches** when… |
| --- | --- |
| `"leftward-or-shift"` (default) | drawn right to left, **or** Shift is held |
| `"leftward"` | drawn right to left |
| `"shift"` | Shift is held |
| `"never"` | never: always "entirely inside" |
| `"always"` | always: always "touches" |

Otherwise the rectangle is a **window**: it takes only what lies entirely inside. Edges are inclusive in both modes:
an object exactly on the border is inside, and touching counts as crossing.

`m.empty` is `true` when the rectangle is smaller than `marquee.minPx` (default 1 px) in **both** width and height: a
drag released where it started selects nothing.

## Drawing it in the DOM

```ts
const rect = document.createElement('div')
rect.className = 'marquee'
overlay.append(rect)

function drawRect(m: Marquee, style: 'dashed' | 'solid') {
  Object.assign(rect.style, {
    display: 'block',
    left: `${m.x}px`, top: `${m.y}px`, width: `${m.width}px`, height: `${m.height}px`,
    borderStyle: style,
  })
  rect.dataset.crossing = String(m.crossing)          // style the two modes in CSS
}
const hideRect = () => { rect.style.display = 'none' }
```

```css
.marquee { position: absolute; pointer-events: none; border: 1px solid #60a5fa; background: rgb(96 165 250 / 12%); }
.marquee[data-crossing='true'] { border-color: #2dd4bf; background: rgb(45 212 191 / 12%); }
```

> [!NOTE]
> The coordinates are those of the `GestureEvent`: `clientX` / `clientY` with `attach`. Subtract your container's
> `getBoundingClientRect()` if the overlay is not at the top left of the page.

## Sharing the drag with other features

The rectangle usually lives next to "drag an object to move it" and "drag the background to pan". Give each one its own
gesture and priority, and let the first that recognises the press take it:

```ts
// 1. A long press on an object grabs it (hold first, so a quick drag never moves a part by accident)
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(pick(e.x0, e.y0))       // false when nothing is under the press
  /* … move, end … */
}, { priority: 10, id: 'part.move', label: 'Long press and drag a part' })

// 2. A drag that starts on empty space draws the rectangle
gestures.on('drag', (e) => {
  if (e.phase === 'start') return !pick(e.x0, e.y0)
  /* … marquee … */
}, { priority: 5, id: 'select.rect', label: 'Drag to select' })

// 3. Anything else pans the camera
gestures.on('drag', (e) => panCamera(e), { id: 'view.pan', label: 'Drag to pan' })
```

Or, with [commands](commands.md), bind `select.rect` to `mouse:drag` and `touch:holdDrag` in JSON and let users rebind it.

## In a 3D scene

Project each object's bounds to the screen and compare boxes; the rectangle does not care where they came from.

```ts
function screenBox(object: THREE.Object3D): Rect {
  const box = new THREE.Box3().setFromObject(object)
  const pts = corners(box).map((p) => p.project(camera))        // its 8 corners (your helper), in NDC
  const xs = pts.map((p) => (p.x + 1) / 2 * width)
  const ys = pts.map((p) => (1 - p.y) / 2 * height)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

const taken = objects.filter((o) => marqueeTakes(m, screenBox(o)))
```

## API reference

```ts
function marquee(
  p: { x0: number; y0: number; x: number; y: number; mods?: Partial<Mods> },
  cfg?: Partial<MarqueeConfig>,               // default DEFAULT_MARQUEE
): Marquee

function marqueeTakes(m: AnyRect & Pick<Marquee, 'crossing'>, box: AnyRect): boolean
function rectContains(outer: AnyRect, inner: AnyRect): boolean     // edges inclusive
function rectIntersects(a: AnyRect, b: AnyRect): boolean           // overlap or touch

interface Rect { x: number; y: number; width: number; height: number }
type AnyRect = Rect | Box          // a DOMRect is both: el.getBoundingClientRect() works as is

interface Marquee extends Rect {
  crossing: boolean    // true: takes what it touches; false: what lies entirely inside
  empty: boolean       // under minPx in both directions: takes nothing
  leftward: boolean    // x < x0 (strictly)
  /** @deprecated */ left: number; top: number; right: number; bottom: number
}

/** @deprecated use Rect */
interface Box { left: number; top: number; right: number; bottom: number }

interface MarqueeConfig { crossing: Crossing; minPx: number }
type Crossing = 'leftward-or-shift' | 'leftward' | 'shift' | 'never' | 'always'
```

When an object has both sets (a `DOMRect`, a `Marquee`), its `left, top, right, bottom` are read. To move or scale a
marquee result, build a new `{ x, y, width, height }`: do not spread the result and override `x` alone.

| Field | Meaning | Deprecated name |
| --- | --- | --- |
| `x`, `y` | Top left corner | `left`, `top` |
| `width`, `height` | Size | `right` = `x + width`, `bottom` = `y + height` |

---

<div align="center">

[← Commands](commands.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Panels →](panels.md)

</div>
