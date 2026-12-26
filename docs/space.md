<div align="center">

<img src="media/brand/icons/space.svg" width="72" alt="" />

# Space

**A free page: a plan where windows of applications, zones of layout taken out of them and controls of the page are placed in pixels and anchored. The model, its controller and a DOM stage.**

<code>import { createSpace, createSpaceStage } from 'gesture-os/space'</code>

[Concept](#concept) · [The JSON of a page](#the-json-of-a-page) · [Anchors](#anchors) · [Profiles](#profiles) · [Cleaning](#cleaning) · [Resolving](#resolving-a-layout) · [Dragging](#dragging-separate-detach-magnet) · [Operations](#operations) · [Budget](#what-may-run-spacebudget) · [In the home](#in-the-home-rulekinds) · [The controller](#the-controller-createspace) · [Drawing it](#drawing-it-createspacestage) · [What comes next](#what-comes-next)

</div>

---

> [!WARNING]
> **Experimental.** `gesture-os/space` is new: its API may change before 0.9.0. It is the data, the geometry and a
> controller (`createSpace`) and a DOM stage (`createSpaceStage`). No component: those come next (see [What comes next](#what-comes-next)).

> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/space/` (four applications as
> windows, the four screen profiles, a page kept in `localStorage`, a second hand that drags a window while you drag another). `/examples/space-live/` is the same page in two tabs: a window dragged in one moves live in the other. `/examples/space-send/` is two tabs with a page each: drag a window to the edge facing the other tab and it opens there.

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
| `contexts` (GL windows mounted at once) | 8 | 4 | 2 | 8 |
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
0 to 200, `contexts` 0 to 64, sizes 1 to 10 000 px. Invalid fields are ignored; neither function throws. The screen profile `desktop` was added to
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
view with `margin` (a window too large is reduced, never under its `min`). A `max` window is the whole zone (the view minus the reserved margins, see below) and the other
windows are `hidden: 'max'`; on a `stack` profile only the front window is shown (`hidden: 'stack'`); a zone of a window that
is not shown is `hidden: 'owner'`. A zone or control with no size is `unsized` and 0 × 0 until you give it one in `sizes` (measured).

`adapt(elements, view, profile)`: `free` copies; `tiled` puts the windows, in order, on `columns` columns and `ceil(n / columns)`
rows of equal cells in the zone minus the margins (one window takes the whole room); `stack` gives every window the whole zone.
Zones and controls keep their anchor.

**Reserved margins: `insets`.** `resolve(…, { insets })` and `adapt(…, { insets })` take bands off the view that the host keeps for
itself (a control bar, the handle of a drawer, a status bar): `{ top, right, bottom, left }` in px, each optional. The rest is the
*zone*. They shrink what is automatic and nothing else: the `tiled` and `stack` layouts and the rectangle of a `max` window, in every
profile; the profile's `margin` applies inside the zone. In a `free` layout windows are placed and bounded as before, and zones and
controls too (a control can sit in the reserved band: that is what the band is for). `sanitizeInsets(raw, view?)` cleans them: four sides,
each a finite number from 0 up rounded to the px, else 0; given the `view`, margins that would leave less than 64 px of width or of
height (`MIN_INSET_ZONE`) are reduced in proportion to leave 64 px (a view smaller than that keeps none on that axis), so the zone is
never negative. No `insets`, or all 0: nothing changes.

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

`resolve(page, view, profile, { rects })` takes rectangles that are held as they are (rounded, not clamped; what depends on them
follows), which is how the controller shows a grab. `reordered(page, id, index)` puts an element at a place among its kind,
`newWindow(page, app, { id?, size?, options?, rules?, layout? })` adds a window in front, cascaded (`null` for an invalid
application or a full page; the id is the one given when valid and free in every list, else `w-<n>`).

## What may run: `spaceBudget`

```ts
const { animated, frozen, unmounted } = spaceBudget(resolved, profile, { gl })    // arrays of window ids
```

Windows only, from the front to the back, the shown ones first: the first `profile.animated` shown windows are `animated`; the
following ones are `frozen` up to `profile.mounted` windows mounted in all; the rest are `unmounted` (the renderer shows a
thumbnail). A hidden window is never `animated`. `gl(app)` (`rules.glOf`, else the `gl` flag of the application) says which windows hold a
WebGL context: past `profile.contexts` of them, mounted or not, the next ones are `unmounted` and take no `animated` nor `mounted`
place, so the windows behind them fill the places up to the ceilings.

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

## The controller: `createSpace`

```ts
import { createSpace, connectSpace, connectSpaceField, spaceTargetAt } from 'gesture-os/space'

const space = createSpace({ page: data, rules, profile: 'tablet', view: { width: 1024, height: 768 }, apps })
space.on('commit', (e) => host.apply(e.page))          // the host owns the page
host.on('change', (page) => space.setPage(page))       // and gives it back
```

Controlled, like the home: `space.page` is what the host gave (`setPage`, cleaned and frozen); every change the controller wants
is a `commit { page, reason, id }` that changes nothing here. The host applies it (or not) and calls `setPage`. Nothing throws,
nothing has a timer, no DOM. `options.page` and `setPage` are typed `SpacePage` and still clean what they get. For stored JSON
typed `unknown`, [`sanitizeSpace(stored, rules)`](#cleaning) gives a `SpacePage`: give it the same `rules` as the space, with
`sizeOf` if your applications declare sizes (alone it uses the profile's, not those of `apps`). The view (`setView`), the reserved margins (`setInsets`), the profile (`setProfile`), whether the page is shown (`setActive`) and the
registry of applications (`setApps`) are set from outside. `measure(id, box)` gives the size of a zone or a control that has none.

**Reserved margins.** `createSpace({ insets })`, `space.insets` (the cleaned margins, a frozen object with the four sides; the
view-dependent reduction of `sanitizeInsets` is applied when the layout is computed, not here) and `space.setInsets(insets)`: nothing
when they are the same, else the layout is computed again and `layout` is emitted, exactly as for `setView` (a grab in progress goes
on and its rectangle is not touched; it is the host's to cancel it if it wants). They are not part of `snapshot()`: they are the
host's screen, not a state of the page.

**Active.** `setActive(on)` changes `mountOf` (an animated window is `frozen` while the space is not active). When `active` really
changes it emits `budget` (after the embeds are in step), so a renderer that follows `budget` updates `data-gos-mount` and `inert`;
the same value again emits nothing.

**What the renderer reads.** `space.resolved` (the same object until something changes; it follows the grabs), `rectOf(id)`,
`mountOf(id)` (`animated`, `frozen`, `unmounted`, `null`: from the budget, `frozen` for everything when the page is not active),
`embedOf(id)` (the `AppEmbed` of a window: the renderer calls `attach(el)`), `thumbnailOf(id)`, `captureThumbnail(id)`, `hit(point)` (`{ id, part }`, `part`
a bar, a body, an edge `n` `s` `e` `w`, a corner `nw`...). Events: `page`, `commit`, `layout`, `budget`, `embeds` (read `embedOf`
again), `thumbnail`, `grab`, `hold`, `refused`.

**Embeds.** A window shown or frozen gets `apps.embed(app, '<key>.<id>', { role: 'window' })`; the animated ones are active, the
frozen ones paused. A window the budget leaves `unmounted` is suspended (its state and a thumbnail are kept) and wakes when it comes
back. A window that leaves the page is stopped; one that only leaves the current layout keeps its state in `snapshot()` (`states`,
to give back at the next `createSpace({ states })`). An application registered later gets its embeds at the `list` event.

**Grabs.** `grab(id, { at, pointer?, kind?, edge? })` starts a move (or a resize with `kind: 'resize'` and an `edge`) and returns
`{ move(point, { free? }), drop(), cancel() }`, or `null` after a `refused` event. One grab per pointer, several pointers at once, one
at a time per element (`busy`). A move follows the profile (free: clamped by the margin, then the magnet unless `free`; tiled:
only the order of the windows; stack: refused), a resize is free layouts only (only the `ghost` profile leaves the element where it is until the drop, the rectangle being
in the state of the grab alone; with `frozen` the rectangle follows the pointer as with `live`, and `mode: 'frozen'` in the state of
the grab tells the renderer not to redraw the application until the end). `drop()` proposes the page (`move`, `resize`, `reorder`); without any movement it only raises (`raise`). A move grab is magnetised only once the point given to `move()` has differed from the grab's own point (one pixel is enough, and it stays so if the pointer comes back); until then the rectangle, `to` and `anchor` are untouched, so a press never re-anchors a window to a neighbour within `snap`.

**Intentions.** `raise`, `max(id, on?)`, `pin(id, layer)`, `moveTo`, `resizeTo`, `open(app, { id?, at?, size?, options? })`,
`close`, `detach(owner, zone, rect)`, `attach(zoneId)`, `ownLayout()`, `autoLayout()`: each returns a boolean or an id and proposes
at most one page. A refusal is a `refused { what, id, reason }` event with a reason `unknown`, `hidden`, `edit`, `profile`, `max`,
`busy`, `full`, `invalid` or `destroyed`; nothing is proposed. `edit: 'none'` refuses everything but `raise` on a stack. `raise` on
a tiled automatic layout, and `moveTo`, `resizeTo` and `pin` on any automatic layout, are refused with `profile` (take
`ownLayout()` first).

**`can(what, id)`** asks silently what a press may do now: `'move'` and `'resize'` (any edge) answer what `grab` would say,
`'raise'` what `raise` would say and that it would change something (false for the front window), `'max'` what `max(id)` would
say. It shares the rules of the intentions, emits nothing (no `refused`), changes nothing, answers `false` for an unknown id,
wrong arguments or a destroyed space, and never throws. A host that drives presses by itself (the stage does) asks `can` first,
so a plain press is never a refusal: `refused` answers an explicit intention.

**The kept rectangle.** After a drop, and after `moveTo` / `resizeTo`, the element stays where it was dropped until the host
answers: the next `setPage` forgets it (even with the same page). This does not hold for a reorder in a tiled layout: nothing is
kept there, and the window goes back to its slot until the host answers with the new order. A host that refuses a proposal calls `space.setPage(space.page)`
so the element goes back.

**In the home, with a pointer field.**

```ts
const off = connectSpace(space, home, 'free')                   // doc -> setPage, commit -> home.propose, view -> setActive, embeds -> setApps
const field = createPointerField({ targetAt: spaceTargetAt(space) })
connectSpaceField(space, field)                                 // drag on a bar moves, on an edge resizes, tap raises, doubleTap on a bar maximises
```

`connectSpaceField` takes the gestures `drag` (claimed only when the space gives the grab; Alt skips the magnet; the actor of the
event is the pointer of the grab, so two actors move two windows at once), `tap` and `doubleTap`. A drag that starts on a body is
left to the application. Both functions return what undoes them.

## Several screens

Two screens that show the same page share the page through the host, as always (`commit` → the host's store → `setPage`). That is
too slow for a drag: the other screen would see the window jump at the drop. `space.hold` and `connectSpaceLive` carry the
**gesture** only, and nothing else: the page stays controlled and is never sent through the channel.

**What a grab says.** `SpaceGrabState` has two more fields: `anchor` (the anchor the element would have if dropped now,
`null` for a detach, a tiled or stacked profile, an attach, or a move that changes nothing) and `size` (the box, for a resize).
The `grab` event is now `{ grabs, ended }`: `ended` lists the grabs that stopped since the last event (`{ id, pointer, kind, dropped, cancelled }`,
`dropped` is true for a drop that proposed a change; `cancelled` is false for any `drop()`, even one that proposed nothing, and true for
a grab that ended without a drop: `cancel()`, a `setPage` that removed the element or a `setProfile` that cut the grab).
At a drop the order is `layout?` (only if a rectangle changed), `grab` (with `ended`), then `commit`.

**Holding.** `space.hold(id, { by, anchor, size? } | null, { keep? })` shows an element as held by someone else: it is drawn at
that anchor (and size) and refuses every local grab, move, resize, close, pin, attach and detach with `busy` (`raise` stays
allowed). The anchor is the one of the other screen's view, so it follows the corner or side on a smaller view. `null` ends the
hold; with `keep: true` the element stays at the held rectangle until the next `setPage` (the drop was proposed and the host has
not applied it yet: without it the window would go back to the old place for a few frames). Holds only apply to a free layout
(`profile.windows === 'free'` or the profile's own layout); on an automatic layout they are stored but not drawn. A hold on an
element that is not in the page, or that this screen is grabbing, or whose anchor would make a loop, is refused (`false`).
`space.holds()` lists them and the `hold` event (`{ holds }`) fires at every change. `setPage` and `setProfile` drop the holds of
elements that are gone. `createSpaceStage` writes `data-gos-held="<by>"` on a held element.

**Connecting.** `connectSpaceLive` sends my grabs and applies the others'.

```ts
import { createPresence, createPlaces, createShared } from 'gesture-os/presence'
import { createSpace, connectSpaceLive } from 'gesture-os/space'

const canvas = places.canvas('page')                 // the canvas every screen of the page shows
canvas.show(true)
const off = connectSpaceLive(space, canvas, { me: presence.self.id, name: 'space' })
```

It uses the canvas channel `name` (default `space`). For each element I grab it sets `h:<id>` to `{ by, n, at, w?, h? }`
(`at` an anchor in text form, `w` and `h` for a resize), at most 10 times a second (the channel's throttle), and at the end
sends an `end` message `{ id, n, dropped }` then empties the key. On the other side it reads the channel's state, ignores my
own keys and the keys of participants that left (`canvas.here()`), and calls `space.hold`. An `end` with `dropped: true` ends the
hold with `keep: true`. It remembers the last `end` of each element (bounded) so a late state does not bring a finished hold
back, and forgets it when the state stops carrying that `(by, n)`. It never throws; everything it reads is re-checked
(`parseAnchor`, bounded sizes, ids). It returns `off()`, which empties my keys and drops the holds it shows. Used on the
presence side only through the `PlaceCanvas` it is given: `gesture-os/space` imports presence as types.

The host still shares the page, for example with `createShared`: on `commit` do `shared.set('page', e.page)`, on `change` call
`space.setPage`. See `examples/space-live/`.

**When two screens take the same element.** Each keeps its own grab (a held element refuses a local grab only when the hold
was received before the press). The last drop that the host applies wins; both screens then see the page change through
`setPage`. There is no arbitration.

**Limits and notes.**
- `by` is what the participant says; nothing authenticates it beyond the channel's roles (who may write).
- A `tiled` or `stack` screen only shows that the element is held (`data-gos-held`), not its movement.
- Calling `ownLayout()` while holds are active would capture the held positions in the new layout.
- Keys emptied by `null` still count toward the channel's 64-key limit until the participant's state is replaced.
- Not done: the drawing in Mastok, cursors inside a window (a sub-space `w:<id>`), live `detach` grabs and zones leaving a window.

## Sending a window to another screen

Where [Several screens](#several-screens) shows **one page** on several screens, this is the other case: each screen has **its own
page**, and a window moves from one to the other. You take a window by its bar, drag it to the edge of the screen behind which the
other one lies, and let go: the window closes here and opens there, with the same application, state and size. If the other screen
cannot open it, it stays where you dropped it. The transfer is `gesture-os/handoff`'s; `gesture-os/space` provides the view and the
wiring, with structural types only (`send.ts` does not import `gesture-os/handoff` at run time).

```ts
import { createHandoff, createHandoffSpatial, broadcastTransport } from 'gesture-os/handoff'
import { createSpace, createSpaceStage, spaceWindowView, connectSpaceHandoff } from 'gesture-os/space'

const space = createSpace({ page, view, apps })
space.on('commit', (e) => space.setPage(e.page))                 // a controlled page: the host applies what is proposed
createSpaceStage(host, space)

const transport = broadcastTransport({ name: 'left' })
const handoff = createHandoff({ transport })
const spatial = createHandoffSpatial({ handoff, transport, device: 'left', size: () => ({ width: host.clientWidth, height: host.clientHeight }) })
spatial.place({ x: 0, y: 0, width: 320, height: 200 }, 'left')   // the plan: this screen and its neighbour side by side
spatial.place({ x: 330, y: 0, width: 320, height: 200 }, 'right')

const windows = spaceWindowView(space)                            // the same code on both screens
handoff.register(windows, windows)                                // under itself: the grab then names the window to send (`aim`)
const off = connectSpaceHandoff(space, spatial, { view: windows })
```

**`spaceWindowView(space, { id?, at?, accept? })`** is a handoff view of kind `'space:window'`. A screen that registers it receives
any window whose application it knows.
- `serialize` chooses the window: the `id` option (a string, or a function read each time), else the one `aim` names, else the one
  of a `move` grab in progress, else the window in front. It keeps that id (`close` closes *it*, not whichever is in front once the
  other screen confirmed) and gives `{ v: 1, app, state?, size?, options? }`: the state is `space.snapshot().states[id]`, the size the
  window's own size in its page, `options` its options. No window: it throws, and the transfer fails (`failed`).
- `hydrate` reads the content again (an object, `v: 1`, `app` a string of 1 to 64 characters, a finite positive size, `options` an
  object) and calls `space.open(app, { size, options, state, at })`. `at(content, ctx)` says where (a point of the view; default: the
  page chooses) and `accept(content, ctx)` can refuse. When `open` answers `null` (unknown application, a full page, a profile that
  does not edit) or `accept` is false, **`hydrate` rejects**: the target nacks and the source closes nothing. The handoff core logs
  that rejection with `console.error`; it is the core's logging of any refused hydrate.
- `preview` is `space.captureThumbnail` of the window that would be sent (`null` without one): a promise of a picture asked of the
  application at that moment; `close` closes the window `serialize` chose, and never throws.
- `aim(id | null)` names the window to send until the transfer is over.

**`connectSpaceHandoff(space, spatial, { view, windows?, toSpatial? })`** follows the grabs of the page (`grab` events): a `move`
grab of a window (the first one only) calls `spatial.start(point, { view })`, each new point `spatial.move(point)`, a drop
`spatial.end(point)`, a cancel `spatial.cancel()`. `resize`, `detach`, zones and controls are ignored. `toSpatial` converts the page
view's point into the one `spatial` expects (default: the same; with a stage whose host is what `spatial`'s `size` measures, nothing
to convert). It names the grabbed window to the view with `aim` (`windows` when given, else `view` itself when it has an `aim`) and
clears it when the transfer settles. It returns what undoes it; a drag in progress is cancelled.

**What the card shows.** `spatial.start` asks `preview()` once and never waits for it: the drag starts at once, and the picture
is sent to the other screen when it arrives, also if the pointer rests. It is the `image` of the `incoming` event there (again if
the drag leaves the edge and comes back). It is `null` when the application has no `thumbnail()`, or did not answer yet: show the
application's icon and name then. On this side the same picture is `space.thumbnailOf(id)`, told by the `thumbnail` event. The
library draws no card: the host does (see `examples/space-send/`). `spatial.throwTo` sends without a drag, so it has no preview.

**The order at the drop.** The page proposes its own `move` first (the window rests where you let go, near the edge), then the
handoff sends; only when the other screen confirmed does the view close the window (`space.close`, which proposes). A transfer that
fails, or no edge aimed at, leaves the window where it was dropped.

**`space.open(app, { state })`.** `open` takes a `state`: the application's `ctx.state` when the window mounts, like a state given
to `createSpace({ states })`. It is kept under the new id before `commit`; the page being controlled, it lives until the host's
`setPage`: if that page holds the window it mounts with the state, if not (the proposal was refused) it is forgotten by the next
clean-up (a state left under an id by a proposal that never came is also dropped by the next `open` that gets that id). `SpaceGrabState.point` is the last point given to
the grab (`grab()`, then each `move()`), in the view's frame, for the three kinds of grab.

**What travels, and limits.**
- The window's application, its state (what its `snapshot()` gives: JSON), its size in the page and its options. Not its place, its
  layer, `max`, or the anchors that point to it: it arrives as a new window.
- A drop that changes nothing (a window already against the edge, dragged further out) ends the grab with `dropped: false,
  cancelled: false`: `connectSpaceHandoff` ends the drag (`spatial.end`) and the window is sent. Only a grab that ended without a drop
  (`cancelled: true`: Escape, `cancel()`) cancels the transfer.
- A copy (`handoff.copy`, `spatial.start(…, { mode: 'copy' })`) keeps the window here; `connectSpaceHandoff` only starts moves.
- The two screens must know the same applications under the same ids; the state is what the application gives, nothing checks it.
- Checked in two tabs of one browser against `broadcastTransport` (`examples/space-send/`); not on two machines.

## Drawing it: `createSpaceStage`

```ts
const stage = createSpaceStage(host, space, { frame, update })   // returns the undo
```

The stage draws `space.resolved` in `host` (a positioned element with a size, `touch-action: none`) and drives the grabs from its
pointers. It is plain DOM: no key listener, no timer, nothing at import. It does not destroy the space or the registry.

**Nodes.** One `div` child of `host` per element, made once, appended once, **never reordered or moved** (an iframe or a canvas
would reload) and removed when the element leaves the page. Attributes: `data-gos-space` (the id), `data-gos-kind`
(`window`, `zone`, `control`), `data-gos-layer` (`page` / `view`), on a window `data-gos-mount` (`animated`, `frozen`,
`unmounted`) and `data-gos-max`, on what is being moved `data-gos-grab` (`move` / `resize` / `detach`), on an element held from another screen
`data-gos-held` (the holder's id, see [Several screens](#several-screens)), on a window stuck to a target
`data-gos-magnet`, on a zone `data-gos-zone` (its name, the `zone` of the element, such as `dock`), `data-gos-owner` (the window it belongs to, or the one it was detached
from), `data-gos-attach` (written on the zone and on its window while a zone being moved is within `profile.snap` of coming back, as measured above),
`hidden` when the element is not shown, and `data-gos-thumb` plus `--gos-space-thumb: url("…")` when a
thumbnail is known. The body of a window is marked `data-gos-space-body` and is `inert` unless the window is animated. Styles
written: `position: absolute; left: 0; top: 0`, `width` / `height` (not for a zone or a control without a size), `transform:
translate3d(x, y, 0)` and `z-index` (the view layer in front of the page layer). Only what changed is written again.

```css
.stage { position: relative; overflow: hidden; touch-action: none }
[data-gos-kind="window"] { box-sizing: border-box }
[data-gos-space][hidden] { display: none }
```

**`frame(node, placed, space)`** is called once per node: draw the bar, title and buttons in it and return the element that
receives the application (a window) or the content (a zone, a control); default `node`. A button inside the frame that must not
start a grab carries `data-gos-no-grab`. **`update(node, placed, space)`** runs at every pass for every element, after the
attributes: update a title, a chip, an icon. Both are yours; the stage draws nothing else.

**Embeds.** A window whose mount is `animated` or `frozen` has its embed attached to its body (`embed.attach(body)`), once; an
`unmounted` window is detached (`attach(null)`) and attached again when it comes back. `resize` of the application follows the
body's size through one shared `ResizeObserver`, held back while a window is being resized in `frozen` mode and sent once after.
The observer also measures the zones and controls without a size (`space.measure`) and follows `host` (`space.setView`, unless
`observe: false`).

**Pointers** (unless `pointers: false`), on `host`, with pointer capture: a press on a bar moves (`space.grab`), on an edge or
corner resizes, on a body only raises; the actor of a grab is the pointer id, so two pointers move two windows. Alt skips the
magnet. `pointercancel` and a lost capture cancel the grab. A double click on a bar maximises (`space.max`). The part under the
pointer is written on `host` as `data-gos-hover` (`bar`, `edge`, corners) for the cursors.

**`data-gos-handle`** marks a handle the frame draws itself, wherever it sits in the element (the bar is otherwise only the top `bar`
px of the rectangle). A press (primary button) whose target is inside such an element, within a node of the stage, is a press on the
**bar of that node's element**, even if another element lies there geometrically: the DOM target decides. Then it is as for a bar: `can('move')`
is asked first (else the element is raised if that changes something, nothing is emitted), then the grab starts. The handle wins over a
resize edge. Of `data-gos-handle` and `data-gos-no-grab` the one nearest to the target decides (a no-grab button in a handle does not
move; a handle in a no-grab body does). A native control met first on the way up (`button`, `a`, `input`, `select`, `textarea`) or a `[data-gos-no-drag]` is no press on the handle either (the list of the panels' bar). The hover (`data-gos-hover="bar"`, when the element can move) and the double click (maximise) follow.
Only the stage's own pointers: `connectSpaceField` (the hands) stays geometric. An element with no handle behaves as before. An [air pointer](virtual-pointer.md#on-the-page-the-air-pointer) is one of the stage's pointers: it sends DOM events, and the stage captures it (`capturePointer`), so a zone dragged by its handle follows it even once the handle left the page.

**What the layout does not allow is not tried.** The stage asks `space.can` before every call, so none of these presses emits
`refused`: a press on a bar that cannot move (maximised, stack) raises the window if that changes something, else does nothing
(no `preventDefault`, no capture); a press on an edge that cannot be resized (tiled or stack layout, maximised) is a press on the
bar when it is within `bar` px of the window's top (a tile's top corner still starts its reorder), else on the body; a body press
raises only when `can('raise')`; a double click on a bar maximises or restores only when `can('max')`. `data-gos-hover` follows
the same answers: an edge only where a resize is possible, `bar` only where a move is. `bar` and `edge` (36 and 10 px) are the
widths given to `space.hit`.

**Thumbnail.** An application's `thumbnail()` is asked when its window is suspended, and on demand by
`space.captureThumbnail(id)` (`AppEmbed.capture()`): it resolves with the fresh picture, else the one kept (no `thumbnail()`, not
mounted, a picture over 64 KB, or no answer within `CAPTURE_TIMEOUT`, 400 ms; a later answer is still kept), `null` for an unknown
window or one without an embed, and never rejects. A change is told by the `thumbnail` event.
`space.thumbnailOf(id)` becomes `--gos-space-thumb` on the node: show it on a window that is not mounted (a card of
a stack or of a drawer).

**What the stage does not do.** No title, no buttons, no cursor, no animation, no drawer or list of windows, no keyboard, no
component, no saving of the page (the host applies `commit` with `space.setPage`).

**Zones.** The stage gives each window's embed the body of its zones (`embed.place(zone, body)`), and a placer per window
(`embed.setPlacer`) so that an application can start the grab of a zone (`grabZone`). The body of a zone with a `frame` carries
`data-gos-no-grab`. See *Detaching a zone* below.

## Detaching a zone from its window

A zone belongs to a window (`owner`). An application draws a handle for it (`ctx.place(zone)`, see `apps.md`) and starts the grab with
`space.grabZone(owner, zone, { at, rect, pointer?, layer? })`; `space.can('detach', id)` says whether the window may give a zone
(same refusals as `detach`, silent). The grab has `kind: 'detach'` and carries `owner`, `zone`, `detached` and `attach`.

- **Two thresholds.** They measure how far the zone's rectangle sticks out of its window's rectangle (`detachAt(rect, home, pass)`).
  The zone is held in its window while it sticks out by no more than `profile.pass` (48 px); beyond that it leaves. Once out, during
  the same grab, it comes back (`detached` false again) when it sticks out by no more than `profile.snap` (16 px). Alt (`free`)
  never brings it back, nor does the move that has just left. So the distance the pointer travels before the zone leaves depends on
  where the zone sits in its window. While it is held, nothing is added to `space.resolved`: only `space.grabs()` carries its
  rectangle, with `detached: false`.
- **A panel is a zone.** A floating panel of [`gesture-os/panels`](panels.md#leaving-the-host) with `place` is the zone `panel:<id>` of its window: it hands its drag to `ctx.place` and, once out, its bar carries `data-gos-handle`, so the stage moves the zone by it.
- **The frame's handle.** The frame of a zone marks its handle `data-gos-handle`, so a press anywhere on it moves the zone (otherwise
  only the top `bar` px of the zone's rectangle would). A zone wider (or taller) than its window cannot come back by being dragged
  (it must stick out of the window's rectangle by at most 16 px): it comes back with `space.attach(id)` (the frame's button).
- **A provisional element.** While it is out (`detached: true`) during the grab, the zone is an element added to what
  `space.resolved` shows (`page` does not change). After the drop it stays shown until the host answers with `setPage`.
- **Attach.** An ordinary move of an out zone (`edit: 'full'`, not free) within `profile.snap` of its owner (its rectangle sticks out of the window's by no more than `profile.snap`) sets `attach: true` and
  `to: [owner]`; the drop commits the page without the element, reason `attach`.
- **Its size changes, its top left corner stays.** A zone out of its window has the size of its content (`space.measure(id, box)`); when that size changes (a panel that folds, a dock whose content grows) the corner where its handle is does not move on screen: the anchor is worked out again for the rectangle that has the new size at the same corner (kept inside the page as usual), and proposed as a `commit` with reason `resize` and the zone's id, for a host that has no history to keep for it. A host that refuses it leaves the anchor as it was (the zone then keeps the edge its anchor is on). The first measure of a zone, a zone held by a grab or dropped and not yet answered, windows and page controls (a control anchored at the bottom grows upwards) and a change of the view are unchanged.
- **Attributes.** `data-gos-grab="detach"`, `data-gos-attach` (zone and window), `data-gos-zone`, `data-gos-owner`.
- **Profile.** What a window may give follows the profile's `edit` (`wall`: `move`, no detach). `setProfile` emits `layout` when the `id` or the `edit` changes, even if the rectangles are the same, so the stage tells the application's placer again.
- **Refusals** (`refused`, in this order): `destroyed`, `invalid` (an unknown owner or an id that is not a zone name), `edit` (the
  profile does not allow it), `unknown`, `hidden`, `invalid` (the zone is already out), `busy`, `full` (no room left).

## What comes next

- The Mastok components (a window frame, a drawer of windows) on top of the stage.

[← Home](home.md) &nbsp;·&nbsp; [Docs home](README.md)
