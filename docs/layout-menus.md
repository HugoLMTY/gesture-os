<div align="center">

<img src="media/brand/icons/layout.svg" width="72" alt="" />

# Menu bars and menu buttons

**Give your app the File, Edit and View of a desktop program, or a single "Add" button that opens its choices. You describe the menus in the layout, GestureOS opens and closes them, and you draw them.**

<code>import { createLayout } from 'gesture-os/layout'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

A [layout](layout.md) item of type `menu` holds a list of other items. It can be a submenu of a
[context menu](layout.md#context-menus), and it can also be listed in a zone, where it is drawn as a button that opens
its own entries. The person using your app taps it, the list appears next to the button, and a second tap, a press
elsewhere or <kbd>Esc</kbd> puts it away.

This guide covers that second use. The library says which menu is open, what is in it and where the button is. Your
code draws both the button and the list, as for every other zone of a layout.

## Minimal

One button in a dock, with two choices.

<!-- example: layout-menus/minimal -->
```ts
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['add'] } },
  items: {
    add: { type: 'menu', icon: 'plus', label: 'Add shape', items: ['cube', 'ball'] },
    cube: { type: 'action', label: 'Cube' },
    ball: { type: 'action', label: 'Ball' },
  },
}

const layout = createLayout(host, spec, {
  actions: { cube: () => { console.log('add a cube'); return true }, ball: () => { console.log('add a ball'); return true } },
})

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = bar.appendChild(document.createElement('button'))
      button.textContent = entry.item.label
      button.dataset.item = entry.item.id
      button.setAttribute('aria-expanded', String(entry.item.active))    // lit while its menu is open
      layout.item(button, entry.item.id, zone.id)                       // a tap opens and closes the menu
    }
  }
}
layout.subscribe(render)
render(layout.view())

// The menu hangs from the button: `anchor` is that button's rectangle.
layout.menu.subscribe((menu) => {
  menuEl.hidden = !menu
  menuEl.replaceChildren(...(menu?.entries ?? []).flatMap((entry) => {
    if (entry.type !== 'item') return []
    const option = document.createElement('button')
    option.textContent = entry.item.label
    option.onclick = () => layout.menu.activate(entry.item.id)
    return [option]
  }))
  if (!menu?.anchor) return
  menuEl.style.left = `${menu.anchor.x}px`
  menuEl.style.bottom = `${innerHeight - menu.anchor.y + 8}px`        // above the dock
})

// A press outside closes the menu. A press on its own button is left to the tap.
addEventListener('pointerdown', (e) => {
  const item = layout.menu.view()?.item
  const el = e.target as Element
  if (item && !menuEl.contains(el) && !el.closest(`[data-item="${item}"]`)) layout.menu.close()
}, true)
```
<!-- /example -->

```css
#host { position: relative; height: 300px; }
[data-zone="bottom"] { position: absolute; bottom: 8px; left: 50%; translate: -50% 0; }
#menu { position: fixed; display: grid; }
#menu[hidden] { display: none; }
```

A tap on the button reaches your handlers and bindings first, like any tap. When nobody takes it, the menu opens, and a
second tap on the same button closes it. `layout.item` passes the button's rectangle along, which is why
`menu.anchor` is there for you to hang the list from.

## Step by step

### A menu bar

A zone of `kind: "menubar"` is a row of menus. It holds the ids of `menu` items and nothing else, and those items need
no icon. The bar sits at the top by default, keeps floating panels away, counts in `insets()`, and keyboard and hand
navigation walk it like a dock.

Once a menu of the bar is open, <kbd>←</kbd> and <kbd>→</kbd> close it and open the previous or next one, with its first
entry focused, so someone can read through the whole bar without touching the mouse again. You only have to pass the
keys to `menu.key`.

<!-- example: layout-menus/bar -->
```ts
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bar: { kind: 'menubar', items: ['file', 'edit', 'view'] } },
  items: {
    file: { type: 'menu', label: 'File', items: ['new', 'save'] },     // no icon needed in a menu bar
    edit: { type: 'menu', label: 'Edit', items: ['undo', 'redo'] },
    view: { type: 'menu', label: 'View', items: ['grid'] },
    new: { type: 'action', label: 'New' },
    save: { type: 'action', label: 'Save' },
    undo: { type: 'action', label: 'Undo' },
    redo: { type: 'action', label: 'Redo' },
    grid: { type: 'action', label: 'Show grid' },
  },
}

const layout = createLayout(host, spec)
draw(layout, host, menuEl)

// ↓ ↑ move in the menu, ← → go to the next menu of the bar, Esc closes.
addEventListener('keydown', (e) => {
  if (layout.menu.view() && layout.menu.key(e.key)) e.preventDefault()
})

// After ← or → the new menu has no `anchor`: take the rectangle of its button.
layout.menu.subscribe((menu) => {
  if (!menu?.item) return
  const button = host.querySelector(`[data-item="${menu.item}"]`)!
  const { left, bottom } = menu.anchor ? { left: menu.anchor.x, bottom: menu.anchor.y + menu.anchor.height } : button.getBoundingClientRect()
  menuEl.style.left = `${left}px`
  menuEl.style.top = `${bottom + 4}px`
})
```
<!-- /example -->

The new menu has no `anchor`, because nothing was tapped. Take the rectangle from your own element of `menu.item`, as
above.

### Opening a menu from code

A menu does not have to be in a zone. Declare the item, place it nowhere, and open it from a button of your own page, a
header or a tile. `layout.item(id)` gives you that item's name and state so that your button can look like the others.

<!-- example: layout-menus/code -->
```ts
// `item()` reads any item, placed or not: enough to draw a button of your own.
const draw = () => {
  const add = layout.item('add')!
  button.textContent = add.label
  button.disabled = !add.enabled
  button.setAttribute('aria-expanded', String(add.active))
}
layout.subscribe(draw)
draw()

// Open its menu under that button. It returns false when the menu has nothing to show.
button.onclick = () => {
  if (layout.menu.view()?.item === 'add') layout.menu.close()
  else layout.menu.open({ item: 'add', anchor: button.getBoundingClientRect() })
}
```
<!-- /example -->

`menu.open` also takes `zone`, `at` (client pixels, `{ x: 0, y: 0 }` by default), `target`, `source` and `native`. It
returns false when the item's `show` or `when` does not hold, or when no entry would be visible. A menu that is open
closes by itself if that becomes true later.

### Short names

A rail on the side of a phone has no room for "Add shape". Give the item a `short` name and draw it where space is
tight. It takes the same forms as `label` (a string, one per language, plural forms, `{key}` fillers), and
`ItemView.short` is null when there is none.

```json
"add": { "type": "menu", "icon": "plus", "label": "Add shape", "short": "Add", "items": ["cube", "ball"] }
```

<!-- example: layout-menus/short -->
```ts
// The name to write on a narrow button: the short one when the layout gives one.
const name = (item: ItemView) => item.short ?? item.label

const render = () => {
  const items = layout.view().zones.flatMap((zone) => zone.entries.flatMap((e) => (e.type === 'item' ? [e.item] : [])))
  host.replaceChildren(...items.map((item) => {
    const button = document.createElement('button')
    button.textContent = name(item)
    button.title = item.label                                  // the full name on hover
    button.setAttribute('aria-label', item.label)
    button.setAttribute(item.expands ? 'aria-expanded' : 'aria-pressed', String(item.active))
    button.onclick = (e) => layout.emit(item.id, 'tap', {
      zone: 'side', anchor: (e.currentTarget as Element).getBoundingClientRect(),
    })
    return button
  }))
}
layout.subscribe(render)
render()
```
<!-- /example -->

Keep the full name in the accessible label, as above, so that a screen reader says what the button does.

### Keys

People who know the program want to press <kbd>Ctrl</kbd>+<kbd>S</kbd> without opening File. A `key` on an option of a
menu does that, and a `key` on the menu item itself opens the menu with the first entry focused.

<!-- example: layout-menus/keys -->
```ts
import { createLayout, type Layout } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'

const spec = {
  version: 1,
  zones: { bar: { kind: 'menubar', items: ['file'] } },
  items: {
    file: { type: 'menu', label: 'File', key: 'Alt+F', items: ['save', 'export'] },   // Alt+F opens it
    save: { type: 'action', label: 'Save', key: 'Mod+S' },                            // Mod+S saves, menu closed
    export: { type: 'action', label: 'Export', key: 'Mod+E' },
  },
}

let layout: Layout | undefined
const os = createCommands({ bindings: () => resolveBindings(layout?.bindings()) })   // read at each key press
layout = createLayout(host, spec, {
  commands: os,
  actions: { save: () => { console.log('saved'); return true }, export: () => { console.log('exported'); return true } },
})
attachKeys(window, os)
draw(layout, host, menuEl)
```
<!-- /example -->

`layout.bindings()` lists what a key can use right now, which is why the commands read it at each press. It includes the
options of the menus of every `menu` item that is shown and enabled in a visible zone, through static submenus too. An
option is bound when it is an `action`, `toggle`, `tool`, `panel` or `value` with a `key`, and its own `show` and `when`
hold. An entry with `confirm` or `input` is never bound, and neither are the entries of a `provider`. The
[layout guide](layout.md#commands-keys-navigation) gives the whole rule.

## Complete example

A menu bar and a menu button, with a submenu, check marks, shortcuts written in the menus, a greyed entry, and the
keyboard.

<!-- example: layout-menus/complete -->
```ts
import { createLayout, type ItemView, type Layout, type MenuEntry, type MenuView } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'

const spec = {
  version: 1,
  zones: {
    bar: { kind: 'menubar', items: ['file', 'view'] },
    side: { kind: 'rail', items: ['add'] },
  },
  items: {
    file: { type: 'menu', label: 'File', items: ['save', 'export', '|', 'quit'] },
    view: { type: 'menu', label: 'View', items: ['grid', 'zoom'] },
    zoom: { type: 'menu', label: 'Zoom', items: ['fit', 'full'] },                    // a submenu
    add: { type: 'menu', icon: 'plus', label: 'Add shape', short: 'Add', items: ['cube', 'ball'] },
    save: { type: 'action', label: 'Save', key: 'Mod+S' },
    export: { type: 'action', label: 'Export', key: 'Mod+E' },
    quit: { type: 'action', label: 'Quit', when: 'signedIn' },
    grid: { type: 'toggle', label: 'Grid', key: 'G', active: 'grid' },
    fit: { type: 'action', label: 'Fit all' },
    full: { type: 'action', label: 'Full size' },
    cube: { type: 'action', label: 'Cube' },
    ball: { type: 'action', label: 'Ball' },
  },
}
const app = { grid: true, signedIn: false }

let layout: Layout | undefined
const say = (text: string) => () => { console.log(text); return true }
const os = createCommands({ bindings: () => resolveBindings(layout?.bindings()) })
layout = createLayout(host, spec, {
  commands: os,
  state: () => app,
  actions: {
    save: say('saved'), export: say('exported'), fit: say('fit all'), full: say('full size'),
    cube: say('add a cube'), ball: say('add a ball'),
    grid: () => { app.grid = !app.grid; layout!.refresh(); return say(`grid ${app.grid ? 'on' : 'off'}`)() },
  },
})
attachKeys(window, os)

// ---- the zones
function button(item: ItemView, zone?: string): HTMLButtonElement {
  const el = document.createElement('button')
  el.textContent = zone === 'side' ? item.short ?? item.label : item.label
  el.disabled = !item.enabled
  el.dataset.item = item.id
  if (item.expands) el.setAttribute('aria-expanded', String(item.active))
  if (zone) layout!.item(el, item.id, zone)
  return el
}
function renderZones() {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of layout!.view().zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    layout!.zone(bar, zone.id)
    for (const entry of zone.entries) if (entry.type === 'item') bar.append(button(entry.item, zone.id))
  }
}

// ---- the open menu, one list per level
function list(entries: MenuEntry[]): Node[] {
  return entries.flatMap((entry): Node[] => {
    if (entry.type === 'separator') return [document.createElement('hr')]
    if (entry.type !== 'item' && entry.type !== 'submenu') return []
    const item = entry.item
    const row = document.createElement('button')
    row.textContent = `${item.active && item.type === 'toggle' ? '✓ ' : ''}${item.label}${entry.type === 'submenu' ? ' ▸' : ''}`
    if (item.keyLabel) row.appendChild(document.createElement('kbd')).textContent = item.keyLabel
    row.disabled = !item.enabled
    row.toggleAttribute('data-focused', layout!.menu.view()!.focus === item.id)
    row.onclick = () => layout!.menu.activate(item.id)            // runs it, or opens the submenu
    if (entry.type !== 'submenu' || !entry.entries) return [row]
    const sub = document.createElement('div')
    sub.append(...list(entry.entries))
    return [row, sub]
  })
}
function renderMenu(menu: MenuView | null) {
  menuEl.hidden = !menu
  menuEl.replaceChildren(...list(menu?.entries ?? []))
  if (!menu?.item) return
  // ← and → give a new menu with no anchor, so the button's own rectangle is the fallback.
  const from = menu.anchor ?? rectOf(menu.item)
  const below = menu.zone !== 'side'
  menuEl.style.left = `${below ? from.x : from.x - menuEl.offsetWidth - 8}px`
  menuEl.style.top = `${below ? from.y + from.height + 4 : from.y}px`
}
function rectOf(id: string) {
  const r = host.querySelector(`[data-item="${id}"]`)!.getBoundingClientRect()
  return { x: r.x, y: r.y, width: r.width, height: r.height }
}

layout.subscribe(renderZones)
layout.menu.subscribe(renderMenu)
renderZones()

addEventListener('pointerdown', (e) => {
  const item = layout!.menu.view()?.item
  const el = e.target as Element
  if (item && !menuEl.contains(el) && !el.closest(`[data-item="${item}"]`)) layout!.menu.close()
}, true)
addEventListener('keydown', (e) => { if (layout!.menu.view() && layout!.menu.key(e.key)) e.preventDefault() })
```
<!-- /example -->

```css
#host { position: relative; height: 360px; }
[data-zone="bar"] { position: absolute; top: 0; left: 0; right: 0; display: flex; }
[data-zone="side"] { position: absolute; right: 8px; top: 50%; translate: 0 -50%; display: grid; }
#menu { position: fixed; display: grid; min-width: 180px; }
#menu[hidden] { display: none; }
[data-focused] { outline: 2px solid; }
```

"Quit" is greyed until `app.signedIn` is true: `when` is read from your `state`, and `refresh()` tells the layout when
that state changes.

## With Mastok

Mastok's `MMenuBar` draws a menu bar, and its menus hang from the button that opened them, for a bar as for a menu
button in a dock or a rail. These arrive with the next Mastok release candidate.

## Reference

| Name | What it does |
| --- | --- |
| `zones.<id>.kind: "menubar"` | a bar of `menu` items; side `top`, keeps panels out, counts in `insets()`, not collapsible by default |
| `items.<id>.type: "menu"` | a button that opens its `items`, or the entries of its `provider` |
| `items.<id>.short` | a shorter name; ignored on a `header` or a `note` |
| `menus.<key>.icon` | the icon of a context menu, given back as `MenuView.icon` |
| `ItemView.expands` | true for a menu item in a zone: draw `aria-expanded`, not `aria-pressed` |
| `ItemView.active` | true while its menu is open (an `active` condition of your own wins) |
| `MenuView.item`, `zone`, `anchor` | what the menu was opened from; null for a context menu |
| `MenuView.icon` | the item's icon |
| `layout.menu.open({ item, zone?, anchor?, at?, … })` | opens it from code |
| `layout.menu.key(key)` | the keyboard; true when the key was used |
| `layout.menu.activate(id, input?)` | runs an entry, or opens a submenu |
| `layout.menu.close()`, `view()`, `subscribe(fn)` | close it; read it; follow it |
| `layout.item(id)` | the view of any item, placed or not; null for an unknown one, a `header`, a `note` or one its `show` hides |

Only the item in the zone the menu came from is lit. A menu opened with no `zone` lights the item everywhere.

## Rules and limits

- An item with `"inline": true` cannot be placed in a zone, and a menu bar holds no separator and no group, in its
  `items`, its `narrow` items and a mode's list alike.
- A renderer that closes the menu on an outside press must not count a press on an element of `view.item`: that press
  would close the menu, and its tap would open it again.
- Draw the zones from `subscribe`: the view changes when a menu opens, is replaced and closes.
- <kbd>←</kbd> and <kbd>→</kbd> change menus only when the item of the open menu sits in a zone shown as `menubar`. A
  menu button in a dock does not step to its neighbour.
- In a bar, those two keys do not fold or unfold an accordion (<kbd>Enter</kbd> still does), and a row of colour
  swatches keeps them for its colours.
- Menus that are hidden, disabled or empty are skipped, and the bar wraps around.
- Nothing opens a menu on hover: that is your renderer's choice, with `menu.open`.

---

[← Layout](layout.md) · [Docs home](README.md) · [Arranging the layout →](layout-arrange.md)
