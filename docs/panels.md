<div align="center">

<img src="media/brand/icons/panels.svg" width="72" alt="" />

# Panels

**Floating windows over a map, a canvas or a dashboard: drag, collapse, resize, pin, remember. Headless: your markup, your CSS.**

<code>import { createPanels, localStorageStore } from 'gesture-os/panels'</code>

[Quick start](#quick-start) · [Anatomy](#anatomy) · [Defining a panel](#defining-a-panel) · [Escape](#escape-collapse-then-close) · [Placement](#automatic-placement) · [Sizes](#sizes) · [Leaving the host](#leaving-the-host) · [Saving](#persistence) · [Snapshot](#snapshot) · [Refusals](#refused-requests) · [Styling](#styling-with-data-gos-) · [Vue](#vue) · [Commands](#panel-commands) · [Config](#config) · [Server](#on-the-server) · [API](#api-reference)

</div>

---

<p align="center">
  <img src="media/panels.png" width="68%" alt="Floating panels over a map" />
  <img src="media/panels-phone.png" width="22%" alt="The same panels on a phone" />
</p>

The controller moves and sizes **your** element, keeps it inside the host, places panels that have no chosen position
so that none covers another, remembers the layout (a draft and a saved version), and exposes its state as `data-gos-*`
attributes for your CSS. No component and no stylesheet are shipped: render it with plain HTML, Vue, or a skin such as
Mastok's `MFloat`. A drag on a title bar is a `'panel.move'` handler of a [Gestures](gestures.md) instance, so it has
the same tolerances as everything else.

> [!TIP]
> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/panels/`.

## Quick start

```html
<div id="stage" style="position: relative; height: 100vh">
  <section class="panel" id="logs">
    <header class="bar">Logs <button data-action="close">×</button></header>
    <div class="body">…</div>
    <button class="grip" aria-label="Resize"></button>
  </section>
</div>
```

```ts
import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({ store: localStorageStore('app.panels.v1') })
panels.setHost(document.querySelector('#stage')!)

const el = document.querySelector<HTMLElement>('#logs')!
const logs = panels.define({
  id: 'logs',
  width: 280,
  resize: 'xy',
  defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 },
})
const unmount = logs.mount({
  root: el,
  bar: el.querySelector('.bar')!,
  resize: el.querySelector('.grip')!,
  content: el.querySelector('.body')!,
})

el.querySelector('[data-action=close]')!.addEventListener('click', () => logs.hide())
```

```css
.panel { position: absolute; top: 0; left: 0; }
.panel:not([data-gos-ready]) { visibility: hidden }      /* no flash before the first measure */
.panel:not([data-gos-visible]) { display: none }
.panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }
.panel[data-gos-collapsed] .body { display: none }
```

## Anatomy

| Part | Role |
| --- | --- |
| `root` | Gets `transform`, width / height, `z-index`, opacity and the `data-gos-*` attributes. Never `display` or `visibility`. |
| `bar` | The title bar. **Drag** moves, **double tap** collapses, **Enter** collapses (not with `collapsible: false`), **arrows** move (`keyStep`, × `keyFastFactor` with Shift). It gets `tabindex="0"` and `aria-keyshortcuts` if it has none. |
| `resize` | Optional grip. **Drag** resizes, **double tap** resets the size, **arrows** resize (up / down only for `resize: 'xy'`). A collapsed panel is resized too, in width only (its stored height is kept for when it opens again); a pinned one is not. |
| `content` | Optional scrolling body, used to measure `minWidth: 'content'`. |

A press on a `button`, `a`, `input`, `select`, `textarea` or `[data-gos-no-drag]` inside the bar never starts a drag.
The bar of a panel that is [out of its host](#leaving-the-host) is also a `data-gos-handle` of the page.
An [air pointer](virtual-pointer.md#on-the-page-the-air-pointer) drags a title bar like a mouse. `isolate` (default `true`) stops `pointerdown` at the root, so the map or canvas below does not also react. Pass your
own `gestures` to share one instance with the app; otherwise a private one is used, whose tap tolerance is
`panels.dragPx` (or `press.tapPx` when `null`).

## Defining a panel

```ts
const tools = panels.define({
  id: 'tools',                                          // letters, digits, _ and -, ≤ 64: it is the storage key
  defaultPosition: { anchor: 'top-right', x: 8, y: 8 }, // offset from a corner of the host
  arrangeOrder: 0,                                      // smaller = placed first, keeps its preferred place
  width: 240,
  fit: { max: 360 },                                    // size to content, capped (or true)
  resize: 'x',                                          // 'none' | 'x' (default) | 'xy'
  minWidth: 'content',                                  // a number, 'content', or (root) => number
  clamp: 'full',                                        // or { grip: 48 }: at least 48 px stay in the host
  collapsible: true,                                    // false: a double tap, Enter and Escape × 2 leave it open
  reopenable: true,                                     // the app can open it again: Escape × 3 may close it
  initial: { collapsed: true },                         // layout of a panel never saved
  place: 'page',                                        // may leave its host (see Leaving the host): the layer it takes once out
  meta: { title: 'Tools' },                             // yours: a label, an icon…
})
```

Then drive it:

```ts
tools.moveTo(100, 40); tools.moveBy(10, 0)
tools.resizeTo(320, 400); tools.grow(40); tools.resetSize(); tools.resetPosition()
tools.collapse(); tools.pin(); tools.toggle(); tools.hide(); tools.show()
tools.setOpacity(0.8); tools.bringToFront()
tools.update({ width: 300 })                            // change the definition live
tools.on('change', (state) => render(state))            // 'change' | 'move' | 'resize' | 'show' | 'hide'

