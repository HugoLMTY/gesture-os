<div align="center">

<img src="media/brand/icons/home.svg" width="72" alt="" />

# Home

**A home screen as data: pages of tiles (an application icon or a widget), pages that are an application, an application behind the tiles, one document for portrait and landscape.**

<code>import { createHome } from 'gesture-os/home'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`gesture-os/home` is one document (`HomeDoc`, plain JSON), pure operations on it, and a controller that keeps the pages
and the applications in step with it. It builds on [pages](pages.md), [apps](apps.md) and [grid](grid.md). The controller
draws nothing: draw it with the default renderer below, with your own, or with [Mastok](#with-mastok).

> [!TIP]
> To try it, run `npm ci && npm run build`, serve the repository root (`npx serve .`) and open
> [`/examples/home/`](../examples/home/): a tile that opens an application, a sky behind a page, a tile moved to
> another page.

## Minimal

<!-- example: home/minimal -->
```ts
import { createHome, createHomeStage } from 'gesture-os/home'

const home = createHome({
  rules: { limits: { columns: 4, rows: 6 } },               // the grid
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'weather', type: 'widget', ref: 'weather', col: 2, row: 0, width: 2, height: 1 },
  ] }] },
})

createHomeStage(host, home)                                  // draws it; each tile shows its `ref`

home.on('tile', ({ tile }) => console.log('tapped', tile.ref))
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { provideHome } from 'gesture-os/home/vue'
import { MHome } from 'mastok/home'

const home = provideHome({
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'weather', type: 'widget', ref: 'weather', col: 2, row: 0, width: 2, height: 1 },
  ] }] },
})
home.on('tile', ({ tile }) => console.log('tapped', tile.ref))   // what `home.activate` emits for a widget
</script>

<template>
  <div style="height: 600px">
    <MHome>
      <!-- an application icon opens by itself; a widget's taps are yours -->
      <template #widget="{ tile, page }">
        <button type="button" @click="home.activate(page.id, tile.id)">{{ tile.ref }}</button>
      </template>
    </MHome>
  </div>
</template>
```

</details>
<!-- /example -->

## Step by step

### The default renderer

`createHomeStage(host, home)` draws the pages, shows the current one, mounts its applications and passes clicks to
`home.activate`. It styles nothing: size the host and style the [hooks](#the-stage). You fill the tiles.

<!-- example: home/tiles -->
```ts
import { createHomeStage } from 'gesture-os/home'
import { attachPager } from 'gesture-os/pages'

const stage = createHomeStage(host, home, {
  gap: 12,                                                   // px between tiles, default 8
  tile(el, tile, page) {                                     // fill the element of a tile
    el.textContent = `${tile.ref} on ${page}`
    const timer = setInterval(() => (el.title = new Date().toLocaleTimeString()), 1000)
    return () => clearInterval(timer)                        // run when the element is removed
  },
})

const detach = attachPager(host, home.pages)                 // the stage has no swipe of its own
home.pages.go('music')

stage.tileEl('main', 'clock')?.classList.add('accent')       // also `pageEl(page)`

export function stop() {
  detach()
  stage()                                                    // removes what the stage made
}
```
<!-- /example -->

### Applications, app pages and backdrops

Given an [apps registry](apps.md), an `app` tile opens its application, a page `app` shows one full screen and a grid
page's `backdrop` runs one behind the tiles. The front application is drawn by the apps stage, not the home's.

<!-- example: home/apps -->
```ts
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'
import { createHome, createHomeStage } from 'gesture-os/home'
import { attachPager } from 'gesture-os/pages'

const apps = createApps({ box: elementBox })
for (const id of ['notes', 'particles', 'sky']) {
  apps.register({ id, name: id, mount(el) { el.textContent = id; return { unmount() {} } } })
}

const home = createHome({
  apps,                                                      // or later: home.setApps(apps)
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [
    { id: 'main', kind: 'grid', backdrop: 'sky', tiles: [    // 'sky' runs behind the tiles
      { id: 'notes', type: 'app', ref: 'notes', col: 0, row: 0, width: 1, height: 1 },
    ] },
    { id: 'play', kind: 'app', app: 'particles', tiles: [] },  // a page that is an application
  ] },
})

createHomeStage(host, home)                                  // draws the backdrop and the app page
attachPager(host, home.pages)                                // swipe sideways to the 'particles' page
createAppStage(appsHost, apps)                               // draws the application a tile opens
appsHost.hidden = true
apps.on('front', ({ front }) => (appsHost.hidden = front === null))   // back to the home: apps.home()
back.onclick = () => apps.home()                             // a tap on the 'notes' icon opens it, this leaves it
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { shallowRef } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { provideHome } from 'gesture-os/home/vue'
import { MAppStage } from 'mastok/apps'
import { MHome } from 'mastok/home'

const apps = provideApps()
for (const id of ['notes', 'particles', 'sky']) {
  apps.register({ id, name: id, mount(el) { el.textContent = id; return { unmount() {} } } })
}
provideHome({
  apps,
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [
    { id: 'main', kind: 'grid', backdrop: 'sky', tiles: [
      { id: 'notes', type: 'app', ref: 'notes', col: 0, row: 0, width: 1, height: 1 },
    ] },
    { id: 'play', kind: 'app', app: 'particles', tiles: [] },
  ] },
})
const front = shallowRef(apps.front())
apps.on('front', (e) => (front.value = e.front))
</script>

<template>
  <div style="position: relative; height: 600px">
    <MHome />
    <div v-show="front" style="position: absolute; inset: 0">
      <MAppStage />
      <button type="button" style="position: absolute; top: 8px; right: 8px" @click="apps.home()">Home</button>
    </div>
  </div>
</template>
```

</details>
<!-- /example -->

| | When |
| --- | --- |
| Embed made | For each shown page `app` (role `page`) and each backdrop (role `backdrop`), once the application is registered |
| Active | Its page is current and no application is in front; otherwise paused. With a [base application](apps.md#kiosk-a-base-application) (kiosk), always paused |
| Stopped | The page is removed or hidden, its application changes, or the home is destroyed |
| Drawn | A definition with `mount` draws into the element; without one the element is yours |

### Changing the document

The home is **controlled**: `setDoc` changes it, `propose` only emits `commit` with the cleaned document, for you to
apply or send to a server.

<!-- example: home/changes -->
```ts
import { movedPage, movedTile, sameHome, withoutTile, withPage, withTile } from 'gesture-os/home'

home.on('commit', ({ doc }) => {                             // a change was proposed: nothing moved yet
  home.setDoc(doc)                                           // apply it
  server.save(doc).catch(() => console.warn('not saved'))
})
server.onChange((doc) => home.setDoc(doc))                   // the same document from another device

// each operation returns a new document, or the same one when it cannot be done
let next = withTile(home.doc, 'main', { id: 'timer', type: 'widget', ref: 'timer', col: 0, row: 4, width: 2, height: 1 })
next = withoutTile(next, 'main', 'weather')
next = withPage(next, { id: 'spare', kind: 'grid', tiles: [] })
next = movedPage(next, 'spare', 0)
next = movedTile(next, 'main', 'clock', 'more', false, home.rules)   // to the first free place of 'more'
if (!sameHome(next, home.doc)) home.propose(next)            // emits 'commit' with the cleaned document
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { provideHome } from 'gesture-os/home/vue'
import { MHome, type HomeTileChoice } from 'mastok/home'

const home = provideHome({
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [
    { id: 'main', kind: 'grid', tiles: [
      { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    ] },
    { id: 'more', kind: 'grid', tiles: [] },
  ] },
})
home.on('commit', ({ doc }) => {                             // every edit arrives here
  home.setDoc(doc)
  localStorage.setItem('home', JSON.stringify(doc))
})

const choices: HomeTileChoice[] = [{ type: 'widget', ref: 'timer', name: 'Timer', width: 2, height: 1 }]
const editing = ref(false)
const overview = ref(false)
</script>

<template>
  <div style="height: 600px">
    <!-- tiles move, resize, go and come; the overview reorders, adds and removes pages -->
    <MHome v-model:editing="editing" v-model:overview="overview" edit-button overview-button edit-pages :choices="choices">
      <template #widget="{ tile }">{{ tile.ref }}</template>
    </MHome>
  </div>
</template>
```

</details>
<!-- /example -->

| Operation | What it does |
| --- | --- |
| `withTile(doc, page, tile, landscape?)` | Replaces the tile with that id, else adds it. The geometry is yours |
| `withoutTile(doc, page, tile, landscape?)` | Removes it |
| `withPage(doc, page, index?)` / `withoutPage(doc, page)` | Replaces or inserts / removes a page |
| `movedPage(doc, page, to)` | Moves a page to rank `to`, hidden pages counted |
| `movedTile(doc, from, tile, to, landscape?, rules?)` | Moves a tile to the first free place of another page. With `rules` it is brought into the allowed sizes first; without, the grid is guessed from the destination's tiles |

`movedTile` returns the same document for an unknown tile or page, a destination that already holds the id (or the ref,
with `uniqueRef`), a page `app`, or no free place. For drag and resize gestures use [`createGrid`](grid.md), then
`withTile`.

### Portrait and landscape

Tiles are stored in portrait cells. A landscape screen shows the page's own `landscape` layout, else the portrait one
**transposed**, without changing the document.

<!-- example: home/landscape -->
```ts
import { createHome, createHomeStage, tilesInView, withAutoLandscape, withOwnLandscape, type HomeRules } from 'gesture-os/home'

const rules: HomeRules = {
  limits: { columns: 4, rows: 6 },                           // portrait; documents are stored in these cells
  // only when the landscape grid is not the portrait one turned: here nothing is taller than 2 rows
  landscape: { columns: 6, rows: 4, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 6, h: 2 } }) },
}
const home = createHome({
  rules,
  doc: [{ id: 'main', kind: 'grid', tiles: [{ id: 'notes', type: 'widget', ref: 'notes', col: 0, row: 0, width: 2, height: 3 }] }],
})

home.on('commit', ({ doc }) => home.setDoc(doc))
createHomeStage(host, home)            // calls home.setLandscape(width >= height); `orientation: false` stops it
home.setLandscape(true)
home.limits                            // rules.landscape
home.tiles('main')                     // notes, turned (3 × 2), from a document that did not change

home.propose(withOwnLandscape(home.doc, 'main', rules))      // a layout of its own, starting from what is shown
home.propose(withAutoLandscape(home.doc, 'main'))            // follow the portrait layout again

tilesInView(home.doc.pages[0]!, true, rules)                 // the same without a controller
```
<!-- /example -->

| `landscape` argument of an operation | Page with its own layout | Automatic page |
| --- | --- | --- |
| `false` (default) | Edits `tiles` | Edits `tiles` |
| `true` | Edits `landscape` | Edits `tiles`, transposed back: the page stays automatic |

With `rules.landscape`, transposed tiles are also brought into that grid, and operations work on the kept layout,
without that fitting. An own layout that is `[]` shows no tile.

### Opening a tile

A tile can be **opened**: lifted off its page to show more. One at a time, never in a snapshot.

<!-- example: home/opened -->
```ts
import { createHomeStage } from 'gesture-os/home'

const stage = createHomeStage(host, home)                    // it marks the opened tile with data-gos-opened

host.addEventListener('contextmenu', (e) => {
  const tile = (e.target as Element).closest('[data-gos-home-tile]')
  const page = home.pages.current
  if (!tile || !page) return
  e.preventDefault()
  home.openTile(page, tile.getAttribute('data-gos-home-tile')!)   // false: refused
})
host.addEventListener('pointerdown', () => home.touchTile())      // in use: the idle close starts again
addEventListener('keydown', (e) => { if (e.key === 'Escape') home.closeTile() })

home.on('opened', ({ opened, previous, why }) => {
  if (previous) stage.tileEl(previous.page, previous.tile.id)?.replaceChildren(previous.tile.ref)
  if (opened) stage.tileEl(opened.page, opened.tile.id)?.replaceChildren(`${opened.tile.ref}: details`)
  else console.log('closed because', why)
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { provideHome } from 'gesture-os/home/vue'
import { MHome } from 'mastok/home'

const home = provideHome({
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
  ] }] },
})
</script>

<template>
  <div style="height: 600px">
    <MHome>
      <template #widget="{ tile, page }">
        <button type="button" @click="home.openTile(page.id, tile.id)">{{ tile.ref }}</button>
      </template>
      <!-- with a `back` slot the opened tile becomes a card that turns over -->
      <template #back="{ tile, close }">
        <p>About {{ tile.ref }}</p>
        <button type="button" @click="close()">Done</button>
      </template>
    </MHome>
  </div>
</template>
```

</details>
<!-- /example -->

`openTile` returns `false` when a tile is already open, the page is not current, the tile is not in the view, an
application is in front or `opens(tile, page)` refuses (by default anything but a widget).

| Closes when | `why` |
| --- | --- |
| `closeTile()` | `close` |
| 45 s without `touchTile()` (`tileIdleMs`) | `idle` |
| The current page changes | `page` |
| The tile leaves the page or the view (a tile that only moved is followed) | `tile` |
| An application comes in front | `app` |
| `destroy()` | `destroy` |

### Other kinds of page

Declare a type of page in `rules.kinds`, or its pages are dropped. It keeps a `data` payload; its hooks let
`movedTile` take an element off it or put a tile on it. The module declares no kind itself
(the experimental [`gesture-os/space`](space.md#in-the-home-ruleskinds) has one).

<!-- example: home/kinds -->
```ts
import { createHome, createHomeStage, movedTile, type HomeKind, type HomeRules } from 'gesture-os/home'

const itemsOf = (data: unknown): string[] => {
  const items = (data as { items?: unknown } | null | undefined)?.items
  return Array.isArray(items) ? items.filter((i): i is string => typeof i === 'string') : []
}

const list: HomeKind = {
  sanitize: (data) => ({ items: itemsOf(data) }),            // run on every document read
  take: (data, id) => itemsOf(data).includes(id)             // an item leaves the page: the tile that stands for it
    ? { data: { items: itemsOf(data).filter((i) => i !== id) }, tile: { id, type: 'widget', ref: id, col: 0, row: 0, width: 1, height: 1 } }
    : null,
  put: (data, tile) => ({ items: [...itemsOf(data), tile.ref] }),   // a tile arrives on the page
}

const rules: HomeRules = { limits: { columns: 4, rows: 6 }, kinds: { list } }
const home = createHome({
  rules,
  doc: [
    { id: 'todo', kind: 'list', data: { items: ['milk', 'bread'] } },
    { id: 'main', kind: 'grid', tiles: [] },
  ],
})

createHomeStage(host, home, {
  page(el, page) {                                           // fills a page of a declared type, again when `data` changes
    el.textContent = itemsOf(page.data).join(', ')
  },
})
home.on('commit', ({ doc }) => home.setDoc(doc))

home.propose(movedTile(home.doc, 'todo', 'milk', 'main', false, rules))   // 'milk' is now a tile of 'main'
```
<!-- /example -->

| `HomeKind` hook | Contract (all optional) |
| --- | --- |
| `sanitize(data)` | Returns the data to keep. Without it: kept when at most 16 KB of JSON |
| `take(data, tile)` | `{ data, tile }`, or `null` to refuse |
| `put(data, tile)` | The new data, or `null` to refuse |

A missing hook, `null` or a throw leaves the document unchanged. Such a page may also have `tiles`, and gets no embed.

### On the server

`sanitizeHome` and the operations are pure: run them with the same rules as the page, and both keep the same document.

<!-- example: home/server -->
```ts
import { sameHome, sanitizeHome, type HomeRules } from 'gesture-os/home'

export const rules: HomeRules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }   // share this with the page

export async function save(user: string, body: string): Promise<boolean> {
  let raw: unknown
  try {
    raw = JSON.parse(body)
  } catch {
    return false
  }
  const next = sanitizeHome(raw, rules)                      // never throws; no DOM needed
  if (!sameHome(next, sanitizeHome(await db.read(user), rules))) {
    await db.write(user, next)
    broadcast(user, next)                                    // every screen calls home.setDoc
  }
  return true
}
```
<!-- /example -->

### Commands

<!-- example: home/commands -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { homeCommands } from 'gesture-os/home'

const os = createCommands({
  bindings: {                                                // none are added for you
    'home.next': ['key:ArrowRight'],
    'home.prev': ['key:ArrowLeft'],
    'home.show': ['key:Escape'],
  },
})
const off = homeCommands(home, os, { choice: true })         // also home.go, home.tile.close and the choice home.page
attachKeys(window, os)

os.run('home.go', { id: 'music' })

export const stop = () => off()
```
<!-- /example -->

| Command | Does | Not taken when |
| --- | --- | --- |
| `home.next`, `home.prev`, `home.go` (`{ id }`) | Changes page, as [`pageCommands`](pages.md#commands) | The page cannot change |
| `home.show` | `apps.home()` | No registry, or nothing in front |
| `home.tile.close` | Closes the opened tile | None is open |

The option `prefix` (default `home`) renames them.

### Save and restore

<!-- example: home/snapshot -->
```ts
const save = () => localStorage.setItem('home', JSON.stringify(home.snapshot()))   // { v: 1, doc, current }
home.on('change', save)                                      // document, page, orientation, embeds, opened tile

const saved = localStorage.getItem('home')
if (saved) home.restore(JSON.parse(saved))                   // cleans the document, goes to the page; else ignored
```
<!-- /example -->

### Vue

`provideHome(options or a home)` in the owner, `useHome()` in a descendant. A home made from options is destroyed with
the component.

<!-- example: home/vue -->
```ts
import { computed, defineComponent, h, watch } from 'vue'
import { provideHome, useHome } from 'gesture-os/home/vue'

export const Screen = defineComponent({
  setup() {
    const home = provideHome({ rules: { limits: { columns: 4, rows: 6 } }, doc: props.saved })   // destroyed with it
    watch(() => props.saved, (doc) => home.setDoc(doc))
    home.on('commit', ({ doc }) => home.setDoc(doc))
    return () => h(Tiles)
  },
})

const Tiles = defineComponent({                              // a descendant
  setup() {
    const { home, current, list, tiles } = useHome()         // refs, except `home` and the two functions
    const shown = computed(() => tiles(current.value ?? undefined))
    return () => [
      ...list.value.map((page) => h('button', { onClick: () => home.pages.go(page.id) }, page.id)),
      ...shown.value.map((t) => h('button', { onClick: () => home.activate(current.value!, t.id) }, t.ref)),
    ]
  },
})
```
<!-- /example -->

| `useHome()` | |
| --- | --- |
| `home` | The controller |
| `doc`, `list`, `current`, `landscape`, `limits`, `apps`, `opened` | Refs |
| `tiles(page?)`, `embedOf(page, role)` | Functions that follow those refs in a template or a `computed` |

### Your own renderer

Draw `home.tiles()` with the [grid geometry](grid.md), give each embed an element, redraw on `change`.

<!-- example: home/own-renderer -->
```ts
import type { AppEmbed } from 'gesture-os/apps'
import { gridMetrics, tileBox } from 'gesture-os/grid'

const backdrop = document.createElement('div')
const layer = document.createElement('div')
host.style.position = 'relative'
backdrop.style.cssText = 'position: absolute; inset: 0'
layer.style.cssText = 'position: absolute; inset: 0'
host.append(backdrop, layer)

function render() {
  const page = home.pages.current
  const metrics = gridMetrics(host.clientWidth, host.clientHeight, home.limits, 8)
  layer.replaceChildren(...home.tiles().map((tile) => {      // already in the cells of this orientation
    const box = tileBox(tile, metrics)
    const el = document.createElement('button')
    el.textContent = tile.ref
    el.style.cssText = `position: absolute; left: ${box.x}px; top: ${box.y}px; width: ${box.width}px; height: ${box.height}px`
    el.onclick = () => home.activate(page!, tile.id)
    return el
  }))
  const embed = home.embedOf(page ?? '', 'backdrop')         // the home makes embeds, you give each an element
  backdrop.replaceChildren(...(embed ? [surfaceOf(embed)] : []))
  embed?.attach(surfaceOf(embed))                            // nothing happens when it already has this one
}

const surfaces = new WeakMap<AppEmbed, HTMLElement>()
function surfaceOf(embed: AppEmbed): HTMLElement {
  let el = surfaces.get(embed)
  if (!el) surfaces.set(embed, (el = document.createElement('div')))
  return el
}

new ResizeObserver(() => {
  home.setLandscape(host.clientWidth >= host.clientHeight)
  render()
}).observe(host)
home.on('change', render)                                    // doc, view, embeds, opened
render()
```
<!-- /example -->

`attach` again after each render: an embed can be remade (an application registered later, a run closed), so read it
with `embedOf`. An element per embed: attaching an embed to another element mounts it again.

## Complete example

Applications, swipes, keys, a saved state with a fallback, and errors.

<!-- example: home/complete -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'
import { createHome, createHomeStage, homeCommands, type HomeRules } from 'gesture-os/home'
import { attachPager } from 'gesture-os/pages'

const apps = createApps({ box: elementBox })
apps.register({ id: 'notes', name: 'Notes', mount(el) { el.textContent = 'Notes'; return { unmount() {} } } })
apps.on('error', ({ app, phase }) => console.error(`${app}: ${phase} failed`))

const rules: HomeRules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }
const fallback = { v: 1, pages: [
  { id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'notes', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
  ] },
  { id: 'more', kind: 'grid', tiles: [] },
] }

const home = createHome({ apps, rules, doc: fallback })
try {
  home.restore(JSON.parse(localStorage.getItem('home') ?? 'null'))   // absent or wrong: the fallback stays
} catch {
  localStorage.removeItem('home')
}
const save = () => {
  try {
    localStorage.setItem('home', JSON.stringify(home.snapshot()))
  } catch {
    console.warn('the home screen was not saved')
  }
}
home.on('commit', ({ doc }) => home.setDoc(doc))
home.on('doc', save)
home.on('view', save)

createHomeStage(host, home, {
  tile(el, tile) { el.textContent = apps.get(tile.ref)?.name ?? tile.ref },
})
createAppStage(appsHost, apps)
appsHost.hidden = true
apps.on('front', ({ front }) => (appsHost.hidden = front === null))
attachPager(host, home.pages)

const os = createCommands({
  bindings: { 'home.next': ['key:ArrowRight'], 'home.prev': ['key:ArrowLeft'], 'home.show': ['key:Escape'] },
})
homeCommands(home, os)
attachKeys(window, os)
home.on('tile', ({ tile }) => console.log('tapped', tile.ref))
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { provideApps } from 'gesture-os/apps/vue'
import { homeCommands, type HomeRules } from 'gesture-os/home'
import { provideHome } from 'gesture-os/home/vue'
import { MAppStage } from 'mastok/apps'
import { MHome, type HomeTileChoice } from 'mastok/home'

const apps = provideApps()
apps.register({ id: 'notes', name: 'Notes',mount(el) { el.textContent = 'Notes'; return { unmount() {} } } })
apps.on('error', ({ app, phase }) => console.error(`${app}: ${phase} failed`))

const rules: HomeRules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }
const home = provideHome({ apps, rules, doc: { v: 1, pages: [
  { id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'notes', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
  ] },
  { id: 'more', kind: 'grid', tiles: [] },
] } })
try {
  home.restore(JSON.parse(localStorage.getItem('home') ?? 'null'))
} catch {
  localStorage.removeItem('home')
}
const save = () => {
  try {
    localStorage.setItem('home', JSON.stringify(home.snapshot()))
  } catch {
    console.warn('the home screen was not saved')
  }
}
home.on('commit', ({ doc }) => home.setDoc(doc))
home.on('doc', save)
home.on('view', save)

const os = createCommands({ bindings: { 'home.show': ['key:Escape'] } })
const off = [homeCommands(home, os), attachKeys(window, os)]
onBeforeUnmount(() => off.forEach((undo) => undo()))

const front = shallowRef(apps.front())
apps.on('front', (e) => (front.value = e.front))
const editing = ref(false)
const choices: HomeTileChoice[] = [{ type: 'widget', ref: 'timer', name: 'Timer', width: 2, height: 1 }]
</script>

<template>
  <div style="position: relative; height: 600px">
    <MHome v-model:editing="editing" edit-button overview-button :choices="choices">
      <template #widget="{ tile, page }">
        <button type="button" @click="home.openTile(page.id, tile.id)">{{ tile.ref }}</button>
      </template>
      <template #back="{ tile, close }">
        <p>About {{ tile.ref }}</p>
        <button type="button" @click="close()">Done</button>
      </template>
    </MHome>
    <div v-show="front" style="position: absolute; inset: 0">
      <MAppStage />
      <button type="button" style="position: absolute; top: 8px; right: 8px" @click="apps.home()">Home</button>
    </div>
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

| Component of [`mastok/home`](https://mastok.gesture-os.com/) | Gives you |
| --- | --- |
| `MHome` | Pages with swipe and dots, the grid, app icons, app pages, backdrops; editing tiles (`v-model:editing`), the pages overview (`v-model:overview`), the opened tile as a card (slot `back`) |
| `MGridView` | One grid of tiles |
| `MHomeOverview` | The pages as cards: reorder, add, rename, delete, move a tile |

You still draw widgets and handle their taps, apply `commit`, and add `MAppStage` for the front application.

## Reference

### `createHome(options)`

| Option | Default | |
| --- | --- | --- |
| `rules` | required | See [rules](#rules) |
| `doc` | no page | Anything: cleaned |
| `apps` | none | Or later with `setApps` |
| `landscape` | `false` | Starting orientation |
| `pages` | made here | [`PagesOptions`](pages.md), or a `Pages` of yours: it follows the document, is not destroyed, and you call its `setApps` |
| `opens(tile, page)` | widget tiles | Which tiles `openTile` accepts |
| `tileIdleMs` | `45000` | `null`: never closes by itself |
| `setTimer`, `clearTimer` | `setTimeout` | For tests |

### `Home`

| Member | |
| --- | --- |
| `doc`, `setDoc(doc)`, `propose(doc)` | The document |
| `rules`, `limits`, `landscape`, `setLandscape(v)` | `limits` is the grid of the current orientation |
| `pages` | The [`Pages`](pages.md) controller: `current`, `list`, `go`, `next`, `prev`, `drag`, `idle` |
| `tiles(page?)` | Tiles in the current orientation; `[]` for a page `app` |
| `apps`, `setApps(apps)`, `embedOf(page, role)` | Applications |
| `activate(page, tile)` | An `app` tile opens its application (`false` without one); a `widget` tile emits `tile` |
| `opened`, `openTile(page, tile)`, `closeTile()`, `touchTile()` | The opened tile |
| `snapshot()`, `restore(s)` | `{ v: 1, doc, current }`; anything else is ignored |
| `on(type, fn)`, `destroy()` | `on` returns its undo |

### Events

| Event | Payload | When |
| --- | --- | --- |
| `doc` | `{ doc, previous }` | `setDoc` changed the document |
| `commit` | `{ doc }` | `propose` |
| `tile` | `{ page, tile }` | A widget was activated |
| `view` | `{ current, landscape }` | The page or the orientation changed |
| `embeds` | `{ apps }` | Embeds were made or stopped, or `setApps`; once, when all are in place. Not on pause or resume |
| `opened` | `{ opened, previous, why }` | A tile opened or closed |
| `change` | `{ why }` | After each `doc`, `view`, `embeds` and `opened` |

Drag and idle events are on `home.pages`. A listener that throws stops nothing.

### The document

| Type | Fields |
| --- | --- |
| `HomeDoc` | `{ v: 1, pages }` |
| `HomePage` | `id`, `name?`, `icon?`, `on?` (`false` hides it), `kind` (`grid`, `app`, or declared), `tiles`, `landscape?`, `app?`, `backdrop?`, `data?` |
| `HomeTile` | `id`, `type` (`app` or `widget`), `ref`, `col`, `row`, `width`, `height`, `options?` |

`sanitizeHome(raw, rules)` accepts `{ v, pages }` or an array of pages, and never throws:

| Input | Result |
| --- | --- |
| Page id not `[A-Za-z0-9_-]{1,32}`, or repeated | Dropped (the first wins) |
| Pages beyond `maxPages` | Dropped |
| Page `app` without a valid `app`, undeclared kind, `kind` over 32 characters | Dropped. No `kind`: `grid` |
| `name`, `icon` over 200 characters | Dropped |
| Tile without a string `id` (at most 128, unique) or finite `col`, `row`, `width`, `height` | Dropped |
| Tile of a disallowed size, out of bounds or overlapping | Resized or pushed down; dropped if it no longer fits ([`sanitizeGrid`](grid.md)) |
| `type` other than `app`; `ref` missing or over 128 | `widget`; the tile's id |
| `options` not a plain object, or over 4 KB of JSON | Dropped |

### Rules

| Key | |
| --- | --- |
| `limits` | The portrait grid: `columns`, `rows`, `sizeOf?` |
| `landscape` | The landscape grid, when it is not `limits` turned (a bound that follows the screen). Also cleans own layouts and sizes tiles moved there |
| `knows(tile)` | `false` removes the tile |
| `uniqueRef` | A `ref` once per page and per layout |
| `maxPages` | 24 |
| `kinds` | Declared [types of page](#other-kinds-of-page) |

### The stage

`createHomeStage(host, home, options)` returns its undo, with `pageEl(page)` and `tileEl(page, tile)`.

| Option | Default | |
| --- | --- | --- |
| `tile(el, tile, page)` | the `ref` as text | Fills a tile; may return a cleanup |
| `page(el, page)` | nothing | Fills a page of a declared kind, again when its `data` changes; may return a cleanup |
| `gap` | 8 | px between tiles |
| `orientation` | `true` | Calls `setLandscape` from the host's size |
| `window` | the host's | |

| Hook | On |
| --- | --- |
| `data-gos-home-page`, `data-gos-kind`, `data-gos-current` | A page `<section>`; others are `hidden` and `inert` |
| `data-gos-home-tile`, `data-gos-type`, `data-gos-ref`, `data-gos-opened` | A tile |
| `data-gos-app`, `data-gos-home-backdrop` | An application's element |

A click on a button, link, field or `[data-gos-no-drag]` inside a tile does not activate it.

### Also exported

| Export | |
| --- | --- |
| `tilesInView(page, landscape, rules?)` | The tiles a screen shows |
| `landscapeOf(rules)`, `landscapeLimits(limits)` | The landscape grid; a grid turned |
| `withOwnLandscape(doc, page, rules?)`, `withAutoLandscape(doc, page)` | Give a page its own landscape layout (starting from what is shown), or take it back |
| `sameHome(a, b)` | Same content, whatever the order of keys |
| `homeCommands(home, commands, options?)` | [Commands](#commands) |
| `MAX_HOME_PAGES`, `MAX_TILE_OPTIONS_BYTES`, `MAX_PAGE_DATA_BYTES`, `HOME_TILE_IDLE_MS` | 24, 4096, 16384, 45000 |
| `provideHome`, `useHome`, `homeKey` | From `gesture-os/home/vue` |

Every name and type: [API reference](https://gesture-os.com/docs/#/home).

## Rules and limits

- `setDoc` with a document that cleans to the same one does nothing.
- The stage has no swipe and no editing.
- `useHome` throws without a `provideHome` above it.
- A tile whose `type`, `ref` or `options` changed is made again: the cleanup runs, then `tile` on a new element.
- When the `data` of a page of a declared kind changes, the cleanup runs, the page's element is emptied and `page` is
  called again on it. What has to live through a change (a canvas, a scroll position) is kept outside that element.
- The page sections follow the order of the pages. A moved section is the same element, but the browser reloads an
  `iframe` inside it.
- A hidden page's tiles are placed when it is shown.
