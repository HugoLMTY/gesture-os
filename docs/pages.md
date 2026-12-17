<div align="center">

<img src="media/brand/icons/pages.svg" width="72" alt="" />

# Pages

**A list of pages with a current one: next, previous, back to the first after a while, a list that changes live, a track the user drags. You draw the pages.**

<code>import { createPages } from 'gesture-os/pages'</code>

[Quick start](#quick-start) · [The model](#the-model) · [Idle return](#idle-return) · [Dragging the track](#dragging-the-track) · [Commands](#commands) · [Vue](#vue) · [Config](#config) · [API](#api-reference)

</div>

---

`gesture-os/pages` keeps a list of pages and which one is current. It draws nothing and owns no layout: you render the
pages (a row of screens, tabs, a carousel) from `pages.list`, `pages.current` and the live drag offset. What it takes
off your hands is the logic that is always rewritten: stepping with or without a loop, a list that changes under the
current page, going back after nobody touched the screen, and a pointer drag that turns into "stay" or "next".

> [!TIP]
> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/pages/` (drag the
> track, flick, the arrow buttons, an idle return after 6 s, a page hidden and shown, a list that changes live).

## Quick start

```ts
import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'media', name: 'Media' }, { id: 'ambient', name: 'Ambient', on: false }],
  config: { idleMs: 60_000, idlePage: 'home' },   // back to Home after a minute
})

const track = document.querySelector<HTMLElement>('#track')!
const draw = () => {
  // the track moves by whole pages: the current index plus what the finger has dragged (in pages)
  const at = pages.index + pages.drag.offset
  track.style.transition = pages.drag.active ? 'none' : 'transform .3s'
  track.style.transform = `translateX(${-at * 100}%)`
}
pages.on('change', draw)
pages.on('drag', draw)
pages.on('list', draw)
draw()

const detach = attachPager(document.querySelector('#viewport')!, pages)   // a pointer drag moves the track
// document.querySelector('#next').onclick = () => pages.next()
```

## The model

- **A page** is `{ id, name?, icon?, kind?, on? }`. Only `id` matters to the controller; the rest is yours (a label, an
  icon, the kind of widget it shows). `on: false` keeps the page in `pages.all` but out of `pages.list`: it can be neither
  reached nor stepped onto. Entries without a string id, and repeated ids (the first wins), are dropped.
- **The current page** is always one of `list`, or `null` when `list` is empty. `index` is its rank in `list` (`-1`
  without).
- **`go(id)`** returns `true` when it changed the page. For the page you are already on, or an id that is not shown,
  it returns `false` and emits nothing. `next()` / `prev()` step through `list`; with `loop` (default) they wrap round,
  without it they stop at the ends (`false`). With one page they do nothing.
- **`change`** is `{ current, previous, why }`; `why` says what moved the page: `api` (`go`, `next`, `prev`), `drag`,
  `idle`, `list` (the current page left the list) or `restore`.
- **A live list.** `setPages(next)` replaces the list. If the current page is still shown, it stays. If not, the page
  that now sits at its old rank takes over, or the last one when the list got shorter (`why: 'list'`). The `list` event
  fires when anything about the pages changed. Pass the whole list again; identical lists emit nothing.
- **Save and restore.** `snapshot()` gives `{ v: 1, current }` (JSON), `restore(snapshot)` goes there if that page is
  shown and ignores anything else.

```ts
pages.on('change', ({ current, previous, why }) => ...)   // the page changed
pages.on('list', ({ list, all }) => ...)                  // the pages (or which are shown) changed
pages.on('drag', ({ active, offset }) => ...)             // the track is being dragged
pages.on('idle', ({ page, idleFor }) => ...)              // the idle return fired (after its `change`)
```

## Idle return

With `idleMs > 0` the controller goes back to `idlePage` (the first shown page when it is `null`, or not shown) once
`idleMs` pass without activity. Activity is `pages.touch()`, a `go`, `next` or `prev`, a change of the list and the end
of a drag; `attachPager` calls `touch()` on every press. Call `touch()` yourself for what the pager does not see (a tap
on a widget, a hand in front of the camera). The timer waits while a drag is in progress, and arriving by idle does not
start it again: it stays there until something happens.

**With applications.** Give the pages the applications (`createPages({ apps })`, or `pages.setApps(apps)`; structurally,
`{ front(), on('front', fn) }` is enough) and the idle return **waits while an application is in front**: no timer runs, and
when the application leaves the front the wait starts again from that moment. `idleInApp: true` (config, live with
`configure`) goes back to `idlePage` anyway. Without `apps` nothing changes. A `createHome` that makes its own pages wires
them to its applications; a `Pages` you give it is left as it is: give it `apps` yourself.

Time is injectable: `createPages({ now, setTimer, clearTimer })`, so a test advances a fake clock instead of waiting.

## Changing the configuration live

`pages.configure(patch)` changes what `createPages({ config })` fixed: `loop`, `idleMs`, `idlePage`, `idleInApp` and the drag
tunables. Invalid values and unknown keys are ignored (the old value stays). The idle timer restarts. It answers `true`
when something changed, and then `pages.config` is a new frozen object (the same one until the next change) and the
`config` event (`{ config, changed }`, the keys that really changed) fires. The list and its order are `setPages`.

## Dragging the track

The controller keeps the **drag in pages**, whatever moves it: `beginDrag()`, then `dragTo(offset)` (positive towards the
next page: dragging the track to the left), then `endDrag({ velocity, cancel })`.

- Past the first or last page the offset is multiplied by `edgeResistance`: the track resists, and **a drag never loops**.
- On release, the page changes by one when `|offset| > dragShare` (a share of a page), or when `|velocity| > flickSpeed`
  (pages per second), in the direction of the offset, else of the velocity. Otherwise it springs back; `cancel: true`
  always springs back. `pages.drag` is `{ active, offset }` and the `drag` event follows it.

`attachPager(el, pages, options?)` feeds it from a pointer:

```ts
const detach = attachPager(viewport, pages, {
  axis: 'x',                     // or 'y'
  grab: '[data-pages-grab]',     // a drag starts only from inside such an element (default: anywhere)
  noGrab: '.map, .editor',       // more places a drag never starts from
  size: () => viewport.clientWidth,   // the length of one page in px (default the element's client size)
})
```

It starts after `dragPx` along the axis and gives up when the other axis goes further first (a page that scrolls
vertically keeps its scroll). It **never starts from** `button, a, input, select, textarea, label, canvas, [role="slider"],
[role="switch"], [data-gos-no-drag]` (`PAGER_NO_DRAG`), nor from an element that scrolls, so a slider on a page stays a
slider. It captures the pointer, sets `touch-action` to `pan-y` (`pan-x` for the y axis) and swallows the click that
follows a drag. The offset follows the finger from where the drag started, so there is no jump at `dragPx`.

Another source (a hand, a gamepad) calls `beginDrag` / `dragTo` / `endDrag` itself.

## Commands

```ts
import { createCommands } from 'gesture-os'
import { pageCommands } from 'gesture-os/pages'

