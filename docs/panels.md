<div align="center">

<img src="media/brand/icons/panels.svg" width="72" alt="" />

# Panels

**Floating windows over a map, a canvas or a dashboard: drag, collapse, resize, pin, remember. Headless: your markup, your CSS.**

<code>import { createPanels, localStorageStore } from 'gesture-os/panels'</code>

[Minimal](#minimal) · [Vue](#vue) · [Sizes](#sizes) · [Saving](#persistence) · [Placement](#automatic-placement) · [Obstacles](#obstacles) · [Escape](#escape-collapse-then-close) · [Commands](#panel-commands) · [Snapshot](#snapshot) · [Leaving the host](#leaving-the-host) · [Complete](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Config](#config) · [API](#api-reference) · [Rules](#rules-and-limits)

</div>

---

<p align="center">
  <img src="media/panels.png" width="68%" alt="Floating panels over a map" />
  <img src="media/panels-phone.png" width="22%" alt="The same panels on a phone" />
</p>

Panels turns your elements into floating windows over a map, a canvas or a dashboard: it moves and sizes them inside their
parent (the host), places unpositioned ones apart, remembers the layout and reports state as `data-gos-*` attributes. It
draws nothing: markup and CSS are yours, or a skin such as Mastok's `MFloat`.

> [!TIP]
> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/panels/`.

## Minimal

One element with a title bar, inside a parent that has a size:

```html
<div style="position: relative; height: 480px">
  <section class="panel" id="logs">
    <header class="bar">Logs</header>
    <div class="body">…</div>
  </section>
</div>
```

```css
.panel { position: absolute; top: 0; left: 0; }
.panel:not([data-gos-ready]) { visibility: hidden }      /* no flash before the first measure */
.panel:not([data-gos-visible]) { display: none }
.panel[data-gos-collapsed] .body { display: none }
.panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }
```

<!-- example: panels/minimal -->
```ts
import { createPanels } from 'gesture-os/panels'

const panels = createPanels()
const logs = panels.define({ id: 'logs', width: 280 })

const root = document.querySelector<HTMLElement>('#logs')!
logs.mount({ root, bar: root.querySelector<HTMLElement>('.bar')! })    // the panel stays inside root's parent
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
</script>

<template>
  <div style="position: relative; height: 480px">            <!-- the area the panel floats in -->
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

The bar now drags the panel, a double tap on it collapses, and the arrows move it. `MFloat` needs no CSS of yours, only
`providePanels()`.

## Step by step

### Vue

Call `providePanels()` **once, in the root component**. Every `usePanel()`, `usePanels()` and `MFloat` below shares that
controller: one layout, one store, one stacking order. Without it they throw
`gesture-os/panels/vue: call providePanels() in an ancestor first`.

<!-- example: panels/vue -->
```ts
// main.ts or App.vue's setup: the root component, once
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'

const panels = providePanels({ store: localStorageStore('app.panels.v1'), autosave: false })
panels.on('dirty', (dirty) => console.info('unsaved layout', dirty))   // the root uses what is returned
```
<details>
<summary>With Mastok</summary>

```vue
<!-- App.vue: the root component -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatObstacle, vFloatOpener } from 'mastok'

// once. usePanels() is for components below this one: here, use what providePanels returns
const panels = providePanels({ store: localStorageStore('app.panels.v1'), autosave: false })

const version = shallowRef(0)
panels.on('change', () => { version.value++ })
const dirty = shallowRef(false)
panels.on('dirty', (d) => { dirty.value = d })
const list = computed(() => (version.value, panels.list().map((p) => p.id)))
</script>

<template>
  <div style="position: relative; height: 480px">
    <nav v-float-obstacle>
      <button v-for="id in list" :key="id" v-float-opener="id" @click="panels.get(id)?.toggle()">{{ id }}</button>
      <button :disabled="!dirty" @click="panels.save()">Save</button>
    </nav>
    <MFloat id="logs" title="Logs" scrollable>…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

Then any component below uses the composables:

<!-- example: panels/vue-child -->
```ts
import { ref } from 'vue'
import { usePanel, usePanelObstacle, usePanelOpener, usePanels } from 'gesture-os/panels/vue'

// a panel component, anywhere below the root
const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const grip = ref<HTMLElement | null>(null)
const { panel, state } = usePanel({ id: 'logs', width: 280, resize: 'xy' }, { root, bar, resize: grip })
// <section v-if="state.visible" ref="root" class="panel">
//   <header ref="bar" class="bar">Logs <button @click="panel.hide()">×</button></header>
//   <div class="body"><slot /></div>
//   <button v-if="!state.pinned" ref="grip" class="grip" aria-label="Resize" />
// </section>

// a toolbar, also below the root
const { panels, dirty, canRearrange, list } = usePanels()   // dirty, canRearrange and list are refs
usePanelObstacle(toolbar)                                   // or v-panel-obstacle="{ gap: 12 }"
usePanelOpener(logsButton, 'logs')                          // or v-panel-opener="'logs'"
// <button v-for="p in list" :key="p.id" @click="panels.get(p.id)?.toggle()">{{ p.id }}</button>
// <button :disabled="!dirty" @click="panels.save()">Save</button>
// <button :disabled="!canRearrange" @click="panels.rearrange()">Rearrange</button>
```
<!-- /example -->

- A component does not see its own `provide`: the root uses the controller `providePanels()` returns, not `usePanels()`.
- `v-panel-obstacle`, `v-panel-opener` and their composables need no provider.
- A second `providePanels()` lower down is a separate controller for a second host. It is destroyed with its component.
- `v-if` on a panel's root is fine. Swapping the `bar`, `resize` or `content` refs does not remount it. The id is fixed.

### Sizes

A grip resizes the panel. `resize: 'xy'` lets it set the height too, and `minWidth: 'content'` stops it before anything
is cut off.

<!-- example: panels/sizes -->
```ts
const inspector = panels.define({
  id: 'inspector',
  width: 320,
  resize: 'xy',                                             // 'x' is the default, 'none' removes resizing
  minWidth: 'content',                                      // as narrow as it goes with nothing cut off
  defaultPosition: { anchor: 'top-right', x: 8, y: 8 },
})
inspector.mount({ root, bar, resize: grip, content: body })

