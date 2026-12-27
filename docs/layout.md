<div align="center">

<img src="media/brand/icons/layout.svg" width="72" alt="" />

# Layout

**Describe your dock, rail, strips, launcher and sheet in JSON. GestureOS works out what to show, routes every tap to your commands and keeps floating panels out of the way. You draw.**

<code>import { createLayout, createLayoutCore, checkLayout } from 'gesture-os/layout'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/brand/layout-zones-dark.svg" />
    <img src="media/brand/layout-zones-light.svg" width="100%" alt="The zones of a layout: a launcher on the left, a rail on the right, a dock at the bottom with a strip above it, a floating panel; on a narrow screen the panel becomes a sheet with stops" />
  </picture>
</p>

**The layout block draws nothing by itself.** It computes regions, sizes and states; you see something only when a
renderer draws them: Mastok's layout components, or your own code.

`gesture-os/layout` is the data side of an app's menus. You describe zones and items once, in JSON. It checks them,
decides what is shown (modes, conditions on your app's state, narrow screens, the room left, the user's own
arrangement), turns each gesture into a trigger `<item>:<gesture>` for the [commands](commands.md) layer, drives a
keyboard or hand navigation and keeps [floating panels](panels.md) off the docked zones. It loads no icon and ships no
style.

## Minimal

A dock with three items and the smallest renderer that draws it.

<!-- example: layout/minimal -->
```ts
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {                                          // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['select', 'pen', '|', 'grid'] } },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', active: 'grid' },
  },
}
const app = { grid: false }

const layout = createLayout(host, spec, {
  state: () => app,                                     // read by active / when / show
  actions: { grid: () => { app.grid = !app.grid; layout.refresh(); return true } },
})

// The smallest renderer: redraws every zone at each change.
function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    if (!zone.visible) continue
    const bar = document.createElement('nav')
    bar.dataset.zone = zone.id
    host.append(bar)
    layout.zone(bar, zone.id)                           // measured by the layout
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = document.createElement('button')
      button.textContent = entry.item.label
      button.setAttribute('aria-pressed', String(entry.item.active))
      bar.append(button)
      layout.item(button, entry.item.id, zone.id)       // taps go to actions and layout.on
    }
  }
}
layout.subscribe(render)
render(layout.view())
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['select', 'pen', '|', 'grid'] } },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', active: 'grid' },
  },
}
const app = { grid: false }

// Icons come from your own set. With Lucide, `import * as lucide from '@lucide/vue'` and give MLayout
// :icons="(name) => lucide[pascalCase(name)]". Without it each tile shows initials.

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  const made = createLayout(host.value!, spec, {
    state: () => app,
    actions: { grid: () => { app.grid = !app.grid; made.refresh(); return true } },
  })
  layout.value = made
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
```

</details>
<!-- /example -->

The host is your element, sized; your CSS places each `[data-zone]` in it:

```css
#app { position: relative; height: 100dvh; }
[data-zone="bottom"] { position: absolute; bottom: 8px; left: 50%; translate: -50% 0; display: flex; gap: 4px; }
[aria-pressed="true"] { background: #3d6be5; color: white; }
```

Later examples add to this one and leave the drawing out unless it changes.

## Step by step

### Writing a renderer

A full renderer: separators, groups, the collapse toggle, states, the keyboard.

<!-- example: layout/renderer -->
```ts
import type { ItemView, LayoutView, ZoneView } from 'gesture-os/layout'

let cleanups: Array<() => void> = []

function button(item: ItemView, zone: ZoneView): HTMLButtonElement {
  const el = document.createElement('button')
  el.textContent = item.label
  el.setAttribute('aria-label', item.ariaLabel ?? item.label)
  el.title = item.title ?? item.keyLabel ?? ''
  el.disabled = !item.enabled
  el.setAttribute(item.expands ? 'aria-expanded' : 'aria-pressed', String(item.active))
  el.toggleAttribute('data-armed', item.armed)          // waiting for the confirming tap
  el.toggleAttribute('data-modified', item.modified)
  el.toggleAttribute('data-focused', item.focused)      // keyboard or hand navigation
  if (item.badge !== null) el.dataset.badge = String(item.badge)
  // Enter and Space click a button without a pointer; pointers are read by layout.item.
  el.onclick = (e) => { if (e.detail === 0) layout.emit(item.id, 'tap', { source: 'key', zone: zone.id }) }
  cleanups.push(layout.item(el, item.id, zone.id))
  return el
}

function render(view: LayoutView) {
  cleanups.forEach((off) => off())
  cleanups = []
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    if (!zone.visible) continue
    const bar = document.createElement('nav')
    bar.dataset.zone = zone.id
    bar.dataset.side = zone.side ?? ''
    bar.setAttribute('aria-label', zone.label ?? zone.id)
    if (zone.collapsible) {
      const toggle = document.createElement('button')
      toggle.textContent = zone.collapsed ? '+' : '−'
      toggle.setAttribute('aria-expanded', String(!zone.collapsed))
      toggle.onclick = () => layout.toggleCollapsed(zone.id)
      bar.append(toggle)
    }
    if (!zone.collapsed) {
      for (const entry of zone.entries) {
        if (entry.type === 'separator') bar.append(document.createElement('hr'))
        else if (entry.type === 'item') bar.append(button(entry.item, zone))
        else {
          const group = document.createElement('div')
          group.setAttribute('role', 'group')
          group.append(...entry.items.map((item) => button(item, zone)))
          bar.append(group)
        }
      }
    }
    host.append(bar)
    cleanups.push(layout.zone(bar, zone.id))
  }
}

layout.subscribe(render)
render(layout.view())
```
<!-- /example -->

- Draw `view().zones` only. Hidden zones are listed with `visible: false`, so you can animate them.
- Register elements with `layout.zone` and `layout.item`, and do not also `emit` on a pointer `click`: it would fire twice.
- A native button pressed with Enter or Space fires a `click` with `detail === 0`: emit the tap then.
- An `armed` item's `label` is already its `activeLabel`.
- Call `refresh()` after your state changes, `setLang(lang)` after the language does.
- Icons are kebab-case [Lucide](https://lucide.dev/icons/) names that you draw.
- An [air pointer](virtual-pointer.md#on-the-page-the-air-pointer) (hand, gamepad) needs no change. Style
  `[data-gos-air]` like `:hover` and `[data-gos-air="down"]` like `:active`.

### State, conditions and badges

Items appear, grey out, light up and count from your state.

<!-- example: layout/state -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', items: ['undo', 'trash', 'admin'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo', badge: 'steps' },
    trash: { type: 'action', icon: 'trash-2', label: 'Empty', activeLabel: 'Sure?', confirm: true },
    admin: { type: 'action', icon: 'shield', label: 'Admin', show: 'isAdmin', modified: 'dirty' },
  },
}
const app = { canUndo: false, steps: 0, isAdmin: false, dirty: false }

const layout = createLayout(host, spec, {
  state: () => app,                     // called at each read: return the current values
  actions: { trash: () => { console.log('emptied'); return true } },
})

// Nothing watches a plain object: say when it changed.
app.canUndo = true
app.steps = 3
layout.refresh()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', items: ['undo', 'trash', 'admin'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo', badge: 'steps' },
    trash: { type: 'action', icon: 'trash-2', label: 'Empty', activeLabel: 'Sure?', confirm: true },
    admin: { type: 'action', icon: 'shield', label: 'Admin', show: 'isAdmin', modified: 'dirty' },
  },
}
const app = reactive({ canUndo: true, steps: 3, isAdmin: false, dirty: false })

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  layout.value = createLayout(host.value!, spec, {
    state: () => app,
    actions: { trash: () => { app.steps = 0; return true } },
  })
})
watch(app, () => layout.value?.refresh())
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
```

</details>
<!-- /example -->

- `show: false` removes an item; `when: false` greys it and it emits nothing.
- `confirm: true` arms on the first tap; a second within 3 s runs it.

### Tools, strips and toggles

One tool per zone is active and can show its own band (a `strip`). A toggle can follow a [commands toggle or choice](commands.md#toggles-and-choices), so menu, key and script agree.

<!-- example: layout/tools -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['move', 'views', '|', 'grid', 'top', 'front'] },
    viewbar: { kind: 'strip', items: ['fit', 'reset'] },   // shown while its tool is active
  },
  items: {
    move: { type: 'tool', icon: 'move', label: 'Move' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
    top: { type: 'toggle', choice: 'view', option: 'top', icon: 'square', label: 'Top' },
    front: { type: 'toggle', choice: 'view', option: 'front', icon: 'box', label: 'Front' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit' },
    reset: { type: 'action', icon: 'rotate-ccw', label: 'Reset' },
  },
}

const layout = createLayout(host, spec, { actions: { fit: () => true, reset: () => true } })

// A toggle item follows the commands toggle of its name, a `choice` item one value of a choice.
layout.commands.toggle('grid', { get: () => scene.grid, set: (v) => { scene.grid = v } })
layout.commands.choice('view', {
  options: ['top', 'front'],
  get: () => scene.view,
  set: (v) => { scene.view = v },
})

layout.setTool('bottom', 'views')       // the zone that holds the tool, not the strip; null clears
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout, MLayoutItem } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['move', 'views', '|', 'grid'] },
    viewbar: { kind: 'strip', items: ['fit'] },
  },
  items: {
    move: { type: 'tool', icon: 'move', label: 'Move' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit' },
  },
}
const zoom = ref(1)
const grid = ref(true)

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  const made = createLayout(host.value!, spec, { actions: { fit: () => { zoom.value = 1; return true } } })
  made.commands.toggle('grid', { get: () => grid.value, set: (v) => { grid.value = v } })
  made.setTool('bottom', 'views')
  layout.value = made
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <MLayout v-if="layout" :layout="layout">
      <!-- a strip shows what you put in its slot: your controls, and its items if you want them -->
      <template #strip-viewbar="{ zone }">
        <div style="display: flex; align-items: center; gap: 8px">
          <input v-model.number="zoom" type="range" min="0.5" max="2" step="0.1" aria-label="Zoom">
          <template v-for="entry in zone.entries">
            <MLayoutItem v-if="entry.type === 'item'" :key="entry.item.id" :item="entry.item" :zone="zone.id" />
          </template>
        </div>
      </template>
    </MLayout>
  </div>
</template>
```

