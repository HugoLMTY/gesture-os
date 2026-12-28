<div align="center">

<img src="media/brand/icons/layout.svg" width="72" alt="" />

# Letting people arrange the layout

**Let each person pin what they use where they want it, keep it between visits, and switch between several arrangements by name.**

<code>import { createLayout, createArrangements } from 'gesture-os/layout'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

Someone who exports twenty times a day wants Export one tap away, and someone who never does wants it out of sight. A
[layout](layout.md) can let both have it their way. You say which zones take items, and the library keeps track of what
the person moved, without changing your JSON.

What the person arranges is a set of moves on top of your spec. They can be saved, restored, and named. The library draws
nothing and stores nothing: your code draws the zones and writes the moves where it likes.

## Minimal

An empty rail that the person can fill, and a button that pins Export there or takes it out.

<!-- example: layout-arrange/minimal -->
```ts
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['pen', 'file'] },
    right: { kind: 'rail', items: [], accepts: true },      // empty, and the user may fill it
  },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    file: { type: 'menu', icon: 'folder', label: 'File', items: ['export'] },
    export: { type: 'action', icon: 'download', label: 'Export' },
  },
}

const layout = createLayout(host, spec, { actions: { export: () => { console.log('exported'); return true } } })

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = bar.appendChild(document.createElement('button'))
      button.textContent = entry.item.label
      layout.item(button, entry.item.id, zone.id)
    }
  }
  pin.textContent = layout.zoneOf('export') ? 'Unpin Export' : 'Pin Export'
}
layout.subscribe(render)
render(layout.view())

pin.onclick = () => layout.zoneOf('export') ? layout.removeItem('export') : layout.addItem('export', 'right')
```
<!-- /example -->

```css
#host { position: relative; height: 300px; }
[data-zone="bottom"] { position: absolute; bottom: 8px; left: 50%; translate: -50% 0; }
[data-zone="right"] { position: absolute; right: 8px; top: 8px; display: grid; }
```

`zoneOf` answers the question the button's label asks: where is Export now, if it is anywhere?

## Step by step

### Zones that accept

`"accepts": true` on a `dock`, `rail`, `strip` or `launcher` says the person may put items into it: any item the zone can
draw. A list of types, such as `["action", "toggle"]`, takes those only. An accepting zone may start empty, with
`"items": []`.

```json
"zones": {
  "bottom": { "kind": "dock", "items": ["pen"], "accepts": ["toggle"] },
  "right": { "kind": "rail", "items": [], "accepts": true }
}
```

An empty zone is `visible: false` with `entries: []`, like any empty zone. What an empty band looks like, and when to
show it (while something is being dragged, say), is up to your renderer.

### Dropping an option into a zone

The library draws no drop places and moves no item under the pointer. You do the dragging, and `canPlace(item, zone)`
tells you which zones may take what is being dragged.

<!-- example: layout-arrange/drop -->
```ts
let dragged: string | null = null
const zones = () => Array.from(host.querySelectorAll<HTMLElement>('[data-zone]'))

palette.addEventListener('dragstart', (e) => {
  dragged = (e.target as HTMLElement).dataset.item!
  e.dataTransfer!.setData('text/plain', dragged)
  // Light up the zones that will take it.
  for (const el of zones()) el.toggleAttribute('data-allowed', layout.canPlace(dragged, el.dataset.zone!))
})
palette.addEventListener('dragend', () => zones().forEach((el) => el.removeAttribute('data-allowed')))

const zoneAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-zone]')?.dataset.zone

host.addEventListener('dragover', (e) => {
  const zone = zoneAt(e)
  if (zone && dragged && layout.canPlace(dragged, zone)) e.preventDefault()      // the browser allows the drop
})
host.addEventListener('drop', (e) => {
  const zone = zoneAt(e)
  if (!zone || !dragged) return
  e.preventDefault()
  const end = layout.view().zones.find((z) => z.id === zone)!.entries.length
  if (layout.zoneOf(dragged)) layout.moveItem(dragged, zone, end)                 // it was in a zone already
  else layout.addItem(dragged, zone)
  zones().forEach((el) => el.removeAttribute('data-allowed'))
})
```
<!-- /example -->

