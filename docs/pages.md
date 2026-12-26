<div align="center">

<img src="media/brand/icons/pages.svg" width="72" alt="" />

# Pages

**A list of pages with a current one: next, previous, back to the first after a while, a list that changes live, a track the user drags. You draw the pages.**

<code>import { createPages } from 'gesture-os/pages'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`gesture-os/pages` keeps a list of pages and which one is current, for a row of screens, tabs or a carousel. It draws
nothing and owns no layout: you render from `pages.list`, `pages.current` and the live drag offset.

> [!TIP]
> To try it, run `npm ci && npm run build`, serve the repository root (`npx serve .`) and open
> [`/examples/pages/`](../examples/pages/) (drag, flick, idle return after 6 s, a page hidden and shown, a live list).

## Minimal

<!-- example: pages/minimal -->
```ts
import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }],
})

attachPager(viewport, pages)                            // drag with a mouse, a finger, a pen

const render = () => {
  const x = -(pages.index + pages.drag.offset) * 100    // the track follows the finger while dragging
  track.style.transform = `translateX(${x}%)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
}
pages.on('change', render)
pages.on('drag', render)
render()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

providePages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }],
})
</script>

<template>
  <div style="display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 400px">
    <MPages>                                              <!-- drag with a mouse, a finger, a pen -->
      <template #default="{ page }">
        <h2>{{ page.name }}</h2>
      </template>
    </MPages>
    <MPagesNav />
  </div>
</template>
```

</details>
<!-- /example -->

```css
#viewport { overflow: hidden }
#track { display: flex }
#track > * { flex: 0 0 100% }
```

The controller keeps the pages' order; put your page elements in the track in that order.

## Step by step

### Pages that change

Pass the whole list again with `setPages`; identical lists emit nothing.

<!-- example: pages/list -->
```ts
import { createPages, type PageDef } from 'gesture-os/pages'

const drafts: PageDef = { id: 'drafts', name: 'Drafts', on: false }      // in `all`, not in `list`
const pages = createPages({ pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, drafts] })

const draw = () => tabs.replaceChildren(...pages.list.map((page) => {
  const button = document.createElement('button')
  button.textContent = page.name ?? page.id
  button.ariaCurrent = page.id === pages.current ? 'page' : null
  button.onclick = () => pages.go(page.id)
  return button
}))
pages.on('list', draw)                                  // pages added, removed, renamed, shown, hidden
pages.on('change', draw)
draw()

// always the whole list again; when the current page goes, the one now at its rank takes over
pages.setPages(pages.all.map((page) => ({ ...page, on: page.id !== 'home' })))
pages.current                                           // 'music'
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

const names = [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'drafts', name: 'Drafts' }]
const pages = providePages({ pages: names.map((p) => ({ ...p, on: p.id !== 'drafts' })) })

const drafts = ref(false)
const toggle = () => {
  drafts.value = !drafts.value
  pages.setPages(names.map((p) => ({ ...p, on: p.id !== 'drafts' || drafts.value })))
}
</script>

<template>
  <div style="display: grid; grid-template-rows: auto 1fr auto; justify-items: center; height: 400px">
    <button type="button" @click="toggle">{{ drafts ? 'Hide' : 'Show' }} drafts</button>
    <MPages>
      <template #default="{ page }"><h2>{{ page.name }}</h2></template>
    </MPages>
    <MPagesNav />                                         <!-- follows the list -->
  </div>
</template>
```

</details>
<!-- /example -->

- A page is `{ id, name?, icon?, kind?, on? }`. Only `id` matters to the controller.
- `on: false` keeps a page in `all` but out of `list`, so it cannot be reached or stepped onto.
- Entries without a string id, and repeated ids after the first, are dropped.

### Moving

<!-- example: pages/move -->
```ts
import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'one' }, { id: 'two' }, { id: 'three' }],
  current: 'two',                                       // default: the first shown page
  config: { loop: false },                              // stop at the ends instead of wrapping
})