wider.onclick = () => inspector.grow(40)
inspector.on('change', ({ canGrow }) => { wider.disabled = !canGrow.right })
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
const inspector = useTemplateRef<InstanceType<typeof MFloat>>('inspector')
</script>

<template>
  <div style="position: relative; height: 480px">
    <!-- `scrollable`: the grip sets the height too. `min-width` is 'content' unless you say otherwise -->
    <MFloat ref="inspector" id="inspector" title="Inspector" side="r" :width="320" scrollable>
      <button :disabled="!inspector?.state.canGrow.right" @click="inspector?.panel.grow(40)">Wider</button>
    </MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

- A panel is never wider than its host: its `width`, stored widths, resizes and `minWidth` are capped, and the
  `min-content` floor is dropped when the content cannot fit. A width that only your CSS sets is left to your CSS. Give headers `min-width: 0` and an ellipsis.
- `'xy'` changes the height only after `resizeHeightPx` of vertical travel.
- A collapsed panel resizes in width only and keeps its stored height. Keep the grip visible then; hide it when pinned.
- `state.canGrow` (`{ right, bottom }`) tells whether it can still grow, to grey a button.

**Measuring the content** takes about ten measurements in one frame, so the widths are cached per panel. A content
change (mutation, image load, `update()` of bar or content, collapse, show) drops them, and they are measured at the next
`ResizeObserver` callback, or once when a running gesture ends: a panel that changes every frame without changing size
costs no layout. Call `panels.relayout()` after a font or stylesheet arrives. Without `MutationObserver` nothing is cached.

### Driving a panel from code

`define()` returns the panel. Everything the title bar does is also a method.

<!-- example: panels/control -->
```ts
closeButton.onclick = () => logs.hide()
openButton.onclick = () => {
  logs.show()                                               // shows it, on top of the others
  logs.bringToFront()                                       // for when it was already shown
}
pinButton.onclick = () => logs.pin()                        // toggles; pin(true) sets

logs.on('change', ({ pinned, collapsed }) => {
  pinButton.setAttribute('aria-pressed', String(pinned))
  status.textContent = collapsed ? 'collapsed' : 'open'
})

logs.moveTo(100, 40)                                        // kept inside the host
logs.collapse(false)
logs.setOpacity(0.8)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
const logs = useTemplateRef<InstanceType<typeof MFloat>>('logs')
const open = ref(true)                                      // false while collapsed

function show() {
  logs.value?.panel.show()
  logs.value?.panel.bringToFront()
}
function park() {
  logs.value?.panel.moveTo(100, 40)
}
</script>

<template>
  <button @click="show">Logs</button>
  <button @click="park">Move to the corner</button>
  <div style="position: relative; height: 480px">
    <!-- the pin, collapse, opacity and close buttons are built in -->
    <MFloat ref="logs" id="logs" title="Logs" :subtitle="open ? 'open' : 'collapsed'" v-model:open="open">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

| Methods | |
| --- | --- |
| `moveTo` · `moveBy` · `resizeTo` · `grow` | Position and size, held by the host and the obstacles. |
| `resetPosition` · `resetSize` | Back to automatic placement, to the default size. |
| `collapse` · `pin` | Toggle; pass `true` or `false` to set. |
| `show` · `hide` · `toggle` · `bringToFront` · `setOpacity` · `update` | Visibility, stacking, opacity, definition. |

`pin` locks the person's gestures; `moveTo` and `resizeTo` from code still work.

### Persistence

Without a store the layout lasts as long as the page. With one, it is saved after each gesture, or only on
`panels.save()` with `autosave: false`: the changes then stay a draft that `revert()` drops.

<!-- example: panels/persistence -->
```ts
import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  scope: `map:${mapId}`,                                    // one layout per map. Default 'default'
  autosave: false,                                          // the default, true, saves after each gesture
})

panels.on('dirty', (dirty) => {
  saveButton.disabled = !dirty
  revertButton.disabled = !dirty
})
saveButton.onclick = async () => {
  const outcome = await panels.save()                       // 'saved' | 'offline' | 'nothing'
  if (outcome === 'offline') status.textContent = 'The layout could not be saved'
}
revertButton.onclick = () => panels.revert()                // back to the saved layout
await panels.ready                                          // the store has answered, or failed
```
<details>
<summary>With Mastok</summary>

```vue
<!-- App.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const props = defineProps<{ mapId: string }>()
const panels = providePanels({
  store: localStorageStore('app.panels.v1'),
  scope: `map:${props.mapId}`,
  autosave: false,
})
const dirty = ref(false)
panels.on('dirty', (d) => { dirty.value = d })
</script>

<template>
  <button :disabled="!dirty" @click="panels.save()">Save</button>
  <button :disabled="!dirty" @click="panels.revert()">Revert</button>
  <div style="position: relative; height: 480px">
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

| Store | Use |
| --- | --- |
| `localStorageStore(key)` | `{ [scope]: { [id]: layout } }` under one key. `{ layout: 'flat' }` reads and writes `{ [id]: layout }`, for older caches. |
| `layeredStore(cache, remote, { retryMs })` | An instant local cache in front of an authoritative server. |
| Your own | `PanelStore`: `load(scope)`, `save(scope, changed)` → `'saved' \| 'offline'`, optional `loadCached` and `onSynced`. |

A server behind a local cache:

<!-- example: panels/server-store -->
```ts
import { createPanels, layeredStore, localStorageStore, type PanelStore } from 'gesture-os/panels'

const server: PanelStore = {
  async load(scope) {
    const res = await fetch(`/layouts/${scope}`)
    if (!res.ok) throw new Error(`load: ${res.status}`)     // the local copy is used instead
    return res.json()
  },
  async save(scope, changed) {                              // only the panels that changed
    const res = await fetch(`/layouts/${scope}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(changed),
    })
    return res.ok ? 'saved' : 'offline'                     // 'offline': sent again later
  },
}

