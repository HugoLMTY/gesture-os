<div align="center">

<img src="media/brand/icons/marquee.svg" width="72" alt="" />

# Selection rectangle

**The maths of a rubber-band selection: direction, Shift and edge cases. Your app draws it and knows its objects.**

<code>import { marquee, marqueeTakes } from 'gesture-os'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`marquee()` turns a drag, plus Shift, into a rectangle that takes what it **touches** or only what lies **entirely
inside**, as CAD tools do. It never touches the DOM: drawing and finding your objects are yours.

> [!NOTE]
> Rectangles are `{ x, y, width, height }`, only under the npm tag `next`. The `left, top, right, bottom` of `latest`
> still work there, deprecated.

<a id="quick-start"></a>

## Minimal

<!-- example: marquee/minimal -->
```ts
import { createGestures, attach, marquee, marqueeTakes } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

gestures.on('drag', (e) => {
  if (e.phase !== 'end') return true              // true at 'start': the drag is mine
  const m = marquee(e)                            // from e.x0, e.y0 to e.x, e.y, plus Shift
  if (!e.cancelled && !m.empty) select(boxes.filter((b) => marqueeTakes(m, b)).map((b) => b.id))
})
```
<!-- /example -->

Give the element `touch-action: none`, or a finger scrolls the page instead.

## Step by step

### Drawing it

<!-- example: marquee/draw -->
```ts
// CSS:
// .marquee { position: fixed; pointer-events: none; border: 1px solid #60a5fa; background: rgb(96 165 250 / 12%) }
// .marquee[data-crossing='true'] { border-style: dashed; border-color: #2dd4bf; background: rgb(45 212 191 / 12%) }
import { marquee, type Marquee } from 'gesture-os'

const box = document.createElement('div')
box.className = 'marquee'
box.hidden = true
document.body.append(box)

function draw(m: Marquee) {
  box.hidden = false
  box.dataset.crossing = String(m.crossing)          // style the two modes
  Object.assign(box.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.width}px`, height: `${m.height}px` })
}

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'end') box.hidden = true
  else draw(marquee(e))                              // at each event: direction and Shift count live
  return true
})
```
<!-- /example -->

In a positioned container, subtract its `getBoundingClientRect()`.

### Window or crossing

| `marquee.crossing` | Takes what it touches when (else only what is inside) |
| --- | --- |
| `'leftward-or-shift'` (default) | drawn right to left, or Shift is held |
| `'leftward'` | drawn right to left |
| `'shift'` | Shift is held |
| `'never'` | never |
| `'always'` | always |

<!-- example: marquee/mode -->
```ts
import { marquee, resolveConfig } from 'gesture-os'

// e.g. prefs = { marquee: { crossing: 'leftward', minPx: 4 } }
const settings = resolveConfig(app, prefs).marquee

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  preview(marquee(e, settings))
  return true
})
```
<!-- /example -->

### Preview, and adding to a selection

<!-- example: marquee/add -->
```ts
import { marquee, marqueeTakes } from 'gesture-os'

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  const m = marquee(e)
  const add = e.mods.ctrl || e.mods.meta                  // Shift already means "touches"
  const next = new Set(add ? selected : [])
  if (!m.empty) {
    for (const item of items) {
      if (marqueeTakes(m, item.element.getBoundingClientRect())) next.add(item.id)   // a DOMRect works as is
    }
  }
  if (e.phase !== 'end') {
    show(next)                                            // preview while dragging
    return true
  }
  if (!e.cancelled) {
    selected.clear()
    for (const id of next) selected.add(id)
  }
  show(selected)
  return true
})
```
<!-- /example -->

### Sharing the drag

For an area that also moves objects and pans; [commands](commands.md) can make the triggers rebindable.

<!-- example: marquee/share -->
```ts
// 1. hold a part, then move it: a quick drag never moves one by accident
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') {
    const part = partAt(e.x0, e.y0)
    if (!part) return false                               // empty space: not mine
    e.data.part = part
  }
  movePart(e.data.part as string, e)
  return true
}, { priority: 10, id: 'part.move', label: 'Long press and drag a part' })

// 2. a left drag from empty space draws the rectangle, whether the person waited first or not
for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, (e) => {
    if (e.phase === 'start' && partAt(e.x0, e.y0)) return false
    selectRect(e)
    return true
  }, { priority: 5, id: `${type}.select`, label: 'Drag to select', when: { button: 'left' } })
}

// 3. anything else pans
gestures.on('drag', (e) => { pan(e); return true }, { id: 'view.pan', label: 'Drag to pan' })
```
<!-- /example -->

### Objects in a 3D scene or a canvas

A box can come from anywhere.

<!-- example: marquee/project -->
```ts
import { marqueeTakes, type Rect } from 'gesture-os'