next.onclick = () => pages.next()
back.onclick = () => pages.prev()

pages.on('change', ({ current, previous, why }) => {
  label.textContent = `${previous} → ${current} (${why})`
  back.disabled = pages.index === 0
  next.disabled = pages.index === pages.list.length - 1
})

pages.go('three')          // true
pages.next()               // false: the last page, and no loop
pages.go('nowhere')        // false, and nothing is emitted
```
<!-- /example -->

The `why` of `change` is `api`, `drag`, `idle`, `list` (the current page left the list) or `restore`.

### Dragging the track

`attachPager` turns a pointer drag into a drag of the pages, and another source can drive the same drag.

<!-- example: pages/drag -->
```ts
import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({ pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] })

const detach = attachPager(viewport, pages, {
  axis: 'y',                              // pages one under the other
  grab: '[data-pages-grab]',              // a drag starts only inside such an element
  noGrab: '.map, .editor',                // and never here (nor on a button, a slider, a canvas…)
  size: () => track.clientHeight / 3,     // the length of one page in px; default the element's
})

// you draw the track: `index` and, while dragging, `offset` are in pages
const draw = () => {
  const y = -(pages.index + pages.drag.offset) * (track.clientHeight / 3)
  track.style.transform = `translateY(${y}px)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
}
pages.on('drag', draw)
pages.on('change', draw)
draw()

// another source (a wheel, a hand, a gamepad) drives the same drag itself, in pages
let turned = 0
let release: ReturnType<typeof setTimeout>
viewport.addEventListener('wheel', (event) => {
  event.preventDefault()                  // the track moves, not the page around it
  if (!pages.drag.active) { turned = 0; pages.beginDrag() }
  turned += event.deltaY / viewport.clientHeight
  pages.dragTo(turned)                    // positive: towards the next page
  clearTimeout(release)
  release = setTimeout(() => pages.endDrag(), 150)
}, { passive: false })

export const stop = () => detach()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

providePages({ pages: [{ id: 'a', name: 'First' }, { id: 'b', name: 'Second' }, { id: 'c', name: 'Third' }] })
</script>

<template>
  <div style="display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 400px">
    <!-- a track going down, dragged by its titles only -->
    <MPages axis="y" :pager="{ grab: '.grab', noGrab: '.map' }">
      <template #default="{ page }">
        <h2 class="grab">{{ page.name }}</h2>
        <div class="map">A map keeps its own drags</div>
      </template>
    </MPages>
    <MPagesNav />
  </div>
</template>
```

</details>
<!-- /example -->

- It starts after `dragPx` along the axis, and gives up when the other axis goes further first, so a page that scrolls
  keeps its scroll.
- It never starts from a control (`PAGER_NO_DRAG`) or from an element that scrolls.
- It captures the pointer, sets `touch-action` to `pan-y` (`pan-x` for `axis: 'y'`) and swallows the click that follows
  a real drag.

### Idle return

With `idleMs` above 0, the pages go back to `idlePage` after that long without activity.

<!-- example: pages/idle -->
```ts
import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'music' }],
  config: { idleMs: 60_000, idlePage: 'home' },         // back to 'home' after a minute without activity
})

// go, next, prev, a new list, a drag and a press the pager sees all count; report the rest yourself
widget.addEventListener('pointerdown', () => pages.touch())

pages.on('idle', ({ page, idleFor }) => logIdle(page, idleFor))   // after its `change`
```
<!-- /example -->

### Applications in front

Give the pages your [applications](apps.md) and the idle return waits while one is in front. Anything with
`front()` and `on('front', fn)` fits.

<!-- example: pages/in-apps -->
```ts
import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'music' }],
  config: { idleMs: 60_000 },
  apps,                                 // the wait stops while an application is in front, and restarts when it leaves
})

pages.setApps(null)                     // unplug the applications; setApps(apps) plugs them back
pages.configure({ idleInApp: true })    // or go back to the idle page even under an application
```
<!-- /example -->

A `createHome` that makes its own pages wires this itself; a `Pages` you give it is left alone.

### Settings, live

The options are read once, at creation, and `pages.config` is frozen. `configure` is how you change it.

<!-- example: pages/config -->
```ts
import { checkPagesConfig, createPages, resolvePagesConfig } from 'gesture-os/pages'

for (const message of checkPagesConfig(userSettings)) warn(message)    // unknown keys, bad values

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'music' }],
  config: resolvePagesConfig(appFile, userSettings),     // defaults < app < user, always complete
})

// `pages.config` is frozen: change it with `configure`
loopSwitch.onchange = () => pages.configure({ loop: loopSwitch.checked })

pages.on('config', ({ config, changed }) => {
  if (changed.includes('loop')) loopSwitch.checked = config.loop
})
```
<!-- /example -->

### Commands

<!-- example: pages/commands -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { pageCommands } from 'gesture-os/pages'

const os = createCommands({
  bindings: { 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] },   // none are added for you
})
const off = pageCommands(pages, os, { choice: true })   // pages.next, pages.prev, pages.go and the choice pages.page
attachKeys(window, os)