tools.state   // { x, y, pinned, collapsed, visible, opacity, width, height, dragging, resizing, ready, out, order, auto, canGrow }
tools.rect    // { x, y, width, height } as displayed
```

`collapse()` and `pin()` toggle; pass `true` or `false` to set.

## Escape: collapse, then close

Escape pressed **twice** quickly folds every panel to its title bar; a **third** press closes the panels the app can
open again. The first press stays the app's (it cancels a drag, closes a menu, clears a selection…).

| Presses | Effect |
| --- | --- |
| 1 | Nothing here. |
| 2 within `escapeMs` (400) | `collapseAll()`: every mounted, shown, expanded panel collapses, pinned ones too; not those defined `collapsible: false`. |
| 3 | `hideReopenable()`: every mounted, shown panel that can be opened again closes, collapsed or not. |
| 4 and more | Nothing; a press after a pause of more than `escapeMs` is a first press again. |

A panel **can be opened again** when its definition says so (`reopenable: true`) or while an element marked as its
opener is in the document: the button of a toolbar or a menu that shows it.

```ts
import { markOpener } from 'gesture-os/panels'

const unmark = markOpener(document.querySelector('#layers-button')!, 'layers')  // every controller sees it
```

In Vue, `v-panel-opener="'layers'"` on the button does the same (`false` or `null`: not now). The mark does not wire
the click: the app's button still opens the panel. A panel with no way back is never closed by Escape: the person
would lose it.

Only bare presses count: no modifier, no auto-repeat (a held key does not climb the ladder), not typed in a field
(`input`, `textarea`, `select`, `contenteditable`). The controller listens on the window in the capture phase while
one of its panels is mounted, so an Escape that a menu stops still counts. A panel defined but not mounted (its page
does not show it) keeps its state. `createPanels({ escape: false })` turns it off for one controller;
`escape: (ev) => !dialogOpen` keeps only the presses it accepts; the config's `escapeMs: null` turns it off everywhere.

Each step that changes something emits `dismissed` `{ action: 'collapse' | 'hide', ids, source: 'escape' | 'api' }`
(ids top of the stack first). The panels are hidden like `panel.hide()`; a skin that turns its close button into an
event of its own listens to it: Mastok's `MFloat` emits `close` for each closed window, as its ✕ does.
`panels.collapseAll()` and `panels.hideReopenable()` do the same from a button or a command (`panels.collapse`,
`panels.close`).

## Automatic placement

A panel with no chosen position (`state.auto`) sits at its `defaultPosition` when that place is free; otherwise it
takes the nearest free place (against another panel, a corner of the host or the edge of a keep-out zone). When
nothing fits it cascades by `cascadePx`, so every title bar stays visible and grabbable. On a large host nothing
moves: every panel fits at its preferred place.

```ts
const panels = createPanels({
  keepOut: (host) => [{ x: host.width - 56, y: 0, width: 56, height: host.height }],   // the map's own controls
})

