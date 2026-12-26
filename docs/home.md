<div align="center">

<img src="media/brand/icons/home.svg" width="72" alt="" />

# Home

**A home screen as data: pages of tiles (an application icon or a widget), pages that are an application, an application behind the tiles, one document for portrait and landscape. Draw it yourself or with the default renderer.**

<code>import { createHome } from 'gesture-os/home'</code>

[Default renderer](#the-default-renderer) · [Quick start](#quick-start) · [The document](#the-document) · [Portrait and landscape](#portrait-and-landscape) · [Applications](#applications) · [Changing the document](#changing-the-document) · [Other kinds of page](#other-kinds-of-page) · [On the server](#on-the-server) · [Commands](#commands) · [Vue](#vue) · [API](#api-reference)

</div>

---

`gesture-os/home` is the logic of a home screen, taken out of an app that had one. It composes three modules and draws
nothing itself (a small [renderer](#the-default-renderer) is there if you want one):

- [pages](pages.md) keep the list of pages and which one is current (swipes, idle return);
- [apps](apps.md) run the applications a tile opens, a page shows or a backdrop draws;
- [grid](grid.md) gives the geometry of the tiles on a page (sizes, overlaps, the free spot for a new one).

What it adds is the **document** that holds all of it (one JSON value you can store and validate), the pure operations
on it, and a controller that keeps `pages` and the application embeds in step with it.

> [!TIP]
> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/home/` (two pages of
> tiles, a page that is an application, a sky behind the first page, portrait and landscape from one document, a tile that
> opens an application, a tile moved to another page).

## The default renderer

`createHomeStage` shows the current page of a home: its tiles on the grid, its application, its backdrop.

```ts
import { createHome, createHomeStage } from 'gesture-os/home'

const home = createHome({ rules: { limits: { columns: 4, rows: 6 } }, apps, doc })
createHomeStage(document.querySelector('#home')!, home, { tile: (el, tile) => { el.textContent = tile.ref } })
home.on('tile', ({ tile }) => openWidget(tile.ref))
```

```css
#home { position: relative; height: 100vh }
[data-gos-home-tile] { background: #8882; border-radius: 16px }
[data-gos-opened] { outline: 2px solid }
```

The host is not styled by the stage: give it a size and a position. Each shown page is a `section[data-gos-home-page]`
filling it, with `data-gos-kind`; the current one has `data-gos-current`, the others are `hidden` and `inert`. A tile is
a `[data-gos-home-tile]` with `data-gos-type`, `data-gos-ref` and `data-gos-opened`. A click on it calls
`home.activate`, unless it is on a button, a link, a field or a `[data-gos-no-drag]` part inside it.

| Option | |
| --- | --- |
| `tile(el, tile, page)` | Fills the element of a new tile; its return is called when the tile leaves. Default: the text is `tile.ref`. Called again when the tile's `type` or `ref` changes, not its `options`. |
| `page(el, page)` | Fills a page of another kind than `grid` and `app`. Same return. |
| `gap` | Between tiles, in px. Default 8. |
| `orientation` | Default `true`: `home.setLandscape(width >= height)` from the host's box. |
| `window` | The window whose `ResizeObserver` and document are used, if not the host's. |

Applications with a `mount` draw themselves in the page `app` and in the backdrop (`[data-gos-home-backdrop]`); one
without a `mount` gets an empty element that is yours to draw. The stage has no swipe (change pages with `home.pages`, or
see [`attachPager`](pages.md)) and no editing of tiles (`createGrid` and `home.propose`). The returned function removes
what the stage made and leaves the home as it is.

In Vue, Mastok's `MHome` is the full renderer: swipes, editing, the pages overview, Vue components.

## Quick start

```ts
import { createApps } from 'gesture-os/apps'
import { createHome } from 'gesture-os/home'

const apps = createApps()
apps.register({ id: 'clock', name: 'Clock', mount: (el) => { /* draw */ return { unmount() {} } } })

const rules = { limits: { columns: 4, rows: 6 } }                    // the grid, in portrait
const home = createHome({
  rules,
  apps,
  doc: {
    v: 1,
    pages: [
      { id: 'main', name: 'Main', kind: 'grid', backdrop: 'sky', tiles: [
        { id: 'clock', type: 'app', ref: 'clock', col: 0, row: 0, width: 1, height: 1 },
        { id: 'weather', type: 'widget', ref: 'weather', col: 1, row: 0, width: 2, height: 2 },
      ] },
      { id: 'clockpage', kind: 'app', app: 'clock', tiles: [] },
    ],
  },
})

home.pages.current                    // 'main': a normal `Pages`, kept in step with the document
home.tiles()                          // the tiles of the current page for this orientation
home.activate('main', 'clock')        // an `app` tile opens its application; a `widget` tile emits `tile`
home.on('tile', ({ page, tile }) => openWidget(tile.ref))
```

To draw it yourself, render from `home.tiles(page)`, `home.pages` and the embeds; `home` never touches the DOM.

## The document

```ts
interface HomeDoc { v: 1; pages: HomePage[] }
interface HomePage extends PageDef {          // id, name?, icon?, on?
  kind: 'grid' | 'app' | string               // open: see "Other kinds of page"
  tiles: HomeTile[]                           // in cells of the portrait grid
  landscape?: HomeTile[]                      // a layout of its own for landscape screens
  app?: string                                // page 'app': the application shown full screen
  backdrop?: string                           // page 'grid': an application drawn behind the tiles
  data?: unknown                              // the payload of a declared kind
}
interface HomeTile extends GridTile {         // id, col, row, width, height
  type: 'app' | 'widget'
  ref: string                                 // the application id, or the widget's name
  options?: Record<string, unknown>           // yours (at most 4 KB of JSON)
}
```

`sanitizeHome(raw, rules)` reads any value into a valid document and never throws: `{ v, pages }` or a bare array;
page ids of `[A-Za-z0-9_-]{1,32}`, the first of a repeated id wins, at most `maxPages` (24); a page `app` without an
application is dropped; tiles go through the grid's `sanitizeGrid` with your limits (sizes brought into the allowed ones,
overlaps pushed down, what no longer fits dropped); `type` is `widget` and `ref` the tile's id unless said. Two rules of
yours can filter tiles:

```ts
const rules = {
  limits: { columns: 4, rows: 6, sizeOf: (id) => ranges[id] },   // GridLimits, portrait
  knows: (tile) => tile.type !== 'app' || apps.get(tile.ref) !== null,   // false: the tile is removed
  uniqueRef: true,                                               // a `ref` at most once per page
  maxPages: 24,
  kinds: { /* see below */ },
}
```

## Portrait and landscape

A document is stored in **portrait cells**. A landscape screen shows `tilesInView(page, true)`:

- the page's own `landscape` tiles when it has them (cells of the transposed grid, `landscapeLimits(limits)`: columns and
  rows swapped, the allowed sizes turned sideways), or
- the portrait tiles **transposed**, columns and rows swapped, when it does not (*auto*).

`home.setLandscape(true)` switches the view (a `view` event); the document does not change. `home.limits` is the grid of
the orientation shown (`rules.limits`, or `landscapeOf(rules)`): what a renderer lays its cells on. `withOwnLandscape(doc, page)`
gives a page its own landscape layout, starting from the transposed one so nothing jumps; `withAutoLandscape` goes back to
following the portrait layout. An own layout of `[]` is a layout with no tile.

**A landscape grid of your own.** Seen sideways, a bound on a tile's height becomes a bound on its width. That is wrong
for a bound that follows the screen and not the grid ("a clock is never taller than a third of the screen"). Give the
landscape grid yourself then:

```js
const rules = {
  limits: { columns: 6, rows: 12, sizeOf: portraitSizes },
  landscape: { columns: 12, rows: 6, sizeOf: landscapeSizes },         // default: landscapeLimits(limits)
}
```

`landscapeOf(rules)` is that grid (`rules.landscape`, else `rules.limits` seen sideways). It cleans a page's own landscape
layout, sizes a tile that `movedTile` brings to a landscape view, and is `home.limits` on a landscape screen. An automatic
page then shows its portrait tiles transposed **and brought into that grid** (`home.tiles()`, or `tilesInView(page, true,
rules)`): a tile too tall once sideways is drawn shorter, and the document keeps it as it is. `withOwnLandscape(doc, page,
rules)` starts from what is shown. The operations themselves edit the layout as it is kept, without that fitting.

## Applications

With a registry (`createHome({ apps })`, or later `home.setApps(apps)`; `setApps(null)` unplugs it):

- A **tile of type `app`** opens `apps.open(tile.ref)` when you call `home.activate(page, tile)` (`false` when there is no
  registry or it does not know `ref`). A **widget** tile emits `tile { page, tile }`: opening it is yours.
- A **page of kind `app`** has an embed `apps.embed(page.app, 'page:' + id, { role: 'page' })`. A grid page with a
  **`backdrop`** has one with the role `backdrop`, under the tiles.
- An embed is **active** when its page is the current one and **no application is in front**; otherwise it is paused. It is
  stopped when its page goes away, is hidden (`on: false`) or changes application, and when you `destroy()` the home.
  Under a [kiosk profile](apps.md#kiosk-a-base-application) an application is always in front, so the embeds stay paused.

The home does **not** give an embed its element: you do, where your layout puts it.

```ts
home.embedOf('clockpage', 'page')?.attach(pageElement)
home.embedOf('main', 'backdrop')?.attach(backdropElement)
```

Call it after each render (`attach` with the same element does nothing). An embed can be made again behind your back (the
application was registered later, its run was closed), so read it with `embedOf` rather than keeping it. An application that
is not registered yet gets its embed when it is. The **`embeds`** event says when to read again: an embed was made or
stopped, or `setApps` replaced the registry. It is sent once per change, when every embed of that change is in place.

```ts
home.on('embeds', ({ apps }) => render())   // `embedOf()` and `home.apps` are up to date
```

## Changing the document

The module is **controlled**: the application owns the document.

- `home.setDoc(raw)` replaces it (cleaned), tells `home.pages` and the embeds, and emits `doc { doc, previous }`. Nothing is
  emitted when the cleaned document is the same.
- `home.propose(doc)` cleans a document and emits `commit { doc }`, **changing nothing**. The application applies it
  (`home.setDoc`) or sends it to its server and applies what comes back.

```ts
home.on('commit', ({ doc }) => server.save(doc))          // the server answers with the document it kept
server.on('doc', (doc) => home.setDoc(doc))
home.propose(movedTile(home.doc, 'main', 'weather', 'more', false, rules))
```

The operations are pure functions of a document (no state of the display in them), so a future overview of all the
pages as cards, to arrange them and to move tiles between them, is made of the same calls. Each returns a **new document**
that shares the pages it did not touch, or **the very same document** when nothing can be done:

| Function | What it does |
| --- | --- |
| `withTile(doc, page, tile, landscape?)` | Replace the tile of that id or add it. The geometry is the caller's (a grid resolved it). |
| `withoutTile(doc, page, tile, landscape?)` | Remove it. |
| `withPage(doc, page, index?)` · `withoutPage(doc, page)` | Replace in place or insert at `index` (default last); remove. |
| `movedPage(doc, page, to)` | Move a page to a rank (hidden pages count). |
| `movedTile(doc, from, tile, to, landscape?, rules?)` | Move a tile to another page, **to the first free place**. |
| `withOwnLandscape` · `withAutoLandscape` | Give a page a landscape layout of its own, or take it away. |
| `sameHome(a, b)` | Same content. |

`landscape` says which view is edited (the tile you give is in cells of that view). A page with a landscape layout of
its own changes there only; a page without one (*auto*) changes in its portrait layout, transposed back, and stays auto:
only `withOwnLandscape` gives a page a layout of its own. `movedTile` refuses (returns the
document) when the tile or a page is unknown, when the destination already holds the id (or the `ref` with `uniqueRef`),
when a page is an application page, or when no free place is left. With `rules` the tile is first brought into its allowed
sizes; without them the grid is taken from the destination's own tiles.

Editing gestures (drag, resize, drop) are not here: they stay [`createGrid`](grid.md)'s. The grid hands back a layout; you put
it in the document with `withTile` or `setDoc`.

## Other kinds of page

`grid` and `app` are known. Another kind of page is **declared in `rules.kinds`** by the one who draws it; without that
declaration the page is removed. The module makes no embed for it: if it shows an application, you call `apps.embed(…)` yourself,
with the role of your choice.

```ts
interface HomeKind {
  sanitize?(data: unknown): unknown                                           // the page's `data` (absent: kept when at most 16 KB of JSON)
  take?(data: unknown, tile: string): { data: unknown; tile: HomeTile } | null   // remove the element, give the tile that stands for it
  put?(data: unknown, tile: HomeTile): unknown | null                            // add the tile to the data; null: refused
}
```

A page of a declared kind has `data` and may have `tiles` (cleaned like any other). It has no tile for its elements, so
`movedTile` uses the hooks: out of such a page `take` removes the element from `data` and gives the tile that represents it;
into such a page `put` takes the tile instead of a free place being searched. Without `rules`, without the hook, or when the
hook answers `null` or throws, the document comes back unchanged. This module declares none itself; the experimental
[`gesture-os/space`](space.md#in-the-home-rulekinds) ships `spaceKind()` for a free page (windows placed in pixels):
`rules.kinds = { space: spaceKind() }`.

## On the server

`sanitizeHome` is pure and has no DOM: run it where the document is stored, with the same `rules` as the client, and what
comes out is what the client will show. Share the `rules` (or at least `limits`) between both.

```ts
import { sanitizeHome } from 'gesture-os/home'
const clean = sanitizeHome(JSON.parse(body), rules)       // never throws
```

## Opening a tile

A tile can be **opened**: lifted off its page to show more than fits in it (its back, its details, its settings). The home
keeps which one and when it closes; what "opened" looks like is the renderer's (a card that flips, a sheet, a zoom).

```ts
home.openTile('main', 'weather')   // true: it is home.opened ({ page, tile }); the `opened` event says so
home.touchTile()                   // something was done to it: the idle close waits again
home.closeTile()                   // true when one was opened
```

One tile at a time, on the current page, as the view shows it. By default only `widget` tiles open (`opens(tile, page)` in the
options decides), and none while an application is in front. It closes by itself when the current page changes, when the tile
leaves the page or the view (the document or the orientation changed; a tile that only moved is followed), when an application
comes in front, and after `tileIdleMs` (45 s, `HOME_TILE_IDLE_MS`; `null`: never) without `touchTile()`. The event gives the
reason: `open`, `close`, `idle`, `page`, `tile`, `app`, `destroy`. The opened tile is never in a snapshot.

## Commands

```ts
import { homeCommands } from 'gesture-os/home'
const off = homeCommands(home, os, { prefix: 'home', choice: true })   // off() unregisters
```

`home.next`, `home.prev` and `home.go` (argument `id`) come from [`pageCommands`](pages.md#commands) over `home.pages`
(`choice` adds `home.page`), `home.show` calls `apps.home()`: it brings the home back over an application, and `home.tile.close` closes the
[opened tile](#opening-a-tile). A command
that cannot do anything is not taken. **No binding is added**: put them in the [bindings config](commands.md#bindings-in-json).

## Events

`home.on(type, fn)` returns its own undo. `doc` (`{ doc, previous }`), `commit` (`{ doc }`), `tile` (`{ page, tile }`),
`view` (`{ current, landscape }`: the current page or the orientation changed), `embeds` (`{ apps }`: an embed was made or
stopped, or the registry was replaced; not sent when an embed is only paused or resumed, nor by `destroy()`), `opened`
(`{ opened, previous, why }`: a tile was [opened or closed](#opening-a-tile)). The pages' own
events (`change`, `drag`, `idle`) are on `home.pages`. A throwing listener never breaks the home.

`change` (`{ why }`: `'doc'`, `'view'`, `'embeds'` or `'opened'`) comes once right after each of those four events, so
`home.on('change', render)` is enough to redraw what the home holds; a change of the current page is a `view`. The drag of
a page is still on `home.pages`.

```ts
const off = home.on('change', render)
```

## Snapshot and restore

`home.snapshot()` gives `{ v: 1, doc, current }` (JSON); `home.restore(s)` sets the document and goes to that page, and ignores
anything else.

## Vue

```ts
// the component that owns the home
import { provideHome } from 'gesture-os/home/vue'
const home = provideHome({ doc: props.doc, rules, apps })   // destroyed with the component; pass your own `Home` to keep it
watch(() => props.doc, (doc) => home.setDoc(doc))
```

```ts
// a descendant
import { useHome } from 'gesture-os/home/vue'
const { home, doc, list, current, landscape, limits, apps, tiles, embedOf } = useHome()   // refs, but `home` and the two functions
// in a template: v-for="t in tiles('main')" (follows the document, the orientation and the page)
// embedOf('clockpage', 'page') follows the `embeds` event the same way
```

`useHome` throws when no `provideHome` is above it.

## API reference

```ts
function createHome(o: HomeOptions): Home
function createHomeStage(host: HTMLElement, home: Home, options?: HomeStageOptions): HomeStage   // the default renderer, above
interface HomeOptions {
  doc?: unknown; rules: HomeRules; apps?: Apps<any>; landscape?: boolean; pages?: PagesOptions | Pages
  opens?(tile: HomeTile, page: HomePage): boolean; tileIdleMs?: number | null   // the opened tile
  setTimer?(fn: () => void, ms: number): unknown; clearTimer?(handle: unknown): void
}
```

A `Pages` given in `pages` is used as is, follows the document, and is **not** destroyed by `home.destroy()`.

| `Home` member | Description |
| --- | --- |
| `doc` · `pages` · `landscape` · `apps` | Read-only state. |
| `rules` · `limits` | The rules given; the grid of the current orientation (`rules.limits`, or `landscapeOf(rules)`). |
| `setDoc(raw)` · `propose(doc)` | Replace the document; ask for a change (`commit`). |
| `setLandscape(v)` · `tiles(page?)` | The orientation; the tiles of a page (default the current one) in it. |
| `embedOf(page, role)` · `setApps(apps \| null)` | The embed of a page; plug the registry in or out. |
| `activate(page, tile)` | Open an application tile, or emit `tile` for a widget. |
| `opened` · `openTile(page, tile)` · `closeTile()` · `touchTile()` | The [opened tile](#opening-a-tile). |
| `snapshot()` · `restore(s)` | `{ v: 1, doc, current }`, and back. |
| `on(type, fn)` · `destroy()` | `doc`, `commit`, `tile`, `view`, `embeds`, `opened`, `change`; tear down (embeds, listeners, a `Pages` it made). |

Also: `sanitizeHome`, `landscapeLimits`, `landscapeOf`, `tilesInView`, the operations above, `sameHome`, `homeCommands`, and the limits
`MAX_HOME_PAGES` (24), `MAX_TILE_OPTIONS_BYTES` (4096), `MAX_PAGE_DATA_BYTES` (16384), `HOME_TILE_IDLE_MS` (45 000). Vue: `provideHome`, `useHome`, `homeKey`.