const panels = createPanels({
  store: layeredStore(localStorageStore('app.panels.v1'), server),
})
```
<!-- /example -->

- Unsent saves are retried every `retryMs` (10 s) and win over the server's answer at load; a failed load uses the cache.
- A change made before the store answered is kept. `localStorageStore` answers `'offline'` if it cannot write.

### Automatic placement

A panel nobody positioned (`state.auto`) takes its `defaultPosition` if free, else the nearest free place; when nothing
fits, panels cascade by `cascadePx` so every title bar stays reachable.

<!-- example: panels/placement -->
```ts
import { createPanels } from 'gesture-os/panels'

let toolbarShown = true
const panels = createPanels({
  // the strip on the right is kept free of automatically placed panels
  keepOut: (area) => toolbarShown ? [{ x: area.width - 56, y: 0, width: 56, height: area.height }] : [],
})
panels.setHost(host)

panels.define({ id: 'layers', width: 220, arrangeOrder: 0 }).mount(markup('layers'))   // placed first
panels.define({ id: 'logs', width: 280, arrangeOrder: 1 }).mount(markup('logs'))       // the same corner: goes beside

toolbarToggle.onclick = () => {
  toolbarShown = !toolbarShown
  panels.relayout()                                         // reads keepOut again
}
arrangeButton.onclick = () => panels.rearrange()            // forgets the places the person chose
panels.on('change', () => { arrangeButton.disabled = !panels.canRearrange })
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const toolbarShown = ref(true)
const panels = providePanels({
  keepOut: (area) => toolbarShown.value ? [{ x: area.width - 56, y: 0, width: 56, height: area.height }] : [],
})
const canRearrange = ref(false)
panels.on('change', () => { canRearrange.value = panels.canRearrange })

function toggleToolbar() {
  toolbarShown.value = !toolbarShown.value
  panels.relayout()
}
</script>

<template>
  <button @click="toggleToolbar">Toolbar</button>
  <button :disabled="!canRearrange" @click="panels.rearrange()">Rearrange</button>
  <div style="position: relative; height: 480px">
    <MFloat id="layers" title="Layers" :width="220" :arrange-order="0">…</MFloat>
    <MFloat id="logs" title="Logs" :arrange-order="1">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

- `relayout()` re-measures, re-reads `keepOut` and places automatic panels again. It never moves a chosen place (beyond
  holding it in the host).
- `rearrange()` forgets the chosen places; `revert()` undoes it.

### Obstacles

`keepOut` only steers automatic placement: a person can still drop a panel over it. An **obstacle** is never covered,
wherever the panel was put, and panels stick to it.

<!-- example: panels/obstacles -->
```ts
import { markObstacle } from 'gesture-os/panels'

const unmark = markObstacle(toolbar)                        // every controller, present and future
const stop = panels.trackObstacle('drawer', drawer, {       // this controller only
  gap: 12,                                                  // px kept around it. Default 8
  snap: false,                                              // a dropped panel does not stick to it
  pass: false,                                              // a wall: a drag cannot push a panel behind it
})
panels.setObstacle('legend', { x: 16, y: 400, width: 220, height: 64 })   // a rectangle of the host, no element

/** When the toolbar, the drawer and the legend go away. */
export function removeObstacles() {
  unmark()
  stop()
  panels.setObstacle('legend', null)
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatObstacle } from 'mastok'

providePanels()
const drawerOpen = ref(false)
</script>

<template>
  <div style="position: relative; height: 480px">
    <nav class="toolbar" v-float-obstacle>
      <button @click="drawerOpen = !drawerOpen">Drawer</button>
    </nav>
    <aside v-if="drawerOpen" v-float-obstacle="{ gap: 12, snap: false, pass: false }">…</aside>
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>

<style>
.toolbar { position: absolute; top: 0; left: 0; right: 0; height: 48px; z-index: 100; }
aside { position: absolute; top: 48px; right: 0; bottom: 0; width: 220px; z-index: 100; }
</style>
```

</details>
<!-- /example -->

In Vue without Mastok, use `v-panel-obstacle` (8 px gap, magnet on), `v-panel-obstacle="{ gap: 12, snap: false }"`, or
a boolean: `false` means not an obstacle now.

- **Never covered.** A panel that would cover one is shown at the nearest free place, `gap` px away, or where it covers
  least if none is free. The chosen place is kept and comes back when the obstacle leaves.
- **Dragging** slides along it; keys and resizes stop at it, with a refusal (`reason: 'obstacle'`).
- **Going behind.** A drag pushed more than `pass` px into it (gap included, default 48) goes behind. At least 48 px of
  its top 24 px stay uncovered, else it waits beside the obstacle. Dropped there, the panel stays behind (`state.behind`, saved) and obstacles leave it alone
  until it no longer covers any, or `resetPosition()`. `pass: false` makes a wall: the drag goes round, or crosses once
  the far side is nearer. Stack obstacles above the panels with your
  own `z-index`.
- **Magnet.** Dropped within 16 px (or `moveTo(…, { snap: true })`), a panel sticks `gap` px away and lines up with the
  obstacle's edges or centre. `snap: false` turns it off.