</details>
<!-- /example -->

For a slider, a `value` item names a [commands value](commands.md#values); you draw it.

### Rails, launchers and groups

Zones go on every side. A launcher folds, and `panel` items open [windows](#panels-and-keepout).

<!-- example: layout/zones -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    top: { kind: 'dock', side: 'top', label: 'File', items: ['open', 'save'] },
    right: { kind: 'rail', items: [['undo', 'redo'], '|', 'help'] },   // an array is a group
    left: { kind: 'launcher', items: ['chat', 'map'], collapsed: true },
  },
  items: {
    open: { type: 'action', icon: 'folder-open', label: 'Open' },
    save: { type: 'action', icon: 'save', label: 'Save' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    help: { type: 'action', icon: 'circle-help', label: 'Help' },
    chat: { type: 'panel', icon: 'message-circle', label: 'Chat' },
    map: { type: 'panel', icon: 'map', label: 'Map' },
  },
}

const layout = createLayout(host, spec)

layout.toggleCollapsed('left')            // what the launcher's button calls
layout.setCollapsed('left', true)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    top: { kind: 'dock', side: 'top', label: 'File', items: ['open', 'save'] },
    right: { kind: 'rail', items: [['undo', 'redo'], '|', 'help'] },
    left: { kind: 'launcher', items: ['chat', 'map'] },
  },
  items: {
    open: { type: 'action', icon: 'folder-open', label: 'Open' },
    save: { type: 'action', icon: 'save', label: 'Save' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    help: { type: 'action', icon: 'circle-help', label: 'Help' },
    chat: { type: 'panel', icon: 'message-circle', label: 'Chat' },
    map: { type: 'panel', icon: 'map', label: 'Map' },
  },
}

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 360px">
    <MLayout v-if="layout" :layout="layout" rail-top="64px" />
  </div>
</template>
```

</details>
<!-- /example -->

### Triggers and the order of emit

Handle an item with a command of its name (`actions`), or with `layout.on` for the gesture, point or a pattern.

<!-- example: layout/handlers -->
```ts
// A handler takes `<item>:<gesture>` unless it returns false.
layout.on('front:tap', () => { camera.front() })

// Watch every gesture without taking any.
layout.on('*', (e) => { console.log(e.trigger, e.zone, e.source); return false })

layout.on('pen:tap', () => { console.log('pen') }, { when: 'canEdit' })
layout.on('*:hold', (e) => { console.log('help for', e.item) }, { priority: -1 })

// A command named after the item takes its tap when no handler or binding did.
const off = layout.commands.command('save', () => { console.log('saved'); return true })

layout.emit('save', 'tap')          // what your own code calls instead of a pointer; true when taken
off()
```
<!-- /example -->

Your elements and `layout:activate` call `layout.emit(item, gesture, input)`. Gestures: `tap`, `hold`, `doubleTap`, `drag` (items with `drag: true`) and, for panel items, `open`, `close`, `collapse`, `pin`, `opacity`, `move`.

```mermaid
flowchart TD
  A["emit('undo', 'tap')"] --> G{"hidden or<br/>disabled?"}
  G -- yes --> N["nothing (false)"]
  G -- no --> C{"confirm and<br/>not armed?"}
  C -- yes --> M["arm it, stop (true)"]
  C -- no --> H["1 · layout.on handlers<br/><sub>undo:tap › undo:* › *:tap › *</sub>"]
  H -- "returned false / none" --> T["2 · commands.trigger('undo:tap')<br/><sub>your bindings</sub>"]
  T -- "not taken" --> D["3 · command named 'undo'<br/><sub>tap only</sub>"]
  D -- "not taken" --> I["4 · built-in<br/><sub>tool: active tool · panel: toggle<br/>toggle item: flips its commands toggle</sub>"]
```

- `emit` returns true when the trigger was taken. A handler takes it unless it returns `false`, so a watcher returns `false`.
- The built-ins are fallback commands: yours of the same name wins until removed.
- To follow what is shown rather than pressed, use `subscribe`.

### Vue

`gesture-os/layout/vue` gives the view as a ref and registers elements.

<!-- example: layout/vue -->
```ts
import { createApp, defineComponent, h, ref } from 'vue'
import { createLayout, type ZoneView, type ItemView } from 'gesture-os/layout'
import { provideLayout, useLayout, useLayoutItem, useLayoutZone, watchLayoutState } from 'gesture-os/layout/vue'

const Button = defineComponent({
  props: { item: { type: Object as () => ItemView, required: true }, zone: { type: String, required: true } },
  setup(props) {
    const { layout } = useLayout()
    const el = ref<HTMLElement | null>(null)
    useLayoutItem(() => props.item.id, el, () => props.zone)        // tap, hold, doubleTap, drag
    return () => h('button', {
      ref: el,
      disabled: !props.item.enabled,
      'aria-label': props.item.ariaLabel ?? props.item.label,
      [props.item.expands ? 'aria-expanded' : 'aria-pressed']: String(props.item.active),
      onClick: (e: MouseEvent) => { if (e.detail === 0) layout.emit(props.item.id, 'tap', { source: 'key' }) },
    }, props.item.label)
  },
})

const Zone = defineComponent({
  props: { zone: { type: Object as () => ZoneView, required: true } },
  setup(props) {
    const el = ref<HTMLElement | null>(null)
    useLayoutZone(() => props.zone.id, el)
    return () => h('nav', { ref: el, 'data-zone': props.zone.id }, props.zone.entries.flatMap((entry) =>
      entry.type === 'separator' ? [h('hr')]
        : (entry.type === 'group' ? entry.items : [entry.item]).map((item) => h(Button, { key: item.id, item, zone: props.zone.id }))))
  },
})

const Zones = defineComponent({
  setup() {
    const { view } = useLayout()                                   // a shallow ref of the view
    return () => view.value.zones.filter((z) => z.visible).map((zone) => h(Zone, { key: zone.id, zone }))
  },
})

createApp(defineComponent({
  setup() {
    const layout = provideLayout(createLayout(hostEl, spec, { state: () => appState }))
    watchLayoutState(() => appState, layout)                       // refresh when it changes
    return () => h(Zones)
  },
})).mount(document.body.appendChild(document.createElement('div')))
```
<!-- /example -->

The layout is passed to `watchLayoutState` because a component does not inject what it provides. Other composables are under [exports](#vue-gesture-oslayoutvue).

### Panels and keepOut

`panel` items open [floating windows](panels.md). A `panels` zone lists them; the panels controller keeps them off the docked zones.

<!-- example: layout/panels -->
```ts
import { createLayout, layoutKeepOut, type Layout } from 'gesture-os/layout'
import { createPanels } from 'gesture-os/panels'

const spec = {
  version: 1,
  zones: {
    right: { kind: 'rail', items: ['layers'] },          // the button
    float: { kind: 'panels', items: ['layers'] },        // the window: the same item, placed once more
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}

let layout: Layout | undefined
const panels = createPanels({
  keepOut: layoutKeepOut(() => layout),                // windows stay off the zones
})
panels.setHost(host)
panels.define({ id: 'layers', width: 220, defaultPosition: { anchor: 'top-right', x: 8, y: 8 } })
  .mount({ root: windowEl, bar: windowEl.querySelector<HTMLElement>('.bar')! })   // drag the bar to move it

layout = createLayout(host, spec, { panels })            // the item lights up with the window and toggles it
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, layoutKeepOut, type Layout } from 'gesture-os/layout'
import { providePanels } from 'gesture-os/panels/vue'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    right: { kind: 'rail', items: ['layers'] },
    float: { kind: 'panels', items: ['layers'], narrow: { kind: 'sheet' } },
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

const panels = providePanels({
  autosave: false,
  keepOut: layoutKeepOut(() => layout.value),
})