const os = createCommands({ bindings })
const off = pageCommands(pages, os, { prefix: 'pages', choice: true })   // off() unregisters
```

This registers `pages.next`, `pages.prev` and `pages.go` (argument `id`), each returning whether it moved, so a command
that cannot move is not taken. With `choice: true` it also registers the choice `pages.page`, whose options are the shown
ids (read at each use, so it follows the live list). **No binding is added**: put them in the
[bindings config](commands.md#bindings-in-json), for example `"pages.next": ["key:ArrowRight", "hand:flickLeft"]`.

## Vue

```ts
// the component that owns the pages
import { providePages } from 'gesture-os/pages/vue'
const pages = providePages({ pages: list.value, config: { idleMs: 60_000 } })   // destroyed with the component
watch(list, (next) => pages.setPages(next))
```

```ts
// a descendant
import { usePages } from 'gesture-os/pages/vue'
const { pages, list, current, index, drag } = usePages()   // the last four are refs
```

`providePages` also takes a controller you made yourself (you destroy it). `usePages` throws when no `providePages` is
above it. Draw from `list`, `index` and `drag`; call `pages.go`, `pages.next`... for the actions.

## Config

Under `pages` in the [config file](configuration.md). `resolvePagesConfig(...layers)` reads `layer.pages` of each layer;
`checkPagesConfig(layer)` returns the warnings. Neither throws.

| Key | Default | Meaning |
| --- | ---: | --- |
| `loop` | `true` | `next()` after the last page goes to the first (and `prev()` the other way). A drag never loops. |
| `idleMs` | `null` | Idle return after this long without activity (ms). `null` or `0`: never. |
| `idlePage` | `null` | The page to return to; `null`: the first page shown. |
| `idleInApp` | `false` | With `apps` given to the pages: `false` waits while an application is in front, `true` goes back anyway. |
| `dragPx` | 12 | Movement along the axis before a press becomes a page drag (px). |
| `dragShare` | 0.12 | Share of a page a drag must pass to change page (0 to 1). |
| `flickSpeed` | 0.5 | A release faster than this (pages per second) changes page whatever the distance. |
| `edgeResistance` | 0.3 | Past the first or last page the track follows by this share (0 to 1). |

## API reference

```ts
function createPages(options?: PagesOptions): Pages
interface PagesOptions {
  pages?: readonly PageDef[]
  current?: string                       // default: the first shown page
  config?: Partial<PagesConfig>
  apps?: PagesApps | null              // `{ front(), on('front', fn) }`: an `Apps` fits
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}
interface PageDef { id: string; name?: string; icon?: string; kind?: string; on?: boolean }
type PageWhy = 'api' | 'drag' | 'idle' | 'list' | 'restore'
```

| `Pages` member | Description |
| --- | --- |
| `all` · `list` · `current` · `index` · `drag` · `config` | Read-only state. `list` is the same array until the shown pages change. |
| `setPages(pages)` | Replace the list (the current page stays, or the one at its rank). |
| `go(id, why?)` · `next()` · `prev()` | Change page; `false` when nothing changed. |
| `touch()` | Activity: restart the idle timer. |
| `configure(patch)` | Change the configuration live; `true` when something changed (`config` event). |
| `setApps(apps \| null)` | Plug the applications in or out for the idle return. |
| `beginDrag()` · `dragTo(offset)` · `endDrag({ velocity?, cancel? })` | The track drag, in pages. |
| `snapshot()` · `restore(snapshot)` | `{ v: 1, current }`, and back. |
| `on(type, fn)` · `destroy()` | `change`, `list`, `drag`, `idle`, `config`; tear down (timer and listeners). |

```ts
function attachPager(el: HTMLElement, pages: Pages, o?: PagerOptions): () => void   // PagerOptions: axis, grab, noGrab, size, window
function pageCommands(pages: Pages, commands: PageCommandsHost, o?: { prefix?: string; choice?: boolean }): () => void
```

Vue (`gesture-os/pages/vue`): `providePages(optionsOrPages)`, `usePages()` → `{ pages, list, current, index, drag }`,
`pagesKey`. Config: `DEFAULT_PAGES`, `resolvePagesConfig(...layers)`, `checkPagesConfig(layer)`, type `PagesConfig`.