- **Followed elements** (their border box) are measured again on size, `style`, `class` or `hidden` changes, transitions, animations and
  window resizes. Hidden or detached ones do not count. After a move that changes no size (an ancestor's), call
  `relayout()`.

### Escape: collapse, then close

Escape pressed **twice** quickly folds every panel to its title bar; a **third** press closes those the app can open
again. The first press is left to the app (cancel a drag, close a menu).

| Presses | Effect |
| --- | --- |
| 1 | Nothing here. |
| 2 within `escapeMs` (400) | `collapseAll()`: every mounted, shown, expanded panel collapses, pinned ones too, except `collapsible: false`. |
| 3 | `hideReopenable()`: every mounted, shown panel that can be opened again closes, collapsed or not. |
| 4 and more | Nothing. After a pause longer than `escapeMs`, the count starts over. |

<!-- example: panels/escape -->
```ts
import { createPanels, markOpener } from 'gesture-os/panels'

const panels = createPanels({
  escape: () => !document.querySelector('dialog[open]'),    // not while a dialog is open
})
panels.define({ id: 'layers' })                             // can be closed: it has an opener, below
panels.define({ id: 'logs', reopenable: true })             // can be closed: the app says so
panels.define({ id: 'alerts', collapsible: false })         // never collapsed, never closed

const unmark = markOpener(layersButton, 'layers')           // unmark() when the button goes away
layersButton.onclick = () => panels.get('layers')?.show()   // the mark does not wire the click

panels.on('dismissed', ({ action, ids, source }) => {
  console.info(source, action === 'collapse' ? 'collapsed' : 'closed', ids)
})
foldButton.onclick = () => panels.collapseAll()             // the same as two Escape presses
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatOpener } from 'mastok'

const panels = providePanels({ escape: () => !document.querySelector('dialog[open]') })
const layers = useTemplateRef<InstanceType<typeof MFloat>>('layers')
const hint = ref('')
</script>

<template>
  <button v-float-opener="'layers'" @click="layers?.panel.show()">Layers</button>
  <button @click="panels.collapseAll()">Fold all</button>
  <p role="status">{{ hint }}</p>
  <div style="position: relative; height: 480px">
    <!-- @close: the ✕, or the third Escape -->
    <MFloat ref="layers" id="layers" title="Layers" @close="hint = 'Layers is behind its button'">…</MFloat>
    <MFloat id="logs" title="Logs" reopenable>…</MFloat>
    <MFloat id="alerts" title="Alerts" :collapsible="false">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

- A panel **can be opened again** if it is `reopenable: true` or an element marked as its opener (`markOpener`,
  `v-panel-opener="'layers'"`) is in the document. The mark does not wire the click.
- Only bare presses count: no modifier or auto-repeat, not in a field. A press a menu stops still counts.
  A panel that is not mounted keeps its state.
- `escape: false` turns it off, a function filters presses, the config's `escapeMs: null` turns it off everywhere.
- `dismissed` gives `{ action: 'collapse' | 'hide', ids, source: 'escape' | 'api' }`, ids from the top of the stack.
  `MFloat` emits `close` for each window closed this way.

### Refused requests

A move, resize or grow cut short (host edge, `maxSize`, minimum size, obstacle) is reported, so the app can show why
nothing moved. It changes nothing in what is allowed.

<!-- example: panels/refused -->
```ts
const towards: Record<PanelEdge, string> = { left: '-4px 0', right: '4px 0', top: '0 -4px', bottom: '0 4px' }

panels.on('refused', ({ id, edge, reason, fresh }) => {
  if (!fresh) return                                        // a drag still held against the same side
  // `translate` adds to the `transform` the panel is placed with
  rootOf(id).animate([{ translate: '0 0' }, { translate: towards[edge] }, { translate: '0 0' }], 220)
  console.info(`${id} stopped on the ${edge}: ${reason}`)
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import type { PanelRefusal } from 'gesture-os/panels'
import { MFloat } from 'mastok'

providePanels()
const message = ref('')
const report = (r: PanelRefusal) => { message.value = `Stopped on the ${r.edge}: ${r.reason}` }
</script>

<template>
  <p role="status">{{ message }}</p>
  <div style="position: relative; height: 480px">
    <!-- the bump and the tinted edge are built in; @refused is for anything more -->
    <MFloat id="logs" title="Logs" @refused="report">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

| Field | Values |
| --- | --- |
| `id` | The panel. |
| `kind` | `move`, `resize` (an absolute size), `grow` (a relative step: `panel.grow`, the grip's arrows). |
| `edge` | `left`, `top`, `right`, `bottom`: the side that was pushed. |
| `reason` | `edge` (the host, margin included), `max` (`maxSize`), `min` (config, `minWidth`, content), `obstacle`. |
| `source` | `pointer`, `key`, `api`. |
| `requested` · `granted` | Pixels asked and given along that axis. |
| `fresh` | `true` on the first refusal of a contact (a held drag then reports `false`); always `true` for keys and calls. |

One event per refused axis: a move into a corner reports `left` and `top`.

### Panel commands

`panelCommands` registers [commands](commands.md) for keyboard shortcuts, voice, hands or an AI agent. It returns a
function that unregisters them. There are no default bindings.

<!-- example: panels/commands -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { panelCommands } from 'gesture-os/panels'

const os = createCommands({
  bindings: {                                               // there are no default ones
    'panel.pin': ['key:Alt+L'],
    'panel.collapse': ['key:Alt+C'],
    'panel.close': ['key:Alt+W'],
  },
})
const unregister = panelCommands(panels, os)                // panelCommands(panels, os, { prefix: 'window' })
attachKeys(window, os)

os.run('panel.open', { id: 'logs' })                        // by id
os.run('panel.collapse')                                    // without one: the panel on top
os.run('panels.save')
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onUnmounted } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { panelCommands } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const panels = providePanels()
const os = createCommands({
  bindings: { 'panel.pin': ['key:Alt+L'], 'panel.collapse': ['key:Alt+C'], 'panel.close': ['key:Alt+W'] },
})
const unregister = panelCommands(panels, os)
const detach = attachKeys(window, os)
onUnmounted(() => {
  detach()
  unregister()
})
</script>

<template>
  <button @click="os.run('panel.open', { id: 'logs' })">Logs</button>
  <div style="position: relative; height: 480px">
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

| Command | Effect |
| --- | --- |
| `panel.pin` · `panel.collapse` | Toggle, or set with `{ on: true \| false }`. |
| `panel.close` · `panel.open` · `panel.toggle` | Hide; show and bring to front; toggle. |
| `panel.reset` | Reset position and size. |
| `panel.opacity` (value) | Range `[minOpacity, 1]`, on the active panel. A slider: `os.grab('panel.opacity', 'slider')`. |
| `panels.save` · `panels.revert` · `panels.rearrange` | The toolbar actions. |
| `panels.collapse` · `panels.close` | What the second and third Escape do. |

A command acts on `args.id`, else on the active panel (`activePanel`: the visible one highest in the stack).

### Snapshot

`snapshot()` captures the whole arrangement as plain JSON and `restore()` applies it, here or on another screen.

<!-- example: panels/snapshot -->
```ts
keepButton.onclick = () => {
  localStorage.setItem('view.review', JSON.stringify(panels.snapshot()))
}
applyButton.onclick = () => {
  const saved = localStorage.getItem('view.review')
  if (saved) panels.restore(JSON.parse(saved))              // anything that is not a snapshot is ignored
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const panels = providePanels()

function keep() {
  localStorage.setItem('view.review', JSON.stringify(panels.snapshot()))
}
function apply() {
  const saved = localStorage.getItem('view.review')
  if (saved) panels.restore(JSON.parse(saved))
}
</script>

<template>
  <button @click="keep">Keep this arrangement</button>
  <button @click="apply">Put it back</button>
  <div style="position: relative; height: 480px">
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

- It is `{ v: 1, host, panels }`: each panel's layout as displayed, its `order`, and `fx` / `fy`, its position as a share
  (0..1) of its travel in the host, so a panel flush right stays flush right on another size. Both are `null` for an
  automatic position or an unknown size.
- `restore` never throws and ignores what it does not recognise. It is a change like a person's (events, `dirty`,
  autosave, no `refused`) and applies the stacking order.
- A panel not defined or measured yet takes its entry when it is. Unlisted panels are left alone.

[Handoff](handoff.md) sends the same snapshot with a view: `createHandoff({ panels })`.

### Leaving the host

A panel in a window of a [free page](space.md) can, with `place`, be pulled by its bar past the edge and become an element
of the page, then be pulled back. The gesture and thresholds are those of
[a zone that leaves its window](space.md#detaching-a-zone-from-its-window), through the application's `ctx.place`
([`gesture-os/apps`](apps.md#places-a-zone-of-the-applications-layout)). Without a place nothing changes.

<!-- example: panels/leaving -->
```ts
import { createPanels } from 'gesture-os/panels'

const panels = createPanels({ place: ctx.place })           // without it, nothing below happens
const inspector = panels.define({ id: 'inspector', width: 220, place: 'page' })   // 'page' | 'view'
inspector.mount({ root, bar, resize: grip })

inspector.on('change', ({ out }) => { dockButton.hidden = !out })
dockButton.onclick = () => inspector.home()                 // false if it is not out, or the page refuses
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { AppContext } from 'gesture-os/apps'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const props = defineProps<{ ctx: AppContext }>()
providePanels({ place: props.ctx.place })
const inspector = useTemplateRef<InstanceType<typeof MFloat>>('inspector')
</script>

<template>
  <button v-if="inspector?.state.out" @click="inspector.panel.home()">Put it back</button>
  <div style="position: relative; height: 480px">
    <!-- out of its window, it is teleported into the page's element -->
    <MFloat ref="inspector" id="inspector" title="Inspector" :width="220" place="page">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

`state.out` (never saved) says it is in the page, `outEl` is that element. Give it `.panel[data-gos-out] { position:
relative }` with no `top` / `left`, and hide the frame's own handle there (`:has([data-gos-handle])`). In Vue, wrap the
root in `<Teleport :to="outEl" :disabled="!outEl">`; `MFloat place="page"` does it. [Example](../examples/space/).

- **The place** is asked for `panelZone(id)`; `PanelPlace` has the shape of `AppPlace`. A drag past the edge (not pinned)
  calls `can()`, then `grab({ at, rect, pointer, layer })` in client px without `pointerId`: the panel keeps the pointer
  and feeds `grab.move`, `drop()` or `cancel()` (Escape, lost pointer). A refusal is not retried in that drag.
- **Out**, the page places it: no `transform` or `z-index`, `data-gos-out` on the root, `data-gos-handle` on the bar (the
  page drags it, arrows do nothing). Folding and the grip work, within the definition's sizes. `hide()` asks `home()`
  first and closes anyway. Placement, rearrange, the host and obstacles ignore it.
- **Until the place says out**, the panel follows the pointer held by the host's edge (the page holds it up to 48 px
  outside the window, takes it back within 16 px). Once out, `pointerdown` is no longer stopped at the root, `show()`
  leaves it where it is, a grip inside the bar gets `data-gos-no-grab`, and its saved `x`, `y` are kept.
- **The host** stays the root's own parent, whoever moves the root; a root already out before its parent was ever seen
  borrows the other panels' host.
- **Back**, the root returns to its parent and its saved place (or follows the pointer, in the same drag), inside the host.
- A panel whose zone is already out starts out. Unmounting, `remove` and `destroy` never call `home()`.

### Without the DOM

`createPanelsCore` is the same state (layout, draft, placement, obstacles, snapshot) with no element: you report sizes
and draw `panel.rect` yourself. Use it for another renderer or in tests.

<!-- example: panels/core -->
```ts
import { createPanelsCore } from 'gesture-os/panels'

const core = createPanelsCore({ autosave: false })
const logs = core.define({ id: 'logs', width: 200, defaultPosition: { anchor: 'bottom-right', x: 8, y: 8 } })
logs.on('change', () => draw(logs.rect))

// you say how big things are; the DOM controller measures this for you
core.setHostBox({ width: 800, height: 600 })
core.reportGeometry('logs', { width: 200, height: 120 })    // logs.rect: x 592, y 472

logs.moveTo(900, 40)                                        // held at the edge: x 592
logs.collapse()
core.reportGeometry('logs', { width: 200, height: 40 })     // what you draw when it is collapsed
```
<!-- /example -->

A panel marked `setStatus({ out: true })` is left out of placement, clamping and obstacles, and `moveTo` keeps its
place.

### On the server

A server that stores layouts must not trust them. The helpers are pure and run in Node.

<!-- example: panels/server -->
```ts
import { isValidScope, mergeLayouts, MAX_PANELS_PER_SCOPE } from 'gesture-os/panels'

app.get('/layouts/:scope', (req, res) => {
  if (!isValidScope(req.params.scope)) return res.status(400).end()
  res.json(db.get(req.params.scope) ?? {})
})

app.put('/layouts/:scope', (req, res) => {
  if (!isValidScope(req.params.scope)) return res.status(400).end()
  const stored = db.get(req.params.scope) ?? {}
  db.set(req.params.scope, mergeLayouts(stored, req.body, { maxPanels: MAX_PANELS_PER_SCOPE }))
  res.json({ ok: true })
})
```
<!-- /example -->

`sanitizeLayouts` keeps valid ids and consistent entries. `mergeLayouts` merges panel by panel, so a client that knows
only some panels does not erase the others.

## Complete example

Two windows over a view: a server store with a local cache, one layout per map, a save and revert toolbar that toggles
the windows and is an obstacle, Escape held back while a dialog is open, and two shortcuts.

<!-- example: panels/complete -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import {
  createPanels, layeredStore, localStorageStore, markObstacle, markOpener, panelCommands,
  type PanelDef,
} from 'gesture-os/panels'

const WINDOWS: (PanelDef & { title: string })[] = [
  { id: 'layers', title: 'Layers', width: 220, arrangeOrder: 0 },
  { id: 'logs', title: 'Logs', width: 300, resize: 'xy', defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 } },
]

const panels = createPanels({
  store: layeredStore(localStorageStore('app.panels.v1'), server),
  scope: `map:${mapId}`,
  autosave: false,
  escape: () => !document.querySelector('dialog[open]'),
})
panels.setHost(host)
const cleanup = [markObstacle(toolbar)]

const button = (parent: HTMLElement, text: string, onclick: () => void) => {
  const el = parent.appendChild(document.createElement('button'))
  Object.assign(el, { type: 'button', textContent: text, onclick })
  return el
}

for (const { title, ...def } of WINDOWS) {
  const root = host.appendChild(document.createElement('section'))
  root.className = 'panel'
  root.innerHTML = '<header class="bar"></header><div class="body">…</div><button type="button" class="grip" aria-label="Resize"></button>'
  const bar = root.querySelector<HTMLElement>('.bar')!
  bar.textContent = title
  const panel = panels.define(def)
  button(bar, '×', () => panel.hide())
  panel.mount({
    root,
    bar,
    content: root.querySelector<HTMLElement>('.body')!,
    resize: root.querySelector<HTMLElement>('.grip')!,
  })
  cleanup.push(markOpener(button(toolbar, title, () => panel.toggle()), def.id))
}

const save = button(toolbar, 'Save', async () => {
  if ((await panels.save()) === 'offline') save.textContent = 'Saved on this device only'
})
const revert = button(toolbar, 'Revert', () => panels.revert())
save.disabled = revert.disabled = true
panels.on('dirty', (dirty) => {
  save.disabled = revert.disabled = !dirty
  if (dirty) save.textContent = 'Save'
})

const os = createCommands({ bindings: { 'panel.collapse': ['key:Alt+C'], 'panel.close': ['key:Alt+W'] } })
cleanup.push(panelCommands(panels, os), attachKeys(window, os))

/** When the view that holds the panels goes away. */
export function stop() {
  for (const off of cleanup) off()
  panels.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<!-- MapView.vue -->
<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { layeredStore, localStorageStore, panelCommands, type PanelStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatObstacle, vFloatOpener } from 'mastok'

const props = defineProps<{ mapId: string; server: PanelStore }>()
const WINDOWS = [
  { id: 'layers', title: 'Layers', width: 220, order: 0, anchor: 'top-left' as const, scrollable: false },
  { id: 'logs', title: 'Logs', width: 300, order: 1, anchor: 'bottom-left' as const, scrollable: true },
]

const panels = providePanels({
  store: layeredStore(localStorageStore('app.panels.v1'), props.server),
  scope: `map:${props.mapId}`,
  autosave: false,
  escape: () => !document.querySelector('dialog[open]'),
})

const dirty = ref(false)
const offline = ref(false)
panels.on('dirty', (d) => { dirty.value = d })
panels.on('saved', (outcome) => { offline.value = outcome === 'offline' })

const os = createCommands({ bindings: { 'panel.collapse': ['key:Alt+C'], 'panel.close': ['key:Alt+W'] } })
const off = [panelCommands(panels, os), attachKeys(window, os)]
onUnmounted(() => off.forEach((stop) => stop()))            // the panels are destroyed with the component
</script>

<template>
  <div style="position: relative; height: 100vh">
    <nav v-float-obstacle class="toolbar">
      <button v-for="w in WINDOWS" :key="w.id" v-float-opener="w.id" @click="panels.get(w.id)?.toggle()">
        {{ w.title }}
      </button>
      <button :disabled="!dirty" @click="panels.save()">Save</button>
      <button :disabled="!dirty" @click="panels.revert()">Revert</button>
      <span v-if="offline" role="status">Saved on this device only</span>
    </nav>

    <MFloat
      v-for="w in WINDOWS"
      :key="w.id"
      :id="w.id"
      :title="w.title"
      :width="w.width"
      :arrange-order="w.order"
      :scrollable="w.scrollable"
      :default-position="{ anchor: w.anchor, x: 8, y: 8 }"
    >…</MFloat>
  </div>
</template>

<style>
.toolbar { position: absolute; top: 0; right: 0; z-index: 100; display: flex; gap: 8px; }
</style>
```

</details>
<!-- /example -->

## With Mastok

[Mastok](https://mastok.gesture-os.com/) draws the windows this library moves. The controller, the store and the content
stay yours.

| Component | What it draws and does |
| --- | --- |
| [`MFloat`](https://mastok.gesture-os.com/#/main/MFloat) | The window: title bar with reset, collapse, opacity, lock and close buttons, grip, refusal bump, fade on close, teleport when it leaves its host. |
| [`v-float-obstacle`, `useFloatObstacle`, `markFloatObstacle`](https://mastok.gesture-os.com/) | The obstacle directive, composable and function, under Mastok's names. |
| [`v-float-opener`, `useFloatOpener`, `markFloatOpener`](https://mastok.gesture-os.com/) | The same for openers. |
| [`MResizeHandle`](https://mastok.gesture-os.com/) | The corner grip `MFloat` uses. |
| [`MLayout`](https://mastok.gesture-os.com/) | A whole layout; its `panels` zones are `MFloat` windows. |
| [`provideMFloatTexts`](https://mastok.gesture-os.com/) | The windows' texts. |

`MFloat` props map to the definition: `width`, `fit`, `resize` (or `scrollable`), `min-width` (default `'content'`),
`default-position` or `side`, `arrange-order`, `collapsible`, `reopenable`, `place`. It emits `update:open` (not
collapsed), `close`, `change` and `refused`, and exposes `panel`, `state` and `el`.

## Reference

### Anatomy

| Part | Role |
| --- | --- |
| `root` | Gets `transform`, `width`, `min-width`, `max-width`, `height`, `z-index`, `opacity` and the `data-gos-*` attributes. |
| `bar` | Drag moves, double tap collapses, Enter collapses, arrows move (`keyStep`, × `keyFastFactor` with Shift). Gets `tabindex="0"` if it has none, and `aria-keyshortcuts` while not pinned. |
| `resize` | Optional grip: drag resizes, double tap resets the size, arrows resize (up and down only with `'xy'`). Nothing while pinned. Use a `<button>`: it gets no `tabindex`. |
| `content` | Optional scrolling body, used to measure `minWidth: 'content'`. |

A press on a `button`, `a`, `input`, `select`, `textarea` or `[data-gos-no-drag]` in the bar never starts a drag. An
[air pointer](virtual-pointer.md#on-the-page-the-air-pointer) works like a mouse. A drag is the `panel.move`
handler of a [Gestures](gestures.md) instance (also `panel.press`, `panel.resize`, `panel.collapse`, `panel.resetSize`):
pass `gestures` to share the app's, else a private one is made with `dragPx` (or `press.tapPx`) as tap tolerance.

### Defining a panel

`panels.define(def)` creates a panel; with an existing id it updates it and returns the same object.

| Key | Meaning | Default |
| --- | --- | --- |
| `id` | Letters, digits, `_`, `-`, at most 64. The storage key. | required |
| `defaultPosition` | `{ anchor, x, y }`: offset from a corner of the host. | `top-left`, 8, 8 |
| `arrangeOrder` | Smaller is placed first and keeps its preferred place. | |
| `width` | Default width in px. | |
| `fit` | Size to content: `true` (at most 720) or `{ max }`. | |
| `resize` | `'none'`, `'x'` or `'xy'`. | `'x'` |
| `minWidth` | A number, `'content'` or `(root) => number`. | config `minWidth` |
| `clamp` | `'full'`, or `{ grip: 48 }`: at least that many px stay in the host (no edge snap at the drop). | `'full'` |
| `collapsible` | `false`: double tap, Enter and Escape leave it open; `collapse()` still works. | `true` |
| `reopenable` | The app can open it again, so the third Escape may close it. | `false` |
| `initial` | Layout of a panel never saved, e.g. `{ collapsed: true }`. | |
| `place` | `'page'` or `'view'`: may leave its host, to that layer. | |
| `meta` | Yours: a title, an icon. | |

### API reference

**`createPanels(options)`**

| Option | Meaning |
| --- | --- |
| `config` | A `PanelsConfig` or a function returning one. |
| `store` · `scope` | Where the layout is kept, and under which key (`'default'`). |
| `autosave` · `autosaveMs` | Save after each change (`true`), debounced (300). |
| `keepOut` | Rectangles, or `(host) => Rect[]`, avoided by automatic placement. |
| `escape` | `false`, or a filter of the presses that count (`true`). |
| `gestures` · `press` | Share a Gestures instance, or set the press tolerances of the private one. |
| `isolate` | Stop `pointerdown` at a panel's root, so the map below does not react (`true`). |
| `place` | `ctx.place`, for panels that may leave their host. |
| `window` · `frame` · `setTimeout` · `clearTimeout` | Replacements for tests. |

**`Panels`**

| Member | |
| --- | --- |
| `define(def)` · `get(id)` · `list()` | Panels. |
| `remove(id)` | Forgets and unmounts a panel; its saved layout is kept. |
| `setHost(el)` | The area that holds the panels. Default: the parent of the first mounted root. |
| `config` · `dirty` · `canRearrange` · `ready` | State; `ready` resolves when the store has answered or failed. |
| `save()` | `'saved'`, `'offline'` or `'nothing'`. |
| `revert()` · `rearrange()` · `relayout()` | Drop the draft; forget chosen positions; measure and place again. |
| `snapshot()` · `restore(s)` | The arrangement as JSON. |
| `setObstacle(id, rect \| null, options?)` | A rectangle of the host. Options: `gap`, `snap`, `pass`. |
| `trackObstacle(id, el, options?)` | Follows an element; returns a stop function. |
| `obstacles` | `ReadonlyMap` of id → `{ rect, gap, snap, pass }` (`pass: null` = wall). |
| `collapseAll({ only? })` · `hideReopenable({ only?, reopenable? })` | On mounted panels; return the ids changed. |
| `reopenable(id)` | Can it be opened again? |
| `on(type, fn)` | See below. |
| `destroy()` | Unmounts everything and stops timers. |

| Event | When | Handler gets |
| --- | --- | --- |
| `change` | Something visible changed. | `{ ids }` |
| `dirty` | The draft starts or stops differing from the saved layout. | `boolean` |
| `saved` | A save finished. | `'saved'` \| `'offline'` |
| `refused` | A request was cut short. | `PanelRefusal` |
| `arranged` | `rearrange()` ran. | nothing |
| `dismissed` | Panels were folded or closed together. | `PanelsDismissal` |

**`Panel`**

| Member | |
| --- | --- |
| `id` · `def` · `rect` | `rect` is `{ x, y, width, height }` as displayed. |
| `state` | `x`, `y`, `pinned`, `collapsed`, `visible`, `opacity`, `width`, `height`, `behind`, `dragging`, `resizing`, `ready`, `out`, `order`, `auto`, `canGrow`. |
| `mount({ root, bar?, resize?, content?, reparent? })` | Returns `unmount(options?)`, with `unmount.update(parts)` to swap bar, grip or content. |
| `moveTo(x, y, { snap? })` · `moveBy` | Position. |
| `resizeTo` · `grow` · `resetSize` · `resetPosition` | Size and reset. |
| `collapse` · `pin` · `show` · `hide` · `toggle` | Layout. |
| `setOpacity` · `bringToFront` · `update(patch)` | Opacity, stacking, definition. |
| `on(type, fn)` | `change`, `move`, `resize`, `show`, `hide`; the handler gets the state. |
| `clamp(p)` · `snap(p)` | A point held in the host, then snapped to its edges. |
| `home()` · `outEl` | See [Leaving the host](#leaving-the-host). |

`createPanelsCore(options)` takes `config`, `store`, `scope`, `autosave`, `autosaveMs`, `keepOut` and the timers. In
place of `mount` and elements it has `setHostBox(box)`, `hostBox`, `reportGeometry(id, size, host?)`,
`forgetGeometry(id)`, `setStatus(patch)` on a panel, and `reload()` to ask the store again.

**`gesture-os/panels/vue`**

| Export | Signature |
| --- | --- |
| `providePanels` | `(options?) => Panels` |
| `usePanels` | `() => { panels, dirty, canRearrange, list }` |
| `usePanel` | `(def, { root, bar?, resize?, content? }) => { panel, state, outEl }`; `def` may be a ref or getter. |
| `usePanelObstacle` · `vPanelObstacle` | `(el, options?)`; value `boolean` or `{ gap, snap, pass }`. |
| `usePanelOpener` · `vPanelOpener` | `(el, id)`; value an id, `false` or `null`. |
| `panelsKey` | Injection key, to `provide` your own controller. |

**Helpers**

| Export | Use |
| --- | --- |
| `localStorageStore` · `layeredStore` | Stores. |
| `panelCommands` · `activePanel` | Commands. |
| `markObstacle` · `markOpener` · `hasOpener` | Obstacles and openers for every controller; the first two return an unmark function. |
| `contentMinWidth(root, options?)` | The `'content'` width. Options: `content` (`[data-gos-content]`), `scan` (`[data-gos-bar] *, [data-gos-content] *`), `floor` (0). |
| `panelZone(id)` | `'panel:' + id`. |
| `clampPosition` · `anchoredPosition` · `snapToEdges` · `arrangePanels` | Placement geometry. |
| `avoidZones` · `snapToObstacles` · `obstacleBounds` · `coveredArea` · `passThrough` · `penetration` | Obstacle geometry. |
| `defaultLayout` · `pickLayout` · `sameLayout` · `sanitizeLayout` · `sanitizeLayouts` · `mergeLayouts` | Stored layouts. |
| `clampOpacity` · `clampWidth` · `clampHeight` | Bounds. |
| `isValidPanelId` · `isValidScope` · `PANEL_ID_PATTERN` · `SCOPE_PATTERN` · `MAX_PANELS_PER_SCOPE` (64) | Validation. |
| `DEFAULT_PANELS` · `resolvePanelsConfig` · `checkPanelsConfig` | Config. |

Generated reference: [panels](https://gesture-os.com/docs/#/panels) · [panels-vue](https://gesture-os.com/docs/#/panels-vue).

### Styling with `data-gos-*`

| Attribute on the root | When |
| --- | --- |
| `data-gos-ready` | Measured. Hide the panel until then. |
| `data-gos-animate` | Two frames after ready: enable your `transform` transition (`animateMs`). |
| `data-gos-dragging` · `data-gos-resizing` | During a gesture: no transition, a stronger shadow. |
| `data-gos-collapsed` · `data-gos-pinned` · `data-gos-visible` | The layout. Keeping a hidden panel in the DOM is your choice. |
| `data-gos-out` | [Out of its host](#leaving-the-host). |

Attributes you may write: `data-gos-no-drag` (no drag from here), `data-gos-content` and `data-gos-bar` (read by
`contentMinWidth`). The library writes `data-gos-handle` and `data-gos-no-grab` on a panel that is out.

**Theme.** No CSS is shipped. The demo, and skins built on it, read shadcn-style variables with a fallback
(`var(--card, #2a3142)`): `--background`, `--foreground`, `--card`, `--card-foreground`, `--border`, `--muted`,
`--muted-foreground`, `--accent`, `--accent-foreground`, `--ring`, `--sidebar`. The `shadcn` preset of
[anubis-ui](https://www.npmjs.com/package/anubis-ui) generates them. Icons: [Lucide](https://lucide.dev) only.

### Config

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

## Rules and limits

- The library sets no `display` or `visibility`: hiding a hidden panel is your CSS.
- The host must be positioned and have a size; the panel is `position: absolute; top: 0; left: 0`.
- Stacking orders are renumbered `1..n` (`z-index` = `zBase + order`) and never saved.
- Before a root leaves with a transition, `unmount({ keepStyles: true })` keeps it in place. `usePanel` does it.
- `v-panel-obstacle` and `usePanelObstacle` ignore a change of `pass` alone: turn the obstacle off and on.

---

<div align="center">

[← Selection rectangle](marquee.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Grid →](grid.md)

</div>