onMounted(() => {
  panels.setHost(host.value)                 // MLayoutPanels does not give the windows their host
  layout.value = createLayout(host.value!, spec, { panels })
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 420px">
    <MLayout v-if="layout" :layout="layout" :panel-defaults="{ width: 220 }">
      <template #panel-layers>Your layer list</template>
    </MLayout>
  </div>
</template>
```

</details>
<!-- /example -->

- With `panels` (or `attachPanels`), a panel item lights while its window shows, and toggles it.
- The renderer reports zone boxes (`zone`, or `setZoneRect`); the layout calls `relayout()`, once per microtask, when they change.
- `"narrow": { "kind": "sheet" }` on the `panels` zone turns the windows into a sheet.

### Commands, keys, navigation

Pass your own commands instance to bind item keys and to move through the menus by keyboard, remote or hand.

<!-- example: layout/navigation -->
```ts
import { createLayout, layoutCommands, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'

let layout: Layout | undefined
const os = createCommands({
  state: () => ({ ...app, ...layout?.layoutState() }),       // `layout.navigating`, `.mode`, `.narrow`
  // item keys are read at each dispatch: only the items shown and enabled now have one
  bindings: () => resolveBindings(layout?.bindings(), LAYOUT_BINDINGS, { 'layout:focus': ['key:F6'] }, userBindings),
})

layout = createLayout(host, spec, { commands: os, state: () => app })
const unregister = layoutCommands(layout, os)                // layout:focus, next, prev, zone, activate, exit
const detach = attachKeys(window, os)

os.trigger('hand:moveRight')                                 // what a hand or a remote would send
```
<!-- /example -->

`bindings()` lists what a key can use right now, so read it at each dispatch:

- the items shown and enabled in a visible zone, each with its own `key`. These come first and win;
- the options of the menus of every `menu` item shown and enabled in a visible zone: the entries of its static `items`,
  through its static submenus (inline and accordion ones included). An option is bound when it is an `action`, `toggle`,
  `tool`, `panel` or `value` with a `key`, and its own `show` and `when`, and those of every submenu above it, hold
  against your state with `target` empty.

A bound option that is in no zone runs what its menu entry runs: its `command` (for a `toggle` without one, the `choice`
or `setting` it names, else the item id), with the same `args` (`{ to: option }` for a choice, then the item's `args`),
plus `target: null` and `source`. The command named like the item does the same when you run it yourself, and returns
false while the option cannot be reached.

An item in a zone does the same when a tap on it (or its key) is taken by nobody: no handler, no binding, no command of
yours named like it, and no built-in behaviour (a tool, a panel, a menu, a toggle that follows a registered setting).
Its `command` runs with its `args`, plus `target: null`, `source`, `item`, `zone` and `mode`, and `emit` returns what the
command returns. An item with `input` does nothing there: it needs a value.

What is never bound: an entry with `confirm` or `input` (a key cannot take the second step), the entries of a
`provider`, and the context menus declared in `menus`, whose keys are shown and never bound, because their entries
speak about a target that a key press does not have.

The navigation focuses the enabled items of visible zones; a collapsed zone counts as its toggle (`ZONE_TOGGLE`), and the focus moves on when its item or zone goes.

| Command | Hand (`LAYOUT_NAV_BINDINGS`) | Keys, only while `layout.navigating` |
|---|---|---|
| `layout:focus` | `hand:fistHold`, `hand:pinchHold` | |
| `layout:next` | `hand:moveRight`, `hand:moveDown` | <kbd>→</kbd> <kbd>↓</kbd> |
| `layout:prev` | `hand:moveLeft`, `hand:moveUp` | <kbd>←</kbd> <kbd>↑</kbd> |
| `layout:zone` | `hand:flick` | <kbd>Tab</kbd> (<kbd>Shift</kbd>+<kbd>Tab</kbd> goes back) |
| `layout:activate` | `hand:pinch` | <kbd>Enter</kbd> <kbd>Space</kbd> |
| `layout:exit` | `hand:open` | <kbd>Esc</kbd> |

- Outside the navigation only `layout:focus` does anything, so `hand:pinch` and <kbd>Esc</kbd> still reach your app. It has no key: bind one.
- `layout:focus` takes `args.zone`; `layout:zone` goes back with Shift or `args.back`. All have priority 100. A layout with its own commands registers them itself.
- `fistHold`, `pinchHold`, `pinch`, `flick` and `open` come from [hands](hands.md#bindings-hands-as-triggers). Nothing emits the `hand:move*` triggers yet: send them or rebind.

### Context menus

Declare right-click, long-press and <kbd>Shift</kbd>+<kbd>F10</kbd> menus in the same spec (still `version: 1`). You draw `layout.menu.view()`.

<!-- example: layout/menu -->
```ts
import { createLayout, type MenuView } from 'gesture-os/layout'
import { createCommands, attachKeys, attach, createGestures } from 'gesture-os'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['paste'] } },
  items: {
    copy: { type: 'action', icon: 'copy', label: 'Copy', key: 'Mod+C' },
    remove: { type: 'action', icon: 'trash-2', label: 'Delete {target.name}', activeLabel: 'Sure?', confirm: true },
    lock: { type: 'toggle', icon: 'lock', label: 'Locked', active: 'target.locked' },
    paste: { type: 'action', icon: 'clipboard-paste', label: 'Paste' },
  },
  menus: {
    piece: { label: '{target.name}', items: ['copy', 'lock', '|', 'remove'] },   // data-gos-target="piece"
    '*': ['paste'],                                                        // anywhere else
  },
}

const gestures = createGestures()      // mouse and touch gestures on the view become triggers
attach(host, gestures)
const os = createCommands({
  gestures,
  bindings: { menu: ['mouse:rightClick', 'touch:hold', 'touch2:tap', 'key:Shift+F10'] },  // none by default
})
const layout = createLayout(host, spec, {
  commands: os,
  target: (at) => {                                     // the thing under the point, and the data the menu reads
    const el = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('[data-gos-target]')
    return el && { type: el.dataset.gosTarget!, id: el.dataset.gosId!, data: { name: 'Beam', locked: false } }
  },
  actions: { remove: (e) => { console.log('remove', e.args.target); return true } },
})

attachKeys(window, os)

// Drawing the menu, its position and closing on an outside press are yours.
layout.menu.subscribe((menu: MenuView | null) => {
  menuEl.replaceChildren()
  menuEl.hidden = !menu
  if (!menu) return
  menuEl.style.left = `${menu.at.x}px`
  menuEl.style.top = `${menu.at.y}px`
  if (menu.title) menuEl.append(Object.assign(document.createElement('strong'), { textContent: menu.title }))
  for (const entry of menu.entries) {
    if (entry.type === 'separator') menuEl.append(document.createElement('hr'))
    if (entry.type !== 'item') continue
    const button = document.createElement('button')
    button.textContent = entry.item.label
    button.disabled = !entry.item.enabled
    button.onclick = () => layout.menu.activate(entry.item.id)
    menuEl.append(button)
  }
})
addEventListener('pointerdown', (e) => { if (!menuEl.contains(e.target as Node)) layout.menu.close() }, true)
addEventListener('keydown', (e) => { if (layout.menu.view() && layout.menu.key(e.key)) e.preventDefault() })
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { attach, createCommands, createGestures } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MContextMenu } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {},
  items: {
    copy: { type: 'action', icon: 'copy', label: 'Copy', key: 'Mod+C' },
    remove: { type: 'action', icon: 'trash-2', label: 'Delete {target.name}', activeLabel: 'Sure?', confirm: true },
    lock: { type: 'toggle', icon: 'lock', label: 'Locked', active: 'target.locked' },
  },
  menus: { piece: { label: '{target.name}', items: ['copy', 'lock', '|', 'remove'] } },
}
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()
const gestures = createGestures()
const os = createCommands({ gestures, bindings: { menu: ['mouse:rightClick', 'touch:hold'] } })
let detach = () => {}

onMounted(() => {
  layout.value = createLayout(host.value!, spec, {
    commands: os,
    target: () => ({ type: 'piece', id: 'p1', data: { name: 'Beam', locked: false } }),
    actions: { remove: () => true },
  })
  detach = attach(host.value!, gestures)
})
onUnmounted(() => {
  detach()
  layout.value?.destroy()
  os.destroy()
})
</script>

<template>
  <div ref="host" style="height: 320px">Right click or hold here</div>
  <!-- place, submenus, keyboard and outside press are MContextMenu's -->
  <MContextMenu v-if="layout" :layout="layout" />
</template>
```

</details>
<!-- /example -->

- `menus` maps a target type to refs (ids, `"|"`, one level of groups) or `{ "label", "items" }`. A type without a menu, or no target, gets `"*"`.
- Conditions and labels read your state plus `target`, `target.id` and `target.<key>` from the target's `data` (`{target.name}`).
- There is no default binding. Your own `menu` command wins. Shift + right click stays the browser's. A long press can yield to a tool: `{ "trigger": "touch:hold", "when": "!tool:lasso" }`.
- `layout.menu.open({ at, target?, source?, native? })` returns false when nothing would show. With
  `item` it opens the menu of a `menu` item instead: see [Menus opened from a zone](#menus-opened-from-a-zone).
- A menu in `menus` may have an `icon` (a Lucide name), which you read back as `MenuView.icon`.
- Placing, drawing and outside clicks are yours.

#### Headers, notes, submenus, colours

Captions, info lines, radios, submenus, accordions and colours.

<!-- example: layout/menu-entries -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {},
  items: {
    title: { type: 'header', label: 'Paint' },
    info: { type: 'note', icon: 'info', label: { count: 'n', one: '1 piece selected', other: '{n} pieces selected' } },
    wood: { type: 'toggle', choice: 'material', option: 'wood', label: 'Wood' },
    steel: { type: 'toggle', choice: 'material', option: 'steel', label: 'Steel' },
    tint: {
      type: 'action', label: 'Tint', input: 'swatches', swatches: ['#e5484d', '#3d6be5'],
      swatch: 'tint', command: 'paint', keepOpen: true,
    },
    custom: { type: 'action', icon: 'pipette', label: 'Custom colour', input: 'color', command: 'paint' },
    finish: { type: 'menu', icon: 'sparkles', label: 'Finish', open: 'inline', items: ['wood', 'steel'] },
    recent: { type: 'menu', icon: 'clock', label: 'Recent', provider: 'recent' },
  },
  menus: { piece: ['title', 'info', 'finish', 'tint', 'custom', '|', 'recent'] },
}

const layout = createLayout(host, spec, {
  state: () => ({ n: 2, tint: app.tint }),
  providers: { recent: () => app.recent },
  actions: { paint: (e) => { app.tint = String(e.args.value); return true } },
})
layout.commands.choice('material', {
  options: ['wood', 'steel'],
  get: () => app.material,
  set: (v) => { app.material = v },
})

layout.menu.open({ at: { x: 120, y: 80 }, target: { type: 'piece' } })
layout.menu.activate('finish')                        // unfolds the accordion
layout.menu.activate('tint', { value: '#3d6be5' })    // runs `paint`, the menu stays
```
<!-- /example -->

| Entry | What to write | Behaviour |
| --- | --- | --- |
| Check mark / radio | `toggle` with `active` or `setting` / `choice` + `option` | |
| Submenu | `type: "menu"` with `items` or `provider` (exactly one) | Submenus nest; a loop is an error; one with nothing visible is left out. |
| Inserted list | `inline: true` on a `menu` item | Its entries are put at its place (`label` optional). `show: false` removes them, `when: false` greys them. |
| Accordion | `open: "inline"` on a `menu` item | Unfolds under its row; one open at a time among siblings; `path` is untouched. Not with `inline: true`. |
| Header | `type: "header"` | A caption: no command, no focus. Dropped when nothing follows it. A warning in a zone, an error in a group. |
| Note | `type: "note"` | An info line, never focused and never trimmed; a menu of notes only still opens. A warning in a zone, an error in a group. |
| Dot | `swatch` | Replaces the icon: a literal CSS colour (`#…`, `rgb(…)`, `hsl(…)`) or a state key. |
| Swatch row | `input: "swatches"` with `swatches` (CSS colours) or `swatchesFrom` (a provider), exactly one | `activate(id, { value })` with one of them; `swatch` is the current one, to ring. Not with `confirm`. |
| Colour picker | `input: "color"` | You draw the picker and call `activate(id, { value: '#rrggbb' })`. Not with `confirm`. |
| Stays open | `keepOpen: true` | The command runs, the menu keeps its path and focus, and the target is read again (same `type` and `id`). Ignored on a menu or a header. |