toolbar.addEventListener('toggle', () => panels.relayout())
```

`panels.relayout()` re-measures the host and the panels, re-reads `keepOut` and places the automatic panels again. A
panel the user placed is never moved by it (only kept inside the host), and nothing is written to the draft.
`panels.rearrange()` forgets every chosen position (a draft change, undoable with `revert()`).

## Obstacles

`keepOut` only steers the automatic placement: a panel the user placed may still cover a keep-out zone. An
**obstacle** is stronger: no panel ever covers it, wherever it was put, and panels stick to it.

```ts
const stop = panels.trackObstacle('toolbar', toolbarEl)            // follows the element (size, moves, animations)
panels.setObstacle('legend', { x: 16, y: 400, width: 220, height: 64 }, { gap: 12 })   // a fixed rectangle
markObstacle(avatarsEl)                                             // every controller, present and future
```

```vue
<div class="toolbar" v-panel-obstacle />                    <!-- defaults: 8 px gap, magnet on -->
<div class="legend" v-panel-obstacle="{ gap: 12, snap: false }" />
<div class="strip" v-panel-obstacle="open" />                <!-- false = not an obstacle now -->
```

- **Never covered.** A panel that would cover an obstacle (placed, moved, expanded, grown, or the obstacle appearing
  under it) is shown at the nearest free place, `gap` px away (default: the config `gap`, 8). That place is only
  displayed: the chosen place stays in the draft, so the panel goes back when the obstacle leaves. When nothing is
  free, the place that covers the least wins.
- **Dragging.** The panel butts against an obstacle and slides along it, always at the free place nearest the
  pointer. A key press stops it at the obstacle. Both report a refusal with `reason: 'obstacle'`.
- **Going behind.** That hold is a snap zone: a drag that pushes further into the obstacle than its `pass` distance
  (gap included; default the config `obstaclePassPx`, 48) goes behind it and follows the pointer, its title bar kept in
  sight (its top 24 px keep at least 48 px uncovered, else it waits just beside the obstacle). Once behind, it stays
  behind while it covers an obstacle, so the far side and an obstacle stacked next to it hold nothing; the snap zone only
  holds a panel coming in. Dropped there, it sticks to nothing and stays behind (`state.behind`, saved): the obstacle
  coming and going no longer moves it, keys move it freely, and it is kept out again once it covers none
  (`resetPosition` forgets it). `pass: false` (or `obstaclePassPx: null`) makes a wall: the drag goes round or crosses
  over once that side is nearer. Drawing the obstacles above the panels (z-index) is the app's part.
- **Magnet.** At the drop (`moveTo(…, { snap: true })`, the end of a drag), a panel within 16 px of an obstacle sticks
  to it, `gap` px away, and lines up with its left edge, right edge or centre (top, bottom or middle on the sides)
  when one is within 16 px. `snap: false` turns the magnet off for that obstacle.
- **Sizes.** A resize or a grow stops at an obstacle (`reason: 'obstacle'`) and `state.canGrow` says so.
- **Automatic placement** treats obstacles like keep-out zones, flush at their gap.

`trackObstacle` measures the element in host coordinates (its border box, inside the host's border) and measures it
again when it or the host changes size, a transition or an animation runs (every frame while it does), its `style`,
`class` or `hidden` change, and the window resizes. A hidden or detached element (an empty box, `visibility: hidden`,
`isConnected` false) is no obstacle until it comes back. An element moved by an ancestor without changing size is not noticed: call
`panels.relayout()`, which measures every tracked obstacle again. `markObstacle(el, options?)` does the same for every
controller (the Vue composable and directive use it, so they need no `providePanels` above them) and returns the
function that unmarks it.

## Sizes

- **Never wider than the host.** A stored width is capped with `max-width: calc(100% - 2 × margin)`, a resize and
  `minWidth` are capped by the host, and the `min-width: min-content` floor is released as soon as the content's own
  minimum does not fit. Write headers so their text does not count in `min-content` (`min-width: 0` and an ellipsis).
- **The content's minimum width is measured once, not at every resize.** The `min-content` width of a panel with a chosen
  width (which decides whether the floor is released) and the `'content'` minimum are kept per panel. A change of the
  content (a `MutationObserver` on the root, an image `load` inside it, `update()` with another bar or content, a panel
  collapsed or shown again) only drops them, it measures nothing by itself: the next measure is the one of the next
  `ResizeObserver` callback, so a panel whose content changes at every frame (a clock) costs no layout as long as its
  size does not change. During a move or a resize the kept widths stay (a width missing is measured once and kept, so
  at most one measure per gesture) and a content change only marks them to be dropped when the gesture ends, which
  measures once. `panels.relayout()` drops and measures again, which is how an app says "measure again" after a font or
  a stylesheet arrives. Without a `MutationObserver` (a test, server rendering) nothing is kept: it is measured at every
  callback.
- **`minWidth: 'content'`** measures the smallest width at which nothing overflows (`contentMinWidth`: about ten
  measurements in one frame, nothing painted).
- **`resize: 'x'`** changes the width only; **`'xy'`** also the height once the pointer has travelled
  `resizeHeightPx` vertically.
- **Collapsed panels** can be resized, in width only (drag and left / right arrows; up / down and the pointer's vertical
  travel are ignored). The stored height is kept and comes back when the panel is expanded. The minimum width is the usual
  one (`config.minWidth`, `def.minWidth`, `'content'` measured on the collapsed root, so on the title bar). A skin should
  keep its grip visible when collapsed (`v-if="!state.pinned"`, no `display: none` on `[data-gos-collapsed]`).
- **`state.canGrow`** (`{ right, bottom }`) says whether the panel can still get bigger where it is, so a "wider"
  button can be greyed instead of hidden.

**Stacking.** Bringing a panel to the front renumbers the orders `1..n`; `z-index` is `zBase + order`. The order is
never saved.

**Leaving.** Unmounting a root that is about to disappear (a leave transition) keeps its inline position, size,
z-index and attributes, so the transition plays where the panel is: `unmount({ keepStyles: true })`. The Vue
composable does it for you.

## Leaving the host

A panel of an application drawn in a window of a [free page](space.md) is held in that window (`clamp`). With `place` it may
**leave** it: the user pulls it by its bar past the edge, it resists, then it becomes an element of the page, where it keeps working.
Pulled back over its window (or sent back with a button), it returns. The thresholds, the gesture and the page are those of
[a zone that leaves its window](space.md#detaching-a-zone-from-its-window): the panel calculates none, it hands the drag to the place
the application receives (`ctx.place` of [`gesture-os/apps`](apps.md#places-a-zone-of-the-applications-layout)).

```ts
const panels = createPanels({ place: ctx.place })                       // without it, nothing below happens
const inspector = panels.define({ id: 'inspector', width: 220, place: 'page' })   // 'page' | 'view': the layer it takes once out
inspector.mount({ root, bar, resize })                                  // reparent: true (default): the controller moves the root