os.run('pages.go', { id: 'music' })                     // from a button, a voice command…

export const stop = () => off()
```
<!-- /example -->

### Save and restore

<!-- example: pages/snapshot -->
```ts
const saved = localStorage.getItem('pages')
if (saved) pages.restore(JSON.parse(saved))     // ignored when that page is not shown

pages.on('change', () => localStorage.setItem('pages', JSON.stringify(pages.snapshot())))   // { v: 1, current }
```
<!-- /example -->

### Vue

`gesture-os/pages/vue` shares one controller with a component tree.

<!-- example: pages/vue -->
```ts
import { createApp, defineComponent, h, watch, ref } from 'vue'
import { providePages, usePages } from 'gesture-os/pages/vue'

const Track = defineComponent(() => {
  const { pages, list, current, index, drag } = usePages()       // all but `pages` are refs
  return () => h('div', [
    h('div', { style: { transform: `translateX(${-(index.value + drag.value.offset) * 100}%)`, display: 'flex' } },
      list.value.map((p) => h('section', { key: p.id, style: { flex: '0 0 100%' } }, p.name))),
    h('button', { onClick: () => pages.next() }, `Next (${current.value})`),
  ])
})

createApp(defineComponent(() => {
  const list = ref([{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }])
  const pages = providePages({ pages: list.value })              // destroyed with this component
  watch(list, (next) => pages.setPages(next), { deep: true })    // the options are read once: tell it about changes
  return () => h(Track)
})).mount(root)
```
<!-- /example -->

## Complete example

Pages, a drag from the titles only, dots, arrow keys, a remembered page and the idle return waiting for applications.

<!-- example: pages/complete -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { attachPager, createPages, pageCommands, resolvePagesConfig, type PageDef } from 'gesture-os/pages'

const LIST: PageDef[] = [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }]
const pages = createPages({ pages: LIST, config: resolvePagesConfig(settings), apps })
const cleanup: (() => void)[] = [attachPager(viewport, pages, { grab: '[data-pages-grab]' })]

// only on a list change: a canvas or a video in a page is not rebuilt at every move
const build = () => {
  track.replaceChildren(...pages.list.map((p) => renderPage(p.id)))
  dots.replaceChildren(...pages.list.map((p) => {
    const dot = document.createElement('button')
    dot.textContent = p.name ?? p.id
    dot.onclick = () => pages.go(p.id)
    return dot
  }))
}
const move = () => {
  track.style.transform = `translateX(${-(pages.index + pages.drag.offset) * 100}%)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
  ;Array.from(dots.children).forEach((dot, i) => dot.toggleAttribute('data-current', i === pages.index))
  ;Array.from(track.children).forEach((page, i) => page.toggleAttribute('inert', i !== pages.index))
}

