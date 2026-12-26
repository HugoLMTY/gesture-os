<div align="center">

<img src="media/brand/icons/space.svg" width="72" alt="" />

# Space

**A free page: a plan where windows of applications, zones of layout taken out of them and controls of the page are placed in pixels and anchored. The model, its controller and a DOM stage.**

<code>import { createSpace, createSpaceStage } from 'gesture-os/space'</code>

[Minimal](#minimal) · [Steps](#step-by-step) · [Complete](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

Use a free page when windows of applications have to sit side by side, where the user puts them. Where a `grid` page of
[Home](home.md) lays tiles on cells, a free page places elements at pixels, each held by an anchor. The library keeps the
data, works out the rectangles and carries the drags; it draws no title bar, button or drawer, reads no key and saves nothing.

> [!NOTE]
> Experimental, and only under the npm tag `next`: the API of `gesture-os/space` may change before 0.9.0.

To try it from the repository: `npm ci && npm run build`, serve the root (`npx serve .`) and open
[`examples/space/`](../examples/space/) (four applications, the four screen profiles, `localStorage`, a second hand that
drags a window while you drag another), [`examples/space-live/`](../examples/space-live/) (one page in two tabs) or
[`examples/space-send/`](../examples/space-send/) (two tabs with a page each).

## Minimal

One application in one window. The page is controlled: every change is proposed in a `commit`, and nothing moves for good
until you give the page back with `setPage`.

<!-- example: space/minimal -->
```ts
import { createApps } from 'gesture-os/apps'
import { createSpace, createSpaceStage } from 'gesture-os/space'

const apps = createApps()
apps.register({
  id: 'notes',
  name: 'Notes',
  mount(el) {
    el.innerHTML = '<textarea aria-label="Notes"></textarea>'
    return { unmount: () => { el.textContent = '' } }
  },
})

const space = createSpace({
  apps,
  page: {
    v: 1,
    elements: [
      { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 240,
        at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    ],
  },
})

createSpaceStage(host, space)                          // one div per element; follows the size of host
space.on('commit', ({ page }) => space.setPage(page))  // apply what is proposed: nothing changes by itself
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { createApps } from 'gesture-os/apps'
import { createSpace } from 'gesture-os/space'
import { MSpacePage } from 'mastok/space'

const apps = createApps()
apps.register({
  id: 'notes',
  name: 'Notes',
  mount(el) {
    el.innerHTML = '<textarea aria-label="Notes"></textarea>'
    return { unmount: () => { el.textContent = '' } }
  },
})

const space = createSpace({
  apps,
  page: {
    v: 1,
    elements: [
      { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 240,
        at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    ],
  },
})
space.on('commit', ({ page }) => space.setPage(page))
</script>

<template>
  <div style="height: 600px">
    <MSpacePage :space="space" />
  </div>
</template>
```

</details>
<!-- /example -->

`host` is any element with a size. The stage draws one `div` per element in it, and needs this CSS:

```css
.stage { position: relative; overflow: hidden; touch-action: none }   /* host */
[data-gos-kind="window"] { box-sizing: border-box }
[data-gos-space][hidden] { display: none }
```

Without a frame of your own, a press in the top 36 px of a window moves it and a press on an edge or a corner resizes it.

## Step by step

### Drawing it: `createSpaceStage`

The stage is plain DOM. `frame` is called once per element: draw the bar and the buttons there and return the node that
receives the application. `update` runs at every pass.

<!-- example: space/frame -->
```ts
import { createSpaceStage } from 'gesture-os/space'

createSpaceStage(host, space, {
  // once per node: draw the frame, return the element that receives the application
  frame(node, placed) {
    if (placed.element.kind !== 'window') return
    const { id, app } = placed.element
    const bar = document.createElement('div')
    bar.className = 'bar'
    bar.textContent = space.apps?.get(app)?.name ?? app

    const close = document.createElement('button')
    close.textContent = 'Close'
    close.dataset.gosNoGrab = ''                        // a press here does not move the window
    close.onclick = () => space.close(id)
    bar.append(close)

    const body = document.createElement('div')
    body.className = 'body'
    node.append(bar, body)
    return body
  },
  // at every pass, after the data-gos-* attributes are written
  update(node, placed) {
    node.classList.toggle('maximised', placed.element.kind === 'window' && placed.element.max === true)
  },
})
```
<!-- /example -->

- A button or field that must not start a drag carries `data-gos-no-grab`.
- The stage never reorders or moves its nodes (an iframe or a canvas would reload); stacking is `z-index`.
- To make another part of your frame move the window, mark it `data-gos-handle`.

The attributes to style or to write:

| Attribute | On | Meaning |
|---|---|---|
| `data-gos-space`, `data-gos-kind`, `data-gos-layer` | every node | Id; `window` `zone` `control`; `page` `view`. |
| `data-gos-mount`, `data-gos-max` | window | `animated` `frozen` `unmounted`; maximised. |
| `data-gos-space-body` | window body | `inert` unless animated. |
| `data-gos-grab` | grabbed node | `move` `resize` `detach`. |
| `data-gos-held` | node | Id of the participant holding it. |
| `data-gos-magnet` | window | Stuck to a target. |
| `data-gos-zone`, `data-gos-owner` | zone | Its name; its window. |
| `data-gos-attach` | zone and window | The zone is close enough to go back. |
| `data-gos-thumb`, `--gos-space-thumb` | window | A thumbnail exists, as `url("…")`. |
| `hidden` | node | Not shown. |
| `data-gos-hover` | host | `bar`, an edge or a corner: style your cursors with it. |
| `data-gos-handle` | read | A press inside is a press on the bar of that node, wherever it is. |
| `data-gos-no-grab`, `data-gos-no-drag` | read | No grab; not a handle. A zone body with a frame of its own gets `data-gos-no-grab`. |

### Windows from code

For your own buttons, menus and shortcuts. Each call returns a boolean or an id and proposes at most one page.

<!-- example: space/windows -->
```ts
const id = space.open('notes', { size: { width: 360, height: 240 }, state: { text: 'Hello' } })

if (id !== null) {
  space.moveTo(id, { x: 40, y: 40 })
  space.resizeTo(id, { width: 480, height: 320 })
  space.pin(id, 'view')                                // stays on screen when the page changes
  space.max(id, true)                                  // without the second argument: toggle
  space.raise(id)
}

// can() answers silently; use it to enable a button
const front = space.resolved.elements.filter((e) => e.element.kind === 'window').at(-1)
if (front && space.can('max', front.id)) space.max(front.id)

space.on('refused', ({ what, id, reason }) => say(`${what} ${id}: ${reason}`))
```
<!-- /example -->

- A refusal is a `refused` event with a reason, and nothing is proposed. `can('move' | 'resize' | 'raise' | 'max' | 'detach', id)`
  answers the same question without emitting anything.
- On an automatic layout (tiled, stacked), `moveTo`, `resizeTo` and `pin` are refused with `profile`: call `ownLayout()` first.

### Anchors

An element holds on to a corner of the page, a corner of the view, or a side of another element. Choose `view` for what must
stay on screen when the page changes, such as a dock or a clock.

<!-- example: space/anchors -->
```ts
const page = sanitizeSpace({
  v: 1,
  elements: [
    // held by a corner of the page
    { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 480,
      at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    // outside the right side of another element, tops aligned
    { id: 'clock', kind: 'window', app: 'clock', width: 240, height: 240,
      at: { to: 'element', id: 'notes', side: 'right', align: 'start', gap: 16, offset: 0 } },
    // held by a corner of the view: stays on screen when the page changes
    { id: 'dock', kind: 'control', control: 'dock', width: 200, height: 56,
      at: { to: 'view', corner: 'bottom-right', x: 16, y: 16 } },
  ],
})

const view = { width: 1280, height: 800 }
anchorRect({ to: 'view', corner: 'bottom-right', x: 16, y: 16 }, { width: 200, height: 56 }, view, () => undefined)
// { x: 1064, y: 728, width: 200, height: 56 }
nearestAnchor({ x: 1000, y: 20, width: 240, height: 200 }, view, 'page')
// { to: 'page', corner: 'top-right', x: 40, y: 20 }
```
<!-- /example -->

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

- Distances are measured inwards from the corner. `page` slides away with its page; `view` stays.
- `element`: outside the `side`, `gap` px away, aligned (`start`: top or left edges, `end`: bottom or right, `center`), then
  shifted by `offset` px along the side (down for `left` / `right`, to the right for `top` / `bottom`). It follows its target,
  takes its layer, and is not brought into the view.
- An anchor to nothing, to itself or in a loop is replaced by the top left corner of the page, at the margin.

### Controls of the page

A `control` is something of the page that you draw and the user finds at a place: a dock, a page switcher, an add button.
With a `null` size the stage measures what you put in it.

<!-- example: space/controls -->
```ts
import { createSpaceStage, withElement } from 'gesture-os/space'

// a control is an element of the page that you draw: no size, so the stage measures it
space.propose(withElement(space.page, {
  id: 'add', kind: 'control', control: 'add', width: null, height: null,
  at: { to: 'view', corner: 'bottom-left', x: 16, y: 16 },
}))

createSpaceStage(host, space, {
  frame(node, placed) {
    if (placed.element.kind !== 'control' || placed.element.control !== 'add') return
    const button = document.createElement('button')
    button.textContent = 'Add a window'
    button.dataset.gosNoGrab = ''
    button.onclick = showAppPicker
    node.append(button)
  },
})
```
<!-- /example -->

### Saving the page

The page is JSON, and the state of each application is in `snapshot().states`. Run stored JSON through `sanitizeSpace`, with
the same `rules` as the space: it never throws and always returns a valid page.

<!-- example: space/save -->
```ts
import { createSpace, sanitizeSpace } from 'gesture-os/space'

const stored = JSON.parse(localStorage.getItem('space') ?? 'null') as { page?: unknown; states?: Record<string, unknown> } | null

const space = createSpace({
  apps,
  rules,
  page: sanitizeSpace(stored?.page, rules),            // anything unreadable gives an empty page
  states: stored?.states,                              // ctx.state of each window when it mounts
})

const save = () => localStorage.setItem('space', JSON.stringify({ page: space.page, states: space.snapshot().states }))

space.on('commit', ({ page }) => {
  space.setPage(page)
  save()
})
addEventListener('pagehide', save)                     // what the applications hold now
```
<!-- /example -->

### Profiles

A profile says what a kind of screen does with the page: windows placed freely, in columns or one at a time. Switch it with
the size of your host. `elements` is the reference layout; a profile may have a list of its own in `layouts`, and without one
its layout is automatic.

<!-- example: space/layouts -->
```ts
import { spaceProfileFor, resolveSpaceProfile } from 'gesture-os/space'

const small = host.clientWidth < 600
space.setProfile(small ? 'phone' : 'desktop')          // phone: one window at a time, the others stacked

const form = spaceProfileFor('tablet')                 // by name; null for 'kiosk' or an unknown name
if (form) space.setProfile(resolveSpaceProfile(form, { columns: 3 }))

space.setInsets({ bottom: 72 })                        // your toolbar: tiled, stacked and maximised windows stay above it
space.setActive(tabIsShown)                            // hidden: no window is animated

// Arranged by hand for this screen only, then back to the automatic layout
space.ownLayout()
space.autoLayout()
```
<!-- /example -->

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

`SPACE_PROFILES` (frozen) holds them; there is none for `kiosk`. `desktop` is also the screen profile of that name in
[`PROFILES`](apps.md#screen-profiles) of `gesture-os/apps`.

`insets` are bands the host keeps for itself (a toolbar, a status bar). They shrink what is automatic (`tiled`, `stack`, a
maximised window); in a free layout nothing moves, and a control may sit inside a band.

### What may run

Many windows cost memory and frames. The profile sets ceilings: the front windows are `animated`, the next ones `frozen`
(mounted and paused), the rest `unmounted` (suspended, shown as a thumbnail).

<!-- example: space/budget -->
```ts
import { createSpace } from 'gesture-os/space'

apps.register({
  id: 'viewer',
  name: 'Viewer',
  gl: true,                                            // counts against profile.contexts
  sizes: { min: { width: 320, height: 240 }, initial: { width: 640, height: 480 } },
  mount(el) {
    const canvas = document.createElement('canvas')
    el.append(canvas)
    return {
      pause() {},                                      // stop your frame loop here
      resume() {},
      thumbnail: () => canvas.toDataURL('image/png'),  // shown once the window is unmounted
      unmount: () => canvas.remove(),
    }
  },
})

const space = createSpace({ apps, profile: 'phone' })
space.on('budget', ({ budget }) => console.log(budget.animated, budget.frozen, budget.unmounted))
space.on('thumbnail', ({ id, thumbnail }) => showCard(id, thumbnail))
void space.captureThumbnail('viewer').then((picture) => showCard('viewer', picture))
```
<!-- /example -->

### Driving the grabs yourself

Only if you render without the stage (a canvas, your own framework). `hit` says what is under a point, `grab` starts a move
or a resize, and `space.resolved` follows it.

<!-- example: space/grab -->
```ts
const at = (e: PointerEvent) => {
  const box = surface.getBoundingClientRect()
  return { x: e.clientX - box.left, y: e.clientY - box.top }
}

surface.addEventListener('pointerdown', (e) => {
  const hit = space.hit(at(e))                         // { id, part: 'bar' | 'body' | 'n' | 'se' | … }
  if (!hit || hit.part === 'body') return
  const pointer = String(e.pointerId)
  const grab = hit.part === 'bar'
    ? space.grab(hit.id, { at: at(e), pointer })
    : space.grab(hit.id, { at: at(e), pointer, kind: 'resize', edge: hit.part })
  if (!grab) return                                    // a `refused` event says why
  surface.setPointerCapture(e.pointerId)
  surface.onpointermove = (m) => grab.move(at(m), { free: m.altKey })   // free: no magnet
  surface.onpointerup = () => { grab.drop(); surface.onpointermove = null }
  surface.onpointercancel = () => { grab.cancel(); surface.onpointermove = null }
})

space.on('grab', ({ grabs, ended }) => console.log(grabs.map((g) => g.rect), ended))
```
<!-- /example -->

### Detaching a zone from its window

A zone is a part of a window's layout (a tool bar, a layer list) that the user can take out and place on its own. The
application asks for a place with [`ctx.place(zone)`](apps.md) and starts the drag; the stage does the rest. A floating panel
of [`gesture-os/panels`](panels.md#leaving-the-host) with `place` is already a zone (`panel:<id>`).

<!-- example: space/zones -->
```ts
apps.register({
  id: 'editor',
  name: 'Editor',
  mount(el, ctx) {
    const tools = document.createElement('div')
    const handle = document.createElement('span')
    handle.textContent = 'Tools'
    tools.append(handle)
    el.append(tools)

    const place = ctx.place('tools')                   // the zone's name
    const show = () => {
      (place.el ?? el).append(tools)                   // taken out, or back
      // In the window a press here is the application's; once out, the stage moves the zone by the handle
      tools.toggleAttribute('data-gos-no-grab', !place.out)
      handle.toggleAttribute('data-gos-handle', place.out)
    }
    show()
    const off = place.on(show)

    handle.addEventListener('pointerdown', (e) => {
      if (place.out || !place.can()) return            // once out, the stage handles the press
      place.grab({ at: { x: e.clientX, y: e.clientY }, rect: tools.getBoundingClientRect(), pointerId: e.pointerId })
    })
    return { unmount: () => { off(); tools.remove() } }
  },
})
```
<!-- /example -->

- **Two thresholds.** The zone leaves when it sticks out of its window by more than `pass` (48 px). During the same drag it
  comes back once it sticks out by no more than `snap` (16 px). Alt never brings it back.
- A zone wider or taller than its window cannot be dragged back: give its frame a button that calls `space.attach(id)`.
- Inside the window, mark the zone `data-gos-no-grab`, or a press near the top moves the window. The frame marks its handle
  `data-gos-handle` once the zone is out.

### Hands and other cursors

For cursors that are not DOM pointers (hands seen by a camera, controllers, other people): connect a pointer field.
`e.target` is typed `SpaceFieldTarget`.

<!-- example: space/field -->
```ts
import { createPointerField } from 'gesture-os'
import { connectSpaceField, spaceTargetAt, type SpaceFieldTarget } from 'gesture-os/space'

const field = createPointerField<SpaceFieldTarget>({
  targetAt: spaceTargetAt(space, { bar: 56, edge: 24 }),   // larger parts for a hand
  map: (x, y) => {
    const box = host.getBoundingClientRect()
    return { x: x - box.left, y: y - box.top }
  },
})
const off = connectSpaceField(space, field)

field.on('tap', (e) => {
  if (e.target) hover(`${e.target.id}: ${e.target.part}`)  // e.target is a SpaceFieldTarget
  return false
})

const frame = () => {
  field.sync(cursors)                                      // every frame: hands, controllers, other people
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const field = createPointerField<SpaceFieldTarget>({ targetAt: spaceTargetAt(space), map: mapToPage })

function onFrame() {
  field.sync(cursors)
  requestAnimationFrame(onFrame)
}
requestAnimationFrame(onFrame)
</script>

<template>
  <div style="height: 600px">
    <MSpacePage :space="space" :field="field" />
  </div>
</template>
```

</details>
<!-- /example -->

A drag on a bar moves, on an edge or corner resizes, on a body is left to the application. A tap raises, a double tap on a
bar maximises. Each actor is its own pointer, so two hands move two windows. Alt skips the magnet.

### In the home: `rules.kinds`

A free page can be one page of a [home](home.md). `spaceKind` lets the home read and edit its data, and `connectSpace` keeps
the space and the page in step.

<!-- example: space/home -->
```ts
import { createHome } from 'gesture-os/home'
import { connectSpace, createSpace, createSpaceStage, spaceKind } from 'gesture-os/space'

const home = createHome({
  apps,
  rules: {
    limits: { columns: 6, rows: 8 },
    kinds: { space: spaceKind({ rules, cell: { width: 160, height: 160 } }) },
  },
  doc: {
    v: 1,
    pages: [
      { id: 'grid', kind: 'grid', tiles: [] },
      { id: 'free', kind: 'space', tiles: [], data: { v: 1, elements: [] } },
    ],
  },
})

const space = createSpace({ rules, key: 'free' })
const off = connectSpace(space, home, 'free')          // the page's data, its proposals, whether it is shown, the registry
home.on('commit', ({ doc }) => home.setDoc(doc))       // one document to apply and save

createSpaceStage(freeHost, space)                      // freeHost: the element of the page `free` in your home
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { createApps } from 'gesture-os/apps'
import { createHome } from 'gesture-os/home'
import { connectSpace, createSpace, spaceKind } from 'gesture-os/space'
import { MHome } from 'mastok/home'
import { MSpacePage } from 'mastok/space'

const apps = createApps()                              // register your applications on it

const home = createHome({
  apps,
  rules: { limits: { columns: 6, rows: 8 }, kinds: { space: spaceKind() } },
  doc: {
    v: 1,
    pages: [
      { id: 'free', kind: 'space', tiles: [], data: { v: 1, elements: [] } },
      { id: 'grid', kind: 'grid', tiles: [] },
    ],
  },
})
home.on('commit', ({ doc }) => home.setDoc(doc))

const space = createSpace({ key: 'free' })
connectSpace(space, home, 'free')
</script>

<template>
  <div style="height: 600px">
    <MHome :home="home">
      <template #page="{ page, active }">
        <MSpacePage v-if="page.id === 'free'" :space="space" :active="active" />
      </template>
    </MHome>
  </div>
</template>
```

</details>
<!-- /example -->

`take(data, id)` turns a window into an `app` tile (`round(px / cell)`, at least 1 × 1; its zones go with it) and
`put(data, tile)` does the opposite (`null` if `rules.knows` refuses or the page is full), so `movedTile` moves an application
between a grid and a free page.

### Several screens

To show one page on several screens, share the page through your store as above. That alone makes the window jump at the
drop elsewhere, so `connectSpaceLive` also sends the drag while it happens, over a canvas of
[`gesture-os/presence`](presence.md). The page itself never travels on that channel.

<!-- example: space/live -->
```ts
import { createPlaces, createPresence, createShared } from 'gesture-os/presence'
import { connectSpaceLive, createSpace } from 'gesture-os/space'

const presence = createPresence({ transport, session: 'board' })
const canvas = createPlaces({ presence }).canvas('page', { shown: true })
const shared = createShared({ presence, name: 'board:page' })
const space = createSpace({ apps, page: startPage })

// The page: written to the shared document, applied by every screen (this one too)
space.on('commit', ({ page }) => { if (!shared.set('page', page)) space.setPage(space.page) })
shared.on('change', ({ changes }) => {
  for (const c of changes) if (c.key === 'page' && c.value !== undefined) space.setPage(c.value as SpacePage)
})

// The gesture: my grabs go out, the others' are shown here with space.hold()
const off = connectSpaceLive(space, canvas, { me: presence.self.id })
space.on('hold', ({ holds }) => console.log(holds.map((h) => `${h.id} held by ${h.by}`)))
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const { holder } = useSpaceLive(space, places.canvas('page', { shown: true }), presence)
</script>

<template>
  <div style="height: 600px">
    <MSpacePage :space="space" :holder="holder" />
  </div>
</template>
```

</details>
<!-- /example -->

- A window held by someone else refuses move, resize, close, pin, attach and detach with `busy` (`raise` still works), and
  the stage writes `data-gos-held="<participant>"` on it.
- A `tiled` or `stack` screen shows that the window is held, not its movement.
- If two people take the same window before either hold arrives, the last drop your store applies wins.

### Sending a window to another screen

The other case: each screen has its own page, and a window moves from one to the other. Drag it by its bar to the edge the
other screen is behind; it closes here and opens there with its application, state and size.
[`gesture-os/handoff`](handoff.md) does the transfer.

<!-- example: space/send -->
```ts
import { broadcastTransport, createHandoff, createHandoffSpatial } from 'gesture-os/handoff'
import { connectSpaceHandoff, createSpace, createSpaceStage, spaceWindowView } from 'gesture-os/space'

const space = createSpace({ apps, page: startPage })
space.on('commit', ({ page }) => space.setPage(page))
createSpaceStage(host, space)

const transport = broadcastTransport({ name: 'left' })
const handoff = createHandoff({ transport })
const spatial = createHandoffSpatial({
  handoff, transport, device: 'left',
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})
spatial.place({ x: 0, y: 0, width: 320, height: 200 }, 'left')       // the plan: this screen
spatial.place({ x: 330, y: 0, width: 320, height: 200 }, 'right')    // and its neighbour

const windows = spaceWindowView(space, {
  accept: ({ app }) => apps.get(app) !== undefined,      // false: the sender keeps its window
})
handoff.register(windows, windows)                       // registered under itself, so a drag names the window
const off = connectSpaceHandoff(space, spatial, { view: windows })
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const page = useTemplateRef<HTMLElement>('page')
const transport = broadcastTransport({ name: 'left' })
const handoff = createHandoff({ transport })
const spatial = createHandoffSpatial({
  handoff, transport, device: 'left',
  size: () => ({ width: page.value?.clientWidth ?? 0, height: page.value?.clientHeight ?? 0 }),
})
spatial.place({ x: 0, y: 0, width: 320, height: 200 }, 'left')
spatial.place({ x: 330, y: 0, width: 320, height: 200 }, 'right')
onUnmounted(() => { spatial.destroy(); handoff.destroy() })
</script>

<template>
  <div ref="page" style="height: 600px">
    <!-- each window's bar gets a "Send to…" button, and a drag to an edge sends it -->
    <MSpacePage :space="space" :handoff="handoff" :spatial="spatial" />
  </div>
</template>
```

</details>
<!-- /example -->

- The page first proposes the move to where you let go, then the handoff sends. The window closes only when the other screen
  confirms; a failed transfer leaves it where it was dropped.
- What travels: the application, its `snapshot()`, its size and `options`. Not its place, layer, `max` or anchors.
- Both screens must register the same applications under the same ids.
- The library draws no card for the incoming window: the `incoming` event carries the thumbnail as `image` (`null` when the
  application has none, or has not answered yet).

### Without a screen: the pure functions

To build or check a page on a server, or to write your own controller. Every function returns a new page, or the same
reference when nothing changes, and none writes into its input.

<!-- example: space/pure -->
```ts
import {
  SPACE_PROFILES, movedElement, newWindow, raised, resolve, sameSpace, sanitizeSpace, spaceBudget, withElement,
} from 'gesture-os/space'

const page: SpacePage = sanitizeSpace(stored)

const window = newWindow(page, 'notes')                // null: invalid application or full page
let next = window ? withElement(page, window) : page
next = movedElement(next, 'notes', { to: 'page', corner: 'top-left', x: 40, y: 40 })
next = raised(next, 'notes')                           // same reference when nothing changes
if (!sameSpace(page, next)) console.log('changed')

const resolved = resolve(next, { width: 1280, height: 800 }, SPACE_PROFILES.desktop)
for (const e of resolved.elements) console.log(e.id, e.rect, e.shown ? '' : e.hidden)
console.log(spaceBudget(resolved, SPACE_PROFILES.desktop))
```
<!-- /example -->

## Complete example

Two controls, a stored page and application states, a screen profile, refusals and a cancel key.

<!-- example: space/complete -->
```ts
import { createApps, elementBox } from 'gesture-os/apps'
import { createSpace, createSpaceStage, sanitizeSpace, type SpaceRules } from 'gesture-os/space'

// --- applications
const apps = createApps({ box: elementBox })           // so that resize() is told the box of each window
apps.register({
  id: 'notes',
  name: 'Notes',
  sizes: { min: { width: 240, height: 160 }, initial: { width: 360, height: 280 } },
  mount(el, ctx) {
    const area = document.createElement('textarea')
    area.value = (ctx.state as string | undefined) ?? ''
    el.append(area)
    return { snapshot: () => area.value, unmount: () => area.remove() }
  },
})

// --- the stored page and the states of the applications
const rules: SpaceRules = { sizeOf: (app) => apps.get(app)?.sizes, maxElements: 24 }
const stored = JSON.parse(localStorage.getItem('space') ?? 'null') as { page?: unknown; states?: Record<string, unknown> } | null
const first = {
  v: 1,
  elements: [
    { id: 'notes', kind: 'window', app: 'notes', at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    { id: 'add', kind: 'control', control: 'add', width: null, height: null,
      at: { to: 'view', corner: 'bottom-left', x: 16, y: 16 } },
  ],
}

const space = createSpace({
  apps,
  rules,
  page: sanitizeSpace(stored?.page ?? first, rules),
  states: stored?.states,
  profile: host.clientWidth < 600 ? 'phone' : 'desktop',
})

const save = () => {
  try {
    localStorage.setItem('space', JSON.stringify({ page: space.page, states: space.snapshot().states }))
  } catch {
    toast('Could not save the page')
  }
}
space.on('commit', ({ page }) => { space.setPage(page); save() })
space.on('refused', ({ reason }) => { if (reason === 'full') toast('The page is full') })
addEventListener('pagehide', save)
addEventListener('keydown', (e) => { if (e.key === 'Escape') space.cancel() })   // the library reads no key

// --- the stage: a bar with two buttons for a window, a button for the control
const button = (text: string, run: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.dataset.gosNoGrab = ''
  b.onclick = run
  return b
}
const undo = createSpaceStage(host, space, {
  frame(node, placed) {
    const e = placed.element
    if (e.kind === 'control') {
      node.append(button('New note', () => space.open('notes')))
      return
    }
    if (e.kind !== 'window') return
    const bar = document.createElement('div')
    bar.className = 'bar'
    bar.append(apps.get(e.app)?.name ?? e.app, button('Max', () => space.max(e.id)), button('Close', () => space.close(e.id)))
    const body = document.createElement('div')
    body.className = 'body'
    node.append(bar, body)
    return body
  },
})

// --- leaving: undo(), then space.destroy()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { createApps, elementBox } from 'gesture-os/apps'
import { createSpace, sanitizeSpace, type SpaceRefusal, type SpaceRules } from 'gesture-os/space'
import { MSpacePage } from 'mastok/space'

const apps = createApps({ box: elementBox })
apps.register({
  id: 'notes',
  name: 'Notes',
  icon: 'sticky-note',
  sizes: { min: { width: 240, height: 160 }, initial: { width: 360, height: 280 } },
  mount(el, ctx) {
    const area = document.createElement('textarea')
    area.value = (ctx.state as string | undefined) ?? ''
    el.append(area)
    return { snapshot: () => area.value, unmount: () => area.remove() }
  },
})

const rules: SpaceRules = { sizeOf: (app) => apps.get(app)?.sizes, maxElements: 24 }
const stored = JSON.parse(localStorage.getItem('space') ?? 'null') as { page?: unknown; states?: Record<string, unknown> } | null
const control = (id: string, corner: string, x: number) =>
  ({ id, kind: 'control', control: id, width: null, height: null, at: { to: 'view', corner, x, y: 8 } })
const first = {
  v: 1,
  elements: [
    { id: 'notes', kind: 'window', app: 'notes', at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    control('windows', 'bottom-left', 16),             // MSpacePage draws these three by their name
    control('add', 'bottom-left', 160),
    control('layout', 'bottom-right', 16),
  ],
}

const space = createSpace({
  apps,
  rules,
  page: sanitizeSpace(stored?.page ?? first, rules),
  states: stored?.states,
  profile: innerWidth < 600 ? 'phone' : 'desktop',     // phone: a stack with a drawer of windows
})

const status = ref('')
const save = () => {
  try {
    localStorage.setItem('space', JSON.stringify({ page: space.page, states: space.snapshot().states }))
  } catch {
    status.value = 'Could not save the page'
  }
}
space.on('commit', ({ page }) => { space.setPage(page); save() })
addEventListener('pagehide', save)
onBeforeUnmount(() => { removeEventListener('pagehide', save); save(); space.destroy() })

const refused = ({ reason }: { reason: SpaceRefusal }) => { status.value = reason === 'full' ? 'The page is full' : '' }
</script>

<template>
  <div style="height: 100dvh" @keydown.esc="space.cancel()">
    <MSpacePage :space="space" @refused="refused" />
    <p role="status">{{ status }}</p>
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

[Mastok](https://mastok.gesture-os.com/) draws the page for Vue.

| Component or composable | What it does |
|---|---|
| [`MSpacePage`](https://mastok.gesture-os.com/#/space/MSpacePage) | The stage with window frames, zone frames, ghosts, the drawer and the controls named `windows`, `layout` and `add`. |
| [`MSpaceDrawer`](https://mastok.gesture-os.com/#/space/MSpaceDrawer) | The list of windows, opened from its handle. |
| `provideSpace`, `useSpace` | Give the space to the components below. |
| `useSpaceLive`, `useSpaceSend` | [Several screens](#several-screens) and [sending a window](#sending-a-window-to-another-screen), with their markers and *Send to…* buttons. |

The space stays yours: you create it, apply `commit`, save the page and destroy it.

## Reference

### The JSON of a page

The `data` of a home page of kind `space`. The order of a list is its stacking order: the last element is in front.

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
  "layouts": { "phone": [] },
  "overlap": false
}
```

| Field | Meaning |
|---|---|
| `window` | `app`, `width`, `height` (px); `max: true` fills the page and hides the other windows (same instances); `options` (plain JSON, at most 4 KB). |
| `zone` | `owner` (a window of the same list), `zone` (your name for that part of the layout), `width` / `height` in px or `null` (measured). A zone that is not listed is in its window. |
| `control` | `control` (your name), `width` / `height` in px or `null`. |
| `layouts` | At most 8 whole lists, keyed by profile id (`[a-z0-9][a-z0-9-]{0,31}`). |
| `overlap` | `false`: windows are separated at the drop. Absent: they may cover each other. |

`SpaceRules`, all optional: `sizeOf(app)` (the sizes an application declares), `knows(element)` (`false`: removed), `glOf(app)`,
`maxElements` (64, at most 256), `maxBytes` (16 384), `profile` (`desktop`: bounds the sizes).

What `sanitizeSpace` does:

- Anything but `{ v: 1 }` is an empty page. Ids are `[A-Za-z0-9_-]{1,32}` and the first of a repeated id wins.
- Whole pixels. A window is brought between the `min` and `max` of `sizeOf(app)` (else of the profile); a missing size is `initial`.
- A bad anchor, or one to an absent element, to itself or closing a loop, becomes the top left of the page at the margin (in a
  loop, the first anchor that closes it).
- A zone whose owner is not a window and a window without `app` are removed. At most one window is `max`, the front one.
- Over `maxBytes`: `options` go first, then `layouts`, then the last elements.

### `createSpace` options

| Option | Default | Meaning |
|---|---|---|
| `page` | empty | A `SpacePage`; cleaned. |
| `rules` | none | `SpaceRules`, above. |
| `profile` | `rules.profile`, else `desktop` | A name or a partial profile. |
| `view` | 0 × 0 | Size of the view (the stage sets it). |
| `insets` | none | `{ top, right, bottom, left }` in px. |
| `apps` | none | The registry of `gesture-os/apps` that provides the windows' content. |
| `key` | `'space'` | `[A-Za-z0-9._:-]{1,31}`; embeds are `<key>.<id>`. |
| `active` | `true` | The page is shown. |
| `states` | none | `ctx.state` of each window when it mounts. |

`page` and `setPage` are typed `SpacePage` and still clean what they get. For stored JSON typed `unknown`, call
`sanitizeSpace(stored, rules)` first with the same rules, `sizeOf` included: without it the sizes are the profile's, not those
your applications declare.

### Members

| Member | Meaning |
|---|---|
| `page`, `setPage(page)` | What you gave, cleaned and frozen. `setPage` also forgets kept rectangles. |
| `propose(page)` | Proposes a page of your own (`commit` with reason `api`). |
| `profile`, `view`, `insets`, `active`, `apps` | Each with its setter (`setProfile`…). `setInsets` recomputes and emits `layout` (grabs go on; insets are not in `snapshot`); `setActive` emits `budget` when the value changes. |
| `measure(id, box \| null)` | Size of a zone or control that has none. |
| `resolved` | `{ elements: [{ id, element, rect, layer, order, shown, hidden?, unsized? }], auto }`; follows the grabs; the same object until something changes. |
| `budget`, `mountOf(id)` | `{ animated, frozen, unmounted }`; per window `animated`, `frozen`, `unmounted` or `null` (all `frozen` while inactive). |
| `rectOf(id)`, `hit(point, { bar = 36, edge = 10 })` | `hit` gives `{ id, part }`: `bar`, `body`, `n` `s` `e` `w` `ne` `nw` `se` `sw`. |
| `embedOf(id)`, `thumbnailOf(id)`, `captureThumbnail(id)` | The window's `AppEmbed`; the kept picture; a fresh one (never rejects). |
| `grab(id, { at, pointer = 'mouse', kind = 'move', edge })` | `{ move(point, { free }), drop(), cancel() }`, or `null` after `refused`. |
| `grabZone(owner, zone, { at, rect, pointer, layer })` | The same for a zone leaving its window (`kind: 'detach'`). |
| `grabs()`, `cancel(pointer?)` | Grabs in progress (`SpaceGrabState`); cancels them. |
| `hold(id, { by, at, size? } \| null, { keep })`, `holds()` | Shows an element as held by someone else; [live](#several-screens) calls it. |
| `open(app, { id, at, size, options, state })` | New window in front; returns its id or `null`. |
| `close(id)`, `raise(id)`, `max(id, on?)` | `max` without `on` toggles. |
| `moveTo(id, point)`, `resizeTo(id, size)`, `pin(id, 'page' \| 'view')` | Free layouts only. |
| `detach(owner, zone, rect)`, `attach(zoneId)` | Takes a zone out (ids `z-n`), puts it back. |
| `ownLayout()`, `autoLayout()` | Give the profile its own list, or drop it. |
| `can(what, id)` | `'move'`, `'resize'`, `'raise'`, `'max'`, `'detach'`; silent. |
| `snapshot()` | `{ v: 1, states }`. |
| `on(type, handler)` | Returns the undo. |
| `destroy()` | Stops the embeds. |

### Events

| Event | When | Payload |
|---|---|---|
| `commit` | A change is proposed. Apply it with `setPage`. | `{ page, reason, id }`; reason `move` `resize` `reorder` `raise` `max` `pin` `open` `close` `detach` `attach` `layout` `api` |
| `page` | After `setPage`. | `{ page, previous }` |
| `layout` | Rectangles, profile id or `edit` changed. | `{ resolved }` |
| `budget` | What may run changed. | `{ budget }` |
| `embeds` | Read `embedOf` again. | `{ apps }` |
| `thumbnail` | A picture changed. | `{ id, thumbnail }` |
| `grab` | A grab starts, moves or ends. | `{ grabs, ended }`; `ended`: `{ id, pointer, kind, dropped, cancelled }` |
| `hold` | A hold changes. | `{ holds }`: `{ id, by, rect }` |
| `refused` | An intention or grab is refused. | `{ what, id, reason }` |

Refusal reasons: `unknown`, `hidden`, `edit`, `profile`, `max`, `busy`, `full`, `invalid`, `destroyed`.

A `SpaceGrabState` is `{ pointer, id, kind, rect, anchor, size, point, mode, to, index?, owner?, zone?, detached?, attach? }`.
`anchor` is where the element would hold if dropped now (`null` for a detach, a tiled or stacked profile, an attach, or a move
that changes nothing), `size` is set for a resize, `point` is the last point given, `mode` is `live`, `frozen` or `ghost`.
`dropped` is true for a drop that proposed a change; `cancelled` is true only for a grab that ended without a drop (`cancel()`,
or a `setPage` or `setProfile` that cut it).

### Grabs and layouts

- A move follows the profile: free layouts clamp to the margin and use the magnet; tiled layouts only reorder; stacked ones refuse.
- A resize is for free layouts. With `resize: 'ghost'` the element stays put until the drop; with `'frozen'` the rectangle
  follows but the application should not redraw until the end.
- A drop without movement only raises. The magnet starts once the pointer has left the grab's own point, so a press never
  re-anchors a window.
- One grab per pointer and per element; several pointers at once.
- `edit: 'none'` refuses everything but `raise` on a stack. `raise` is refused on a tiled automatic layout.
- `tiled` puts windows on `columns` columns and `ceil(n / columns)` rows of equal cells; `stack` shows the front window only
  (the others `hidden: 'stack'`). A `max` window hides the others (`hidden: 'max'`), and their zones are `hidden: 'owner'`.
  Zones and controls keep their anchor. A zone or control with no size is `unsized` until measured.
- What is anchored to the page or view is brought into the view, a window too large being reduced, never under its `min`.
- The budget counts windows from front to back, shown first; a hidden window is never animated. Past `contexts` windows with a
  GL context (`rules.glOf`, else the application's `gl`), the next ones are `unmounted` and leave their place to those behind.

### Zones

- `can('detach', id)` refuses what `detach` would, silently. A refused grab says `destroyed`, `invalid` (unknown owner, bad
  zone name, or already out), `edit`, `unknown`, `hidden`, `busy` or `full`. The `wall` profile (`edit: 'move'`) gives no zone;
  `setProfile` emits `layout` when the id or `edit` changes, so applications are told.
- The thresholds measure how far the zone sticks out of its window (`detachAt`), so how far the pointer travels first depends
  on where the zone sits. While it is held in, only `grabs()` carries it, with `detached: false`. Once out it is added to
  `resolved` (not to `page`) and stays shown after the drop until your `setPage`.
- Moving an out zone back within `snap` of its window sets `attach: true` and `to: [owner]`; the drop commits the page without
  it, with reason `attach`.
- An out zone has the size of its content. When that size changes (a panel folds), its top left corner stays where it is and a
  `resize` commit with the zone's id re-anchors it. Refuse it and the anchor stays. The first measure, a zone being grabbed or
  awaiting an answer, windows, controls and view changes do not do this.

### The stage

`createSpaceStage(host, space, options)` returns a function that undoes it; it does not destroy the space or the registry.

| Option | Default | Meaning |
|---|---|---|
| `frame(node, placed, space)` | the node | Once per element; returns the node for the content. |
| `update(node, placed, space)` | none | Every pass, after the attributes. |
| `bar`, `edge` | 36, 10 | Widths given to `hit`. |
| `pointers` | `true` | Drive the grabs from the host's pointers. |
| `observe` | `true` | Follow the host's size with `setView`. |
| `window` | the host's | Window used for `ResizeObserver` and the document. |

The attributes it writes and reads are listed under [Drawing it](#drawing-it-createspacestage).

The stage writes `position`, `left`, `top`, `width`, `height` (not for an unmeasured zone or control), `transform` and
`z-index`, only what changed.

Pointers: a press on a bar moves, on an edge or corner resizes, on a body raises; the pointer id is the actor. Alt skips the
magnet, `pointercancel` and a lost capture cancel, a double click on a bar maximises. An
[air pointer](virtual-pointer.md#on-the-page-the-air-pointer) works like any pointer. The stage asks `can` before every call,
so a press never emits `refused`: on a bar that cannot move it raises; on an edge that cannot resize it counts as the bar
within `bar` px of the top, else as the body. `data-gos-hover` follows the same answers. `data-gos-handle` concerns only the stage's
pointers (`connectSpaceField` goes by geometry). With it, the nearest of handle and `data-gos-no-grab` wins, and a
`button`, `a`, `input`, `select`, `textarea` or `data-gos-no-drag` inside the handle is not part of it.

Embeds: a window that is `animated` or `frozen` has its embed attached to its body once; an `unmounted` one is detached and
attached again later. One `ResizeObserver` reports body sizes to the applications (held back during a `frozen` resize),
measures unsized zones and controls, and follows the host. Each window's embed also gets the body of its zones and a placer.

A window the budget unmounts is suspended and keeps its state and a thumbnail. The application's `thumbnail()` is asked then
and by `captureThumbnail`; the previous picture is kept if there is no function, the window is not mounted, the picture is over
64 KB or the answer takes more than 400 ms (`CAPTURE_TIMEOUT`; a late answer is still kept). A window that leaves the page is
stopped; one that only leaves the current layout keeps its state in `snapshot()`. An application registered later gets its
windows at the registry's `list` event.

### Pure functions and exports

| Export | Does |
|---|---|
| `emptySpace()`, `sanitizeSpace(raw, rules)`, `sameSpace(a, b)`, `sameElements(a, b)` | Make, clean, compare. |
| `layoutOf(page, profileId)`, `hasOwnLayout` | The list a profile uses. |
| `resolve(page, view, profile, { sizes, rules, rects, insets })` | Rectangles. `rects` are held as given (rounded, not clamped). |
| `adapt(elements, view, profile, { insets })` | The automatic layout. |
| `anchorRect(at, size, view, rectOf)`, `nearestAnchor(rect, view, layer)` | Anchor to rectangle (`null` if the target has none) and back, to the nearest corner. |
| `separate(rect, others, view, { gap: 8, margin: 8 })` | Nearest place covering none. |
| `detachAt(rect, home, pass)` | `{ detached, rect }`. |
| `magnet(rect, targets, view, { layer, snap: 16, gap: 8, margin: 8 })` | `{ rect, at, to }`: sticks to a target's side (lined up with an edge or middle) or the view's edges; `to` lists ids or `'view'`. |
| `spaceBudget(resolved, profile, { gl })` | `{ animated, frozen, unmounted }`. |
| `withElement`, `withoutElement(page, id, { rects, view })` | Add or replace; remove (a window takes its zones, dependents are re-anchored). |
| `movedElement(page, id, at)`, `resizedElement(page, id, size, { rules })` | Refuses a bad or looping anchor. |
| `raised(page, id)`, `reordered(page, id, index)` | To the front (zones follow); to a place among its kind. |
| `newWindow(page, app, { id, size, options, rules, layout })` | A cascaded window (`id` else `w-<n>`), or `null`; add it with `withElement`. |
| `withMax(page, id, on)`, `withPin(page, id, to, rect, view)` | Maximise; change layer without moving. |
| `withOwnLayout(page, profileId, elements)`, `withAutoLayout(page, profileId)` | A profile's own list. |
| `resolveSpaceProfile(nameOrPartial, partial?)`, `checkSpaceProfile`, `spaceProfileFor(name)` | A complete profile (base `desktop`); its errors as text; by name, or `null`. |
| `parseAnchor`, `fallbackAnchor`, `closesLoop`, `sizesOf`, `clampWindowSize`, `sanitizeInsets(raw, view?)` | Helpers of the cleaner. |
| `spaceKind`, `connectSpace`, `spaceTargetAt`, `connectSpaceField`, `connectSpaceLive`, `spaceWindowView`, `connectSpaceHandoff`, `createSpaceStage` | The connections shown in the steps. |
| `SPACE_PROFILES`, `SPACE_WINDOW_KIND` (`'space:window'`), `MIN_INSET_ZONE` (64) | Constants. |
| `MAX_SPACE_ELEMENTS` 64, `…_ELEMENTS_LIMIT` 256, `…_BYTES` 16 384, `…_LAYOUTS` 8, `…_OPTIONS_BYTES` 4096, `…_SIZE` 10 000, `…_COORD` 100 000 | Limits. |

Editing functions take `{ layout: profileId }` to edit that profile's own list; without such a list they edit `elements`.
Profile bounds: `columns` 1–6, `animated` 0–64 and `mounted` 1–128 with `animated <= mounted`, `margin` `gap` `snap` `pass`
0–200, `contexts` 0–64, sizes 1–10 000. Invalid fields are ignored.

`resolve`, `adapt`, `anchorRect`, `nearestAnchor`, `separate`, `detachAt`, `magnet` and `spaceBudget` also accept a page that was
not cleaned: an unreadable element is ignored, a bad anchor replaced, a non-finite size is 0, a partial profile completed.

`sanitizeInsets` rounds each side to a px of 0 or more; given the view, margins that would leave less than 64 px on an axis are
reduced in proportion (a smaller view keeps none).

### Home and pointer field

- `spaceKind({ rules, cell })`: `cell` defaults to 160 × 160. Its `sanitize` is `sanitizeSpace`.
- `connectSpace(space, home, pageId)`: the home's document goes to `setPage`, `commit` to `home.propose`, the page shown to
  `setActive`, the registry to `setApps`. Returns its undo.
- `connectSpaceField(space, field)` claims a drag only when the space gives the grab, and a tap only when it raised something.
  Returns its undo, which cancels its grabs.

### Live channel

`connectSpaceLive(space, canvas, { me, name = 'space' })` returns the function that empties your keys and drops the holds it
shows. On the canvas channel `name` it writes `h:<id>` = `{ by, n, at, w?, h? }` for each element you move or resize (`at` is
the anchor object, `n` counts your grabs; at most 10 writes a second), sends `end { id, n, dropped }` and empties the key.
Received values are re-read and bounded; your own keys and those of participants who left are ignored. `dropped` keeps the
held rectangle until your next `setPage`, so the window does not flash back.

`hold` anchors to the holder's corner or side, so it follows a smaller view. It draws only on a free layout or a profile's own,
is refused (`false`) for an element that is absent, grabbed here or anchored in a loop, and `setPage` or `setProfile` drop the
holds of elements that are gone. It never throws, and it remembers the last `end` of each element so that a late state
does not bring a finished hold back. At a drop the events come in the order `layout`, `grab`, `commit`.

### Sending a window

| `spaceWindowView(space, options)` | Meaning |
|---|---|
| `id` | String or function: the window to send. Else the one `aim(id)` named, else the one being moved, else the front one. |
| `at(content, ctx)` | Where it opens (default: the page chooses). |
| `accept(content, ctx)` | `false` refuses it. |

The view's kind is `'space:window'` and its content `{ v: 1, app, state?, size?, options? }`. With no window to send,
`serialize` throws and the transfer fails. The id chosen there is the window `close` closes, even if another is in front by
then. `aim(id | null)` names the window to send until the transfer is over. `hydrate` accepts an object with `v: 1`, an `app`
of 1 to 64 characters, a finite positive size and an `options` object. A refused or impossible `open` rejects `hydrate`: the sender keeps its window, and
the handoff core logs it with `console.error`. A state given to `open` is kept until your `setPage`, and forgotten if the
proposal is refused.

`preview` is `space.captureThumbnail` of that window. It is asked once, when the drag starts, and never awaited: the picture
reaches the other screen when it is ready, as `image` on the `incoming` event (sent again if the drag leaves the edge and
returns). On this side it is `space.thumbnailOf(id)`. `spatial.throwTo` has no preview.

`connectSpaceHandoff(space, spatial, { view, windows?, toSpatial? })` returns its undo (a drag in progress is cancelled). It
names the grabbed window with `aim` on `windows`, else on `view`, and follows `move` grabs of windows (the first only), calling
`spatial.start`, `move`, `end` and `cancel`; resizes, zones and controls are ignored. `toSpatial` converts a page point when
the stage's host is not what `spatial.size` measures. A drop that changes nothing (already against the edge) still sends;
only a cancelled grab cancels. `handoff.copy` or `spatial.start(…, { mode: 'copy' })` keeps the window here.

Module page: <https://gesture-os.com/docs/#/space>

## Rules and limits

- Nothing changes until you call `setPage` with the proposed page. To refuse, call `space.setPage(space.page)`; otherwise the
  element stays where it was dropped, waiting. A tiled reorder keeps nothing and springs back meanwhile.
- The library reads no key: wire Escape to `space.cancel()` yourself.
- The controller and the pure functions have no DOM and no timer and never throw; only `createSpaceStage` touches a DOM, and
  importing the module does nothing. `send.ts` has no run-time import of `gesture-os/handoff`.
- A maximised window can be pinned: it stays maximised, and it is anchored from the rectangle it has once restored.
- `ownLayout()` while someone else holds a window copies the held position into the new list.
- In live sharing, `by` is what the participant says; only the channel's roles limit who writes. Emptied keys still count
  toward the channel's 64 keys until your state is replaced.
- Checked in two tabs of one browser with `broadcastTransport`, not on two machines.
- Not built: cursors inside a window, showing a zone leaving its window live on other screens, keyboard moves in the stage.

---

[← Home](home.md) &nbsp;·&nbsp; [Docs home](README.md)