- An entry runs `command` (default: the item id) with `args`, plus `target`, `at`, `source: 'menu'` and, for colours, `value`.
- Menu-only items need no `icon`. The id `menu` is reserved. `header` and `note` ignore `key`, `command`, `confirm` and `args`, with a warning.
- `label`, `activeLabel`, `title` and `ariaLabel` take `{key}` fillers (missing: `""`; `{{` is a literal `{`) and plurals `{ "count": "<key>", "one", "other", "zero"? }`: `zero` for 0, `one` for 1, else `other`; other keys are errors. Plural, then language, then fillers. An empty menu title is `null`.
- A provider returns `{ id, label, icon?, command?, args?, enabled?, active?, key?, color?, swatch?, keepOpen?, confirm? }`, or `{ kind: 'header' | 'note', id, label }` (a note may have `icon`), or `{ kind: 'separator' }`. A repeated id keeps the first.
- An entry shows the item's `key`, else the first `key:` trigger bound to its command.

**Keyboard** (`menu.key(key)`): <kbd>↑</kbd><kbd>↓</kbd> move, skipping disabled and wrapping; <kbd>Home</kbd><kbd>End</kbd>; <kbd>→</kbd><kbd>Enter</kbd><kbd>Space</kbd> open or activate; <kbd>←</kbd> closes a level; <kbd>Esc</kbd> closes a level, then the menu. On a swatch row <kbd>←</kbd><kbd>→</kbd> pick a colour (from the current one, no wrap). On an open accordion <kbd>→</kbd> goes to its first entry, <kbd>←</kbd> folds it, <kbd>↑</kbd><kbd>↓</kbd> walk through.

### Menus opened from a zone

A `menu` item may also be listed in a zone, where it is drawn as a button that opens its own entries: a menu button in a
dock or a rail, or a whole menu bar in a zone of `kind: "menubar"`. An `inline: true` menu cannot be placed in a zone.

```json
{
  "version": 1,
  "zones": {
    "bar": { "kind": "menubar", "items": ["file", "view"] },
    "side": { "kind": "rail", "items": ["add"] }
  },
  "items": {
    "file": { "type": "menu", "label": "File", "items": ["save", "export"] },
    "view": { "type": "menu", "label": "View", "items": ["grid"] },
    "add": { "type": "menu", "icon": "plus", "label": "Add shape", "short": "Add", "items": ["cube", "ball"] },
    "save": { "type": "action", "label": "Save", "key": "Mod+S" },
    "export": { "type": "action", "label": "Export" },
    "grid": { "type": "toggle", "label": "Grid", "key": "G" },
    "cube": { "type": "action", "label": "Cube" },
    "ball": { "type": "action", "label": "Ball" }
  }
}
```

- A **tap** on such an item (`emit(item, 'tap', …)`, which `createLayout` does for a registered element) goes to your
  handlers and bindings first, like any tap. When nobody takes it, it opens the menu; a second tap on the item whose menu
  is open closes it. `createLayout` passes the element's rectangle as `anchor`.
- In the zone, the item has `expands: true`, and is `active` while its menu is open (an `active` condition of your own
  wins). The layout view changes when the menu opens, is replaced and closes, so draw the zones from `subscribe`.
- `layout.menu.open({ item, zone?, anchor?, at?, target?, source?, native? })` does the same from code. `at` defaults to
  `{ 0, 0 }`, and the target is read as for a context menu. It returns false when the item's `show` or `when` does not
  hold, or when no entry would be visible. An open menu closes by itself when that happens later.
- `MenuView.item` is the item (null for a context menu), `zone` and `anchor` (client px, the rectangle to hang the menu
  from) are what was given, and `icon` is the item's. `title` and `swatch` are null.
- A renderer that closes the menu on an outside press must not count a press on an element of `view.item`: that press
  would close the menu, and its tap would open it again.
- Its `key`, when it has one, opens the menu and focuses the first entry. The keys of its options work without opening
  it: see [Commands, keys, navigation](#commands-keys-navigation).

**In a menu bar**, `menu.key` also moves between menus when the menu's item is in a zone shown as `menubar`.
<kbd>→</kbd> on an entry that is not a closed side submenu, and <kbd>←</kbd> while no side submenu is open, close this
menu and open the next or previous one of the bar, with its first entry focused. Menus that are hidden, disabled or
empty are skipped, and the bar wraps around. The new view has no `anchor`, so take the rectangle from your own element of
`view.item`. In a menu bar these two keys therefore do not unfold or fold an accordion (<kbd>Enter</kbd> still does), and
a swatch row keeps them for its colours.

A menu bar holds the ids of `menu` items and nothing else (no separator, no group), in its `items`, in its `narrow`
items and in the list a mode gives it. An item placed only in menu bars needs no `icon`. The bar sits at the top by
default, keeps floating panels away, counts in `insets()`, and the navigation walks it like a dock.

### Modes and narrow screens

A mode swaps the items of some zones; below `narrow` px of host width the `narrow` variants apply.

<!-- example: layout/modes -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'pen', 'export'], narrow: { items: ['select', 'pen'] } },
    right: { kind: 'rail', items: ['undo'], narrow: false },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    export: { type: 'action', icon: 'download', label: 'Export' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
    play: { type: 'action', icon: 'play', label: 'Play' },
  },
  modes: { preview: { bottom: ['play'], right: null } },   // replaces items; null hides the zone
}

const layout = createLayout(host, spec)     // measures the host and sets `narrow` itself

layout.setMode('preview')
layout.setMode(null)                        // back to the zones as written
```
<!-- /example -->

A zone shows the first of: the user's arrangement ([`moveItem`](#saving-the-users-arrangement)), the mode's list, `narrow.items` while narrow, `items`. `narrow: false` hides the zone.

An item is placed once per context (base or a mode, wide or narrow), except a `panel` item: once as a button and once as its window. Each placement has its own `ItemView`; `emit` uses the zone you give, else the first visible.

### Responsive: hiding by available length

`hideBelow` drops an item while its zone has less than that many px along its axis; `fit: "end"` drops the last items until the rest fits.

<!-- example: layout/room -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', fit: 'end', items: ['undo', 'redo', 'layers', 'help'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    layers: { type: 'action', icon: 'layers', label: 'Layers' },
    help: { type: 'action', icon: 'circle-help', label: 'Help', hideBelow: 500 },
  },
}

const layout = createLayout(host, spec)

// `fit` needs the length of the items, which only the renderer knows.
layout.setItemExtents('right', { undo: 48, redo: 48, layers: 48, help: 48 }, { gap: 8, padding: 24 })

const stop = layout.trackObstacle('bar', bar, { edge: 'bottom' })
console.log(layout.room('right'))           // px left along the rail, null while unknown
stop()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', fit: 'end', items: ['undo', 'redo', 'layers', 'help'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    layers: { type: 'action', icon: 'layers', label: 'Layers' },
    help: { type: 'action', icon: 'circle-help', label: 'Help' },
  },
}
const height = ref(360)

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <input v-model.number="height" type="range" min="120" max="360" aria-label="Height of the view">
  <!-- MLayoutRail measures its items: shorten the view and the last ones leave -->
  <div ref="host" :style="{ position: 'relative', height: `${height}px` }">
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
```

</details>
<!-- /example -->

**Room** is the host's length along the axis (height for left and right, width for top and bottom, none for `panels`), minus the other zones and obstacles overlapping this zone's span. A rail loses the height of a sheet over its bottom, live; a dock beside the rail takes nothing. Give important items the lowest `hideBelow`, or none. Nothing hides until the host size is known: `createLayout` measures it, or give `hostSize` and call `measure()` when it changes.

#### Obstacles: what is over the view and is not a zone

Your own sheet or band takes room too. `trackObstacle(id, el, options)` follows it; `setObstacle(id, rect, options)` takes a host rectangle (`null` removes). It counts in `hideBelow`, `fit`, `room()` and, unless `insets: false`, `insets()`.

> [!IMPORTANT]
> Give `edge` unless the element is flush against a host edge (not for a floating band or a tall wrapper): the guess from its box can be wrong.

#### Dropping the items that do not fit

`fit` works on rails, docks, strips and launchers, after `hideBelow`; `keep: true` items stay. The renderer reports lengths with `setItemExtents(zone, extents, metrics)`, all optional:

| Metric | Meaning |
| --- | --- |
| `gap` | between two entries |
| `groupGap`, `groupPadding` | between the items of a group; the group's own padding and border |
| `separator` | a separator entry's length |
| `padding` | the zone's padding, border and margins to the host's edges |

An unlisted id keeps its length, a never-measured one counts as the average, `null` forgets all. An item returns with `FIT_SPARE` (6 px) to spare. A dropped tool stays active.

### Insets: what the zones cover

To centre a view in what is left free, read `insets()`: per edge, the far side of the visible zones anchored to it.

<!-- example: layout/insets -->
```ts
// keeps a 3D model centred in what the zones leave free
const centre = ({ top, right, bottom, left }: ReturnType<typeof layout.insets>) => {
  const w = host.clientWidth
  const h = host.clientHeight
  camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h)
}
centre(layout.insets())                            // the values now
const off = layout.subscribeInsets(centre)         // then at each change
addEventListener('pagehide', off)                  // call off() when your view goes away
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Insets, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['pen'] },
    right: { kind: 'rail', items: ['undo'] },
  },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
  },
}
const covered = ref<Insets>({ top: 0, right: 0, bottom: 0, left: 0 })

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <!-- the view stays centred in the free area -->
    <div
      style="position: absolute; display: grid; place-items: center"
      :style="{ top: `${covered.top}px`, right: `${covered.right}px`, bottom: `${covered.bottom}px`, left: `${covered.left}px` }"
    >
      Your view
    </div>
    <MLayout v-if="layout" :layout="layout" @insets="covered = $event" />
  </div>
</template>
```

</details>
<!-- /example -->

- Docks, rails, strips and sheets count (`insets: true | false` overrides). A dock under a sheet gives the sheet's top.
- `subscribeInsets` fires once per change, rounded to 0.1 px.
- When a block opens or is dragged while the zone's box stays still, mark the moving box (usually its clipping wrapper) `data-gos-cover`: it is measured instead, every frame during a CSS transition or animation. Without a DOM, `setZoneCover`.

### Sheets with stops (detents)

The core keeps the stops and the current one; the renderer measures, drags and snaps.