function screenBox(object: { id: string }): Rect {
  const points = screenCorners(object)                  // yours: a three.js, SVG or canvas projection
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

const taken = objects.filter((o) => marqueeTakes(m, screenBox(o)))
```
<!-- /example -->

### Using the tests alone

<!-- example: marquee/rects -->
```ts
import { marquee, marqueeTakes, rectContains, rectIntersects } from 'gesture-os'

const card = { x: 40, y: 40, width: 100, height: 60 }

const right = marquee({ x0: 0, y0: 0, x: 80, y: 80 })        // drawn to the right: a window
marqueeTakes(right, card)                                    // false: the card sticks out

const left = marquee({ x0: 80, y0: 80, x: 0, y: 0 })         // drawn to the left: crossing
marqueeTakes(left, card)                                     // true: it touches the card

rectIntersects(right, card)                                  // true
rectContains(right, card)                                    // false
```
<!-- /example -->

## Complete example

A board: click or Ctrl + click, move an item, or select from empty space.

<!-- example: marquee/complete -->
```ts
// CSS:
// #board { user-select: none }  [data-selected] { outline: 2px solid #60a5fa }
// .marquee { position: fixed; pointer-events: none; border: 1px solid #60a5fa; background: rgb(96 165 250 / 12%) }
// .marquee[data-crossing='true'] { border-style: dashed }
import { attach, createGestures, marquee, marqueeTakes, resolveConfig, type GestureEvent } from 'gesture-os'

const config = resolveConfig(app)
const gestures = createGestures({ config: config.press })
const detach = attach(board, gestures)

let selected = new Set<string>()
const box = document.createElement('div')
box.className = 'marquee'
box.hidden = true
document.body.append(box)

const itemAt = (e: GestureEvent) => (e.target as Element | null)?.closest<HTMLElement>('[data-id]') ?? null
const items = () => Array.from(board.querySelectorAll<HTMLElement>('[data-id]'))
function show(ids: Set<string>) {
  for (const el of items()) el.toggleAttribute('data-selected', ids.has(el.dataset.id!))
}
function commit(ids: Set<string>) {
  selected = ids
  show(selected)
  save([...selected])
}

gestures.on('tap', (e) => {
  const id = itemAt(e)?.dataset.id
  const next = new Set(e.mods.ctrl || e.mods.meta ? selected : [])
  if (id && !next.delete(id)) next.add(id)
  commit(next)
  return true
}, { id: 'select.one', label: 'Select (Ctrl toggles)' })

function move(e: GestureEvent): boolean {
  if (e.phase === 'start') {
    const item = itemAt(e)
    if (!item) return false                       // empty space: the rectangle takes it
    e.data.item = item
  }
  moveItem(e.data.item as HTMLElement, e.dx, e.dy, e.phase === 'end' ? (e.cancelled ? 'undo' : 'keep') : null)
  return true
}

function rectangle(e: GestureEvent): boolean {
  if (e.phase === 'start') return true
  const m = marquee(e, config.marquee)
  const next = new Set(e.mods.ctrl || e.mods.meta ? selected : [])
  if (!m.empty) {
    for (const el of items()) if (marqueeTakes(m, el.getBoundingClientRect())) next.add(el.dataset.id!)
  }
  box.hidden = e.phase === 'end'
  box.dataset.crossing = String(m.crossing)
  Object.assign(box.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.width}px`, height: `${m.height}px` })
  if (e.phase !== 'end') show(next)
  else if (e.cancelled) show(selected)            // Escape, lost focus, second finger
  else commit(next)
  return true
}

for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, move, { priority: 10, id: `${type}.move`, label: 'Move an item', when: { button: 'left' } })
  gestures.on(type, rectangle, { id: `${type}.select`, label: 'Select a rectangle', when: { button: 'left' } })
}

export function destroy(): void {
  gestures.cancel()
  detach()
  gestures.destroy()
  box.remove()
}
```
<!-- /example -->

## Reference

### Functions

| Function | Returns |
| --- | --- |
| `marquee({ x0, y0, x, y, mods? }, cfg?)` | A `Marquee`. `cfg` is a partial `MarqueeConfig`. |
| `marqueeTakes(m, box)` | Crossing: whether `box` overlaps or touches `m`. Window: whether it is entirely inside. |
| `rectContains(outer, inner)` | `inner` is entirely inside `outer`. |
| `rectIntersects(a, b)` | They overlap or touch. |

### `Marquee`

| Field | Meaning |
| --- | --- |
| `x`, `y` | Top left corner. |
| `width`, `height` | Size. |
| `crossing` | It takes what it touches; `false`: only what is entirely inside. |
| `leftward` | `x < x0`. |
| `empty` | Smaller than `minPx` in both width and height: it takes nothing. |
| `left`, `top`, `right`, `bottom` | Deprecated: `x`, `y`, `x + width`, `y + height`. |

### Config

The `marquee` section of [`gesture-os.config.json`](configuration.md), read with `resolveConfig(app, prefs).marquee`.

| Key | Default | |
| --- | --- | --- |
| `crossing` | `'leftward-or-shift'` | See [Window or crossing](#window-or-crossing). |
| `minPx` | 1 | Below this in both directions, the rectangle is `empty`. |

### Types

| Type | |
| --- | --- |
| `Rect` | `{ x, y, width, height }` |
| `Box` | `{ left, top, right, bottom }`, deprecated |
| `AnyRect` | `Rect \| Box`, what the functions take. A `DOMRect` is both. |
| `MarqueeConfig` | `{ crossing: Crossing; minPx: number }`; `DEFAULT_MARQUEE` holds the defaults. |

Generated reference: <https://gesture-os.com/docs/#/core>.

## Rules and limits

- Edges are inclusive: a box on the border is inside, and touching counts.
- Check `empty`: a drag released where it started selects nothing.
- A `DOMRect` or `Marquee` is read by its deprecated edges: after spreading one, changing `x` does nothing.
- A person who waits before moving gets `holdDrag`, not `drag`: register both to select either way.

---

<div align="center">

[← Commands](commands.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Panels →](panels.md)

</div>
