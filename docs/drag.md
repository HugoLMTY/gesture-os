<div align="center">

<img src="media/brand/icons/drag.svg" width="72" alt="" />

# Drag and drop

**Drag a card or a folder into a folder: sources, targets, a refusal rule, a ghost, scrolling at the edge. A mouse, a finger and a virtual pointer drag the same way.**

<code>import { createDrag } from 'gesture-os/drag'</code>

[Quick start](#quick-start) · [How a drag starts](#how-a-drag-starts) · [Several items](#several-items) · [Options](#options) · [Callbacks](#callbacks) · [Attributes](#attributes-and-styles) · [Ghost](#the-ghost) · [Scrolling](#scrolling-at-the-edge) · [Virtual pointer](#with-a-virtual-pointer) · [Accessibility](#accessibility) · [Testing](#testing) · [API](#api-reference)

</div>

---

`gesture-os/drag` moves a **source** onto a **target**: an item into a folder, a part of a library onto a 3D view, a
card onto a column. It is the drag of lists and trees; for tiles on cells with a push-down see [Grid](grid.md), for
free windows see [Panels](panels.md). The controller is **controlled**, like the grid: it never moves a node. It tells
you what the user did (`onDrop`) and you change your data.

It is built on the [press machine](gestures.md), not beside it: the threshold of a mouse, the long press of a finger,
Escape, a lost pointer and the priority between gestures are the ones of the rest of GestureOS, and a
[virtual pointer](virtual-pointer.md) (a hand, a gaze, a gamepad) drags with the same code.

> [!TIP]
> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/drag/` (a library of
> nested folders: drop into a folder, onto the root, hold over a folder to open it, refusals, scrolling).

## Quick start

```html
<ul id="library">                       <!-- the root: also a target (drop on the empty space = at the root) -->
  <li data-gos-drop data-id="g1">       <!-- a folder: a target... -->
    <div data-gos-drag data-id="g1">Cross stitch</div>   <!-- ...whose header is a source -->
    <ul>…</ul>
  </li>
  <li data-gos-drag data-id="rose">Rose</li>             <!-- a card: a source -->
</ul>
```

```ts
import { createDrag } from 'gesture-os/drag'

const drag = createDrag(document.querySelector('#library')!, {
  data: (el) => ({ id: el.dataset.id }),                          // what a source stands for (default: its dataset)
  accept: (src, dst) => canMove(src.dataset.id!, dst.dataset.id!),   // evaluated for every target when the drag starts
  onDrop: ({ data, target }) => move(data.id, target.dataset.id!),   // you change your data, then render
  onOpen: ({ target }) => expand(target.dataset.id!),               // hovered 800 ms: open the folder, the drag goes on
  onCancel: ({ reason }) => console.log(reason),
})
```

`data-gos-drag` marks what can be taken, `data-gos-drop` what can receive. Both selectors are options (`source`,
`target`). Targets may be anywhere in the document; sources must be inside the element you pass.

## How a drag starts

| Pointer | What starts it |
|---|---|
| Mouse | Moving more than `startPx` (6) with the left button down. |
| Finger, pen | Holding still for `holdMs` (400): the source *lifts* (ghost, a short vibration, the page stops scrolling) and the next move is the drag. A finger that moves more than `holdCancelPx` (8) before is a scroll: nothing starts, the page scrolls. |
| Virtual pointer | Like a mouse (`kind: 'mouse'`) or a finger (`kind: 'touch'`), whatever you gave `createVirtualPointer`. |

A press on a button, a link, a field or an element marked `data-gos-no-drag` **inside** a source is not a drag. If a
source contains elements marked `data-gos-handle`, only a press on one of them starts it (a grip). A right button
starts nothing.

Because it is the press machine that decides, the drag takes part in the usual priority: handlers `drag.press`,
`drag.held`, `drag.drag`, `drag.holdDrag`, `drag.hold`, `drag.tap` and `drag.cancel` are registered with `priority`
(10), so a handler of yours with a higher one on the same [`Gestures`](gestures.md) takes a press first (a marquee on
the background, a pan with Space held). They show up in `gestures.describe()`.

A finger that is *held* and released without moving is a release in place: the drop is looked for where the finger is.

The click the browser sends after a real drag is swallowed once (`clickGuardMs`, 350), so a card does not open when you
drop it; a press that never moved stays a click. The native HTML5 drag of images and links inside a source is turned off.

## Several items

With `multiple`, a finger that holds a source can gather others, as on iOS: **tap another source with a second finger**
and it joins the drag, tap it again and it leaves. The drop moves everything.

```ts
createDrag(root, {
  multiple: true,                                        // or (source, candidate) => boolean: may `candidate` join?
  onAdd: ({ added, sources }) => console.log(sources.length, added),
  onDrop: ({ items, target }) => moveAll(items, target.dataset.id!),
})
```

- It works from the lift, before the first move too. Before the lift, a second finger still cancels the press (a pinch),
  and without `multiple` it does so at any time until the drag starts.
- `sources` is the held source first, then the others in the order added; `items[i]` is `data(sources[i])`, read when it
  joined. `source` and `data` stay those of the held one, which cannot be removed. A cancelled ghost travels back to it.
- A target accepts only when `accept(source, target)` says so for **every** source. Each add or remove updates
  `data-gos-refused`, the hovered target (`onOver` again if `accepted` changed) and the open timer.
- A tap is a finger that moves at most `holdCancelPx` and is not cancelled. What is a source follows the rules of a
  press (controls, handles, inside the root).
- While something is held, the extra fingers belong to the drag: they do not scroll or zoom, their pointer events are
  stopped in the capture phase of the window, and no click reaches the app (a `click()` of your own code does).
- An added source that leaves the DOM (a folder opened on hover) stays in the drag; add those that replaced it.
- A finger or a pen holds. A mouse and a [virtual pointer](#with-a-virtual-pointer) drag one source.

With `ghost: 'clone'` the ghost is a copy of the held source; it carries `data-gos-count` from 2 items, for a badge:

```css
[data-gos-ghost][data-gos-count]::after {
  content: attr(data-gos-count); position: absolute; top: -10px; right: -10px;
  min-width: 26px; line-height: 26px; border-radius: 13px; text-align: center; background: #e5484d; color: #fff;
}
```

## Options

```ts
createDrag(root: HTMLElement, options?: DragOptions): Drag
```

| Option | Default | |
|---|---|---|
| `source` · `target` | `[data-gos-drag]` · `[data-gos-drop]` | Selectors. A target is found with `closest`: the innermost one under the pointer wins. |
| `data(source)` | `{ ...dataset }` | The payload, read once when the drag starts, handed to every callback as `data`. |
| `accept(source, target)` | always | May this source go there? Read **once per target and per drag**, at the start, for every target of the document, then for each target that appears. A throw counts as a refusal. With `multiple`, once per source and target pair. |
| `multiple` | false | `true` or `(source, candidate) => boolean`: taps of a second finger add sources. See [Several items](#several-items). |
| `holdMs` · `startPx` · `holdCancelPx` | 400 · 6 · 8 | See above. With a shared `gestures`, a mouse starts at the instance's `tapPx`. |
| `ghost` | `'clone'` | `'clone'`, `(source) => HTMLElement` (yours, positioned for you) or `false`. |
| `ghostScale` | 0.6 | Scale of the clone; the point you grabbed stays under the pointer. |
| `scroll` | `{ zone: 60, speed: 18 }` | `false` turns it off. |
| `openDelayMs` | 800 | Hover this long on an accepting target for `onOpen`. `null`: never. |
| `clickGuardMs` | 350 | |
| `lockBody` | true | `user-select: none` and the `grabbing` cursor on `<body>` while dragging. |
| `gestures` · `attach` | private · true | Share the app's `Gestures`. Pass `attach: false` when something already feeds it (the app's own `attach`, a virtual pointer). |
| `priority` | 10 | Of the handlers on the `Gestures`. |
| `window` · `frame` · `now` · `setTimeout` · `clearTimeout` | globals | Injectable, for tests. |

## Callbacks

Every callback receives one object (like the other layers' events), with `source`, `data`, `sources`, `items` (one entry
each without `multiple`), `x`, `y` (the pointer, client px) and `pointer` (`'mouse' | 'touch' | 'pen'`), plus:

| Callback | Extra fields | When |
|---|---|---|
| `onStart` | | The source is lifted; every target was validated. |
| `onOver` | `target` (or `null`), `accepted` | The target under the pointer changed, or `accepted` did after an add or a remove. Not called otherwise while it stays on one. |
| `onAdd` | `added` | A source joined (`multiple`); `sources` and `items` already include it. |
| `onRemove` | `removed` | An added source left. |
| `onOpen` | `target` | The pointer stayed on an accepting target for `openDelayMs`. Once per hover; the drag goes on. |
| `onDrop` | `target` | Released over an accepting target. The attributes are already removed. |
| `onCancel` | `reason`, `target` | Anything else. `reason`: `outside` (released over no target), `refused` (over one that refuses, `target` is it), `escape`, `blur`, `pointercancel`, `multitouch`, `leave`, `api` (`drag.cancel()`, `destroy()`). |
| `onHoldProgress` | `progress` 0..1, `phase` | A finger waits for its hold: draw a ring. Registering for it makes the Gestures instance tick, only while a finger waits. |

A callback that throws is logged; the drag goes on.

A drag that is cancelled never drops. Releasing outside every target is a cancel, as in KDesign: nothing is "dropped
on the floor".

## Attributes and styles

GestureOS writes attributes for the length of a drag and always removes them; you style them. It ships no CSS.

| Attribute | On | Means |
|---|---|---|
| `data-gos-dragging` | the source, and each added one | It is being dragged (fade it). |
| `data-gos-over` | a target | The pointer is on it (accepting or not). |
| `data-gos-refused` | every target that does not accept | Set at the start for all of them, and for those that appear later. With `data-gos-over`: hovering a refusal. |
| `data-gos-drag-active` | `<html>` | A drag runs; the value is the pointer kind. |
| `data-gos-ghost` | the ghost | |
| `data-gos-count` | the ghost | How many items are dragged, while more than one. |

```css
[data-gos-dragging] { opacity: .35 }
[data-gos-drop][data-gos-over]:not([data-gos-refused]) { outline: 2px solid var(--accent) }   /* a valid drop */
[data-gos-drop][data-gos-over][data-gos-refused] { outline: 2px solid var(--danger); cursor: not-allowed }
[data-gos-drag-active] [data-gos-drop][data-gos-refused] { opacity: .5 }                      /* the ones that will not do */
[data-gos-drag-active], [data-gos-drag-active] * { cursor: grabbing !important; user-select: none !important }

/* on a source: no text selection and no iOS callout menu while the finger holds */
[data-gos-drag] { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none }
```

## The ghost

`'clone'` copies the source (ids and tabindex removed, `aria-hidden`), puts it in `<body>` as `position: fixed`,
`pointer-events: none`, scaled to 0.6, opacity 0.75, and keeps the point you grabbed under the pointer. Style it with
`[data-gos-ghost]`.

It never pops in or out: it fades in (120 ms), then on a drop it fades where it is, and on a cancel it travels back to
the source while fading (200 ms). With `prefers-reduced-motion` it does not travel, it only fades. A ghost of your own
(`ghost: (src) => el`) is placed and removed the same way, at scale 1. Ghosts are not looked for as sources or targets.

Do not re-create the source element while a drag runs (a re-render that replaces it loses `data-gos-dragging`); change
what it contains, or move it. Opening a folder in `onOpen` by toggling a class or an attribute is fine. Removing the
touched element (the folder's content shown in its place) is safe too: the drag goes on, with a finger as well.

## Scrolling at the edge

While dragging, a scroller scrolls when the pointer is within `zone` px of its top, bottom, left or right edge, up to
`speed` px per frame at the edge. Which one: the nearest scrollable ancestor of the element under the pointer that has
room to go that way, then those around the dragged source (the pointer can leave the list a little, over its toolbar),
then the window. The target under the pointer is read again every frame, so what scrolled, opened or appeared is taken
into account without a pointer move.

A target that stands at the edge of the screen (a corner that sends to another screen, a bin) would make the page scroll
while the pointer waits on it: mark it `data-gos-no-scroll`, and nothing scrolls while the pointer is over it or its
content.

## With a virtual pointer

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createDrag } from 'gesture-os/drag'

const gestures = createGestures()
const drag = createDrag(root, { gestures, attach: false })       // nothing to attach: the pointer is virtual
const hand = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })

hand.move(x, y); hand.down()     // a fist closes over a card...
hand.move(x2, y2)                // ...the hand moves: it drags
hand.up()                        // ...opens over a folder: onDrop
```

Without `targetAt` the source is found with `document.elementFromPoint`. `hand.cancel()` cancels the drag (`api`).
Everything above works the same: refusals, opening, scrolling, the ghost.

## Accessibility

A pointer drag is not available from the keyboard or a screen reader. **Always offer an alternative**: a "Move to…"
command (a menu, a sheet listing the folders `accept` allows) that ends in the same `move()` your `onDrop` calls. GestureOS
does not draw it; the Mastok layer provides one (`MMoveSheet`). The ghost is `aria-hidden`. Mark folders and cards with
the roles of your widget (`tree`, `treeitem`) as usual; the attributes written here are for styling, not announcements.
Keep `data-gos-over` visible by more than colour (an outline), and honour `prefers-reduced-motion`: the ghost does.

## Testing

`createDragCore` is the whole state machine without a DOM (press → lift → hover → end or cancel, validation of every
target, the open timer); `dragScrollDelta` and `ghostOrigin` are the numbers. `createDrag` takes `window`, `frame`,
`now`, `setTimeout` and `clearTimeout`, so a [fake clock](testing.md#a-fake-clock) drives a drag without a browser:

```ts
import { createDragCore } from 'gesture-os/drag'

test('a folder does not go into itself', () => {
  const core = createDragCore<string, string>({ accept: (src, dst) => src !== dst })
  core.press('g1')
  core.lift(['g1', 'g2'])
  core.hover('g1')
  assert.deepEqual(core.end(), { type: 'cancel', source: 'g1', reason: 'refused' })
})
```

## API reference

### `createDrag(root, options?)` → `Drag`

| Member | |
|---|---|
| `cancel()` | Cancels the drag in progress (reason `api`). |
| `recentlyDragged()` | A drag ended less than `clickGuardMs` ago. |
| `state` | `{ phase: 'idle' \| 'pending' \| 'dragging', source, sources, over, accepted }`. `pending`: a source is pressed. `sources` is empty when idle. |
| `destroy()` | Cancels, removes every listener, attribute and ghost; destroys its private Gestures. |

### Pure core

| Export | |
|---|---|
| `createDragCore({ accept?, openDelayMs?, setTimer?, clearTimer? })` | `press(source)`, `release()`, `lift(targets)`, `add(source)`, `remove(source)`, `sync(targets)`, `hover(target \| null)`, `accepts(target)`, `end()`, `cancel(reason)`, `on(fn)`, `state`. Sources and targets are any values. |
| `dragScrollDelta(x, y, band, zone?, speed?)` | Scroll per frame, on both axes. `band`: the visible `{ x, y, width, height }` (the old `left, top, right, bottom` still works, deprecated). |
| `ghostOrigin(pointer, grab, scale)` | Where a scaled ghost goes. |

Types: `Drag`, `DragOptions`, `DragState`, `DragInfo`, `DragOverInfo`, `DragTargetInfo`, `DragAddInfo`, `DragRemoveInfo`, `DragCancelInfo`, `DragHoldInfo`,
`DragCore`, `DragCoreOptions`, `DragCoreEvent`, `DragCoreState`, `DragPhase`, `DragCancelReason`, `Rect`, `ScrollBand` (deprecated).

---

<div align="center">

[← Grid](grid.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Pages →](pages.md)

</div>