`canPlace` is true when the zone is not hidden in this mode and width, accepts the item's type (an item it already holds
can always be reordered), can draw it, and the item is one that can be placed. `addItem`, `moveItem` and `removeItem` are
your application's own and are not limited by `accepts`.

### Moving, adding, removing

- `moveItem(item, zone, index)` moves an item that is already in a zone. `index` counts the zone's entries (separators
  and groups count) without the item itself.
- `addItem(item, zone, index?)` places an item that is in no button zone: an option that lives in a menu, or a `menu`
  item, drawn there as a [menu button](layout-menus.md). Without `index` it goes at the end.
- `removeItem(item, zone?)` takes it out of `zone`, or out of the button zone that holds it. Any item may go, including
  one your spec had put there. An emptied group goes with it, an active tool stops being active, and a menu opened from
  that button closes.
- `zoneOf(item)` is the button zone that holds it, or null.
- `resetItems(zone?)` puts back what the spec says, so an added item leaves.

All of them act in the current mode and width. `addItem`, `moveItem` and `removeItem` return false, and change nothing,
when it cannot be done.

### Separators and spacers

A person can also put two kinds of mark between the items of a zone. A separator is a thin line between two items of the same block. A spacer is the break between two blocks: it sets what follows apart from what precedes, and Mastok draws the two sides as separate blocks. Your renderer chooses how long the break is. It can draw a gap of a fixed size, or let the gap stretch so that everything after it is pushed to the far end of the bar. In the list of a zone a separator is written `"|"` and a spacer `"~"`, and the application can write both in its own JSON:

```json
"bottom": { "kind": "dock", "items": ["pen", "rubber", "~", "undo"], "accepts": true }
```

A spacer only makes sense in a zone, so it is refused in the items of a menu, in a menu bar and inside a group.

In the view, each entry of a zone says in `at` where it is in the zone's own list, and a mark is an entry of type `separator` or `spacer`. That list can be longer than what is shown, because an item hidden by its `when` and a trimmed separator stay in it, so use `at`, and not the position of the entry, when you call the methods below. A mark that the spec's list does not have at that place also says `placed: true`, which lets a renderer show that the person put it there. Your renderer draws a spacer as a gap. A fixed one has a width of its own, which you give as `spacer` in the metrics of `setItemExtents` so that `fit` counts it. A stretching one (`flex: 1` in a flex container) leaves that value at 0, and only shows when the zone has more room than its items.

Four methods change the marks, and like `addItem` they only work on a zone that accepts items:

- `addMark(mark, zone, index?)` puts a `'separator'` or a `'spacer'` at an index of the list, or at its end.
- `moveMark(zone, at, toZone, index)` moves the mark found at `at`. The index counts with the mark taken out, as for `moveItem`.
- `removeMark(zone, at)` takes a mark out. It can remove one that the application wrote as well as one the person added, and `resetItems(zone)` brings the application's marks back.
- `canPlaceMark(mark, zone)` says whether the zone can take one more mark, so that you can grey out a button.

Each returns `false` and changes nothing when it cannot be done: the zone does not accept items, there is no mark at `at`, the change would put two separators or two spacers side by side, or the zone already holds `MAX_ZONE_MARKS` marks. A marked list is part of the person's arrangement like any other change, so `items()`, `setItems()`, `snapshot()` and named arrangements all carry it.