<!-- example: layout/sheet -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['layers'] },
    drawer: {
      kind: 'sheet', items: ['layers'],
      detents: ['header', { share: 0.5, header: 90 }, 'content'],
      detent: 1, detentMax: 0.9,
    },
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}

const layout = createLayout(host, spec)

const drawer = () => layout.view().zones.find((z) => z.id === 'drawer')!
console.log(drawer().detents, drawer().detent)     // your renderer sizes the sheet from these
layout.setDetent('drawer', 2)                      // and calls this when a drag snaps to a stop
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { providePanels } from 'gesture-os/panels/vue'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['layers'] },
    drawer: {
      kind: 'sheet', items: ['layers'],
      detents: ['header', { share: 0.5, header: 90 }, 'content'],
      detent: 1, detentMax: 0.9,
    },
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}
const panels = providePanels({ autosave: false })
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  panels.setHost(host.value)
  layout.value = createLayout(host.value!, spec, { panels })
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 420px">
    <MLayout v-if="layout" :layout="layout">
      <template #panel-layers>Your layer list</template>
      <!-- optional: your own header row instead of the icon, title and close button -->
      <template #sheet-header-layers="{ titleId, close }">
        <strong :id="titleId">Layers</strong>
        <button @click="close">Done</button>
      </template>
    </MLayout>
  </div>
</template>
```

</details>
<!-- /example -->

| Stop | Height |
|---|---|
| a number in (0, 1] | a share of the host's height |
| `"header"` | the sheet's header and grab bar only (first in the list) |
| `"content"` | the content's natural height, capped at `detentMax` × the host's height (default 0.92; last in the list) |
| `{ share?, header?, px? }` | the **largest** of: a share of the height, the header stop + `header` px, `px` |

At most four, shares ascending, `"header"` first and `"content"` last. The chosen one is saved in the snapshot.

### Saving the user's arrangement

Moves, folded zones, active tools, sheet stops and the mode are one JSON object.

<!-- example: layout/save -->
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

Moves are kept per mode and per narrow. `restore()` ignores unknown zones, items and modes.

**Moving, adding, removing.** An item is in a zone or it is not, and these write the same moves, which `snapshot()`
carries. All of them act in the current mode and width.

- `layout.moveItem(item, zone, index)` moves an item that is already in a zone. `index` counts the zone's entries
  (separators and groups count) without the item itself.
- `layout.addItem(item, zone, index?)` places an item that is in no button zone: typically an option that lives in
  menus, or a `menu` item, drawn there as a [menu button](#menus-opened-from-a-zone). Without `index`, at the end. It is
  false, and nothing changes, when the item or the zone is unknown, the zone is hidden, the item is already in a zone
  (use `moveItem`), the zone cannot draw it, or the item is a `header`, a `note`, an `inline` menu or has an `input`.
  A `panels` or `sheet` zone takes `panel` items only, and a panel's button and its window are two placements.
- `layout.removeItem(item, zone?)` takes it out of `zone`, or out of the button zone that holds it. Any item may go, one
  the spec had put there too. An emptied group goes with it, an active tool is no longer active, and a menu opened from
  that button closes.
- `layout.zoneOf(item)` is the button zone that holds it, or null: what a "Pin" / "Unpin" entry reads. A zone this mode
  or width hides still answers when no shown one holds the item.
- `layout.resetItems(zone?)` puts back what the spec says. An added item had no place there, so it leaves.
- `layout.items()` is the moves alone (`snapshot().overrides`), `layout.setItems(moves)` replaces them, cleaned as
  `restore()` cleans them, and touches nothing else. `layout.cleanItems(moves)` cleans without applying, and
  `layout.subscribeItems(fn)` is told of every change of the moves, even one that shows nothing now.

**Zones the user fills.** `"accepts": true` on a `dock`, `rail`, `strip` or `launcher` says the user may put items into
it: any item it can draw, or with a list (`["action", "toggle"]`) those types only. An empty list of items is fine:
`"items": []`. Such a zone is, like any empty zone, `visible: false` with `entries: []`; what an empty band looks like,
and when to show it (during a drag, say), is the renderer's.

- `layout.canPlace(item, zone)` is what a renderer asks during a drag: the zone is not hidden in this mode and width,
  `accepts` the item's type (an item it holds already can always be reordered), can draw it, and the item is not a
  `header`, a `note`, an `inline` menu or one with an `input`. A strip with no active tool still answers true.
- `addItem`, `moveItem` and `removeItem` are your application's and are not limited by `accepts`.
- **Icons.** An item without an icon may be placed in a zone that accepts items. Its `ItemView.icon` is `''`: draw its
  `short` name, else its `label`. Any other zone refuses it (a menu bar draws menu items by name). An item written in a
  zone of the JSON still needs its icon.
- **A tile keeps its place.** In an accepting zone, an item that is not in the zone's own list of the spec (the user put
  it there) stays while its `show` does not hold: `enabled: false`, not active, no badge, skipped by the navigation,
  emitting nothing. Elsewhere, and for the zone's own items, `show` removes it.
- **Conditions.** A zone has no target: `target` reads empty in the conditions of its items, so an option whose `show`
  or `when` reads `target`, `target.id` or `target.<key>` is judged as for its key. A `target` key of your own state,
  if you have one, is read as before.
- **A tap** on an item of any zone that nothing else takes runs its `command` with its `args`, as the same entry does in
  a menu (see [Commands, keys, navigation](#commands-keys-navigation)).

Out of scope: the entries of a `provider` are not items of the spec and cannot be placed; nothing draws drop places or
drags items (the [drag stream](#the-drag-stream) is unchanged); and no item says whether it may be pinned: offer what
you want, `canPlace` only looks at the zone and the type.

### Named arrangements

`createArrangements(layout, options?)` keeps several arrangements under names: where the user's items are (`layout.items()`,
every mode and width), not the mode, the folded zones or the tools. It stores nothing and has no clock.

<!-- example: layout/arrangements -->
```ts
const KEY = 'app.arrangements.v1'

const read = (): unknown => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
const arrangements = createArrangements(layout, { initial: read() })
arrangements.subscribe(() => localStorage.setItem(KEY, JSON.stringify(arrangements.toJSON())))

const work = arrangements.save('Work')                 // what is on screen now
layout.addItem('export', 'right')                      // the user pins one more thing: "Work" has changed
if (arrangements.state().active?.changed) arrangements.update(work)

arrangements.choose('preset:sculpt')                   // one written in the layout; unsaved moves are set aside
arrangements.choose(null)                              // and come back

const removed = arrangements.remove(work)
if (removed) arrangements.insert(removed.arrangement, removed.index)   // undo
```
<!-- /example -->

The layout may bring starting arrangements, listed first, with `preset: true` and the id `preset:<key>`, which cannot be
updated, renamed or removed. Each names the items of some button zones; the others keep theirs, minus those. It applies
to the default context (no mode, wide): choosing it drops the moves of the other modes.

```json
"arrangements": {
  "sculpt": { "label": { "en": "Sculpt", "fr": "Sculpture" }, "zones": { "left": ["brush", "smooth"], "bottom": ["undo", "redo"] } }
}
```

| `Arrangements` | |
| --- | --- |
| `state()` | `{ list, current, draft, active }`. `current`: the last one chosen or saved. `active`: `{ id, name, changed }` of the current one, else of the first that equals the screen, else null |
| `subscribe(fn)` | called after each change of the state, from here or from the layout |
| `save(name?)` | what is on screen, under a new id (returned). A taken name gets a number (`"Work 2"`); without a name, `nameOf(n)` (`"Arrangement 1"`) |
| `update(id)`, `rename(id, name)` | overwrite it with the screen; rename it |
| `remove(id)`, `insert(arrangement, index)` | `remove` returns `{ arrangement, index }` (the index among the saved ones), for `insert` to undo |
| `choose(id)` | applies it. Moves that are on screen and saved nowhere become the `draft`; `choose(null)` brings the draft back |
| `toJSON()` | `{ v: 1, list, current, draft }` with the saved ones: persist it and give it back as `options.initial`, which is read leniently |
| `destroy()` | stops following the layout |

In Vue, `useArrangements(arrangements)` is the state as a ref.

### The drag stream

An item with `drag: true` is a handle: a press that moves past the tap tolerance drags, for instance to [carry a view to another screen](handoff.md#placing-devices-and-dragging-to-an-edge).

<!-- example: layout/drag -->
```ts
layout.on('send:drag', (e) => {
  if (e.phase === 'start') ghost.hidden = false
  ghost.style.transform = `translate(${(e.at?.x ?? 0)}px, ${(e.at?.y ?? 0)}px)`
  if (e.phase === 'end') {
    ghost.hidden = true
    if (!e.cancelled) console.log('dropped at', e.at, 'after', e.dx, e.dy)
  }
})

layout.on('send:tap', () => { console.log('sent') })   // a press that does not move is still a tap
```
<!-- /example -->

- `start`, `move`…, `end`, with `cancelled: true` when cut short (Escape, pointer cancel, second finger, element leaving). `at` is in client px; `dx` / `dy` count from the press.
- The emit order applies to `start` only. Its taker (handler, or command with `move` and `end`) owns the stream, even if the item is disabled meanwhile. In JSON: `{ "pull": ["send:drag"] }` with `commands.command('pull', { start, move, end })`, which also gets `dx`, `dy`, `item`, `zone`, `mode` in `e.args`.
- Untaken, nothing more is emitted and `emit` returns false. A moved press is no tap, even after a hold.
- `id` (the pointer) separates two streams; a second `start` cancels an open one, `destroy()` ends all. `activate()` only taps.

### Zones that leave the application

A dock, rail, strip or launcher with `place: "page"` (or `"view"`, its layer once out) can be dragged out of an application's window. Your renderer moves it.

<!-- example: layout/place -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { tools: { kind: 'rail', items: ['pen'], place: 'page' } },
  items: { pen: { type: 'tool', icon: 'pen', label: 'Pen' } },
}

const layout = createLayout(host, spec, { place: placeFor })
layout.zone(zoneEl, 'tools')

handle.addEventListener('pointerdown', (e) => layout.grabZone('tools', e))

const draw = () => {
  const place = layout.placeOf('tools')
  handle.hidden = !place?.can()
  ;(place?.el ?? host).append(zoneEl)               // draw the zone where it is now
}
layout.subscribe(draw)
draw()
```
<!-- /example -->

