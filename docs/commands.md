<div align="center">

<img src="media/brand/icons/commands.svg" width="72" alt="" />

# Commands and bindings

**Register a function under a name, and let the bindings say which click, finger, key, hand or button calls it.**

<code>import { createCommands, attachKeys, resolveBindings } from 'gesture-os'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

A command is something the user wants to do, such as `menu` or `undo`, whatever starts it: a click, a long press, a fist
in front of a camera, a key, an AI agent. The bindings are plain JSON, so users can change them. The same core owns
settings (values, switches, lists) and their undo entries. It draws nothing and binds nothing by itself.

## Minimal

<!-- example: commands/minimal -->
```ts
import { createCommands, attachKeys } from 'gesture-os'

const os = createCommands({
  bindings: { save: ['key:Mod+S'] },          // Mod: ⌘ on macOS, Ctrl elsewhere
})
os.command('save', () => save())              // the function, under a name

attachKeys(window, os)                        // without this, no key arrives
```
<!-- /example -->

A binding lists the triggers of a name, written `<origin>:<gesture>`. Keys arrive through `attachKeys` (or `os.key`),
pointer gestures through the `gestures` option.

## Step by step

### Mouse and touch gestures

Give `createCommands` a [gesture core](gestures.md) and its events become [triggers](#triggers). `touch:` covers fingers
and pens.

<!-- example: commands/gestures -->
```ts
import { createGestures, attach, createCommands } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)                      // the element that receives the pointer

const os = createCommands({
  gestures,                                   // its gestures become triggers
  bindings: { menu: ['mouse:rightClick', 'touch:hold', 'touch2:tap'] },
})
os.command('menu', (e) => openMenu(e.at))     // e.at: where, in client pixels
```
<!-- /example -->

### Keyboard

`attachKeys` listens for `keydown` on a window or an element. `Mod` is ⌘ on macOS and Ctrl elsewhere.

<!-- example: commands/keyboard -->
```ts
import { attachKeys } from 'gesture-os'

const detach = attachKeys(panel, os, {        // a window or any element
  filter: () => !dialogOpen,                  // false: this keydown is left alone
  preventDefault: true,                       // the default: only when a key was taken
  editable: false,                            // the default: keys typed in a field are ignored
})

detach()                                      // removes the listener
```
<!-- /example -->

- IME composition and bare modifier keys are ignored.
- A digit is also read from its physical key, so `key:1` works on an AZERTY keyboard.
- Held keys do not repeat a command or a toggle unless the binding says `"repeat": true`. A value with a `step` repeats
  unless the binding says `"repeat": false`.

### Feeding other sources

A game controller, a MIDI pad or a network peer goes through `os.trigger(text, input)`. For
[hands](hands.md#bindings-hands-as-triggers), `bindHands` does it for every event.

<!-- example: commands/sources -->
```ts
import { bindHands } from 'gesture-os/hands'

// hands: every hand event is offered as a trigger, such as "hand:thumbupHold"
bindHands(hands, os)

// anything else: name the trigger yourself
os.trigger('pad:A', { source: 'gamepad' })
os.trigger('hand:fist', { at: { x: 200, y: 100 } })
```
<!-- /example -->

A stream passes `phase` (`start`, `move`, `end`), absolute `measures`, and an `id` that tells two hands apart.

### One taker per trigger

Several commands may be bound to one trigger; only one runs. A handler that returns `false` passes to the next.

<!-- example: commands/takers -->
```ts
// bindings: { "deselect": ["key:Escape"], "close": ["key:Escape"] }

os.command('deselect', () => {
  if (selection.length === 0) return false    // not taken: the next candidate is asked
  selection.clear()
}, { priority: 1 })                           // asked first

os.command('close', () => closePanel())
```
<!-- /example -->

The full order is in [Dispatch](#dispatch).

### Conditions: `when`

`when` lets one trigger mean different things depending on what `state()` returns.

<!-- example: commands/when -->
```ts
import { createGestures, attach, createCommands } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)                                        // `mouse:tap` comes from here

const os = createCommands({
  gestures,
  state: () => ({ focus: app.focus, tool: app.tool }),
  bindings: {
    pick: [{ trigger: 'mouse:tap', when: '!tool:wire' }],
    connect: [{ trigger: 'mouse:tap', when: ['tool:wire', 'focus'] }],
  },
})
os.command('pick', () => pick(), { when: (e) => !e.mods.alt })   // a function, on the registration
os.command('connect', () => connect())
```
<!-- /example -->

| Item | True when |
| --- | --- |
| `focus` | `state.focus` is truthy |
| `!focus` | `state.focus` is falsy |
| `mode:edit` | `String(state.mode) === 'edit'` |
| `!mode:edit` | `String(state.mode) !== 'edit'` |

A list is true when all its items are. A registration can also take a function of the event.

### Continuous commands

A function is a discrete command. An object with `start`, `move` and `end` follows a drag or a pinch drag.

<!-- example: commands/continuous -->
```ts
// bindings: { "orbit": ["mouse:drag", "touch:drag", "key:Home"] }

os.command('orbit', {
  start: (e) => { e.data.from = view.camera() },      // return false to leave the drag to another
  move: (e) => view.orbit(e.gesture!.dx, e.gesture!.dy),
  end: (e) => { if (e.cancelled) view.restore(e.data.from) },
  run: () => view.reset(),                            // a key, a button or os.run
})
```
<!-- /example -->

- The command whose `start` did not return `false` owns the stream: it alone gets the `move`s and the `end`.
- `end` has `cancelled: true` after Escape, a window blur or a second finger.
- `e.data` is a scratch object shared by the phases of one stream.
- A command with no `start` is skipped for continuous triggers.

### Values

A setting with a range (zoom, opacity, an exploded view) is a value: everything writes through it, and each finished
change calls `commit` once, which is your undo entry.

<!-- example: commands/values -->
```ts
// bindings: { "explode": [{ "trigger": "mouse:Alt+drag", "map": "y" },
//                         { "trigger": "key:E", "step": 0.25 },
//                         { "trigger": "key:Shift+E", "step": -0.25 }] }

os.value('explode', {
  range: [0, 1],
  get: () => view.explode,
  set: (v) => { view.explode = v },
  commit: (from, to) => undo.push({ explode: [from, to] }),   // once per finished change
  snap: [0, 0.5, 1],
})
os.watch('explode', (v) => { slider.value = String(v) })      // keeps the slider in step

// the slider writes through the same value
let grab: ReturnType<typeof os.grab> = null
slider.oninput = () => { grab ??= os.grab('explode', 'slider'); grab?.to(+slider.value) }
slider.onchange = () => { grab?.end(); grab = null }          // one commit for the whole drag
```
<!-- /example -->

```json
"explode": [
  { "trigger": "hands:spread", "map": "distance", "gain": 1.25 },
  { "trigger": "hand:pinchDrag", "map": "y", "when": "focus:explode" }
]
```

| Kind of trigger | What happens |
| --- | --- |
| Continuous (`start` / `move` / `end`) | The value and the measure are noted at `start` (`v0`, `m0`). Each `move` aims for `v0 + gain × (m − m0)`, clamped; `set` is called at most once per frame, only when the value changed, eased by `smooth`. At the end the value snaps to a `snap` point within `snapWithin`, then `commit(v0, final)`. A cancelled end puts `v0` back and commits nothing. |
| Discrete with `step` | Adds `step`, clamped, then `set` and `commit`. |
| Discrete without `step` | Goes to the top of the range if the value is below the middle, else to the bottom. |

- Pointer measures `x` and `y` are in screen heights (`scale()`, default `innerHeight`), up is positive: with `gain: 1`,
  a drag the height of the screen covers one unit.
- One holder at a time: while a gesture or a slider holds a value, other continuous triggers skip it, `grab` returns
  `null` and `run` returns `false`. `os.holder(name)` says who holds it.

### Toggles and choices

An on/off switch or a list of options works like a value: `when`, watchers, `notify`, `commit`, snapshots.

<!-- example: commands/toggles -->
```ts
// bindings: { "grid": ["key:G"], "units": [{ "trigger": "key:U", "step": 1 }] }

os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })
os.choice('units', {
  options: ['mm', 'cm', 'in'],                // or a function, for a list that changes
  get: () => view.units,
  set: (v) => { view.units = v },
})

os.watch<boolean>('grid', (on) => gridButton.setAttribute('aria-pressed', String(on)))
gridButton.onclick = () => os.run('grid')     // flips
os.run('units', { to: 'cm' })                 // false when "cm" is not an option
os.run('units', { by: -1 })                   // one step back, wrapping
```
<!-- /example -->

- A discrete trigger flips a toggle, or moves a choice by the binding's `step` (default 1), wrapping.
- A toggle or a choice is not continuous: a drag binding never takes it.
- `commit(from, to)` is called once per change, not when nothing changed. A `set` that throws is logged, and no watcher
  is told and nothing is committed.

### Bindings in JSON

`resolveBindings` merges layers: the app's defaults, its config file, the user's settings.

<!-- example: commands/layers -->
```ts
import { createCommands, resolveBindings, checkBindings, type BindingsLayer } from 'gesture-os'

const defaults: BindingsLayer = {
  menu: ['mouse:rightClick', 'touch:hold'],
  undo: ['key:Mod+Z', 'touch3:tap'],
}
const saved = localStorage.getItem('bindings')
let user: BindingsLayer = saved ? JSON.parse(saved) : {}      // { "undo": null } unbinds undo

for (const warning of checkBindings(user)) console.warn(warning)

// a function: read at each dispatch, so a new `user` applies at once
let merged = resolveBindings(defaults, appFile.bindings, user)
const os = createCommands({ bindings: () => merged })

function saveBindings(next: BindingsLayer) {
  user = next
  merged = resolveBindings(defaults, appFile.bindings, user)
  localStorage.setItem('bindings', JSON.stringify(user))
}
```
<!-- /example -->

A layer as written in a [config file](configuration.md):

```json
{
  "bindings": {
    "menu":  ["mouse:rightClick", "touch:hold", "key:Shift+F10"],
    "orbit": ["mouse:drag", "touch:drag", "hand:pinchDrag"],
    "pick":  [{ "trigger": "mouse:tap", "when": "!tool:wire", "priority": 1 }],
    "help":  null
  }
}
```

- A later layer replaces the whole list of a name; `null` or `[]` unbinds it.
- A string is a trigger, an object adds [options](#binding-fields).
- An entry that cannot be read (a malformed trigger, a wrong shape, a `when` that is not a string or a list of strings) is
  skipped, warned about once on the console (`gesture-os: bindings.undo[1]: …; ignored`), and the others keep working.
  `resolveBindings` and `createCommands` do the same. In `resolveBindings`, a list with no entry that can be read leaves the
  lower layer's bindings in place: only `null` or `[]` unbinds.
- An object edited in place is read again (a list changed, an entry added, removed or replaced). A field changed inside
  an entry object is not seen: replace the entry.
- `checkBindings(layer)` warns about bad triggers, numbers and fields, and one trigger bound to two names with no `when`.

### A settings screen

`describe()` gives the rows and a `keydown` listener records a key. Resetting a row deletes its name from the user's
layer.

<!-- example: commands/rebind -->
```ts
import { normalizeTrigger, checkBindings } from 'gesture-os'

function record(name: string) {
  const onKey = (ev: KeyboardEvent) => {
    ev.preventDefault()
    ev.stopPropagation()                                    // the app must not act on this key
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return
    window.removeEventListener('keydown', onKey, true)

    const mods = [ev.ctrlKey && 'Ctrl', ev.metaKey && 'Meta', ev.altKey && 'Alt', ev.shiftKey && 'Shift']
    const trigger = normalizeTrigger(`key:${[...mods.filter(Boolean), ev.key].join('+')}`)
    if (!trigger) return
    const others = (merged()[name] ?? []).filter((b) => !b.trigger.startsWith('key:'))
    saveBindings({ ...user, [name]: [...others, trigger] })  // gestures and hands are kept
    draw()
  }
  window.addEventListener('keydown', onKey, true)
}

function reset(name: string) {
  const { [name]: _, ...rest } = user                        // back to the app's defaults
  saveBindings(rest)
  draw()
}

function draw() {
  list.replaceChildren(...os.describe().map((c) => {
    const row = document.createElement('li')
    const change = document.createElement('button')
    change.textContent = `${c.label ?? c.name}: ${c.triggers.join(', ') || 'not bound'}`
    change.onclick = () => record(c.name)
    const back = document.createElement('button')
    back.textContent = 'Reset'
    back.onclick = () => reset(c.name)
    row.append(change, back)
    return row
  }))
  problems.textContent = checkBindings(merged()).join('\n')  // e.g. one key bound to two names
}
draw()
```
<!-- /example -->

`saveBindings` and `merged` are the ones of the previous step.

### Help tables and introspection

Build the shortcut help from the live registrations, so that it follows the user's changes.

<!-- example: commands/help -->
```ts
for (const c of os.describe()) {
  // { name: 'menu', kind: 'command', label: 'Open the menu', triggers: ['mouse:rightClick', 'key:Shift+F10'] }
  const row = table.insertRow()
  row.insertCell().textContent = c.label ?? c.name
  row.insertCell().textContent = c.triggers.join(' · ')
}
```
<!-- /example -->

`describe()` lists every command, value, toggle and choice, sorted by name. Layout buttons' implicit bindings are not
listed. `gestures.describe()` lists the raw gesture handlers that have an `id`.

### Commands from other blocks

Some blocks come with commands. None adds a binding.

<!-- example: commands/blocks -->
```ts
import { panelCommands } from 'gesture-os/panels'
import { pageCommands } from 'gesture-os/pages'
import { appCommands } from 'gesture-os/apps'

const off = [
  panelCommands(panels, os),                  // panel.pin, panel.toggle… and the value panel.opacity
  pageCommands(pages, os),                    // pages.next, pages.prev, pages.go
  appCommands(apps, os),                      // app.open, app.close, app.home, app.switcher…
]

// they register no binding: add yours, such as "pages.next": ["key:ArrowRight", "hand:flick"]
os.run('pages.go', { id: 'media' })
os.run('panel.collapse', { id: 'tools' })

off.forEach((undo) => undo())                 // each helper returns its own undo
```
<!-- /example -->

| From | Commands (default prefix) |
| --- | --- |
| [`panelCommands(panels, os)`](panels.md#panel-commands) | `panel.pin`, `collapse`, `close`, `open`, `toggle`, `reset` (args `id`, else the active panel; `on`); `panels.save`, `revert`, `rearrange`, `collapse`, `close`; value `panel.opacity` |
| [`pageCommands(pages, os)`](pages.md) | `pages.next`, `prev`, `go` (`id`); with `choice: true`, the choice `pages.page` |
| [`homeCommands(home, os)`](home.md) | `home.next`, `prev`, `go`, `show`, `tile.close`; with `choice: true`, `home.page` |
| [`appCommands(apps, os)`](apps.md) | `app.open` (`id`), `close` (`run`), `home`, `next`, `prev`, `switcher` (`on`); with `choice: true`, `app.front`. A trigger claimed by the front app is not taken, except for names in `always` |
| [`createHandoff`](handoff.md) with `commands` or `os` | `handoff.send` (`to`, `mode`), `copy`, `cancel` |
| `createHandoffSpatial` | `handoff.throw` (`edge` or `direction`, `pos`, `mode`, `view`), `throwCopy`, `throwLeft`, `throwRight`, `throwTop`, `throwBottom` and their `throwCopy…` forms |
| [`createLayout`](layout.md#commands-keys-navigation) with `commands` | One per item, `menu`, and `layout:focus`, `next`, `prev`, `zone`, `activate`, `exit` |

The layout exports suggested bindings for its navigation (`LAYOUT_BINDINGS`, `LAYOUT_NAV_BINDINGS`,
`LAYOUT_KEY_BINDINGS`).

### Buttons of a layout

With `commands`, a [layout](layout.md) registers each of its items: a tap on `undo` runs the command `undo`, a toggle
item follows the toggle of the same name, and `layout.bindings()` returns the items' keys.

<!-- example: commands/buttons -->
```ts
import { createCommands, attachKeys } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'

const spec = {                                            // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['undo', 'grid'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', key: 'G' },
  },
}

let layout: Layout | undefined
const os = createCommands({ bindings: () => layout?.bindings() ?? {} })   // the items' keys
os.command('undo', () => history2.undo())                                 // named after its item
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })

layout = createLayout(host, spec, { commands: os })
layout.item(undoButton, 'undo')                           // your own elements: a tap runs the command
layout.item(gridButton, 'grid')
attachKeys(window, os)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const spec = {                                            // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['undo', 'grid'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', key: 'G' },
  },
}

const host = useTemplateRef('host')
const layout = shallowRef<Layout>()
const os = createCommands({ bindings: () => layout.value?.bindings() ?? {} })
os.command('undo', () => history2.undo())                 // named after its item
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })

let detach: (() => void) | undefined
onMounted(() => {
  layout.value = createLayout(host.value!, spec, { commands: os })
  detach = attachKeys(window, os)
})
onUnmounted(() => { detach?.(); layout.value?.destroy(); os.destroy() })
</script>

<template>
  <div ref="host" style="position: relative; height: 100vh">
    <!-- the dock: a tap on a button runs the command of the same name -->
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
```

</details>
<!-- /example -->

A layout with `menus` also registers `menu` (a `menu` command of yours wins) and opens the menu of the thing under the
pointer. It declines a Shift + right click so that the browser's own menu stays reachable; `key:Shift+F10` still opens it.

### Running a command from code

`os.run` calls a command or sets a setting with no trigger: a menu entry, a test, an MCP tool.

<!-- example: commands/run -->
```ts
button.onclick = () => os.run('undo')

os.run('menu', { at: { x: 10, y: 20 }, source: 'mcp' })   // true when a command took it
os.run('explode', { to: 0.5 })                            // or { by: 0.1 }, or neither to toggle
os.get('explode')                                         // 0.5

const saved = os.snapshot()                               // { values, toggles, choices }, plain JSON
os.restore(saved)                                         // watchers told, no commit
os.notify('explode')                                      // after a change the app made itself
```
<!-- /example -->

## Complete example

Gestures, keys, bindings in three layers, a context menu, a drag command, undo, a value and a toggle, with the settings
kept between visits.

<!-- example: commands/complete -->
```ts
import {
  createGestures, attach, createCommands, attachKeys, resolveBindings, checkBindings,
  type BindingsLayer, type CommandsSnapshot,
} from 'gesture-os'

const defaults: BindingsLayer = {
  menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  orbit: ['mouse:drag', 'touch:drag'],
  undo: ['key:Mod+Z', 'touch2:tap'],
  redo: ['key:Mod+Shift+Z', 'touch3:tap'],
  zoom: [{ trigger: 'mouse:Alt+drag', map: 'y', gain: 3 }, { trigger: 'key:+', step: 0.25 }, { trigger: 'key:-', step: -0.25 }],
  grid: ['key:G'],
}
const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T } catch { return fallback }
}
const user = read<BindingsLayer>('bindings', {})
for (const warning of checkBindings(user)) console.warn(warning)
const bindings = resolveBindings(defaults, appFile.bindings, user)

const gestures = createGestures()
attach(canvas, gestures)
const os = createCommands({ gestures, bindings: () => bindings })
const detachKeys = attachKeys(window, os)

os.command('menu', (e) => openMenu(e.at), { label: 'Open the menu' })
os.command('orbit', { move: (e) => view.orbit(e.gesture!.dx, e.gesture!.dy), start: () => true }, { label: 'Turn the view' })
os.command('undo', () => history2.undo(), { label: 'Undo' })
os.command('redo', () => history2.redo(), { label: 'Redo' })
os.value('zoom', {
  range: [0.5, 4], snap: [1], smooth: 80, label: 'Zoom',
  get: () => view.zoom,
  set: (v) => { view.zoom = v; view.redraw() },
  commit: (from, to) => history2.push({ zoom: [from, to] }),
})
os.toggle('grid', { label: 'Grid', get: () => view.grid, set: (v) => { view.grid = v; view.redraw() } })

// the settings come back at the next visit
os.restore(read<Partial<CommandsSnapshot>>('view', {}))
os.watch('*', () => localStorage.setItem('view', JSON.stringify(os.snapshot())))

// the page's own buttons: <button data-command="undo">
document.querySelectorAll<HTMLElement>('[data-command]').forEach((button) => {
  button.onclick = () => os.run(button.dataset.command!)
})

function destroy() {
  detachKeys()
  os.destroy()
  gestures.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const defaults: BindingsLayer = {
  orbit: ['mouse:drag', 'touch:drag'],
  undo: ['key:Mod+Z', 'touch2:tap'],
  redo: ['key:Mod+Shift+Z', 'touch3:tap'],
  menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  zoom: [{ trigger: 'mouse:Alt+drag', map: 'y', gain: 3 }, { trigger: 'key:+', step: 0.25 }, { trigger: 'key:-', step: -0.25 }],
}
const spec = {                                            // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['undo', 'redo', '|', 'grid'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z' },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', key: 'G' },
  },
  menus: { '*': { items: ['undo', 'redo', '|', 'grid'] } },  // `menu` opens it
}
const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T } catch { return fallback }
}
const user = read<BindingsLayer>('bindings', {})
for (const warning of checkBindings(user)) console.warn(warning)

const host = useTemplateRef('host')
const canvas = useTemplateRef('canvas')
const layout = shallowRef<Layout>()
const gestures = createGestures()
const os = createCommands({
  gestures,
  bindings: () => resolveBindings(layout.value?.bindings(), defaults, appFile.bindings, user),
})

os.command('orbit', { start: () => true, move: (e) => view.orbit(e.gesture!.dx, e.gesture!.dy) })
os.command('undo', () => history2.undo(), { label: 'Undo' })
os.command('redo', () => history2.redo(), { label: 'Redo' })
os.value('zoom', {
  range: [0.5, 4], snap: [1], smooth: 80, label: 'Zoom',
  get: () => view.zoom,
  set: (v) => { view.zoom = v; view.redraw() },
  commit: (from, to) => history2.push({ zoom: [from, to] }),
})
os.toggle('grid', { label: 'Grid', get: () => view.grid, set: (v) => { view.grid = v; view.redraw() } })
os.restore(read<Partial<CommandsSnapshot>>('view', {}))
os.watch('*', () => localStorage.setItem('view', JSON.stringify(os.snapshot())))

const off: (() => void)[] = []
onMounted(() => {
  layout.value = createLayout(host.value!, spec, { commands: os })
  off.push(attach(canvas.value!, gestures), attachKeys(window, os))
})
onUnmounted(() => {
  off.forEach((undo) => undo())
  layout.value?.destroy()
  os.destroy()
  gestures.destroy()
})
</script>

<template>
  <div ref="host" style="position: relative; height: 100vh">
    <div ref="canvas" style="position: absolute; inset: 0; touch-action: none" />
    <template v-if="layout">
      <MLayout :layout="layout" />
      <MContextMenu :layout="layout" />
    </template>
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

| Component | What it draws |
| --- | --- |
| [`MLayout`](https://mastok.gesture-os.com/#/layout/MLayout) | The docks and buttons of a layout, which run the commands of the same names |
| [`MContextMenu`](https://mastok.gesture-os.com/#/layout/MContextMenu) | The menu the `menu` command opens |

The command names, the bindings, the settings screen and the help table stay yours.

## Reference

### Triggers

| Trigger | Meaning |
| --- | --- |
| `mouse:tap`, `doubleTap`, `hold`, `drag`, `holdDrag` | Left button |
| `mouse:rightClick`, `rightDoubleTap`, `rightHold`, `rightDrag`, `rightHoldDrag` | Right button; `middle…` likewise. A tap is written `Click` for these buttons |
| `touch:tap`, `doubleTap`, `hold`, `drag`, `holdDrag` | A finger or a pen; no right or middle |
| `touch2:tap` to `touch5:tap` | A `multiTap` with that many fingers |
| `touch2:drag` to `touch5:drag` | A `multiDrag` with that many fingers (continuous) |
| `mouse:Shift+drag`, `mouse:Mod+tap` | Modifiers before the gesture |
| `key:E`, `key:Mod+Z`, `key:Escape`, `key:Space`, `key:ArrowUp`, `key:F10` | Keys |
| `hand:…`, `offhand:…`, `hands:…` | The [hands module](hands.md#bindings-hands-as-triggers), or your `os.trigger` |
| `undo:tap`, `layers:hold` | Any other origin is matched as plain text (a [layout](layout.md) item, your own source) |

The reserved origins are in `RESERVED_ORIGINS`. `normalizeTrigger` returns the canonical text, or `null` when
malformed: modifiers ordered `Mod`, `Ctrl`, `Meta`, `Alt`, `Shift` (`control` is accepted), key aliases such as `Esc`,
`Up`, `del`, `return`, `spacebar`, single characters upper-cased. `normalizeTrigger('key:shift+mod+z')` gives
`'key:Mod+Shift+Z'`, and `parseTrigger('mouse:Shift+drag')` gives `{ origin: 'mouse', gesture: 'drag', mods: ['Shift'] }`.

### Binding fields

| Field | For | Meaning |
| --- | --- | --- |
| `trigger` | all | The trigger text (required) |
| `when` | all | A [condition](#conditions-when) |
| `priority` | all | Order among candidates. Default: the registration's, else 0 |
| `repeat` | keys | Fire on auto-repeat. Default `false`; `true` for a value or choice with a `step` |
| `map` | values, continuous | The measure that drives the value. Default `y` |
| `gain` | values, continuous | Value units per measure unit. Default 1 |
| `step` | values and choices, discrete | Added on each trigger; not zero, may be negative |
| `smooth` | values, continuous | Smoothing time constant in ms. Default 0 |

### Dispatch

```mermaid
flowchart TD
  T["trigger + modifiers"] --> C["Candidates: every matching binding,<br/>plus the implicit obj:tap → command obj"]
  C --> O["Order: more modifiers listed, priority,<br/>binding order, registration order"]
  O --> W{"when true?<br/>value free?"}
  W -- no --> N["next candidate"]
  W -- yes --> R{"returns false?"}
  R -- yes --> N
  R -- no --> TK(["taken"])
  N --> W
  N -. none left .-> F(["trigger() returns false,<br/>raw gesture handlers may still take it"])
```

- Keys need the same key and exactly the same modifiers; Shift is ignored for a printable symbol such as `?`, `+` or
  `/`. Mouse and touch need the same gesture and every modifier the binding lists; extra ones are free.
- Implicit binding: a tap on `undo:tap`, from an origin that is not reserved, calls the command `undo` with no binding
  line when nothing else is bound. Only commands, not toggles.
- A `doubleTap` from a `Gestures` instance that nobody takes is offered as a `tap`. A `holdDrag` never falls back to
  `drag`.
- A handler that throws is logged (`console.error`) and counts as not taken.

### `createCommands(options?)`

| Option | Default | Meaning |
| --- | --- | --- |
| `gestures` | | A `Gestures` instance to listen to: tap, doubleTap, hold, multiTap, drag, holdDrag, multiDrag |
| `bindings` | none | A layer as written, a resolved set, or a function returning either, read at each dispatch |
| `state` | `() => ({})` | The object `when` reads |
| `priority` | `0` | Priority of the handlers registered on `gestures` (id `commands`) |
| `scale` | `innerHeight`, else 1000 | Pixels per pointer measure unit |
| `mac` | detected | `Mod` means Meta |
| `now`, `ticker` | clock, `requestAnimationFrame` (else 16 ms timer) | For tests and values |

### Methods

| Member | Meaning |
| --- | --- |
| `command(name, handler, opts?)` | Registers a function or `{ start?, move?, end?, run? }`. Returns the unregister function |
| `value(name, def)`, `toggle(name, def)`, `choice(name, def)` | Register a setting. Return the unregister function |
| `run(name, args?)` | Calls a command, or sets a setting: `{ to }`, `{ by }`, or neither to flip or go to the next. `source` defaults to `'api'`, also `actor`, `at`. `true` when taken |
| `trigger(text, input?)` | Dispatches a trigger. `true` when taken |
| `key({ key, code?, mods, repeat?, native? })` | Dispatches a key (what `attachKeys` calls) |
| `grab(name, source, { actor? })` | Holds a value for a slider: `{ to(v), end(), cancel(), value }`, or `null` when held elsewhere or not a value. Ignores `when` |
| `watch(name, fn)` | `fn(value, event)` after each set by GestureOS; `'*'` hears every setting, after its own watchers. Returns the unsubscribe function |
| `onSettings(fn)` | Called when a setting is registered or removed. Returns the unsubscribe function |
| `notify(name, source?)` | Reads `get()` again and tells the watchers if it changed (source `'app'`) |
| `get(name)`, `holder(name)` | The current setting, or `undefined`; who holds a value, or `null` |
| `describe()` | `{ name, kind, label?, triggers, options? }[]`, sorted by name; `kind` is `command`, `value`, `toggle` or `choice` |
| `snapshot()`, `restore(s)` | `{ values, toggles, choices }` as JSON, and back. `restore` takes any part, ignores unknown names, wrong types, held values and unknown options, tells the watchers (source `'restore'`) and never calls `commit` |
| `destroy()` | Unregisters everything, including the handlers on `gestures` |

- Registering a name twice replaces the first with a warning; a `fallback` registration yields silently instead.
- Unregistering ends the running streams and grabs without writing.
- `run` returns `false` when the value is held, when a command has no `run`, or when the registration's `when` is false
  (a binding's `when` does not apply to `run`). A toggle already at `to` returns `true` with no write.

### Types

| Type | Fields |
| --- | --- |
| `CommandEvent` | `command`, `trigger` (or `'run'`), `source`, `phase?`, `cancelled?`, `at?` `{ x, y }`, `mods`, `args`, `actor?` (passed through), `gesture?` (the `GestureEvent`), `native?`, `data` |
| `CommandSource` | `mouse`, `touch`, `key`, `hand`, `layout` (default for other origins), `mcp`, `api`, `app`, `restore`, or any string |
| `TriggerInput` | `source?`, `phase?` (absent: discrete), `cancelled?`, `id?`, `at?`, `mods?`, `measures?` (absolute), `args?`, `actor?`, `native?` |
| `CommandHandler` | `(e) => boolean \| void`; `false` means not taken |
| `ContinuousCommand` | `start?`, `move?`, `end?`, `run?` |
| `CommandOptions` | `label?`, `priority?`, `when?` (string, list or function), `fallback?` (yields silently to another registration of the name, and comes back when it is removed) |
| `ValueDef` | `range`, `get`, `set(v, e)`, `commit?(from, to, e)`, `snap?`, `snapWithin?` (5 % of the range), `smooth?` (ms), `label?`, `priority?`, `when?` |
| `ToggleDef` | `get`, `set(v, e)`, `commit?`, `label?`, `priority?`, `when?` |
| `ChoiceDef` | `options` (a list, or a function read at each use), `get`, `set(v, e)`, `commit?`, `label?`, `priority?`, `when?` |
| `ValueEvent` | `value` (the name), `source`, `trigger`, `phase?`, `actor?` |
| `CommandsSnapshot` | `values`, `toggles`, `choices` |
| `BindingsLayer`, `Bindings` | `Record<name, (string \| BindingSpec)[] \| null>`, `Record<name, BindingSpec[]>` |

### `attachKeys(target, os, options?)`

Returns the function that removes the listener.

| Option | Default | Meaning |
| --- | --- | --- |
| `filter` | | `(event) => false` leaves a keydown alone |
| `preventDefault` | `true` | Called only when a command or value took the key |
| `editable` | `false` | `false` ignores keys typed in `input`, `textarea`, `select` and `contenteditable` |

### Helpers

| Export | Meaning |
| --- | --- |
| `resolveBindings(...layers)` | Merges and normalises; an entry that cannot be read is skipped, with a console warning |
| `checkBindings(layer)` | Warnings as strings |
| `normalizeTrigger(text)`, `parseTrigger(text)`, `normalizeKey(key)` | Canonical forms |
| `evalWhen(when, state)` | The `when` rule |
| `DEFAULT_BINDINGS` | `{}` |
| `RESERVED_ORIGINS` | `mouse`, `touch`, `touch2` to `touch5`, `key`, `hand`, `offhand`, `hands` |

Generated reference: <https://gesture-os.com/docs/#/core>

## Rules and limits

- A value that is not a list leaves the lower layer in place, as does a list with no entry that can be read.
- Bindings are not read again in the middle of a stream, and `when` is not checked again on `move`.
- A new `start` on a stream that is running cancels the old one. A `move` or `end` for an unknown stream returns `false`.
- `describe()` does not list implicit layout bindings.

---

<div align="center">

[← Configuration](configuration.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Selection rectangle →](marquee.md)

</div>