The library does the dragging no more here than elsewhere: your renderer follows the pointer and calls these methods. In the example below, a new separator or spacer is dragged to its place in the dock (a click adds one too), items and marks are dragged along it, and a mark dragged out of it is removed. It uses pointer events, which a finger sends as well as a mouse; [HTML drag and drop](#dropping-an-option-into-a-zone) does not work on a touch screen.

<!-- example: layout-arrange/marks -->
```ts
import { createLayout, type LayoutMark, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['pen', 'rubber', 'undo'], accepts: true } },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    rubber: { type: 'tool', icon: 'eraser', label: 'Rubber' },
    undo: { type: 'action', icon: 'undo', label: 'Undo' },
  },
}

const layout = createLayout(host, spec, { actions: { undo: () => true } })
let dragged = false                                  // the last press moved: its click does not count

// The index of the dock's list under the pointer, or null away from the dock. It sets `data-drop` to show the place.
function landing(x: number, y: number, moving: HTMLElement, separator: boolean): number | null {
  host.querySelector('[data-drop]')?.removeAttribute('data-drop')
  const bar = host.querySelector('nav')!
  const box = bar.getBoundingClientRect()
  if (x < box.left || x > box.right || y < box.top - 16 || y > box.bottom + 16) return null
  const others = (Array.from(bar.children) as HTMLElement[]).filter((el) => el !== moving)
  let i = others.findIndex((el) => x < el.getBoundingClientRect().left + el.offsetWidth / 2)
  if (i < 0) i = others.length
  if (separator) i = Math.min(Math.max(i, 1), others.length - 1)   // a separator at either end is not shown
  others[Math.min(i, others.length - 1)].dataset.drop = i < others.length ? 'before' : 'after'
  return i < others.length ? Number(others[i].dataset.at) : 99     // past the end: the library clamps
}

// Pointer events, for a mouse and a finger alike (the CSS needs `touch-action: none` on what is dragged).
function draggable(el: HTMLElement, separator: boolean, drop: (index: number | null) => void) {
  el.onpointerdown = (down) => {
    if (down.button !== 0) return
    el.setPointerCapture(down.pointerId)             // the moves keep coming to `el`, wherever the pointer goes
    dragged = false
    let index: number | null = null
    el.onpointermove = (e) => {
      const x = e.clientX - down.clientX, y = e.clientY - down.clientY
      if (!(dragged ||= Math.hypot(x, y) > 6)) return
      el.dataset.dragged = ''
      el.style.translate = `${x}px ${y}px`
      index = landing(e.clientX, e.clientY, el, separator)
    }
    el.onpointerup = el.onpointercancel = (e) => {
      el.onpointermove = el.onpointerup = el.onpointercancel = null
      host.querySelector('[data-drop]')?.removeAttribute('data-drop')
      el.removeAttribute('data-dragged')
      el.style.translate = ''
      if (dragged && e.type === 'pointerup') drop(index)     // a method that answers false changes nothing
    }
  }
}

// `moveItem` and `moveMark` count the index without the thing that moves.
const without = (index: number, from: number) => (from < index ? index - 1 : index)

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item' && entry.type !== 'separator' && entry.type !== 'spacer') continue
      const el = bar.appendChild(document.createElement('button'))
      const at = entry.at!                           // a zone's entry always has its `at`
      el.dataset.at = String(at)
      if (entry.type === 'item') {
        el.textContent = entry.item.label
        layout.item(el, entry.item.id, zone.id)      // a tap still runs the item
        draggable(el, false, (to) => to !== null && layout.moveItem(entry.item.id, zone.id, without(to, at)))
      } else {
        el.dataset.mark = entry.type                 // style a line, or a gap
        el.setAttribute('aria-label', `Remove the ${entry.type}`)
        el.onclick = (e) => (e.detail === 0 || !dragged) && layout.removeMark(zone.id, at)
        draggable(el, entry.type === 'separator', (to) =>    // dragged out of the dock: removed
          to === null ? layout.removeMark(zone.id, at) : layout.moveMark(zone.id, at, zone.id, without(to, at)))
      }
    }
  }
  addSeparator.disabled = !layout.canPlaceMark('separator', 'bottom')
  addSpacer.disabled = !layout.canPlaceMark('spacer', 'bottom')
}
layout.subscribe(render)
render(layout.view())

// Drag a new mark to its place, or click: it goes between the last two items that have room for it.
for (const [control, mark] of [[addSeparator, 'separator'], [addSpacer, 'spacer']] as [HTMLButtonElement, LayoutMark][]) {
  draggable(control, mark === 'separator', (to) => to !== null && layout.addMark(mark, 'bottom', to))
  control.onclick = (e) => {
    if (e.detail !== 0 && dragged) return
    const entries = layout.view().zones[0].entries
    for (let i = entries.length - 1; i > 0; i--) {
      if (entries[i].type === 'item' && entries[i - 1].type === 'item' && layout.addMark(mark, 'bottom', entries[i].at)) break
    }
  }
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout, MLayoutMark } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['pen', 'rubber', 'undo'], accepts: true } },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    rubber: { type: 'tool', icon: 'eraser', label: 'Rubber' },
    undo: { type: 'action', icon: 'undo', label: 'Undo' },
  },
}

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec, { actions: { undo: () => true } }) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 180px">
    <template v-if="layout">
      <!-- `arrange`: marks are picked up, moved, and removed when dragged out of the dock -->
      <MLayout :layout="layout" arrange />
      <!-- the two sources of new marks: drag one into the dock, or press it -->
      <div style="position: relative; display: flex; gap: 8px; padding: 10px">
        <MLayoutMark mark="separator" :layout="layout" />
        <MLayoutMark mark="spacer" :layout="layout" />
      </div>
    </template>
  </div>
</template>
```

</details>
<!-- /example -->

The view never shows a separator first, last or next to another one. A separator that a person puts at an edge is therefore kept in the list and appears once something is shown on both sides of it. A spacer may be first or last, so the break stands at that end of the bar; a stretching one placed first pushes everything to the far end. Two spacers in a row are drawn as one, and a zone that holds nothing but marks is shown as empty.

### Keeping it for next time

Moves, folded zones, active tools, sheet stops and the mode are one JSON object, `snapshot()`, which `restore()` reads
back.

<!-- example: layout-arrange/save -->
```ts
const KEY = 'app.layout.v1'

try {
  const saved = localStorage.getItem(KEY)
  if (saved) layout.restore(JSON.parse(saved))     // unknown ids are ignored
} catch { /* unreadable: keep the layout as written */ }

let last = ''
layout.subscribe(() => {
  const next = JSON.stringify(layout.snapshot())   // { v, mode, collapsed, tools, detents, overrides }
  if (next !== last) localStorage.setItem(KEY, (last = next))
})

layout.moveItem('layers', 'bottom', 2)             // the user's own arrangement
layout.resetItems('bottom')                        // one zone back to the spec; no argument: all
```
<!-- /example -->

`restore()` ignores zones, items and modes it does not know, so a saved arrangement survives a new version of your app.

To keep only where the items are, without the rest, use `items()` and `setItems(moves)`. `setItems` replaces the moves,
cleans them as `restore()` does and touches nothing else, and `cleanItems(moves)` cleans without applying.
`subscribeItems(fn)` is called after every change of the moves, even one that shows nothing now. The moves are kept per
mode and per screen width, and a move that only says what the spec already says is not kept.

### Named arrangements

Someone may want one set of tools for sketching and another for finishing. `createArrangements(layout, options?)` keeps
several under names. Only the places of the items are kept, in every mode and width: the mode, folded zones and tools stay
where they are.

<!-- example: layout-arrange/named -->
```ts
import { createArrangements } from 'gesture-os/layout'

const KEY = 'app.arrangements.v1'
const read = (): unknown => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
const arrangements = createArrangements(layout, { initial: read() })

function render() {
  const { list: all, draft, active } = arrangements.state()
  localStorage.setItem(KEY, JSON.stringify(arrangements.toJSON()))
  list.replaceChildren(...all.map(({ id, name }) => {
    const button = document.createElement('button')
    button.textContent = active?.id === id && active.changed ? `${name} *` : name
    button.setAttribute('aria-pressed', String(active?.id === id))
    button.onclick = () => arrangements.choose(id)      // moves saved nowhere become the draft
    return button
  }))
  const current = all.find((a) => a.id === active?.id)
  updateButton.disabled = !active?.changed || !!current?.preset
  removeButton.disabled = !current || !!current.preset
  draftButton.disabled = !draft
}
arrangements.subscribe(render)
render()

saveButton.onclick = () => arrangements.save()                              // "Arrangement 1", 2…
updateButton.onclick = () => arrangements.update(arrangements.state().active!.id)
removeButton.onclick = () => arrangements.remove(arrangements.state().active!.id)
draftButton.onclick = () => arrangements.choose(null)                       // back to the unsaved one
```
<!-- /example -->

The person can try another arrangement without losing what they were doing. When what is on screen is saved nowhere, it
is set aside as the draft, and `choose(null)` brings it back. Choosing a second saved one keeps that draft.

Your JSON may bring ready-made arrangements. They are listed first, with `preset: true`, and cannot be updated, renamed
or removed.

```json
"arrangements": {
  "sculpt": { "label": { "en": "Sculpt", "fr": "Sculpture" }, "zones": { "left": ["brush", "smooth"], "bottom": ["undo", "redo"] } }
}
```

A preset names the items of some button zones. The other zones keep theirs, minus those. It applies to the default
context (no mode, wide), so choosing it drops the moves of the other modes.

### In Vue

`useArrangements(arrangements)` gives the state as a ref, and stops following when the component goes. Your application
creates the arrangements and owns them.

<!-- example: layout-arrange/vue -->
```ts
import { createApp, defineComponent, h } from 'vue'
import { createArrangements } from 'gesture-os/layout'
import { useArrangements } from 'gesture-os/layout/vue'

const arrangements = createArrangements(layout)        // yours: the composable only reads it

const Menu = defineComponent({
  setup() {
    const state = useArrangements(arrangements)        // a ref, updated on every change
    return () => h('div', [
      ...state.value.list.map((a) => h('button', {
        key: a.id,
        'aria-pressed': state.value.active?.id === a.id,
        onClick: () => arrangements.choose(a.id),
      }, a.name)),
      h('button', { onClick: () => arrangements.save() }, 'Save'),
    ])
  },
})

createApp(Menu).mount(menuEl)
```
<!-- /example -->

## Complete example

Options to pin, a rail that takes them, a preset, saved arrangements, and everything kept between visits.

<!-- example: layout-arrange/complete -->
```ts
import { createArrangements, createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['pen', 'file'] },
    right: { kind: 'rail', items: ['undo'], accepts: true },
  },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    file: { type: 'menu', icon: 'folder', label: 'File', items: ['export', 'grid', 'undo'] },
    export: { type: 'action', icon: 'download', label: 'Export' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
  },
  arrangements: { drawing: { label: 'Drawing', zones: { right: ['undo', 'grid'] } } },   // a preset
}
const PINNABLE = ['export', 'grid', 'undo']

const layout = createLayout(host, spec)
const read = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
layout.setItems(read('app.items'))                                    // where the user left things
layout.subscribeItems(() => localStorage.setItem('app.items', JSON.stringify(layout.items())))
const arrangements = createArrangements(layout, { initial: read('app.arrangements') })

const make = (parent: HTMLElement, text: string) => {
  const button = parent.appendChild(document.createElement('button'))
  button.textContent = text
  return button
}

function renderZones(view: LayoutView) {
  host.replaceChildren()
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      layout.item(make(bar, entry.item.label), entry.item.id, zone.id)
    }
  }
  options.replaceChildren()
  for (const id of PINNABLE) {
    const zone = layout.zoneOf(id)
    const button = make(options, `${zone ? 'Unpin' : 'Pin'} ${layout.item(id)!.label}`)
    button.disabled = !zone && !layout.canPlace(id, 'right')
    button.onclick = () => zone ? layout.removeItem(id) : layout.addItem(id, 'right')
  }
}

function renderSaved() {
  const { list, draft, active } = arrangements.state()
  localStorage.setItem('app.arrangements', JSON.stringify(arrangements.toJSON()))
  saved.replaceChildren()
  for (const { id, name } of list) {
    const button = make(saved, name)
    button.setAttribute('aria-pressed', String(active?.id === id))
    button.onclick = () => arrangements.choose(id)
  }
  make(saved, 'Save').onclick = () => arrangements.save()
  const back = make(saved, 'Unsaved')
  back.disabled = !draft
  back.onclick = () => arrangements.choose(null)
}

layout.subscribe(renderZones)
arrangements.subscribe(renderSaved)
renderZones(layout.view())
renderSaved()
```
<!-- /example -->

```css
#host { position: relative; height: 320px; }
[data-zone="bottom"] { position: absolute; bottom: 8px; left: 50%; translate: -50% 0; }
[data-zone="right"] { position: absolute; right: 8px; top: 8px; display: grid; }
[aria-pressed="true"] { outline: 2px solid; }
```

Two things are stored here. `items()` is where the person left things, so a reload shows the same screen, and
`toJSON()` is the list of saved arrangements.

## With Mastok

`<MLayout arrange>` lets the person drag items between zones, `MLayoutPin` is the pin button on an option, and
`MLayoutArrangements` lists, saves and renames the named arrangements. These arrive with the next Mastok release
candidate.

## Reference

| Name | What it does |
| --- | --- |
| `zones.<id>.accepts` | `true` or a list of item types; `dock`, `rail`, `strip` and `launcher` only |
| `ZoneView.accepts` | whether the zone accepts, in the current width |
| `arrangements` (in the JSON) | ready-made arrangements: `{ "<key>": { "label", "zones": { "<zone>": [refs] } } }` |
| `canPlace(item, zone)` | may the person put this item there |
| `addItem`, `moveItem`, `removeItem`, `zoneOf`, `resetItems` | change and read where items are |
| `addMark`, `moveMark`, `removeMark`, `canPlaceMark` | the person's [separators and spacers](#separators-and-spacers) |
| `items()`, `setItems(moves)`, `cleanItems(moves)`, `subscribeItems(fn)` | the moves alone |
| `snapshot()`, `restore(data)` | the moves with the mode, folded zones, tools and sheet stops |
| `createArrangements(layout, { initial?, nameOf? })` | named arrangements |
| `useArrangements(arrangements)` | their state as a Vue ref |

| `Arrangements` | |
| --- | --- |
| `state()` | `{ list, current, draft, active }`. `current`: the last one chosen or saved. `active`: `{ id, name, changed }` of the current one, else of the first that equals the screen, else null |
| `subscribe(fn)` | called after each change of the state; returns a function that stops it |
| `save(name?)` | saves what is on screen and returns its id. A taken name gets a number (`"Work 2"`); without a name, `nameOf(n)` (`"Arrangement 1"`) |
| `update(id)`, `rename(id, name)` | overwrite it with the screen; rename it |
| `remove(id)`, `insert(arrangement, index)` | `remove` returns `{ arrangement, index }`, which `insert` takes to undo |
| `choose(id)` | applies it; `choose(null)` brings the draft back |
| `toJSON()` | `{ v: 1, list, current, draft }` of the saved ones: store it and give it back as `options.initial` |
| `destroy()` | stops following the layout |

`initial` is read leniently: entries that make no sense are skipped, and items that no longer exist are forgotten.

## Rules and limits

- A `header`, a `note`, an `inline` menu and an item with an `input` cannot be placed. Neither can the entries of a
  `provider`, which are not items of your spec.
- An item without an icon may be placed in an accepting zone, where `ItemView.icon` is `''`: draw its `short` name, else
  its `label`. A menu bar takes `menu` items only, and any other zone refuses an item without an icon. An item written in
  a zone of the JSON still needs one.
- A `panels` or `sheet` zone takes `panel` items only. A panel's button and its window are two separate placements.
- In an accepting zone, an item the person put there stays while its `show` does not hold: it is drawn greyed, does
  nothing and is not in `bindings()`. The zone's own items still disappear, as everywhere else.
- A zone has no target, so `target` reads empty in the conditions of its items, unless your own state has a `target` key.
- A tap on a placed item that nothing else takes runs its `command` with its `args`, as the same entry does in a menu.
- No item says whether it may be pinned: offer what you want, `canPlace` only looks at the zone and the type.
- A preset cannot list the same item twice, name a window zone, or put something other than a menu in a menu bar.
  `checkLayout` reports each of these.

---

[← Menu bars and menu buttons](layout-menus.md) · [Docs home](README.md) · [Handoff →](handoff.md)