inspector.state.out    // drawn in the page's element (never saved: not in the layout, the store or snapshot())
inspector.outEl        // that element (place.el), else null
inspector.home()       // asks the page to put it back; false when it is not out or the page refuses
```

- **The name of its zone is `panelZone(id)`** (`'panel:' + id`): that is what `options.place` is asked for. `PanelPlace` has the shape of
  `AppPlace` and is declared here, so that the panels import nothing of the applications.
- **Going out.** In the drag of the bar (not pinned, `def.place`, a place for the panel), the first move whose *wanted* rectangle (the one
  that follows the pointer, not held back) sticks out of the host's box asks `place.can()`; if true, `place.grab({ at, rect, pointer: 'panel:<id>', layer })`
  with the pointer and the wanted rectangle in client px and **no `pointerId`: the panel keeps the pointer** and, from then on, passes
  each move to `grab.move`. A refused grab (or a `can()` that is false) is not tried again in the same drag. While the place is not
  out, the panel still follows the pointer, held by the host's edge; the page decides (held up to 48 px outside the window, out beyond,
  back within 16 px). A drop calls `grab.drop()`; Escape or a lost pointer calls `grab.cancel()` and the panel goes back where it was.
- **Out** (`state.out`, the place is `out`): the root is moved into `outEl` (`reparent`), `transform` and `z-index` are removed (the
  page's element places and stacks it), width and height are kept, the root gets `data-gos-out` and **the bar gets `data-gos-handle`**:
  the stage of the page then moves the zone by it. The press is no longer stopped at the root (`isolate`), the drag of the bar moves nothing
  (the arrows neither), a double tap or Enter still folds and unfolds, the resize handle works (held by the definition's sizes only, not by
  the host; it is given a `data-gos-no-grab` while out if it sits in the bar), `hide()` (and the third Escape) first asks `place.home()`
  and closes the panel even if the page refuses, `show()` does not change where it is. It counts for nothing in the automatic placement,
  `rearrange()` and `canRearrange`, and the host nor the obstacles hold it. Its saved place (x, y) is kept as it was for its return.
- **Back** (`place.el` is null again, or `home()`): `state.out` is false, the root returns to its own parent (before the sibling it had if it
  is still there, else at the end) at its saved place, held as usual. Back in the same drag, it follows the pointer again. Given back
  outside its own drag (`home()`, a drag of the zone onto its window, a button of the page), it returns to the place it had when it left,
  brought inside its host (margin included) if the host changed meanwhile.
- **The host is where the root comes from, whoever moves it.** The host box never follows the root into `outEl`: the controller
  remembers the parent the root has when it is not in the page's element, with `reparent: true` or `false` alike. A root a renderer
  puts back a tick after the place said so is measured again once it is there. A panel mounted already out by a renderer that moved the
  root first has no known home yet: it takes the host of the other panels (or the previous host) until the root is seen at home.
- **At mount**, a panel whose zone is already out (a page reloaded with its zone) is out from the start. **Unmounting**, `remove(id)` and
  `destroy()` stop listening to the place and never call `home()` (the page keeps its zone); the root is put back in its parent.
- **`reparent: false`** in `mount`: the controller moves nothing and the renderer draws the root in `outEl` (Vue: a `<Teleport>`); the host stays the root's original parent.
- **Your CSS**: out, the root sits in the page's element, which measures its content: give it `position: relative` there
  (`.panel[data-gos-out] { position: relative }`) and no `top` / `left`; the page's frame hides its own handle when the body has one
  (`:has([data-gos-handle])`).

Vue: `providePanels({ place: ctx.place })`; `usePanel` mounts with `reparent: false` and returns `outEl`, a `ShallowRef` that follows
`state.value.out`:

```vue
<Teleport :to="outEl" :disabled="!outEl">
  <section ref="root" class="panel"> … </section>
