<div align="center">

<img src="media/brand/icons/space.svg" width="72" alt="" />

# Space

**A free page: a plan where windows of applications, zones of layout taken out of them and controls of the page are placed in pixels and anchored. The model only: you draw it.**

<code>import { sanitizeSpace, resolve } from 'gesture-os/space'</code>

[Concept](#concept) · [The JSON of a page](#the-json-of-a-page) · [Anchors](#anchors) · [Profiles](#profiles) · [Cleaning](#cleaning) · [Resolving](#resolving-a-layout) · [Dragging](#dragging-separate-detach-magnet) · [Operations](#operations) · [Budget](#what-may-run-spacebudget) · [In the home](#in-the-home-rulekinds) · [What comes next](#what-comes-next)

</div>

---

> [!WARNING]
> **Experimental.** `gesture-os/space` is new: its API may change before 0.8.0. It is the data and the geometry only: no
> DOM, no controller, no component. Those come next (see [What comes next](#what-comes-next)).

## Concept

- A **free page** is a page of [Home](home.md) of kind `space`. Where a `grid` page lays tiles on cells, a free page puts
  elements at **pixels**, held by an **anchor**: to the page, to the view, or to another element.
- Three kinds of element: a **window** (an application, `apps.embed(app, id, { role: 'window' })` in the next lot), a **zone**
  (a part of the layout of a window, taken out of it and placed on its own) and a **control** (something of the page that
  the host draws: its pages, its dock).
- The order of the list is the stacking order: the last element is in front.
- `elements` is the **reference layout**. A screen profile (`desktop`, `tablet`, `phone`, `wall`) may have a layout of its
  own in `layouts[profileId]`; without one the layout is **automatic** (`adapt`): free as written, tiled in columns, or
  stacked.
- Everything is pure: `sanitizeSpace` cleans any JSON, `resolve` turns a page into rectangles on a view, the operations
  give a new page (or the same one when nothing changes). Nothing throws and no function writes into its input.
- `resolve`, `adapt`, `anchorRect`, `nearestAnchor`, `separate`, `detachAt`, `magnet` and `spaceBudget` also accept a page
  that did not go through `sanitizeSpace` (they run at every frame, so they only make light checks): an element that cannot
  be read (not an object, no string `id`, unknown `kind`) is ignored, an invalid anchor is replaced by the fallback anchor,
  a size that is not a finite number is 0, a partial profile is completed. `anchorRect` gives `null` for an invalid anchor.
  Cleaning with `sanitizeSpace` is still what makes a page valid; this only guarantees that nothing throws.

## The JSON of a page

It is the `data` of a home page of kind `space`:

```json
{
  "v": 1,
  "elements": [
    { "id": "clock", "kind": "window", "app": "clock", "width": 480, "height": 360,
      "at": { "to": "page", "corner": "top-left", "x": 24, "y": 24 } },
    { "id": "clock-dock", "kind": "zone", "owner": "clock", "zone": "dock", "width": 120, "height": 48,
      "at": { "to": "element", "id": "clock", "side": "bottom", "align": "center", "gap": 8, "offset": 0 } },
    { "id": "pages", "kind": "control", "control": "pages", "width": null, "height": null,
      "at": { "to": "view", "corner": "bottom-right", "x": 16, "y": 16 } }
  ],
  "layouts": { "phone": [ /* a whole list of its own for the phone profile */ ] },
  "overlap": false
}
```

| Field | |
| --- | --- |
| `window` | `app`, `width`, `height` in px; `max: true` (fills the page; the other windows are hidden meanwhile, same instance); `options` (plain JSON, at most 4 KB). |
| `zone` | `owner` (a window of the same list), `zone` (the host's name for the part of the layout), `width` / `height` in px or `null` (its own, measured). A zone that is **not** listed is in its window. |
| `control` | `control` (the host's name: `pages`, `dock`...), `width` / `height` in px or `null`. |
| `layouts` | At most 8 lists, keys `[a-z0-9][a-z0-9-]{0,31}` (a screen profile id). A whole, independent list each. Absent: automatic. |
| `overlap` | `false`: windows never cover each other (the controller separates them at drop). Absent: they may. |

## Anchors

An anchor says where an element holds on. Distances are measured **inwards** from the corner.

```text
{ to: 'page', corner: 'top-right', x: 12, y: 8 }       { to: 'element', id: 'a', side: 'right', align: 'start', gap: 8, offset: 4 }

      view (the page has the same size)                          ┌─────────┐ gap ┌───────────┐
 ┌────────────────────────────┐                                  │    a    │ 8px │  element  │ ─ start: tops line up,
 │                      8 px ↓│                                  │         │◄───►│           │   then 4 px down (offset)
 │              ┌────────┐    │                                  └─────────┘     └───────────┘
 │        12 px │element │    │                                  align: start | center | end (along the side)
 │         ◄───►│        │◄─► │
 └──────────────┴────────┴────┘
```

- `page`: from a corner of the page. The element **slides away with its page** when the page changes.
- `view`: from a corner of the view. The element **stays on screen** when the page changes (a dock, a clock).
- `element`: outside the `side` of another element of the same list, `gap` px away, aligned (`start`: top or left edges,
  `end`: bottom or right, `center`), then shifted by `offset` px along the side (down for `left` / `right`, to the right for
  `top` / `bottom`). It follows its target, takes its layer, and is not brought into the view.
- Anchors never form a loop and never point at nothing: the cleaner replaces an anchor that does with the fallback,
  `{ to: 'page', corner: 'top-left', x: margin, y: margin }`.

`anchorRect(at, size, view, rectOf)` gives the rectangle of an element held by an anchor (`null` when the target has no
rectangle). `nearestAnchor(rect, view, 'page' | 'view')` gives the anchor at the corner nearest to the rectangle with its
present distances, so an element keeps its distance to its nearest edges when the view changes size.

## Profiles

`SPACE_PROFILES` (frozen) says what a kind of screen does with a free page. There is none for `kiosk`.

| | `desktop` | `tablet` | `phone` | `wall` |
|---|---|---|---|---|
| `windows` | `free` | `tiled` | `stack` | `free` |
| `columns` | 2 | 2 | 1 | 2 |
| `edit` | `full` | `full` | `full` | `move` |
| `resize` | `live` | `frozen` | `frozen` | `live` |
| `animated`, `mounted` | 8, 32 | 4, 16 | 1, 8 | 8, 32 |
| `margin`, `gap`, `snap`, `pass` (px) | 8, 8, 16, 48 | 8, 8, 16, 48 | 0, 0, 16, 48 | 8, 8, 16, 48 |
| `sizes` | min 240 × 160, initial 480 × 360, no max | same | same | same |

`free`: where the layout says. `tiled`: an automatic layout puts the windows in `columns` columns. `stack`: one window at a
time, the others stacked behind it. `edit`: what the host allows (`full`: move, resize, add, remove, detach; `move`: move and
resize only; `none`). `snap` is the magnet distance, `pass` the travel past the edge before a zone leaves its window.

```ts
resolveSpaceProfile('tablet', { columns: 3 })       // a fresh complete profile; the base defaults to desktop
checkSpaceProfile({ columns: 9 })                   // ['columns must be a whole number from 1 to 6']
spaceProfileFor('phone')                            // the profile of the same name; null for 'kiosk' or an unknown name
```

Bounds: `columns` 1 to 6, `animated` 0 to 64 and `mounted` 1 to 128 with `animated <= mounted`, `margin` / `gap` / `snap` / `pass`
0 to 200, sizes 1 to 10 000 px. Invalid fields are ignored; neither function throws. The screen profile `desktop` was added to
[`PROFILES`](apps.md#screen-profiles) of `gesture-os/apps` for this.

## Cleaning

```ts
const page = sanitizeSpace(raw, rules)      // always a new, valid SpacePage; never throws; cleaning it again changes nothing
```

`SpaceRules` is what the host knows (everything optional): `sizeOf(app)` (the sizes an application declares), `knows(element)`
(`false`: removed), `maxElements` (default 64, at most 256), `maxBytes` (default 16 384), `profile` (default `desktop`: bounds sizes).

- Anything but `{ v: 1 }` is an empty page. Ids are `[A-Za-z0-9_-]{1,32}`, the first of a repeated id wins.
- Whole pixels. A window is brought between the `min` and the `max` of `sizeOf(app)` (else the profile's); a missing size is `initial`.
- A bad or missing anchor, and an anchor to an absent element, to itself or that closes a loop, is the fallback (the first
  to close a loop is the one replaced). A zone with no window as owner and a window with no `app` are removed. At most one
  window is `max` (the one in front).
- Over `maxBytes` of JSON: the `options` go first, then the `layouts`, then the last elements.

Also `emptySpace()`, `sameSpace(a, b)` (deep equality), `layoutOf(page, profileId)` (the own list, else `elements`) and `hasOwnLayout`.

## Resolving a layout

```ts
const { elements, auto } = resolve(page, { width: 1280, height: 800 }, SPACE_PROFILES.desktop, { sizes: measured, rules })
// elements: [{ id, element, rect, layer: 'page' | 'view', order, shown, hidden?, unsized? }]
```

The list is `page.layouts[profile.id]` when there is one (`auto: false`), else `adapt(page.elements, ...)` (`auto: true`). Targets
are placed before what hangs from them; rectangles are whole px; what is anchored to the page or the view is brought into the
view with `margin` (a window too large is reduced, never under its `min`). A `max` window is the whole view and the other
windows are `hidden: 'max'`; on a `stack` profile only the front window is shown (`hidden: 'stack'`); a zone of a window that
is not shown is `hidden: 'owner'`. A zone or control with no size is `unsized` and 0 × 0 until you give it one in `sizes` (measured).

`adapt(elements, view, profile)`: `free` copies; `tiled` puts the windows, in order, on `columns` columns and `ceil(n / columns)`
rows of equal cells in the view minus the margins (one window takes the whole room); `stack` gives every window the whole view.
Zones and controls keep their anchor.

## Dragging: separate, detach, magnet

```ts
separate(rect, others, view, { gap: 8, margin: 8 })            // the nearest place where it covers none of `others`
detachAt(rect, homeRect, profile.pass)                          // { detached, rect }: held in its window until it goes `pass` px out
magnet(rect, targets, view, { layer: 'page', snap: 16, gap: 8, margin: 8 })   // { rect, at, to }
```

`magnet` sticks a rectangle to the side of the nearest target within `snap` px (at `gap`, then lines it up with an edge or the
middle when one is within `snap`) and returns the matching `element` anchor with the offset left; with no target, to the edges of
the view; with nothing near, the rectangle and `nearestAnchor`. `to` lists what it stuck to (ids, or `'view'`).

## Operations

All return a new page, or **the same reference** when nothing changes or cannot be done. `o.layout` is the id of the profile
whose own list is edited (without a list of its own for it, `page.elements`).

```ts
withElement(page, element)                 // in front; an existing id is replaced in place
withoutElement(page, id, { rects, view })  // a window takes its zones with it; what hung from it is re-anchored
movedElement(page, id, at)                 // refused for an anchor to itself, to an absent element or in a loop
resizedElement(page, id, { width, height }, { rules })
raised(page, id)                           // to the front; a window's zones follow it
withMax(page, id, true)                    // windows only; the other windows' `max` goes off
withPin(page, id, 'view', rect, view)      // page <-> view, same place on screen
withOwnLayout(page, 'phone', elements)     // a whole list for that profile
withAutoLayout(page, 'phone')              // back to the automatic layout
```

## What may run: `spaceBudget`

```ts
const { animated, frozen, unmounted } = spaceBudget(resolved, profile)    // arrays of window ids
```

Windows only, from the front to the back, the shown ones first: the first `profile.animated` shown windows are `animated`; the
following ones are `frozen` up to `profile.mounted` windows mounted in all; the rest are `unmounted` (the renderer shows a
thumbnail). A hidden window is never `animated`.

## In the home: `rules.kinds`

```ts
import { createHome } from 'gesture-os/home'
import { spaceKind } from 'gesture-os/space'

const home = createHome({
  rules: { limits: { columns: 6, rows: 8 }, kinds: { space: spaceKind({ rules: spaceRules, cell: { width: 160, height: 160 } }) } },
  doc: { v: 1, pages: [{ id: 'grid', kind: 'grid', tiles: [] }, { id: 'free', kind: 'space', tiles: [], data: { v: 1, elements: [] } }] },
})
```

`spaceKind` gives the three hooks of a `HomeKind`: `sanitize` is `sanitizeSpace`; `take(data, id)` removes the window `id`
(with its zones, also from the own layouts) and gives the `app` tile that stands for it (`width` / `height` = `round(px / cell)`,
at least 1); `put(data, tile)` adds a window for an `app` tile, in front, cascaded from the top left (`null` when `rules.knows`
refuses it or `maxElements` is reached). So `movedTile` moves an application between a grid page and a free page and back.

## What comes next

- A controller (`createSpace`): moving, resizing, detaching and magnet at the pointer, the embeds of the windows, with the
  profile's rules.
- The rendering, in the UI library built on top.

[← Home](home.md) &nbsp;·&nbsp; [Docs home](README.md)