build()
const saved = localStorage.getItem('pages')
if (saved) pages.restore(JSON.parse(saved))
move()

pages.on('list', () => { build(); move() })
pages.on('drag', move)
pages.on('change', () => {
  move()
  localStorage.setItem('pages', JSON.stringify(pages.snapshot()))
})

const os = createCommands({ bindings: { 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] } })
cleanup.push(pageCommands(pages, os), attachKeys(window, os))

export function stop() {
  for (const off of cleanup) off()
  pages.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import type { Apps } from 'gesture-os/apps'
import { pageCommands, resolvePagesConfig, type PageDef } from 'gesture-os/pages'
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

const { apps, settings } = defineProps<{ apps: Apps; settings: unknown }>()

const LIST: PageDef[] = [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }]
const pages = providePages({ pages: LIST, config: resolvePagesConfig(settings), apps })

const saved = localStorage.getItem('pages')
if (saved) pages.restore(JSON.parse(saved))
pages.on('change', () => localStorage.setItem('pages', JSON.stringify(pages.snapshot())))

const os = createCommands({ bindings: { 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] } })
const off = [pageCommands(pages, os), attachKeys(window, os)]
onBeforeUnmount(() => off.forEach((undo) => undo()))
</script>

<template>
  <div style="display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 100vh">
    <MPages :pager="{ grab: '.grab' }">
      <template #default="{ page }">
        <h2 class="grab">{{ page.name }}</h2>
      </template>
    </MPages>
    <MPagesNav />
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

