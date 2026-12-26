<div align="center">

<img src="media/brand/icons/layout.svg" width="72" alt="" />

# Layout

**Describe your dock, rail, strips, launcher and sheet in JSON. GestureOS works out what to show, routes every tap to your commands and keeps floating panels out of the way. You draw.**

<code>import { createLayout, createLayoutCore, checkLayout } from 'gesture-os/layout'</code>

[Quick start](#quick-start) · [Format](#the-format) · [Modes](#modes-and-narrow-screens) · [Emit order](#triggers-and-the-order-of-emit) · [Keys & navigation](#commands-keys-navigation) · [Panels](#panels-and-keepout) · [Room](#responsive-hiding-by-available-length) · [Insets](#insets-what-the-zones-cover) · [Sheets](#sheets-with-stops-detents) · [View model](#the-view-model) · [Vue](#vue) · [Renderer](#writing-a-renderer) · [API](#api-reference)

</div>

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/brand/layout-zones-dark.svg" />
    <img src="media/brand/layout-zones-light.svg" width="100%" alt="The zones of a layout: a launcher on the left, a rail on the right, a dock at the bottom with a strip above it, a floating panel; on a narrow screen the panel becomes a sheet with stops" />
  </picture>
</p>

`gesture-os/layout` is the **data side of an app's menus**. The app writes its zones and items once, in JSON; GestureOS
reads and checks it, decides **what is shown** (modes, conditions on the app state, narrow screens, the room left, the
user's own arrangement), turns what the user does into triggers `<item>:<gesture>` for the [commands](commands.md) layer,
drives a keyboard or hand navigation, and keeps [floating panels](panels.md) away from the docked zones.

- **It draws nothing.** A renderer reads `layout.view()`: Mastok's `MLayout`, your own Vue or React components, or forty
  lines of DOM code (see the [quick start](#quick-start)).
- **Framework-free core.** `createLayoutCore` runs anywhere, even on a server or in a test. `createLayout` adds the DOM
  measures and pointer gestures; `gesture-os/layout/vue` adds four composables.
- **Your commands decide.** A tap on `undo` is the trigger `undo:tap`: a handler, a binding or the command named `undo`
  takes it, in that order, and users can rebind it in JSON like any other trigger.

## Quick start

```jsonc
// layout.json
{
  "version": 1,
  "narrow": 600,                                       // under 600 px wide, the "narrow" variants apply
  "zones": {
    "bottom": { "kind": "dock",  "items": ["views", "explode", "|", "xray"] },
    "right":  { "kind": "rail",  "items": [["undo", "redo"], "layers"] },
    "views":  { "kind": "strip", "items": ["front", "top"] }
  },
  "items": {
    "views":   { "type": "tool",   "icon": "eye",     "label": "Views", "key": "V", "strip": "views" },
    "front":   { "type": "action", "icon": "square",  "label": "Front" },
    "top":     { "type": "action", "icon": "box",     "label": "Top" },
    "explode": { "type": "toggle", "icon": "expand",  "label": "Explode", "active": "exploded" },
    "xray":    { "type": "toggle", "icon": "scan",    "label": "X-ray",   "active": "xray", "hideBelow": 700 },
    "undo":    { "type": "action", "icon": "undo-2",  "label": { "en": "Undo", "fr": "Annuler" }, "key": "Mod+Z", "when": "canUndo" },
    "redo":    { "type": "action", "icon": "redo-2",  "label": "Redo", "key": "Mod+Shift+Z", "when": "canRedo" },
    "layers":  { "type": "panel",  "icon": "layers",  "label": "Layers" }
  }
}
```

```ts
import { createLayout, type LayoutView } from 'gesture-os/layout'
import spec from './layout.json'

const host = document.querySelector<HTMLElement>('#app')!
const app = { exploded: false, xray: false, canUndo: false, canRedo: false }

const layout = createLayout(host, spec, {
  state: () => app,                                   // read by show / when / active / modified / badge
  lang: 'en',
  actions: {                                          // same as layout.commands.command(name, fn)
    explode: () => { app.exploded = !app.exploded; layout.refresh(); return true },
    undo: () => { history.undo(); return true },
  },
})

layout.on('front:tap', () => { camera.front(); return true })  // or a command named "front"

// A tiny renderer: rebuilds the zones at each change (a real one patches; see "Writing a renderer").
let cleanups: Array<() => void> = []
function render(view: LayoutView) {
  cleanups.forEach((off) => off())
  cleanups = []
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    if (!zone.visible || zone.kind === 'panels' || zone.kind === 'sheet') continue   // windows: see Panels
    const bar = document.createElement('nav')
    bar.dataset.zone = zone.id
    bar.className = `zone zone--${zone.kind} zone--${zone.side}`
    host.append(bar)
    cleanups.push(layout.zone(bar, zone.id))          // measured for keepOut, insets and the room
    for (const entry of zone.entries) {
      if (entry.type === 'separator') { bar.append(document.createElement('hr')); continue }
      for (const item of entry.type === 'group' ? entry.items : [entry.item]) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = item.label               // draw item.icon with your icon set
        button.disabled = !item.enabled
        button.setAttribute(item.expands ? 'aria-expanded' : 'aria-pressed', String(item.active))
        bar.append(button)
        cleanups.push(layout.item(button, item.id, zone.id))   // tap, hold, doubleTap (and drag) → layout.emit
      }
    }
  }
}
layout.subscribe(render)
render(layout.view())

// The app's state changed: tell the layout.
store.onChange(() => { Object.assign(app, store.flags()); layout.refresh() })
```

> [!TIP]
> Icons are names, in kebab-case (`undo-2`, `panels-top-left`): `checkLayout` expects
> [Lucide](https://lucide.dev/icons/) names, and the renderer draws them. The layout never loads an icon.

## How it fits together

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

## The format

A layout has `version: 1`, an optional `narrow` width (px, default `600`), `zones`, `items` and optional `modes`.

### Zones

A zone is a list of `items`: an item id, `"|"` (a separator) or a list of ids (a **group**, drawn together, one level
deep).

| Kind | What it is | Default side | `keepOut` | `insets` | `fit` |
|---|---|---|:---:|:---:|:---:|
| `dock` | a bar of buttons along an edge | bottom | ✓ | ✓ | ✓ |
| `rail` | a column of buttons along a side | right | ✓ | ✓ | ✓ |
| `strip` | a band shown **only while the tool that owns it is active** | bottom | ✓ | ✓ | ✓ |
| `launcher` | a column with a collapse toggle | left | ✓ | | ✓ |
| `panels` | floating windows: each item is a [panel](panels.md) window | none | | | |
| `sheet` | a bottom sheet holding windows, with optional stops | bottom | | ✓ | |

| Zone field | Meaning |
|---|---|
| `kind` | one of the six kinds above |
| `items` | the items, `"\|"` and groups |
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

### Items

| Type | A tap does (built-in) | Typical use |
|---|---|---|
| `tool` | sets or clears the zone's **active tool** (one per zone) and shows its `strip` | a mode with its own band of actions |
| `toggle` | nothing by itself: your command flips your state, `active` reads it back; or it follows a [commands toggle](commands.md#toggles-and-choices) (`setting`, `choice` + `option`) and flips it | X-ray, snapping, night view |
| `action` | nothing by itself: your command runs | undo, save, export |
| `panel` | toggles the panel `panel` (default: the item id) | the layers window |
| `value` | nothing by itself: names a [commands value](commands.md#values) (`value`, default the item id) for sliders | volume, opacity |

| Item field | Meaning |
|---|---|
| `type`, `icon`, `label` | required (`icon` only for an item placed in a zone). `label` is a string or `{ <lang>: string }`, picked by `setLang`. `type: "menu"` is a submenu: see [Context menus](#context-menus) |
| `activeIcon`, `activeLabel` | replace `icon` and `label` while the item is active **or armed** |
| `title`, `activeTitle` | the tooltip, and its active form |
| `ariaLabel`, `activeAriaLabel` | the spoken name when it must differ from the short visible `label` |
| `key` | a shortcut in `key:` syntax (`Mod+Z`, `Shift+F10`); stored canonical; listed by `layout.bindings()`; shown as `ItemView.keyLabel` |
| `items`, `provider`, `command`, `args` | menu entries only: a submenu's entries or provider, and the command (default the item id) with its arguments. See [Context menus](#context-menus) |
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

Conditions use the [bindings `when` syntax](commands.md#conditions-when): `"canUndo"`, `"!readOnly"`, `"tool:wire"`, or a
list where all must hold, against `state()` merged with `layout.navigating`, `layout.mode` and `layout.narrow`.

> [!NOTE]
> Zone, item and mode ids become trigger origins (`<item>:<gesture>`), so they match `[A-Za-z][A-Za-z0-9_.-]*` and
> cannot be a reserved origin (`mouse`, `touch`, `key`, `hand`…) nor `layout`.

### Checking a layout

```ts
import { checkLayout, parseLayout, LayoutError } from 'gesture-os/layout'

checkLayout({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['a', 'zz'] } },
  items: { a: { type: 'tool', icon: 'Eye', label: 'A' }, b: { type: 'action', icon: 'x', label: 'B' } },
})
// {
//   errors: [
//     'items.a.icon: must be a Lucide icon name in kebab-case (got "Eye")',
//     'zones.bottom.items[1]: item "zz" is not defined in items',
//   ],
//   warnings: ['items.b: defined but placed in no zone'],
// }
```

`checkLayout(json, { bindings })` **never throws**: unknown ids, items placed twice, bad conditions, unknown fields, and
(with your `bindings`) a `key` already bound to another command. `parseLayout(json)` returns the normalized `LayoutSpec`
or throws a `LayoutError` whose `errors` lists every problem; it is idempotent. `createLayoutCore` and `createLayout`
parse for you. Run `checkLayout` in a test so a typo never reaches users (see [Testing](testing.md)).

## Modes and narrow screens

`modes` give, per mode, the items of a zone (replacing its list) or `null` (the zone is hidden in that mode):

```json
"modes": {
  "bench": { "bottom": ["views", "probe", "|", "reset"], "right": null }
}
```

```ts
layout.setMode('bench')     // null: back to the base layout
layout.setNarrow(true)      // createLayout measures it from the host's width (< spec.narrow)
```

Which list a zone shows, first match wins:

1. the user's own arrangement (`layout.moveItem`, see [Snapshot](#saving-the-users-arrangement));
2. the mode's list;
3. `narrow.items`, while narrow;
4. `items`.

An item is placed **at most once** per context (base, each mode, wide and narrow, all zones counted), with one
exception: a `panel` item can be placed once as a **button** (`dock`, `rail`, `launcher`, `strip`) and once as its
**window** (a `panels` or `sheet` zone), under the same id. Each placement has its own `ItemView`; `emit` uses the zone
it is told (`zone`), else the first visible one.

## Context menus

A layout can also describe the menus that open on a right click, a long press or `Shift+F10`. GestureOS resolves them (which entries, which state, which keys, how the keyboard moves); a renderer draws `layout.menu.view()`. `version` stays 1.

```json
{
  "items": {
    "copy":   { "type": "action", "label": "Copy", "key": "Mod+C" },
    "delete": { "type": "action", "label": { "fr": "Supprimer", "en": "Delete" }, "command": "remove", "args": { "hard": true }, "show": "!target.locked" },
    "lock":   { "type": "toggle", "label": "Lock", "active": "target.locked", "command": "lockPiece" },
    "wipe":   { "type": "action", "label": "Clear the wire", "confirm": true },
    "rouge":  { "type": "action", "label": "Red",  "command": "paint", "args": { "couleur": "rouge" }, "active": "target.couleur:rouge" },
    "bleu":   { "type": "action", "label": "Blue", "command": "paint", "args": { "couleur": "bleu" },  "active": "target.couleur:bleu" },
    "colors": { "type": "menu", "label": "Colour", "items": ["rouge", "bleu"] },
    "recent": { "type": "menu", "label": "Open recent", "provider": "recent" },
    "paste":  { "type": "action", "label": "Paste", "key": "Mod+V" }
  },
  "menus": {
    "piece": { "label": { "fr": "Pièce", "en": "Piece" }, "items": ["copy", "|", "delete", "lock", "|", "colors"] },
    "fil":   ["copy", "|", "wipe"],
    "*":     ["paste", "recent"]
  }
}
```

- `menus` maps a **target type** to a list of items (same refs as a zone: ids, `"|"`, one-level groups), or to `{ "label", "items" }` where the optional `label` (a string or `{ <lang>: string }`, picked by `setLang`) is the menu's title, exposed as `MenuView.title` (`null` without one). The bare list stays valid; `parseLayout` normalizes both to the object form. The menu of the target's type opens; a type with no menu, or no target, gets `"*"`. An item may be in several menus and in zones too (the "placed twice" check does not count menus).
- `type: "menu"` is a submenu with either `items` (static) or `provider` (dynamic, the name of a function you give, see below); exactly one. Submenus nest; a loop is an error. A submenu with nothing visible is left out.
- `command` (default the item id) and `args` (a JSON object) say what an entry runs. A `toggle` with `active` (or `setting`) is a check mark, `choice` + `option` a radio. `icon` is optional for an item only used in menus; an item placed in a zone still needs one. The id `menu` is reserved (it is the command).
- Conditions (`show`, `when`, `active`, `modified`, `badge`) of a menu are read on the app state plus `target` (the type), `target.id` and `target.<key>` for each key of the target's `data`: `"target:piece"`, `"!target.locked"`, `"target.couleur:rouge"`.

### Titles, headers, computed labels, colours (0.9.0-rc.3)

All additive (`version` stays 1); an existing layout reads the same.

```json
"items": {
  "h.wires": { "type": "header", "label": "Fils" },
  "wires":   { "type": "menu", "provider": "wires", "inline": true },
  "unbridge":{ "type": "action", "color": "danger", "confirm": true,
               "label": { "count": "target.bridges", "one": "Retirer le pont", "other": "Retirer les {target.bridges} ponts" } },
  "undo":    { "type": "action", "label": "Annuler", "key": "Mod+Z", "keepOpen": true },
  "tint":    { "type": "action", "label": "Couleur…", "input": "color", "swatch": "target.color", "command": "paint", "keepOpen": true },
  "red":     { "type": "action", "label": "Rouge", "swatch": "#ff0000", "command": "paint", "args": { "value": "#ff0000" } }
},
"menus": {
  "piece": { "label": "{target.name}", "swatch": "target.color", "items": ["undo", "|", "h.wires", "wires", "|", "tint", "unbridge"] },
  "selection": { "label": { "count": "target.count", "one": "1 pièce choisie", "other": "{target.count} pièces choisies" }, "items": ["tint"] }
}
```

- **Title**: the menu's `label` takes `{key}` fillers and plurals (below); the app puts `name`, `count`, `color`... in `target.data`. `swatch` on the menu is a colour dot before the title (`MenuView.swatch`). A title that comes out empty is `null`.
- **Header**: `type: "header"` is a caption in a menu (`{ type: 'header', id, label }` in `entries`): no command, no focus, never activated. `show` applies; `key`, `command`, `confirm` and `args` are ignored with a warning. In a zone it is a warning, in a group an error. A header followed by a separator, another header or the end is dropped (with the separators it leaves doubled).
- **`inline: true`** on a `type: "menu"` item (`items` or `provider`, `label` optional): its entries are inserted at its place instead of opening a submenu. `show: false` removes them all, `when: false` greys them all.
- **Computed label**: `{key}` in a label (also `activeLabel`, `title`, `ariaLabel`...) is read in the state plus `target.*` (a missing key gives `""`; `{{` is a literal `{`). A plural `{ "count": "<key>", "one", "other", "zero"? }` (`one` and `other` required, any other key is an error, `{}` too) picks `zero` for 0, `one` for 1, else `other`; it is resolved first, then the language, then the fillers.
- **`swatch`** (items, provider entries, menus): a colour dot replacing the icon. A value starting with `#` or `rgb(`/`hsl(`... is a literal CSS colour; any other string is a state key. `ItemView.swatch` is the resolved colour, `null` when the state value is not a colour.
- **`color`** (already there) now also comes with provider entries. `ItemView.color` is a colour name (`danger`, ...) for the renderer to map.
- **`keepOpen: true`**: the command runs and the menu stays open, with its path and focus; the target is read again with `target(at, native)` and replaces the old one when it has the same `type` and `id` (so the titles and labels follow its new `data`). Ignored with a warning on a menu or a header.
- **`input: "color"`** on an action: the renderer draws a picker and calls `activate(id, { value: '#rrggbb' })`; the command runs with `value`. Without a valid `#rrggbb` it returns false. Not with `confirm` (error).
- **Duplicate keys**: two items on the same `key` (or an item `key` bound to another command) are only reported when the items are placed in a zone (`placedIds(spec)` lists them); items used only in menus never conflict. A provider that lists the same `id` twice keeps the first.
- A provider entry may also be `{ kind: 'header', id, label }` or `{ kind: 'separator' }`, and carry `color`, `swatch`, `keepOpen` and `confirm`.

```ts
const layout = createLayout(host, spec, {
  commands: os,
  state: () => appState,
  // where was the menu asked? Optional: without it (or when it returns null) the nearest [data-gos-target] element
  // of the native event is the target (`data-gos-target="piece"`, `data-gos-id="p1"`); none: the "*" menu
  target: (at, native) => { const p = pieceAt(at); return p ? { type: 'piece', id: p.id, data: { locked: p.locked, couleur: p.couleur } } : null },
  providers: { recent: (target) => recentFiles().map((f) => ({ id: `open:${f.id}`, label: f.name, command: 'open', args: { file: f.id } })) },
})
layout.menu.subscribe((menu) => render(menu))   // null once closed; or useLayoutMenu() in Vue
```

When the spec has `menus`, the layout registers `menu` as a fallback command that opens the menu at the event's point, with its native event (for `touch2:tap`, the centre of the fingers). There is **no default `menu` binding**: add the triggers to your bindings, for instance (Teardown-like, a long press that yields to the lasso tool):

```json
"menu": ["mouse:rightClick", { "trigger": "touch:hold", "when": "!tool:lasso" }, "touch2:tap", "key:Shift+F10"]
```

A `menu` command of your own wins. Shift + right click is left to the browser's native menu (the fallback `menu` declines it); `Shift+F10` still opens. `layout.menu.open({ at, target?, source?, native? })` does the same by hand and returns false when there is no menu or nothing in it is visible.

| `layout.menu` | |
|---|---|
| `open(input)`, `close()` | `open` replaces an open menu; `close` drops pending confirmations |
| `view()`, `subscribe(fn)` | `MenuView \| null`; `fn` is called after each change, never twice for the same view (null when closed) |
| `activate(id, { value }?)` | runs `os.run(command, { ...args, target, at, source: 'menu' })`, then closes (not with `keepOpen`). A submenu opens instead; an `input: "color"` or `"swatches"` entry needs `value` (for swatches, one of its colours); a `confirm` action is armed by the first call and fired by the second |
| `openSubmenu(id)` | opens a submenu (hover) and closes the ones not on its way; an `open: "inline"` one (accordion) is toggled in place |
| `key(key)` | `ArrowUp` / `ArrowDown` (skip disabled entries, wrap), `Home` / `End`, `ArrowRight` / `Enter` / `Space` (open a submenu, or activate), `ArrowLeft` (close a level), `Escape` (a level, then the menu). True when the key was used |

`MenuView` is `{ swatch, title, target, at, source?, entries, path, focus, focusSwatch }`: `entries` are `EntryView`s (`item`, `separator`, `group`), `{ type: 'header', id, label }`, `{ type: 'note', id, label, icon }` plus `{ type: 'submenu', item, mode, open, entries }` (`entries` only while open; `mode` is `'side'` or `'inline'`). Hidden items are gone, separators never lead, trail or double up, disabled entries stay with `enabled: false`. `path` lists the open submenus, `focus` the focused entry of the innermost level (the keyboard; a menu opened with `source: 'key'` focuses its first entry). Clicking outside, positioning and drawing are the renderer's.

### Notes, swatch rows and accordions (0.9.0-rc.4)

Additive again (`version` stays 1).

```json
"items": {
  "n.essai": { "type": "note", "icon": "info", "label": "Angle : lancer l'essai (Circuit > Essai)" },
  "plaque.couleur": { "type": "action", "label": "Couleur de la plaque", "input": "swatches", "command": "paint", "swatch": "target.color",
                      "swatches": ["#d9d9d9", "#c0392b", "#2e86de", "#27ae60", "#f1c40f"], "keepOpen": true },
  "plaque.carre":  { "type": "action", "label": "Plaque carrée" },
  "plaque.ronde":  { "type": "action", "label": "Plaque ronde" },
  "plaque.libre":  { "type": "action", "label": "Plaque libre" },
  "plaque.add": { "type": "menu", "label": "Ajouter une plaque", "open": "inline", "items": ["plaque.carre", "plaque.ronde", "plaque.libre"] }
},
"menus": { "plaque": ["n.essai", "|", "plaque.couleur", "plaque.add"] }
```

- **Note**: `type: "note"` is an info line in a menu (`{ type: 'note', id, label, icon }`, `icon` is `null` without one). It is never focused or activated. `label` takes `{key}` fillers and plurals like any label; `show` applies. Unlike a header it is content: `trimSeparators` never drops it, separators around it are kept like around an item, and a menu of notes only still opens. `key`, `command`, `confirm` and `args` are ignored with a warning; in a zone a warning, in a group an error. A provider entry may be `{ kind: 'note', id, label, icon? }`.
- **Swatch row**: `input: "swatches"` on an action draws a row of colours, given by `swatches` (a non-empty list of CSS colours) or `swatchesFrom` (the name of a provider: each item entry's `swatch` is a colour, its `label` the tooltip), exactly one of the two. `ItemView.swatches` is `{ value, label }[]` (`null` otherwise; a row with no colour is not shown) and `ItemView.swatch` (a literal or a state key) is the current colour, for the renderer to ring. `activate(id, { value })` needs one of the listed colours (case-insensitive), else false; the command runs with `{ ...args, value, target, at, source }` and `keepOpen` applies. Not with `confirm` (error). Keyboard: on the focused row `ArrowLeft` / `ArrowRight` move `MenuView.focusSwatch` (the current colour at first, else 0; no wrap) and `Enter` / `Space` choose it; on such a row Left and Right never open or close a level.
- **Accordion**: `open: "inline"` on a `type: "menu"` item (default `"side"`) unfolds its entries under the row. The view's submenu entry has `mode: 'inline'`, `open` and `entries` (only while open). `openSubmenu(id)` and `activate(id)` toggle it; one accordion is open at a time among its siblings, and `path` is untouched. Keyboard: `ArrowRight` / `Enter` opens (`ArrowRight` on an open row goes to its first entry), `ArrowLeft` on the row or on one of its entries folds it and focuses the row, `ArrowUp` / `ArrowDown` walk through the unfolded entries as part of the same level, `Escape` works as before. A child runs as usual (the menu closes unless `keepOpen`). Not with `inline: true` (error).

### Shortcuts shown

Every `ItemView` has `key` (canonical, `Mod+D`) and `keyLabel` for the platform: `⇧⌘Z` on macOS, `Ctrl+Shift+Z` elsewhere. In a menu `key` is the item's `key`, else the first `key:` trigger bound to its command in the current bindings, so a rebinding shows up. `formatKey(key, { mac? })` formats any key (`mac` defaults to what `navigator` says).

## Triggers and the order of emit

Anything that uses an item calls `layout.emit(item, gesture, input)`. The DOM layer does it for you on the elements you
register; the navigation does it on `layout:activate`. Gestures: `tap`, `hold`, `doubleTap` (pointer), and `open`,
`close`, `collapse`, `pin`, `opacity`, `move` (window gestures, panel items only), and `drag` (continuous, items with
`drag: true` only, see [the drag stream](#the-drag-stream)).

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

`emit` returns true when something took it. A handler takes the trigger **unless it returns `false`**, as everywhere in
gesture-os:

```ts
layout.on('*', (e) => { analytics.track(e.trigger, e.source); return false })     // only watches: must return false
layout.on('wire:tap', (e) => { bench.startWire(e.at); return true }, { when: 'canEdit' })
layout.on('*:hold', (e) => { showTooltip(e.item, e.at); return true }, { priority: -1 })
```

The built-ins are commands registered with `fallback: true`: an app command of the same name wins silently, and the
built-in comes back when that command is removed. To follow what is **shown** rather than what is pressed, use
`layout.subscribe`.

```ts
layout.setTool('bottom', 'views')   // the zone that HOLDS the tool, not its strip zone
layout.setTool('bottom', null)
```

### The drag stream

`layout.emit(item, 'drag', { phase, at, dx, dy, mods, id, cancelled })` is `start`, then `move`s, then
`end` (`cancelled: true` when it was cut short: Escape, a pointer cancel, a second finger, the element leaving). `at` is the
pointer (client px), `dx` / `dy` the travel since the press went down (the DOM layer starts the stream on the move that leaves the tap tolerance, so `start` already carries some). The stages above run for `start` only: the guards
(an item that is hidden or disabled when it starts emits nothing), then the handlers, then `commands.trigger('<item>:drag',
{ phase: 'start' })`. Whoever takes `start` **owns the stream**: `move` and `end` go to that handler, or to that command's
`move` and `end` (a `ContinuousCommand`), and to nobody else, even if the item is disabled meanwhile, so that a stream that
started always ends. If nobody takes `start`, `move` and `end` emit nothing and `emit` returns false; the press is not a
drag then, and `emit(item, 'tap')` still works. `id` (the DOM layer passes the pointer id) keeps two streams of one item
apart; a second `start` on a stream that is still open ends the first as cancelled, and `destroy()` ends them all. A
command gets `dx` and `dy` in `e.args`, next to `item`, `zone` and `mode`. The DOM layer starts the drag on the first move
past the tap tolerance (so that move is the `start`); a press that moved that far is no longer a tap, whether somebody took
the drag or not. A hold that was already reached and then moved is a drag too. `activate()` (the keyboard) emits `tap` only.

```ts
layout.on('send:drag', (e) => {                 // an item { "type": "action", ..., "drag": true }
  if (e.phase === 'start') ghost.show(e.at)
  else if (e.phase === 'move') ghost.moveBy(e.dx!, e.dy!)
  else e.cancelled ? ghost.hide() : sendTo(screenAt(e.at))   // 'end'
})
// or bound: { "pull": ["send:drag"] } with os.command('pull', { start, move, end })
```

A handle is how a view is dragged towards another screen: see [Handoff › Placing devices](handoff.md#placing-devices-and-dragging-to-an-edge).

<details>
<summary><b>The event a handler receives (<code>LayoutEvent</code>)</b></summary>

| Field | Meaning |
|---|---|
| `item`, `gesture`, `trigger` | `'undo'`, `'tap'`, `'undo:tap'` |
| `zone`, `mode` | where it was used, and the mode at that time |
| `source` | `'mouse'`, `'touch'`, `'key'`, `'hand'`, `'layout'`… (what the input said) |
| `at`, `mods` | the point (host coordinates) and the modifier keys |
| `native`, `actor` | the original event, and who acted (multi-user apps) |

</details>

A layout can also be driven by an [air pointer](virtual-pointer.md#on-the-page-the-air-pointer) (a hand, a gamepad)
with nothing to change: it reads the same pointer events. A renderer only adds `[data-gos-air]` next to its `:hover`
and `[data-gos-air="down"]` next to its `:active`. A zone taken out by its handle follows an air pointer too, when the
host is the space stage (it captures the pointer of `grabZone`).

## Commands, keys, navigation

`createLayoutCore` makes its own [commands](commands.md) instance (`layout.commands`), or takes yours. The items' `key`s
are **not** baked into a bindings layer: `layout.bindings()` lists the items **shown and enabled right now**, so read it
at each dispatch:

```ts
import { createCommands, resolveBindings, attachKeys } from 'gesture-os'
import { createLayout, layoutCommands, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'

let layout: Layout | undefined
const os = createCommands({
  state: () => ({ ...appState, ...layout?.layoutState() }),    // layout.navigating, layout.mode, layout.narrow
  bindings: () => resolveBindings(layout?.bindings(), LAYOUT_BINDINGS, prefs.bindings),
})
layout = createLayout(host, spec, { commands: os, state: () => appState })
layoutCommands(layout, os)                                     // layout:focus / next / prev / zone / activate / exit
attachKeys(window, os)
```

The navigation moves a focus over the enabled items of the visible zones; a collapsed zone counts as its own toggle
(`focus.item === ZONE_TOGGLE`). The focus follows changes: a hidden item moves it on, a zone that goes away passes it on.

| Command | Hand (`LAYOUT_NAV_BINDINGS`) | Keys, only while `layout.navigating` |
|---|---|---|
| `layout:focus` | `hand:fistHold`, `hand:pinchHold` | |
| `layout:next` | `hand:moveRight`, `hand:moveDown` | <kbd>→</kbd> <kbd>↓</kbd> |
| `layout:prev` | `hand:moveLeft`, `hand:moveUp` | <kbd>←</kbd> <kbd>↑</kbd> |
| `layout:zone` | `hand:flick` | <kbd>Tab</kbd> (<kbd>Shift</kbd>+<kbd>Tab</kbd> goes back) |
| `layout:activate` | `hand:pinch` | <kbd>Enter</kbd> <kbd>Space</kbd> |
| `layout:exit` | `hand:open` | <kbd>Esc</kbd> |

Outside the navigation every one of them but `layout:focus` returns `false`, so `hand:pinch` and <kbd>Esc</kbd> still
reach the app. Bind `layout:focus` to a key of your own (`key:F6`) for keyboard users.

> [!NOTE]
> The hand names are plain trigger strings. `hand:fistHold`, `hand:pinchHold`, `hand:pinch`, `hand:flick` and
> `hand:open` come from the [hands](hands.md) module once you [bind it](hands.md#bindings-hands-as-triggers) to the same
> commands. The four `hand:move*` are not emitted by it yet: send them yourself (`os.trigger('hand:moveRight')`) or rebind
> `layout:next` / `layout:prev` to what your app has.

## Panels and keepOut

`createLayout(host, spec, { panels })` (or `layout.attachPanels(panels)`) links [floating panels](panels.md): `panel`
items light up while their panel is visible and toggle it on tap. The renderer reports each zone's box (`layout.zone(el,
id)` measures it; `setZoneRect` without the DOM layer), and `layout.keepOut(host)` gives the boxes of the visible zones
with `keepOut`. Pass it to the panels, whichever is created first:

```ts
import { createPanels } from 'gesture-os/panels'
import { createLayout, layoutKeepOut, type Layout } from 'gesture-os/layout'

let layout: Layout | undefined
const panels = createPanels({ keepOut: layoutKeepOut(() => layout) })
layout = createLayout(host, spec, { panels })
```

The layout calls `panels.relayout()` (once per microtask) when those boxes change, so a panel never sits under the dock.
A `panels` zone lists the panel windows to draw; on a narrow screen `"narrow": { "kind": "sheet" }` turns it into a sheet.

## Responsive: hiding by available length

`"hideBelow": 700` on an item leaves it out (like a failed `show`) while **the room its zone has along its axis** is under
700 px. The axis is the height for a zone on the left or the right (rail, launcher) and the width for a zone on the top
or the bottom (dock, strip, sheet); a `panels` zone has none.

> **room** = the host's length along the axis − what the *other* zones and obstacles cover of it, where they overlap
> this zone's span.

A rail with a sheet over its bottom has the host's height minus the sheet's height, **live while the sheet opens, closes
or is dragged**; a dock beside the rail, not under it, takes nothing from it. Items drop in the order of their
thresholds, so give the most important ones the lowest (or no) `hideBelow`. `layout.room(zone)` returns the number.

Until a host size is known nothing is hidden. `createLayout` measures the host (and the zones, once per frame, on
resize); pass `hostSize` when the box that matters is not the host:

```ts
createLayout(host, spec, { hostSize: () => ({ width: innerWidth, height: visualViewport!.height }) })
layout.measure()   // after anything hostSize reads has changed
```

### Obstacles: what is over the view and is not a zone

Your own bottom sheet or band takes room from the zones too. Report it, and it counts exactly like a zone, in
`hideBelow`, `fit`, `room()` and (unless `insets: false`) `insets()`:

```ts
layout.trackObstacle('band', bandEl, { edge: 'bottom' })     // DOM: measured live, removed with the element
layout.setObstacle('band', { x: 0, y: 600, width: 1000, height: 120 })   // core: host coordinates; null removes
```

> [!IMPORTANT]
> Give `edge` whenever the element is not flush against a host edge (a band floating above a bar, a wrapper taller than
> what it draws). Without it, the edge is guessed from the box, and a tall wrapper can be taken for a top obstacle.

### Dropping the items that do not fit

`"fit": "end"` on a rail, dock, strip or launcher leaves out **the last items, in order, until the rest fits** in the
zone's room (`hideBelow` applies first). `"keep": true` items are never left out. The core cannot measure, so the
renderer reports lengths along the axis:

```ts
layout.setItemExtents('right', { undo: 48, redo: 48, layers: 48, settings: 48 }, {
  gap: 8,             // between two entries
  groupGap: 4,        // between the items of a group
  groupPadding: 6,    // a group's own padding and border
  separator: 17,      // a separator entry
  padding: 24,        // the zone's padding, border and margins to the host's edges
})
```

An id not listed keeps its last value (an item left out is not drawn, so it cannot be measured); an item never measured
counts as the average of the others; `null` forgets everything. An item comes back only with `FIT_SPARE` (6 px) to
spare, so a size at the limit does not flicker. A tool that `fit` leaves out stays the zone's active tool.

## Insets: what the zones cover

`layout.insets()` is `{ top, right, bottom, left }` in px: for each edge, the distance from the host's edge to the far
side of the visible zones anchored to it. Keep a 3D model centred in what is left:

```ts
layout.subscribeInsets(({ top, right, bottom, left }) => {
  camera.setViewOffset(host.clientWidth, host.clientHeight, (right - left) / 2, (bottom - top) / 2,
    host.clientWidth, host.clientHeight)
})
```

```ts
layout.setHostSize(1000, 800)
layout.setZoneRect('bottom', { x: 300, y: 720, width: 400, height: 64 })
layout.setZoneRect('right', { x: 930, y: 200, width: 62, height: 300 })
layout.insets()        // { top: 0, right: 70, bottom: 80, left: 0 }
```

Docks, rails, strips and sheets count by default (`insets: false | true` on a zone overrides it); a bottom dock under a
sheet gives the sheet's top. `subscribeInsets` is called once per change (rounded to 0.1 px).

For a block that opens, closes or is dragged while its own box does not move, mark the animated box (usually the wrapper
that clips it) with **`data-gos-cover`**: `createLayout` measures that box for the insets instead, every frame while a CSS
transition or animation runs in the zone. Without the DOM layer, call `setZoneCover(zone, rect | null)`.

## Sheets with stops (detents)

```json
"float": {
  "kind": "panels", "items": ["layers"],
  "narrow": { "kind": "sheet" },
  "detents": ["header", { "share": 0.5, "header": 90 }, "content"],
  "detent": 1,
  "detentMax": 0.9
}
```

| Stop | Height |
|---|---|
| a number in (0, 1] | a share of the host's height |
| `"header"` | the sheet's header and grab bar only (first in the list) |
| `"content"` | the content's natural height, capped at `detentMax` × the host's height (default 0.92; last in the list) |
| `{ share?, header?, px? }` | the **largest** of: a share of the height, the header stop + `header` px, `px` |

At most four stops, ascending. The renderer measures them, drags and snaps the sheet (the core knows no sizes);
`ZoneView.detents`, `detentMax` and `detent` (the index) carry them, and `layout.setDetent(zone, index)` moves it. The
chosen stop is saved in the snapshot.

## Saving the user's arrangement

```ts
layout.moveItem('layers', 'bottom', 2)   // the user dragged "layers" into the dock, third entry
layout.resetItems('bottom')              // gives back the spec's placement (of one zone, or all with no argument)

localStorage.setItem('menus', JSON.stringify(layout.snapshot()))
layout.restore(JSON.parse(localStorage.getItem('menus') ?? 'null'))
```

`snapshot()` is plain JSON with no app state: `{ v: 1, mode, collapsed, tools, detents, overrides }`. Moves are kept per
mode and per narrow. `restore()` is lenient: unknown zones, items and modes are ignored, never thrown.

## The view model

`layout.view()` returns **the same object until something visible changes**, and `layout.subscribe(fn)` is called once
per change, so a renderer can compare by identity.

```ts
interface LayoutView {
  mode: string | null; narrow: boolean; lang: string | null
  navigating: boolean; focus: { zone: string; item: string } | null
  zones: ZoneView[]
}
```

| `ZoneView` | |
|---|---|
| `id`, `kind`, `side`, `label` | `kind` is after `narrow` |
| `visible` | hidden zones are listed with `false`, so a renderer can animate them away |
| `collapsible`, `collapsed` | the toggle and its state |
| `keepOut`, `owner` | `owner`: the tool that shows a strip |
| `place`, `out` | the key of the spec (null for a zone that cannot leave, after `narrow`) and whether the zone is out of its window now |
| `focused`, `toggleFocused` | the navigation focus |
| `modified`, `badge` | any shown item modified (or the zone's own condition); the badges as one number |
| `detents`, `detentMax`, `detent` | sheets |
| `entries` | `{ type: 'item', item }`, `{ type: 'separator' }` or `{ type: 'group', items }`; separators never lead, trail or double |

| `ItemView` | |
|---|---|
| `id`, `type`, `icon`, `label`, `ariaLabel`, `title`, `key` | text in the language of `setLang`; active and armed forms already applied |
| `enabled`, `active`, `modified`, `armed`, `focused` | states to draw |
| `badge`, `badgeColor` | |
| `expands`, `strip`, `panel`, `value`, `drag` | |
| `color`, `tint`, `compact` | |

## Vue

```ts
// App.vue (setup)
import { createLayout } from 'gesture-os/layout'
import { provideLayout, watchLayoutState } from 'gesture-os/layout/vue'

const layout = provideLayout(createLayout(hostEl, spec, { state: () => appState }))
// calls layout.refresh() when what it reads changes; `layout` is passed here because a component does not inject what it provides itself
watchLayoutState(() => appState, layout)
```

```vue
<!-- LayoutZone.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import type { ZoneView } from 'gesture-os/layout'
import { useLayoutZone } from 'gesture-os/layout/vue'
import LayoutButton from './LayoutButton.vue'

const props = defineProps<{ zone: ZoneView }>()
const el = ref<HTMLElement | null>(null)
useLayoutZone(() => props.zone.id, el)
</script>

<template>
  <nav ref="el" :class="['zone', `zone--${zone.kind}`, `zone--${zone.side}`]" v-show="zone.visible">
    <template v-for="(entry, i) in zone.entries" :key="i">
      <hr v-if="entry.type === 'separator'" />
      <div v-else-if="entry.type === 'group'" class="group">
        <LayoutButton v-for="item in entry.items" :key="item.id" :item="item" :zone="zone.id" />
      </div>
      <LayoutButton v-else :item="entry.item" :zone="zone.id" />
    </template>
  </nav>
</template>
```

```vue
<!-- LayoutButton.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import type { ItemView } from 'gesture-os/layout'
import { useLayout, useLayoutItem } from 'gesture-os/layout/vue'

const props = defineProps<{ item: ItemView; zone: string }>()
const el = ref<HTMLButtonElement | null>(null)
const { layout } = useLayout()
useLayoutItem(() => props.item.id, el, () => props.zone)   // tap, hold, doubleTap

// Keyboard activation of a native button: a click with detail 0 (pointer clicks are already emitted).
const onClick = (e: MouseEvent) => {
  if (e.detail === 0) layout.emit(props.item.id, 'tap', { source: 'key', zone: props.zone })
}
</script>

<template>
  <button ref="el" type="button" :disabled="!item.enabled"
    :aria-label="item.ariaLabel ?? item.label" :title="item.title ?? undefined"
    :aria-pressed="item.expands ? undefined : item.active" :aria-expanded="item.expands ? item.active : undefined"
    :data-armed="item.armed || undefined" :data-focused="item.focused || undefined" @click="onClick">
    <Icon :name="item.icon" />
    <span v-if="item.badge != null" class="badge">{{ item.badge }}</span>
  </button>
</template>
```

And the page: `const { view } = useLayout()`, then `<LayoutZone v-for="zone in view.zones" :key="zone.id" :zone="zone" />`.
`useLayoutObstacle(id, elRef, { edge })` tracks one of your own elements as an [obstacle](#obstacles-what-is-over-the-view-and-is-not-a-zone)
while it is mounted.

> [!TIP]
> [Mastok](https://www.npmjs.com/package/mastok)'s `MLayout` is a complete renderer for this module (glass dock, rail,
> launcher, sheet with stops, strips, badges, focus ring, hand navigation).

## Zones that leave the application

A dock, rail, strip or launcher with `"place": "page"` (or `"view"`, the layer it takes once out) may be dragged out of the
application's window by the user. The layout does not move anything: it follows where the zone is, and the renderer draws it.

```ts
const layout = createLayout(host, spec, { place: ctx.place })   // ctx.place of gesture-os/apps: any (zone) => LayoutPlace
layout.placeOf('dock')          // LayoutPlace | null: el, out, can(), grab(), home(), on()
layout.grabZone('dock', event)  // from the handle's pointerdown: { clientX, clientY, pointerId? } -> true when the host took it
layout.homeZone('dock')         // bring it back
```

- `LayoutPlace` has the shape of `AppPlace` (`gesture-os/apps`) and is declared here, so the layout imports nothing of the applications.
- For each zone with a `place` key, `createLayout` reads `place.out`, calls `setZoneOut(zone, out)` and does it again when `place.on` fires.
  It unsubscribes at `destroy()`. Without the option, or without the key, nothing changes.
- **`setZoneOut(zone, out)`**: an out zone is no longer in `insets()` or `keepOut()`, its `setZoneRect` / `setZoneCover` are ignored
  (the DOM layout measures it again as soon as it is back), `room(zone)` is null and `fit` leaves none of its items out. Nothing is told
  when the value is the same or the zone has no `place`. `out` is not part of `snapshot()`: it is the page's state, not the layout's.
- A renderer does three things: **draw the zone in `placeOf(id).el`** when it is not null (move the node, or teleport it); **show a handle**
  on a zone whose `place` is not null and whose `placeOf(id).can()` is true; call **`layout.grabZone(id, event)` at the handle's `pointerdown`**
  (the zone must be registered with `layout.zone`; `pointerId` lets the host follow that pointer). In Vue, `useLayoutPlace(id)` gives
  `{ el, out, can, grab, home }`.

## Writing a renderer

- Draw `view.zones`, nothing else; keep hidden zones in the tree if you animate them.
- Register zone and item elements (`layout.zone` / `layout.item`, or `useLayoutZone` / `useLayoutItem`); **do not also
  call `emit` from a mouse or touch `click`**.
- For keyboard activation of a native button, call `layout.emit(item, 'tap', { source: 'key' })` on a `click` whose
  `detail` is `0`.
- Show `armed` (the `activeLabel` is already in `label`), `modified`, `badge` and `focused`; grey out `enabled: false`.
- Call `layout.refresh()` when the app state changes and `setLang` when the language does.
- For a zone with `place`, draw it in `placeOf(id).el` while it is out, show a handle and call `grabZone` (see above).
- With `fit`, report the lengths (`setItemExtents`); with sheets, mark the moving box `data-gos-cover`.

## API reference

### Creating a layout

| Function | Returns | |
|---|---|---|
| `createLayoutCore(specOrJson, options?)` | `LayoutCore` | no DOM: state, view, emit, navigation, room, insets |
| `createLayout(host, specOrJson, options?)` | `Layout` | the core plus measures, narrow flag and pointer gestures (tap, hold, doubleTap, and drag for the items with `drag: true`) |
| `layoutKeepOut(() => layout)` | `(host) => Rect[]` | `keepOut` for `createPanels`, whatever is created first |
| `layoutCommands(layout, commands)` | unregister | registers the six `layout:*` navigation commands |

| `LayoutCoreOptions` | Default | |
|---|---|---|
| `state` | `() => ({})` | the app's state, read at each use |
| `commands` | its own | your [commands](commands.md) instance |
| `actions` | | `{ name: handler }`, registered as commands |
| `bindings` | | layered over the defaults, for the core's own commands only |
| `panels` | | `createPanels()`'s result (or anything with `get`, `relayout`) |
| `mode`, `lang`, `narrow` | `null`, `null`, `false` | initial values |
| `confirmMs` | `3000` | how long a `confirm` item stays armed |
| `now`, `setTimer`, `clearTimer` | real clock | injected for [tests](testing.md) |

`LayoutOptions` (DOM) adds: `place` (`(zone) => LayoutPlace`, see [Zones that leave the application](#zones-that-leave-the-application)), `narrow` (fixed flag; default measured), `hostSize` (a size or a function), `press` (press
tolerances of the items, see [configuration](configuration.md#press)), `attach` (options of `attach`), `window`, `frame`
(next-frame scheduler).

### `LayoutCore`

| Member | |
|---|---|
| `spec`, `commands`, `mode`, `narrow`, `lang`, `navigating` | read-only |
| `view()`, `subscribe(fn)` | the render model, and its changes |
| `refresh()` | the app state changed |
| `setMode(mode)`, `setNarrow(b)`, `setLang(lang)` | |
| `setCollapsed(zone, b)`, `toggleCollapsed(zone)` | |
| `setTool(zone, item \| null)` | the zone that holds the tool |
| `setDetent(zone, index)` | sheets |
| `on(pattern, handler, { priority, when, id })` | patterns `item:gesture`, `*:tap`, `item:*`, `*`; returns off |
| `emit(item, gesture, input?)` | `input`: `source`, `at`, `mods`, `zone`, `native`, `actor`, and for `drag` `phase`, `dx`, `dy`, `cancelled`, `id`; returns taken |
| `bindings()`, `layoutState()` | for your own commands instance |
| `attachPanels(panels)` | returns detach |
| `setHostSize(w, h)`, `room(zone)` | |
| `setZoneRect(zone, rect)`, `setZoneCover(zone, rect)`, `keepOut(host)` | |
| `setZoneOut(zone, out)` | the zone left its window (`place` key only) |
| `setObstacle(id, rect, { edge, insets })` | |
| `setItemExtents(zone, extents, metrics)` | for `fit` |
| `menu` | `open`, `close`, `view`, `subscribe`, `activate`, `openSubmenu`, `key`: [Context menus](#context-menus). Options `target` and `providers` |
| `insets()`, `subscribeInsets(fn)` | |
| `focusStart(zone?)`, `next()`, `prev()`, `nextZone()`, `prevZone()`, `activate(input?)`, `exit()` | navigation |
| `snapshot()`, `restore(snapshot)`, `moveItem(item, zone, index)`, `resetItems(zone?)` | the user's arrangement |
| `destroy()` | |

### `Layout` (DOM) adds

| Member | |
|---|---|
| `host` | the host element |
| `zone(el, zoneId)` | measures the element (and its `data-gos-cover` box); returns cleanup |
| `item(el, itemId, zoneId?)` | tap, hold and doubleTap on it are emitted (a doubleTap nobody takes falls back to a tap), and drag for the items with `drag: true`; returns cleanup |
| `trackObstacle(id, el, { edge, insets })` | live obstacle; returns stop |
| `placeOf(zoneId)` | `LayoutPlace \| null` (null without the `place` option or key) |
| `grabZone(zoneId, { clientX, clientY, pointerId? })` | takes a zone out of its window; true when the host took it |
| `homeZone(zoneId)` | brings it back; true when the host did |
| `measure()` | measure the host and the zones now |

### Vue (`gesture-os/layout/vue`)

| Function | |
|---|---|
| `provideLayout(layout)` | provides it to the subtree (the app owns it: not destroyed with the scope) |
| `useLayout()` | `{ layout, view }`, `view` a shallow ref |
| `watchLayoutState(source, layout?)` | calls `refresh()` when what `source` reads changes; returns stop |
| `useLayoutZone(zone, elRef)` | registers a zone element while it exists |
| `useLayoutItem(item, elRef, zone?)` | registers an item element while it exists |
| `useLayoutObstacle(id, elRef, options?)` | tracks an obstacle while mounted |
| `useLayoutMenu()` | `{ layout, menu }`, `menu` a shallow ref of the open `MenuView` (null when closed) |
| `useLayoutPlace(zone)` | `{ el, out, can, grab(e), home() }` for a zone that may leave its window; inert without a DOM layout with `place` |
| `layoutKey` | the injection key |

### Spec helpers and constants

| Export | |
|---|---|
| `checkLayout(json, { bindings })` | `{ errors, warnings }`, never throws |
| `parseLayout(json)` | `LayoutSpec`, or throws `LayoutError` (`errors`, `warnings`) |
| `formatKey(key, { mac? })` | a canonical key for display (`⇧⌘Z` / `Ctrl+Shift+Z`) |
| `zoneKindOf(spec, zone, narrow)`, `zoneItemsOf(spec, zone, mode, narrow)`, `idsOf(refs)` | what a zone shows |
| `idProblem(id)`, `conditionProblem(c)`, `canonicalKey(key)` | single checks |
| `isDetentLargestOf(d)` | |
| `LAYOUT_BINDINGS`, `LAYOUT_NAV_BINDINGS`, `LAYOUT_KEY_BINDINGS` | default navigation bindings |
| `ZONE_KINDS`, `SIDES`, `ITEM_TYPES`, `ITEM_TINTS`, `ZONE_FITS`, `FIT_KINDS`, `WINDOW_KINDS` | |
| `DEFAULT_SIDE`, `DEFAULT_KEEP_OUT`, `DEFAULT_INSETS` | per kind |
| `DEFAULT_NARROW` (600), `MAX_DETENTS` (4), `DEFAULT_DETENT_MAX` (0.92), `FIT_SPARE` (6) | |
| `SEPARATOR` (`"\|"`), `ZONE_TOGGLE` (`"@toggle"`), `NO_INSETS` | |
| `ID_PATTERN`, `ICON_PATTERN`, `POINTER_GESTURES`, `WINDOW_GESTURES`, `DETENT_FIELDS` | |

Types: `LayoutSpec`, `ZoneSpec`, `ItemSpec`, `ItemRef`, `ZoneKind`, `ItemType`, `Side`, `Detent`, `DetentLargestOf`,
`LayoutView`, `ZoneView`, `ItemView`, `EntryView`, `LayoutEvent`, `LayoutGesture`, `EmitInput`, `LayoutSnapshot`, `Insets`,
`ObstacleOptions`, `FitMetrics`, `LayoutPanels`, `LayoutCoreOptions`, `LayoutOptions`, `HostSize`.

---

<div align="center">

[← Hands](hands.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Handoff →](handoff.md)

</div>