- `place: (zone) => LayoutPlace` (`el`, `out`, `can()`, `grab()`, `home()`, `on()`) has the shape of `ctx.place` of [`gesture-os/apps`](apps.md), without importing it. The layout follows `on` until `destroy()`.
- Draw the zone in `placeOf(id).el` when not null; show a handle when `zone.place` is set and `can()`, calling `grabZone(id, event)` on its `pointerdown`. The zone must be registered. `homeZone(id)` brings it back.
- While out it leaves `insets()` and `keepOut()`, ignores `setZoneRect` / `setZoneCover`, has no `room()` and `fit` drops nothing. `setZoneOut` is the core call.
- On the space stage an air pointer can carry it.

### Checking a layout

Check it in a [test](testing.md), so that a typo never ships.

<!-- example: layout/check -->
```ts
import { checkLayout } from 'gesture-os/layout'

const { errors, warnings } = checkLayout({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['a', 'zz'] } },
  items: {
    a: { type: 'action', icon: 'Eye', label: 'A' },
    b: { type: 'action', icon: 'eye', label: 'B' },
  },
})

console.log(errors)     // items.a.icon: not kebab-case; zones.bottom.items[1]: "zz" is not defined
console.log(warnings)   // items.b: defined but placed in no zone
```
<!-- /example -->

`checkLayout` never throws: unknown ids, items placed twice, bad conditions, unknown fields and, with `bindings`, a `key` bound to another command. `parseLayout` returns the normalized spec or throws a `LayoutError` with every problem; it is idempotent, and both creators call it.

### Without a DOM

`createLayoutCore` runs in a test, a worker or a server: you give the sizes.

<!-- example: layout/core -->
```ts
import { createLayoutCore } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['undo'] },
    right: { kind: 'rail', items: ['help'] },
  },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo' },
    help: { type: 'action', icon: 'circle-help', label: 'Help', hideBelow: 500 },
  },
}

const state = { canUndo: false }
const layout = createLayoutCore(spec, { state: () => state })
console.log(layout.emit('undo', 'tap'))        // false: disabled, nothing is emitted

state.canUndo = true
layout.refresh()
layout.on('undo:tap', () => { console.log('undone') })
console.log(layout.emit('undo', 'tap'))        // 'undone', then true

// without a DOM, give the sizes yourself
layout.setHostSize(1000, 800)
layout.setZoneRect('bottom', { x: 300, y: 720, width: 400, height: 64 })
layout.setZoneRect('right', { x: 930, y: 200, width: 62, height: 300 })
console.log(layout.insets())                   // { top: 0, right: 70, bottom: 80, left: 0 }
```
<!-- /example -->

## Complete example