| Component | What it draws and does |
| --- | --- |
| [`MPages`](https://mastok.gesture-os.com/) | The track: drag (`pager`, `axis`), glide (`ms`), off-screen pages `inert`, a list that changes live. Default slot `{ page, index, active }`. `keepMounted: false` mounts only the neighbours. |
| [`MPagesNav`](https://mastok.gesture-os.com/) | A bar of dots, one button per shown page, with slots `icon` and `after`. You place it. |
| [`provideMPagesTexts`](https://mastok.gesture-os.com/) | Their texts. |

The list, the commands, persistence and the content stay yours. `MPages` and `MPagesNav` take a `pages` prop or use
`providePages`.

## Reference

### Options

| `createPages(options)` | Default | |
| --- | --- | --- |
| `pages` | `[]` | The `PageDef`s. |
| `current` | first shown page | Ignored when that page is not shown. |
| `config` | see [Config](#config) | `Partial<PagesConfig>`; invalid values are ignored. |
| `apps` | none | `{ front(), on('front', fn) }`; an `Apps` fits. |
| `now` · `setTimer` · `clearTimer` | the real clock | Inject them to test the idle return without waiting. |

### `Pages`

| Member | |
| --- | --- |
| `all` · `list` · `current` · `index` | Every page; the shown ones (the same array until they change); the current id or `null`; its rank in `list`, `-1` without a page. |
| `drag` · `config` | `{ active, offset }`, the offset in pages, positive towards the next one; the settings, frozen. |
| `setPages(pages)` | Replace the list. The current page stays if shown; else the page now at its rank, or the last one. |
| `go(id, why?)` | `true` when the page changed. `false`, and nothing emitted, for the current page or one not shown. |
| `next()` · `prev()` | Step through `list`; wrap with `loop`, else `false` at the ends, and with fewer than two pages. |
| `touch()` | Activity: restarts the idle timer. |
| `configure(patch)` | Change settings; `true` when something changed (then `config` fires). |
| `setApps(apps \| null)` | Plug the applications in or out. |
| `beginDrag()` · `dragTo(offset)` · `endDrag({ velocity?, cancel? })` | The track drag, in pages. `velocity` is in pages per second. |
| `snapshot()` · `restore(s)` | `{ v: 1, current }` and back. |
| `on(type, fn)` · `destroy()` | Returns its undo; stops the timer and drops the listeners. |

### Events

| Event | Payload | When |
| --- | --- | --- |
| `change` | `{ current, previous, why }` | The current page changed. |
| `list` | `{ list, all }` | A page was added or removed, or its `name`, `icon`, `kind` or `on` changed. |
| `drag` | `{ active, offset }` | The drag moved, started or ended. |
| `idle` | `{ page, idleFor }` | The idle return fired, after its `change`. |
| `config` | `{ config, changed }` | `configure` changed something; `changed` lists the keys. |

### `attachPager(el, pages, options?)`

Returns a function that detaches it and restores `touch-action`.

| Option | Default | |
| --- | --- | --- |
| `axis` | `'x'` | `'y'` for pages one under the other. |
| `grab` | anywhere | A drag starts only from inside a matching element. |
| `noGrab` | none | More selectors where a drag never starts. |
| `size` | the element's width or height | Length of one page in px. |
| `window` | the global | The window whose events are read. |

`PAGER_NO_DRAG` is `button, a, input, select, textarea, label, canvas, [role="slider"], [role="switch"], [data-gos-no-drag]`.

### Commands

`pageCommands(pages, commands, { prefix, choice })` registers `<prefix>.next`, `.prev` and `.go` (argument `id`), each
returning whether it moved, so a command that cannot move is not taken. `prefix` is `pages`; `choice: true` adds the
choice `<prefix>.page`, whose options are the shown ids, read at each use. It returns the undo. Bindings are yours
([bindings config](commands.md#bindings-in-json)).

### Vue

| | |
| --- | --- |
| `providePages(optionsOrPages?)` | Creates the controller, destroyed with the component, or shares yours (you destroy it). |
| `usePages()` | `{ pages, list, current, index, drag }`, the last four refs. Throws with no `providePages` above. |
| `pagesKey` | The injection key, for `app.provide`. |

### Config

Under `pages` in the [config file](configuration.md). `resolvePagesConfig(...layers)` reads each layer's `pages` and
`checkPagesConfig(layer)` returns warnings; neither throws.

| Key | Default | Meaning |
| --- | ---: | --- |
| `loop` | `true` | `next()` after the last page goes to the first, and `prev()` the other way. A drag never loops. |
| `idleMs` | `null` | Idle return after this long (ms). `null` or `0`: never. |
| `idlePage` | `null` | The page to return to; `null`, or a page not shown: the first one. |
| `idleInApp` | `false` | `false` waits while an application is in front; `true` returns anyway. |
| `dragPx` | 12 | Movement along the axis before a press becomes a drag (px). |
| `dragShare` | 0.12 | A drag past this share of a page changes page (0 to 1). |
| `flickSpeed` | 0.5 | A release faster than this (pages per second) changes page whatever the distance. |
| `edgeResistance` | 0.3 | Past the first or last page the track follows by this share (0 to 1). |

Exports: `createPages`, `attachPager`, `PAGER_NO_DRAG`, `pageCommands`, `DEFAULT_PAGES`, `resolvePagesConfig`,
`checkPagesConfig`; types `Pages`, `PagesOptions`, `PageDef`, `PageWhy`, `PagesDrag`, `PagesApps`, `PagesEvents`,
`PagesConfig`, `PagerOptions`, `PageCommandsHost`, `PageCommandsOptions`.
[Generated reference](https://gesture-os.com/docs/#/pages).

## Rules and limits

- The offset follows the finger from where the drag started, so nothing jumps at `dragPx`.
- A drag never loops. Past an end the offset is multiplied by `edgeResistance`.
- On release the page changes by one, when the offset passes `dragShare` or the velocity passes `flickSpeed`;
  `cancel: true` always springs back.
- Arriving by idle does not restart the timer: the page stays until something happens. The timer waits during a drag.
- `attachPager` calls `touch()` only on a press where a drag may start, not on a button or a scrolling area: call
  `touch()` yourself for those.
- A list change that only touches your own fields on a `PageDef` emits nothing.
- A change of page ends a drag in progress.