</Teleport>
```

Without a place (no `options.place`, no `def.place`, or no answer for the zone) nothing changes. [Example](../examples/space/).

## Persistence

```ts
const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  scope: `map:${mapId}`,      // what the layout depends on. Default 'default'
  autosave: true,             // default: saved after each gesture (debounced autosaveMs, 300 ms)
})
```

| Store | Use |
| --- | --- |
| `localStorageStore(key)` | `{ [scope]: { [id]: layout } }` under one key. `{ layout: 'flat' }` reads and writes `{ [id]: layout }` for older caches. |
| `layeredStore(cache, remote, { retryMs })` | An instant local cache in front of an authoritative server. Unconfirmed saves are sent again every `retryMs` (10 s) and win over the server's answer at load. |
| Your own | Implement `PanelStore`: `load(scope)`, `save(scope, changed)` → `'saved' \| 'offline'`, optional `loadCached` and `onSynced`. |

**A "Save / Reset / Rearrange" toolbar.** With `autosave: false` the draft is only written by `panels.save()`:

```ts
panels.on('dirty', (d) => { saveButton.disabled = !d })
saveButton.onclick = () => panels.save()          // 'saved' | 'offline' | 'nothing'
resetButton.onclick = () => panels.revert()       // back to the saved layout
arrangeButton.onclick = () => panels.rearrange()  // forget the chosen positions
await panels.ready                                // the store answered (or failed)
```

## Snapshot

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

The same snapshot can travel to another screen with [Handoff](handoff.md): give `createHandoff({ panels })` and the
windows are sent with the view.

## Refused requests

A move, resize or grow the engine cuts short (host edge, `maxSize`, minimum size, an obstacle) is reported, so the app can show it
(a bump, a nudge, a greyed button) instead of looking broken. Nothing changes in what is allowed.

```ts
panels.on('refused', (r) => {
  if (r.fresh) bump(r.id, r.edge)
  // { id: 'logs', kind: 'grow', edge: 'bottom', reason: 'edge', source: 'key', requested: 40, granted: 0, fresh: true }
})
```

| Field | Values |
| --- | --- |
| `kind` | `move`, `resize` (an absolute size), `grow` (a relative step: `panel.grow`, the grip's arrow keys) |
| `edge` | `left`, `top`, `right`, `bottom`: the side that was pushed |
| `reason` | `edge` (the host's edge, margin included), `max` (`maxSize`), `min` (config, `minWidth`, measured content), `obstacle` (an obstacle: see *Obstacles*) |
| `source` | `pointer`, `key`, `api` |
| `requested` / `granted` | px asked and given along that axis |
| `fresh` | `true` on the first refusal of a contact (a held drag against an edge reports `false` afterwards); always `true` for keys and calls |

One event per refused axis: a move into a corner reports `left` and `top`.

## Styling with `data-gos-*`

The controller writes these on the root (present = true) and never sets `display` or `visibility`:

| Attribute | When |
| --- | --- |
| `data-gos-ready` | Measured. Hide the panel until then to avoid a flash. |
| `data-gos-animate` | Two frames after ready: enable your `transition: transform …` (use `animateMs`). |
| `data-gos-dragging` · `data-gos-resizing` | During a gesture: no transition, a stronger shadow. |
| `data-gos-collapsed` · `data-gos-pinned` · `data-gos-visible` | The layout. Whether a hidden panel stays in the DOM is up to you. |
| `data-gos-out` | The panel is [out of its host](#leaving-the-host): drawn in an element of the page, with no `transform` nor `z-index`. Its bar then carries `data-gos-handle`. |

**Theme.** GestureOS ships no CSS. The demo, and skins built on it, read shadcn-style variables with a fallback
(`background: var(--card, #2a3142)`): `--background`, `--foreground`, `--card`, `--card-foreground`, `--border`,
`--muted`, `--muted-foreground`, `--accent`, `--accent-foreground`, `--ring`, `--sidebar`. The `shadcn` preset of
[anubis-ui](https://www.npmjs.com/package/anubis-ui) generates exactly these, so panels take the host app's colours.
Icons: [Lucide](https://lucide.dev) only.

## Vue

```ts
// a parent component (one per host zone)
import { providePanels } from 'gesture-os/panels/vue'
import { localStorageStore } from 'gesture-os/panels'

providePanels({ store: localStorageStore('app.panels.v1'), autosave: false })
```

```vue
<!-- LogsPanel.vue, a child -->
<script setup lang="ts">
import { ref } from 'vue'
import { usePanel } from 'gesture-os/panels/vue'

const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const grip = ref<HTMLElement | null>(null)
const { panel, state } = usePanel({ id: 'logs', width: 280, resize: 'xy' }, { root, bar, resize: grip })
</script>

<template>
  <section v-if="state.visible" ref="root" class="panel">
    <header ref="bar" class="bar">Logs <button @click="panel.hide()">×</button></header>
    <div class="body"><slot /></div>
    <button v-if="!state.pinned" ref="grip" class="grip" aria-label="Resize" />
  </section>
</template>
```

```ts
// a toolbar, also a child
import { usePanels } from 'gesture-os/panels/vue'
const { panels, dirty, canRearrange, list } = usePanels()   // refs refreshed on every change
```

> [!IMPORTANT]
> `providePanels` must be called in an **ancestor**: Vue's `inject` does not see a `provide` of the same component, so
> a component cannot `providePanels()` and `usePanel()` / `usePanels()` itself.

`v-if` on the root is fine: the panel is mounted again with it. Changing the `bar`, `resize` or `content` refs does
not remount the root. The panels are destroyed with the providing scope.

## Panel commands

Ready-made [commands](commands.md) for keyboard shortcuts, voice, hands or an AI agent:

```ts
import { panelCommands } from 'gesture-os/panels'
panelCommands(panels, os)                     // prefix 'panel' by default
```

```json
{ "bindings": { "panel.pin": ["key:Alt+L"], "panel.collapse": ["key:Alt+C"], "panel.close": ["key:Alt+W"] } }
```

| Command | Effect |
| --- | --- |
| `panel.pin` · `panel.collapse` | Toggle, or set with `{ on: true \| false }`. |
| `panel.close` · `panel.open` · `panel.toggle` | Hide; show and bring to front (`{ id }`); toggle (`{ id }`). |
| `panel.reset` | Reset position and size. |
| `panels.save` · `panels.revert` · `panels.rearrange` | The toolbar actions. |
| `panels.collapse` · `panels.close` | Collapse every panel; close those that can be opened again (see *Escape*). |
| `panel.opacity` (value) | Range `[minOpacity, 1]`. A slider: `os.grab('panel.opacity', 'slider')`. |

The target is `args.id` when it names a panel, else the **active panel** (`activePanel(panels)`: the visible one with
the highest stacking order). No default bindings: the app binds them.

## Config

Under `panels` in the [config file](configuration.md). `resolvePanelsConfig(...layers)` reads `layer.panels` of each
layer; `checkPanelsConfig(layer)` returns the warnings.

| Key | Default | Meaning |
| --- | ---: | --- |
| `margin` | 8 | Gap kept between a panel and the host edge (px). |
| `snapPx` | 16 | Edge snapping distance at the end of a drag. |
| `obstaclePassPx` | 48 | How far a drag pushes into an obstacle before the panel goes behind it (see *Obstacles*); `null` = never. |
| `gap` | 8 | Space left between automatically placed panels. |
| `cascadePx` | 24 | Cascade offset when nothing fits. |
| `dragPx` | `null` | Drag threshold on the bar; `null` = `press.tapPx`. |
| `keyStep` | 10 | Keyboard move / resize step (px). |
| `keyFastFactor` | 4 | Step multiplier with Shift. |
| `minOpacity` · `opacityStep` | 0.4 · 0.05 | Opacity floor and slider step. |
| `minWidth` · `minHeight` | 120 · 96 | Floors of a stored size. |
| `maxSize` | 4000 | Ceiling of a stored size. |
| `resizeHeightPx` | 6 | Vertical travel before a resize also changes the height (`'xy'` only). |
| `zBase` | 0 | `z-index` = `zBase + order`. |
| `animateMs` | 240 | Duration of the position / size transition (use it in your CSS). |
| `escapeMs` | 400 | Longest pause between two Escape presses of the ladder (see *Escape*); `null` = off. |

## On the server

The pure helpers are exported so a server can validate what a client sends, with the same rules:

```ts
import { sanitizeLayouts, mergeLayouts, isValidScope, MAX_PANELS_PER_SCOPE } from 'gesture-os/panels'

app.put('/layouts/:scope', (req, res) => {
  if (!isValidScope(req.params.scope)) return res.status(400).end()
  const stored = db.get(req.params.scope) ?? {}
  const next = mergeLayouts(stored, req.body, { maxPanels: MAX_PANELS_PER_SCOPE })   // panel by panel
  db.set(req.params.scope, next)
  res.json({ ok: true })
})
```

`sanitizeLayouts` keeps only valid ids and consistent entries; `mergeLayouts` merges panel by panel, so a client that
only knows some panels does not erase the others.

## API reference

### `createPanels(options?)` → `Panels`

```ts
function createPanels(options?: PanelsOptions): Panels

interface PanelsOptions {
  config?: PanelsConfig | (() => PanelsConfig)
  store?: PanelStore
  scope?: string                                   // default 'default'
  autosave?: boolean                               // default true
  autosaveMs?: number                              // default 300
  keepOut?: Rect[] | ((host: Box) => Rect[])       // default none
  press?: PressConfig | (() => PressConfig)        // the private Gestures instance's tolerances
  gestures?: Gestures                              // share the app's instance instead
  isolate?: boolean                                // default true
  window?: Window
  frame?: (cb: () => void) => () => void           // default requestAnimationFrame
  escape?: boolean | ((ev: KeyboardEvent) => boolean) // the Escape ladder: default true
  place?: (zone: string) => PanelPlace | null      // ctx.place of gesture-os/apps: without it no panel leaves its host
  setTimeout?, clearTimeout?                       // injectable timers
}
```

| `Panels` member | Description |
| --- | --- |
| `define(def)` | Define a panel. An id already defined updates its definition and returns the same `Panel`. |
| `get(id)` · `list()` | Look up panels. |
| `remove(id)` | Forget a panel (definition, draft, measured size) and unmount it. Its saved layout is kept. |
| `setHost(el)` | The positioned element that bounds the panels. Default: the parent of the first mounted root. |
| `config` · `dirty` · `canRearrange` · `ready` | Read-only state. |
| `save()` · `revert()` · `rearrange()` · `relayout()` | See above. `relayout()` also measures the tracked obstacles again. |
| `snapshot()` · `restore(snapshot)` | The whole arrangement as plain JSON (`PanelsSnapshot`), and back. See [Snapshot](#snapshot). |
| `setObstacle(id, rect \| null, { gap?, snap?, pass? })` | Add, move or remove an obstacle (host coordinates). |
| `trackObstacle(id, el, { gap?, snap?, pass? })` | Follow an element as an obstacle; returns `stop()`. |
| `obstacles` | `ReadonlyMap<id, { rect, gap, snap, pass }>`, the gap and pass resolved (`pass` null = a wall). |
| `collapseAll({ only? })` · `hideReopenable({ only?, reopenable? })` | The two steps of the Escape ladder, on the mounted panels; return the ids changed. |
| `reopenable(id)` | `def.reopenable`, or an opener of it marked in the document. |
| `on(type, fn)` | `'change'` `{ ids }`, `'dirty'` boolean, `'saved'`, `'refused'` `PanelRefusal`, `'arranged'`, `'dismissed'` `PanelsDismissal`. |
| `destroy()` | Unmount everything and stop the timers. |

### `Panel`

| Member | Description |
| --- | --- |
| `id` · `def` · `state` · `rect` | Read-only. |
| `mount({ root, bar?, resize?, content?, reparent? })` | Returns `unmount(options?)`, with `unmount.update(parts)` to swap bar / resize / content. `reparent: false`: the renderer moves the root of a panel that is out. |
| `home()` · `outEl` | Ask the page to put the panel back; the element of the page it is drawn in while out. [Leaving the host](#leaving-the-host) |
| `moveTo(x, y, { snap?, source? })` · `moveBy(dx, dy)` | Move (clamped to the host). |
| `resizeTo(w, h?)` · `grow(dw, dh?)` · `resetSize()` · `resetPosition()` | Size. |
| `collapse(v?)` · `pin(v?)` · `show()` · `hide()` · `toggle()` | Layout. |
| `setOpacity(v)` · `bringToFront()` · `update(patch)` | Look, stacking, definition. |
| `on(type, fn)` | `'change'`, `'move'`, `'resize'`, `'show'`, `'hide'` with the new state. |
| `clamp(p)` · `snap(p)` | Where a top-left point would end up. |

### Without the DOM

`createPanelsCore(options)` is the same engine with no DOM: you report sizes with `reportGeometry(id, size, host?)`
and `setHostBox(box)`, and render `panel.rect` yourself (a canvas UI, a game, a test). `panel.setStatus({ out: true })` says the panel is out
of its host: it is then left out of the placement, `rearrange()`, the host's clamp and the obstacles, `moveTo` does nothing, and its place is kept.

### Vue: `gesture-os/panels/vue`

```ts
function providePanels(options?: PanelsOptions): Panels
function usePanels(): { panels: Panels; dirty: Ref<boolean>; canRearrange: Ref<boolean>; list: Ref<PanelSnapshot[]> }
function usePanel(def: MaybeRefOrGetter<PanelDef>, parts: PanelParts): { panel: Panel; state: ShallowRef<PanelState>; outEl: ShallowRef<HTMLElement | null> }
function usePanelObstacle(el: Ref<HTMLElement | null>, options?: MaybeRefOrGetter<boolean | PanelObstacleOptions | null>): void
const vPanelObstacle: Directive<HTMLElement, boolean | PanelObstacleOptions | null | undefined>
function usePanelOpener(el: Ref<HTMLElement | null>, id: MaybeRefOrGetter<string | false | null>): void
const vPanelOpener: Directive<HTMLElement, string | false | null | undefined>
const panelsKey: InjectionKey<Panels>
```

### Helpers

| Export | Purpose |
| --- | --- |
| `localStorageStore`, `layeredStore` | Stores. |
| `panelCommands`, `activePanel` | Commands. |
| `contentMinWidth(root, opts?)` | Smallest width with no overflow. |
| `panelZone(id)` | The zone name of a panel in a page: `'panel:' + id`. |
| `clampPosition`, `anchoredPosition`, `snapToEdges`, `arrangePanels` | Geometry. |
| `markObstacle(el, options?)` | An obstacle for every controller; returns `unmark()`. |
| `avoidZones`, `snapToObstacles`, `obstacleBounds`, `coveredArea`, `passThrough`, `penetration` | Obstacle geometry (pure). |
| `defaultLayout`, `pickLayout`, `sameLayout`, `sanitizeLayout`, `sanitizeLayouts`, `mergeLayouts` | Layouts. |
| `clampOpacity`, `clampWidth`, `clampHeight` | Bounds. |
| `isValidPanelId`, `isValidScope`, `PANEL_ID_PATTERN`, `SCOPE_PATTERN`, `MAX_PANELS_PER_SCOPE` (64) | Validation. |
| `DEFAULT_PANELS`, `resolvePanelsConfig`, `checkPanelsConfig` | Config. |

---

<div align="center">

[← Selection rectangle](marquee.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Grid →](grid.md)

</div>