A real app: checked spec, own commands with keys and navigation, panels, saved arrangement, a centred view and the renderer [above](#writing-a-renderer). The Mastok version adds a context menu.

<!-- example: layout/complete -->
```ts
import { checkLayout, createLayout, layoutCommands, layoutKeepOut, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'
import { createPanels, localStorageStore } from 'gesture-os/panels'

const spec = {                                                        // layout.json
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'views', '|', 'layers'] },
    right: { kind: 'rail', fit: 'end', items: ['undo', 'redo'], narrow: { items: ['undo'] } },
    viewbar: { kind: 'strip', items: ['fit'] },
    float: { kind: 'panels', items: ['layers'] },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select', key: 'V' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit', key: 'F' },
    layers: { type: 'panel', icon: 'layers', label: 'Layers' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo', key: 'Mod+Shift+Z', when: 'canRedo' },
  },
}
const { errors, warnings } = checkLayout(spec)                        // also worth a test
if (errors.length) throw new Error(errors.join('\n'))
warnings.forEach((w) => console.warn(w))

const app = { canUndo: true, canRedo: false }
let layout: Layout | undefined

const os = createCommands({
  state: () => ({ ...app, ...layout?.layoutState() }),
  bindings: () => resolveBindings(layout?.bindings(), LAYOUT_BINDINGS, { 'layout:focus': ['key:F6'] }),
})

const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  keepOut: layoutKeepOut(() => layout),
})
panels.setHost(host)
panels.define({ id: 'layers', width: 220, defaultPosition: { anchor: 'top-left', x: 8, y: 8 } })
  .mount({ root: windowEl, bar: windowEl.querySelector<HTMLElement>('.bar')! })

layout = createLayout(host, spec, {
  commands: os,
  panels,
  state: () => app,
  actions: {
    undo: () => { view3d.undo(); app.canRedo = true; layout?.refresh(); return true },
    fit: () => { view3d.fit(); return true },
  },
})
layoutCommands(layout, os)
attachKeys(window, os)

const KEY = 'app.layout.v1'
try {
  layout.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
} catch { /* unreadable: keep the layout as written */ }
layout.subscribe(() => localStorage.setItem(KEY, JSON.stringify(layout!.snapshot())))

layout.subscribeInsets(({ top, right, bottom, left }) => view3d.setCentre((left - right) / 2, (top - bottom) / 2))
render(layout)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import { attach, attachKeys, createCommands, createGestures, resolveBindings } from 'gesture-os'
import { checkLayout, createLayout, layoutCommands, layoutKeepOut, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MContextMenu, MLayout, MLayoutItem } from 'mastok/layout'

const spec = {                                                        // layout.json
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'views', '|', 'layers'] },
    right: { kind: 'rail', fit: 'end', items: ['undo', 'redo'], narrow: { items: ['undo'] } },
    viewbar: { kind: 'strip', items: ['fit'] },
    float: { kind: 'panels', items: ['layers'], narrow: { kind: 'sheet' } },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select', key: 'V' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit', key: 'F' },
    layers: { type: 'panel', icon: 'layers', label: 'Layers' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo', key: 'Mod+Shift+Z', when: 'canRedo' },
  },
  menus: { '*': ['fit', '|', 'undo', 'redo'] },
}
const { errors } = checkLayout(spec)
if (errors.length) throw new Error(errors.join('\n'))

const app = reactive({ canUndo: true, canRedo: false, zoom: 1 })
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

const gestures = createGestures()
const os = createCommands({
  gestures,
  state: () => ({ ...app, ...layout.value?.layoutState() }),
  bindings: () => resolveBindings(layout.value?.bindings(), LAYOUT_BINDINGS, {
    'layout:focus': ['key:F6'],
    menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  }),
})

const panels = providePanels({
  store: localStorageStore('app.panels.v1'),
  keepOut: layoutKeepOut(() => layout.value),
})

const KEY = 'app.layout.v1'
let detach: Array<() => void> = []

onMounted(() => {
  panels.setHost(host.value)
  const made = createLayout(host.value!, spec, {
    commands: os,
    panels,
    state: () => app,
    actions: {
      undo: () => { app.canRedo = true; return true },
      fit: () => { app.zoom = 1; return true },
    },
  })
  try {
    made.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch { /* unreadable: keep the layout as written */ }
  made.subscribe(() => localStorage.setItem(KEY, JSON.stringify(made.snapshot())))
  layout.value = made

  detach = [attach(host.value!.querySelector<HTMLElement>('.view')!, gestures), attachKeys(window, os), layoutCommands(made, os)]
})
watch(app, () => layout.value?.refresh())
onUnmounted(() => {
  detach.forEach((off) => off())
  layout.value?.destroy()
  os.destroy()
})
</script>

<template>
  <div ref="host" style="position: relative; height: 480px; overflow: hidden">
    <div class="view" style="position: absolute; inset: 0">Your view, zoom {{ app.zoom }}</div>
    <template v-if="layout">
      <MLayout :layout="layout" :panel-defaults="{ width: 220 }">
        <!-- MLayout's strip draws only its slot -->
        <template #strip-viewbar="{ zone }">
          <template v-for="entry in zone.entries">
            <MLayoutItem v-if="entry.type === 'item'" :key="entry.item.id" :item="entry.item" :zone="zone.id" />
          </template>
        </template>
        <template #panel-layers>Your layer list</template>
      </MLayout>
      <MContextMenu :layout="layout" />
    </template>
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

[Mastok](https://mastok.gesture-os.com/) draws this block: the same spec and the same `createLayout`, no renderer of yours.

| Component (`mastok/layout`) | What it draws |
| --- | --- |
| [`MLayout`](https://mastok.gesture-os.com/) | Every zone over a positioned parent; props `layout` (or `provideLayout`), `icons`, `inset`, `rail-top`, `panel-defaults`…; emits `insets`. |
| [`MContextMenu`](https://mastok.gesture-os.com/) | The open `layout.menu`: placing, submenus, accordions, swatches, keyboard, outside press. |
| [`MLayoutDock`, `MLayoutRail`, `MLayoutLauncher`, `MLayoutStrip`, `MLayoutSheet`, `MLayoutPanels`](https://mastok.gesture-os.com/) | One zone each, used by `MLayout`. |
| [`MLayoutItem`](https://mastok.gesture-os.com/) | One item button, for your own content inside a strip. |

The spec, state, commands and icons stay yours, and:

- A strip shows only its `#strip-<zoneId>` slot, not its items: draw them with `MLayoutItem`.
- Windows need `providePanels()` in an ancestor, and `panels.setHost(host)` before `MLayout` mounts.
- Window content goes in `#panel-<panelId>`, a sheet's own header in `#sheet-header-<panelId>`.
- `MLayoutRail` reports its item lengths, so `fit` works on a rail without code.
- A zone with `place` gets its handle and is moved for you.

## Reference

### The format

`version: 1`, `narrow` (px, default 600), `zones`, `items`, `modes` (`{ "<mode>": { "<zone>": [refs] | null } }`),
[`menus`](#context-menus) and [`arrangements`](#named-arrangements) (`{ "<key>": { "label", "zones": { "<zone>": [refs] } } }`). A ref is an item id, `"|"` (separator) or a list of ids (a group, one level). Zone, item and mode ids become trigger origins, so they match
`[A-Za-z][A-Za-z0-9_.-]*` and cannot be `layout`, `menu` or a reserved origin (`mouse`, `touch`, `key`, `hand`…).

#### Zones

| Kind | What it is | Default side | `keepOut` | `insets` | `fit` |
|---|---|---|:---:|:---:|:---:|
| `dock` | a bar of buttons along an edge | bottom | ✓ | ✓ | ✓ |
| `rail` | a column of buttons along a side | right | ✓ | ✓ | ✓ |
| `strip` | a band shown **only while the tool that owns it is active** | bottom | ✓ | ✓ | ✓ |
| `launcher` | a column with a collapse toggle | left | ✓ | | ✓ |
| `panels` | floating windows: each item is a [panel](panels.md) window | none | | | |
| `sheet` | a bottom sheet holding windows, with optional stops | bottom | | ✓ | |
| `menubar` | a bar of [`menu` items](#menus-opened-from-a-zone), nothing else; not collapsible by default | top | ✓ | ✓ | |

| Zone field | Meaning |
|---|---|
| `kind` | one of the kinds above |
| `items` | the items, `"\|"` and groups |
| `accepts` | `true` or a list of item types (a dock, rail, strip or launcher): the user may put items in (see [Saving the user's arrangement](#saving-the-users-arrangement)) |
| `label` | text: a string, or `{ <lang>: string }` |
| `side` | `top`, `bottom`, `left`, `right`; the defaults are in the table above |
| `collapsible`, `collapsed` | a collapse toggle (on by default for a `launcher`) and the initial state |
| `keepOut` | floating panels keep away from it (defaults above) |
| `insets` | the zone counts in [`layout.insets()`](#insets-what-the-zones-cover) (defaults above) |
| `narrow` | `false` hides the zone on a narrow screen; `{ kind?, items? }` replaces its kind and items there |
| `fit` | `"end"`: when the items do not fit, the last ones are left out (see [Fit](#dropping-the-items-that-do-not-fit)) |
| `place` | `"page"` or `"view"` (a dock, rail, strip or launcher): the zone may leave its window and takes that layer once out (see [Zones that leave the application](#zones-that-leave-the-application)); ignored, with a warning, on a sheet or floating panels |
| `modified` | a condition: the zone shows the "changed" dot (a folded launcher's dot) without marking an item |
| `detents`, `detent`, `detentMax` | sheets only: the stops, the one it opens at, the cap of a `"content"` stop (see [Sheets](#sheets-with-stops-detents)) |

#### Items

| Type | A tap does (built-in) | Typical use |
|---|---|---|
| `tool` | sets or clears the zone's **active tool** (one per zone) and shows its `strip` | a mode with its own band of actions |
| `toggle` | nothing by itself: your command flips your state, `active` reads it back; or it follows a [commands toggle](commands.md#toggles-and-choices) (`setting`, `choice` + `option`) and flips it | X-ray, snapping, night view |
| `action` | nothing by itself: your command runs | undo, save, export |
| `panel` | toggles the panel `panel` (default: the item id) | the layers window |
| `value` | nothing by itself: names a [commands value](commands.md#values) (`value`, default the item id) for sliders | volume, opacity |

| Item field | Meaning |
|---|---|
| `type`, `icon`, `label` | required (`icon` only for an item placed in a zone other than a `menubar`). `label` is a string or `{ <lang>: string }`, picked by `setLang`. `type: "menu"` is a submenu, or a button that opens one: see [Context menus](#context-menus) and [Menus opened from a zone](#menus-opened-from-a-zone) |
| `short` | a shorter name for a narrow button, written like `label` (text, per language or plural, `{key}` filled); read as `ItemView.short`, null without one. Ignored, with a warning, on a `header` or a `note` |
| `activeIcon`, `activeLabel` | replace `icon` and `label` while the item is active **or armed** |
| `title`, `activeTitle` | the tooltip, and its active form |
| `ariaLabel`, `activeAriaLabel` | the spoken name when it must differ from the short visible `label` |
| `key` | a shortcut in `key:` syntax (`Mod+Z`, `Shift+F10`); stored canonical; listed by `layout.bindings()`; shown as `ItemView.keyLabel` |
| `items`, `provider` | `menu` items only: the entries, or the provider of them (exactly one). See [Context menus](#context-menus) |
| `command`, `args` | menu entries, and their keys: the command (default the item id) with its arguments. See [Context menus](#context-menus) |
| `swatch`, `keepOpen`, `input`, `inline` | menu entries only: a colour dot, keep the menu open, ask for a colour, insert a menu's entries in place. `type: "header"` is a menu caption. `label` also takes a plural and `{key}` fillers. See [Context menus](#context-menus) |
| `strip` | tools: the `strip` zone shown while the tool is active |
| `panel`, `value` | the panel id or value name (default: the item id) |
| `setting` | `toggle` items: the name of a commands toggle (default: the item id). When one is registered under it, the item is active while it is on (an explicit `active` still wins) and a tap nobody took flips it, with no app state. With none registered the item reads `state[id]` as before; registering or removing one later is followed |
| `choice`, `option` | `toggle` items, together, exclusive with `setting`: active while the commands choice equals `option`; an untaken tap sets it. Mutually exclusive items share one `choice` |
| `show` | condition on the app state: false **removes** the item (separators tidy up) |
| `when` | condition: false **greys it out** (`enabled: false`, emits nothing) |
| `active`, `modified` | conditions for the active state and the "changed" dot |
| `badge`, `badgeColor` | the name of a state key holding a number or text; a colour name for it |
| `confirm` | the first tap **arms** it (`armed`, shows `activeLabel`), a second within 3 s runs it |
| `color`, `tint`, `compact` | for the renderer: `tint: "always"` tints the item with its `color` at rest too |
| `expands` | the item says `aria-expanded` instead of `aria-pressed` (always true for a tool with a `strip`) |
| `drag` | `true`: the item is a handle. Pressing it and moving past the tap tolerance starts the continuous gesture `drag` (see [the drag stream](#the-drag-stream)); a plain tap still taps. Without it the item has no drag listener at all (`ItemView.drag`) |
| `hideBelow` | px: left out while its zone has less room than this (see [Room](#responsive-hiding-by-available-length)) |
| `keep` | `true`: a zone's `fit` never leaves it out |

Conditions use the [`when` syntax of bindings](commands.md#conditions-when) (`"canUndo"`, `"!readOnly"`, `"tool:wire"`, or
a list that must all hold), read on `state()` plus `layout.navigating`, `layout.mode` and `layout.narrow`.

### The view model

`layout.view()` returns the same object until something visible changes, and `subscribe` is called once per change, so
you can compare by identity. `LayoutView` is `{ mode, narrow, lang, navigating, focus: { zone, item } | null, zones }`.

| `ZoneView` | |
| --- | --- |
| `id`, `kind`, `side`, `label` | `kind` is after `narrow` |
| `visible` | false for a strip without its tool and a zone with nothing to show |
| `collapsible`, `collapsed` | the toggle and its state |
| `keepOut`, `owner` | `owner`: the tool that shows a strip |
| `place`, `out` | `"page"`, `"view"` or null (it cannot leave), and whether it is out now |
| `focused`, `toggleFocused` | the navigation focus |
| `modified`, `badge` | a shown item is modified (or the zone's condition); the items' badges added up, a text badge counting 1 |
| `detents`, `detentMax`, `detent` | sheets |
| `accepts` | the user may put items into it here |
| `entries` | `{ type: 'item', item }`, `{ type: 'separator' }` or `{ type: 'group', items }`; separators never lead, trail or double |

| `ItemView` | |
| --- | --- |
| `id`, `type`, `icon`, `label`, `ariaLabel`, `title` | in the language of `setLang`, active and armed forms applied |
| `short` | the item's `short` name, or null |
| `key`, `keyLabel` | canonical (`Mod+Z`) and for the platform (`⌘Z` / `Ctrl+Z`) |
| `enabled`, `active`, `modified`, `armed`, `focused` | states to draw |
| `badge`, `badgeColor`, `color`, `tint`, `compact` | |
| `expands`, `strip`, `panel`, `value`, `drag` | |
| `swatch`, `input`, `swatches` | menus: the current colour, `'color'` / `'swatches'`, the row `{ value, label }[]` |

`MenuView` is `{ swatch, title, icon, item, zone, anchor, target, at, source?, entries, path, focus, focusSwatch }`
(`icon` is the menu's, or the item's for a menu opened from an item; `item`, `zone` and `anchor` are null for a context
menu). `entries` are the ones above,
plus `{ type: 'header', id, label }`, `{ type: 'note', id, label, icon }` and
`{ type: 'submenu', item, mode: 'side' | 'inline', open, entries }` (`entries` only while open). `path` lists the open
submenus and `focus` the focused entry of the innermost level (a menu opened with `source: 'key'` focuses its first).

### Events

`layout.on(pattern, handler, { priority, when, id })` takes `item:tap`, `item:*`, `*:tap` or `*`, the most specific
first, and returns the function that removes it. The handler gets a `LayoutEvent`:

| Field | Meaning |
| --- | --- |
| `item`, `gesture`, `trigger` | `'undo'`, `'tap'`, `'undo:tap'` |
| `zone`, `mode` | where it was used, and the mode then |
| `source` | `'mouse'`, `'touch'`, `'key'`, `'hand'`, `'layout'`… |
| `at`, `mods` | the point (client px from the DOM layer) and the modifier keys |
| `native`, `actor` | the original event, and who acted |
| `phase`, `dx`, `dy`, `cancelled`, `id` | `drag` only |

The other subscriptions are `subscribe(view)`, `subscribeInsets(insets)` and `menu.subscribe(menuView | null)`; each
returns its unsubscribe.

### Creating a layout

| Function | Returns | |
| --- | --- | --- |
| `createLayoutCore(specOrJson, options?)` | `LayoutCore` | no DOM: state, view, emit, navigation, room, insets, menus |
| `createLayout(host, specOrJson, options?)` | `Layout` | the core plus measures, the narrow flag and pointer gestures |
| `layoutKeepOut(() => layout)` | `(host) => Rect[]` | `keepOut` for `createPanels`, whatever is created first |
| `layoutCommands(layout, commands)` | unregister | the six `layout:*` commands |

| `LayoutCoreOptions` | Default | |
| --- | --- | --- |
| `state` | `() => ({})` | your state, read at each use |
| `commands` | its own | your [commands](commands.md) instance |
| `actions` | | `{ name: handler }`, registered as commands |
| `bindings` | | layered over the defaults, for the core's own commands only |
| `panels` | | what `createPanels()` returns (anything with `get`, `relayout`) |
| `target` | nearest `[data-gos-target]` | `(at, native) => MenuTarget \| null`, what a menu is about |
| `providers` | | `{ name: (target) => entries }` for `provider` submenus and `swatchesFrom` |
| `mode`, `lang`, `narrow` | `null`, `null`, `false` | initial values |
| `confirmMs` | `3000` | how long a `confirm` item stays armed |
| `now`, `setTimer`, `clearTimer` | real clock | for [tests](testing.md) |

| `LayoutOptions` (DOM) adds | Default | |
| --- | --- | --- |
| `narrow` | measured | a fixed flag |
| `hostSize` | the host's | a size, or a function read at each measure |
| `place` | | `(zone) => LayoutPlace` |
| `press` | | [press tolerances](configuration.md#press) of the items |
| `attach` | | options of `attach` for the items |
| `window` | global | for `resize`, keys and blur |
| `frame` | `requestAnimationFrame` | next-frame scheduler returning a cancel |

### LayoutCore

| Member | |
| --- | --- |
| `spec`, `commands`, `mode`, `narrow`, `lang`, `navigating` | read-only |
| `view()`, `subscribe(fn)`, `refresh()` | the render model; read the state again |
| `setMode(mode)`, `setNarrow(b)`, `setLang(lang)` | an unknown mode shows the base lists |
| `setCollapsed(zone, b)`, `toggleCollapsed(zone)` | folding drops the zone's pending confirmations |
| `setTool(zone, item \| null)` | the zone that holds the tool, not its strip; a tool that stops being shown is cleared |
| `setDetent(zone, index)` | ignored for another kind or an index out of range |
| `on(…)`, `emit(item, gesture, input?)` | `input`: `source`, `at`, `mods`, `zone`, `native`, `anchor`, `actor`, `phase`, `dx`, `dy`, `cancelled`, `id` |
| `item(id)` | the `ItemView` of any item against the current state, placed in a zone or not; `key` falls back to the first key bound to its command. Null for an unknown id, a `header`, a `note`, or while `show` does not hold |
| `bindings()`, `layoutState()` | for your commands instance |
| `menu` | `open(input)` (replaces an open one), `close()` (drops confirmations), `view()`, `subscribe(fn)` (never twice the same view), `activate(id, { value }?)` (runs and closes; opens a submenu; arms a `confirm`), `openSubmenu(id)`, `key(key)` |
| `attachPanels(panels)` | returns detach |
| `setHostSize(w, h)`, `room(zone)` | |
| `setZoneRect(zone, rect)`, `setZoneCover(zone, rect)`, `keepOut(host)` | |
| `setZoneOut(zone, out)` | zones with a `place` key only |
| `setObstacle(id, rect, { edge, insets })`, `setItemExtents(zone, extents, metrics)` | |
| `insets()`, `subscribeInsets(fn)` | |
| `focusStart(zone?)`, `next()`, `prev()`, `nextZone()`, `prevZone()`, `activate(input?)`, `exit()` | navigation |
| `snapshot()`, `restore(snapshot)`, `moveItem(item, zone, index)`, `resetItems(zone?)` | the user's arrangement |
| `addItem(item, zone, index?)`, `removeItem(item, zone?)`, `zoneOf(item)`, `canPlace(item, zone)` | pins and zones the user fills (see [Saving the user's arrangement](#saving-the-users-arrangement)) |
| `items()`, `setItems(moves)`, `cleanItems(moves)`, `subscribeItems(fn)` | the moves alone, for [named arrangements](#named-arrangements) |
| `label(label)` | a label of the layout in its language, `{key}` filled from the state |
| `destroy()` | |

### Layout (DOM) adds

| Member | |
| --- | --- |
| `host` | the host element |
| `zone(el, zoneId)` | measures the element (and its `data-gos-cover` box); returns cleanup |
| `item(el, itemId, zoneId?)` | emits tap, hold and doubleTap (one nobody takes counts as a tap), and drag for `drag: true`; a `menu` item's element is passed as `anchor`; returns cleanup. `item(id)`, with an id alone, is the one of `LayoutCore` |
| `trackObstacle(id, el, { edge, insets })` | live obstacle; returns stop |
| `placeOf(zoneId)`, `grabZone(zoneId, event)`, `homeZone(zoneId)` | zones with `place`; the last two return true when the host did it |
| `measure()` | measures the host and the zones now |

### Vue (gesture-os/layout/vue)

| Export | |
| --- | --- |
| `provideLayout(layout)` | to the subtree; not destroyed with the scope |
| `useLayout()` | `{ layout, view }`, a shallow ref |
| `watchLayoutState(source, layout?)` | `refresh()` when what `source` reads changes; returns stop |
| `useLayoutZone(zone, elRef)`, `useLayoutItem(item, elRef, zone?)` | register an element while it exists |
| `useLayoutObstacle(id, elRef, options?)` | an obstacle while mounted |
| `useLayoutMenu()` | `{ layout, menu }`, null while closed |
| `useArrangements(arrangements)` | the state of [named arrangements](#named-arrangements) as a ref |
| `useLayoutPlace(zone)` | `{ el, out, can, grab(e), home() }`; inert without `place` |
| `layoutKey` | the injection key |

With a plain core, the registering composables do nothing.

### Attributes and CSS hooks

The layout writes no attribute and no style. It reads:

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-gos-cover` | a box around a zone | the box measured for `insets()` |
| `data-gos-target`, `data-gos-id` | your view's elements | the default target of a context menu |

### Config keys

The layout reads no key of the [config file](configuration.md) by itself. Pass `press` for the items' tolerances; the
spec's own defaults are `narrow` 600, `detentMax` 0.92, and per kind the table under [Zones](#zones).

### Spec helpers and constants

| Export | |
| --- | --- |
| `checkLayout`, `parseLayout`, `LayoutError` | see [Checking a layout](#checking-a-layout) |
| `formatKey(key, { mac? })` | a key for display; `mac` defaults to what `navigator` says |
| `zoneKindOf(spec, zone, narrow)`, `zoneItemsOf(spec, zone, mode, narrow)`, `idsOf(refs)`, `placedIds(spec)` | what a zone shows; the ids placed in zones |
| `idProblem`, `conditionProblem`, `canonicalKey`, `isPlural`, `isDetentLargestOf` | single checks |
| `targetOfEvent(native)` | the `[data-gos-target]` of an event |
| `LAYOUT_BINDINGS`, `LAYOUT_NAV_BINDINGS`, `LAYOUT_KEY_BINDINGS` | default navigation bindings |
| `ZONE_KINDS`, `SIDES`, `ITEM_TYPES`, `ITEM_TINTS`, `ZONE_FITS`, `FIT_KINDS`, `WINDOW_KINDS`, `ZONE_PLACES`, `PLACE_KINDS` | the allowed values |
| `DEFAULT_SIDE`, `DEFAULT_KEEP_OUT`, `DEFAULT_INSETS` | per kind |
| `DEFAULT_NARROW` (600), `MAX_DETENTS` (4), `DEFAULT_DETENT_MAX` (0.92), `FIT_SPARE` (6) | |
| `SEPARATOR` (`"\|"`), `ZONE_TOGGLE` (`"@toggle"`), `NO_INSETS` | |
| `ID_PATTERN`, `ICON_PATTERN`, `POINTER_GESTURES`, `WINDOW_GESTURES`, `DETENT_FIELDS` | |

Types: `LayoutSpec`, `ZoneSpec`, `ItemSpec`, `ItemRef`, `ZoneKind`, `ItemType`, `ItemTint`, `Side`, `ZoneFit`, `ZonePlace`,
`ZoneNarrow`, `Condition`, `LayoutText`, `LayoutLabel`, `LayoutPlural`, `Detent`, `DetentLargestOf`, `LayoutView`,
`ZoneView`, `ItemView`, `EntryView`, `MenuSpec`, `MenuView`, `MenuEntry`, `MenuTarget`, `MenuOpenInput`, `MenuProvider`,
`MenuProviderEntry`, `LayoutMenu`, `LayoutEvent`, `LayoutGesture`, `LayoutPhase`, `LayoutHandler`,
`LayoutHandlerOptions`, `EmitInput`, `LayoutSnapshot`, `Insets`, `ObstacleOptions`, `FitMetrics`, `LayoutPanels`,
`LayoutPlace`, `LayoutNavigation`, `LayoutCheck`, `CheckLayoutOptions`, `LayoutCoreOptions`, `LayoutOptions`, `LayoutCore`,
`Layout`, `HostSize`, and in Vue `UseLayout`, `UseLayoutPlace`.

### How it fits together

```mermaid
flowchart LR
  J["layout.json"] --> P["parseLayout<br/><sub>checked, normalized</sub>"]
  S["app state<br/><sub>state()</sub>"] --> C
  P --> C["Layout core<br/><sub>mode · narrow · room · user moves</sub>"]
  C -- "view()" --> R["Renderer<br/><sub>MLayout · yours</sub>"]
  R -- "tap · hold · doubleTap" --> E{{"emit<br/>&lt;item&gt;:&lt;gesture&gt;"}}
  E --> H["layout.on handlers"]
  E --> K["commands.trigger<br/><sub>bindings</sub>"]
  E --> B["built-ins<br/><sub>tool · panel</sub>"]
  R -- "zone boxes" --> C
  C -- "keepOut" --> F["createPanels"]
  C -- "insets()" --> V["3D view framing"]
```

The full list is at <https://gesture-os.com/docs/#/layout>.

## Rules and limits

- Nothing is drawn, no icon loaded, no CSS shipped; sheets are sized and dragged by the renderer.
- **The default menu target** is the `[data-gos-target]` under the pointer, inside the element the event reached, so a view wired with `attach()` works. Draw the menu outside the attached element: inside it, pointer capture takes the click from its buttons.
- Your state is not watched (`refresh()`); commands toggles, choices and linked panels are.
- A `provider`'s entries are not items of the spec: they cannot be placed in a zone.
- `key` clashes are only reported for items placed in zones, and for the options a key can reach in the menus of a `menu` item placed in a zone.
- `snapshot()` holds no app state and not where a zone is (`out`).

---

<div align="center">

[← Hands](hands.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Handoff →](handoff.md)

</div>
