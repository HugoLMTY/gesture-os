<div align="center">

<img src="media/brand/icons/grid.svg" width="72" alt="" />

# Grid

**A dashboard of tiles on whole cells: move, resize, push the others down, drop new ones from a tray. You own the data.**

<code>import { createGrid } from 'gesture-os/grid'</code>

[Default renderer](#the-default-renderer) · [Quick start](#quick-start) · [The model](#the-model) · [Sizes](#allowed-sizes) · [Events](#events) · [A tray](#dropping-from-a-tray) · [Portrait and landscape](#portrait-and-landscape) · [Vue](#vue) · [Config](#config) · [Server](#on-the-server) · [API](#api-reference)

</div>

---

`gesture-os/grid` lays tiles (widgets) on a grid of cells. Moving a tile onto others **pushes them down**, in cascade;
each tile has a range of allowed sizes; a new tile can be dragged in from a tray. The controller is **controlled**: your
app owns the tiles, the grid shows what would happen (`preview`, `track`) and tells you what the user did (`commit`),
and you apply it. No look is imposed: you can place each tile with `grid.box(tile)` yourself, or let
[the default renderer](#the-default-renderer) do it and style the result in your own CSS.

The geometry is pure and runs on a server too, so the layout a client sends can be revalidated with the very same rules.

> [!TIP]
> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/grid/` (move,
> resize, push, refusals, a tray, portrait and landscape from one layout).

> [!NOTE]
> **Why not panels?** [Panels](panels.md) are free-floating windows with edges, snapping and automatic placement. A
> grid is discrete (cells), has no overlap (pushing), and a layout is data you save and revalidate. Different model,
> same habits: a pure geometry, a DOM controller, `data-gos-*` attributes, a `grid` config key.

## The default renderer

`createGridStage` makes one element per tile, mounts it and places it. You give the grid its limits and tiles, fill each
element, and save what the user did:

```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits: { columns: 4, rows: 6 }, tiles: load() })
createGridStage(document.querySelector('#board')!, grid, { tile: (el, tile) => { el.textContent = tile.id } })
grid.on('commit', ({ tiles }) => save(tiles))
```

```css
#board { position: relative; height: 480px }
[data-gos-grid-tile] { background: #8882; border-radius: 12px }
[data-gos-grid-ghost] { background: #8884; pointer-events: none }
[data-gos-grid-resize] { position: absolute; right: 0; bottom: 0; width: 24px; height: 24px }
```

The host is not styled by the stage: give it a size and a position. On the tiles it writes `position`, `left`, `top`,
`width`, `height` and `transform`, nothing else.

| Option | |
| --- | --- |
| `tile(el, tile)` | Fills the element of a new tile. What it returns is called when the tile leaves. |
| `resize` | `true` adds a `[data-gos-grid-resize]` child to each tile. It has no size or look of its own: style it. |
| `apply` | Default `true`: a commit becomes the plan. With `false`, ask your server first, then call `grid.setTiles`. |
| `window` | The window whose document is used, if not the host's. |

An element is made once and stays in place in the DOM while its tile does, so a canvas or an iframe in it does not
reload. A tile dragged in from a tray (`grid.beginPlace`) is shown as an empty `[data-gos-grid-ghost]` element until it is
dropped. The returned function removes everything the stage made (`stage.el(id)` gives a tile's element); it does not
destroy the grid.

In Vue, Mastok's `MGridView` is a full renderer, with previews, animations and editing controls.

## Quick start

<!-- example: grid/minimal -->
```ts
import { createGrid, type GridTile } from 'gesture-os/grid'

let tiles: GridTile[] = [
  { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
  { id: 'music', col: 2, row: 0, width: 4, height: 2 },
]

const grid = createGrid({ limits: { columns: 6, rows: 8 }, tiles })
grid.setHost(board)                                     // its size gives the cells theirs

for (const t of tiles) grid.mount({ id: t.id, root: nodeOf(t.id) })   // add grip and resize for handles

// the grid computes, you place the tiles
const render = (plan: readonly GridTile[]) => {
  for (const t of plan) {
    const box = grid.box(t)                             // px in the host, null until it is measured
    if (!box) continue
    Object.assign(nodeOf(t.id).style, {
      transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.width}px`, height: `${box.height}px`,
    })
  }
}
grid.on('metrics', () => render(tiles))                 // the host was measured or resized
grid.on('preview', (plan) => render(plan ?? tiles))     // while dragging: where everything would land

grid.on('commit', ({ tiles: next }) => {                // controlled: nothing changes until you give it back
  tiles = next
  grid.setTiles(next)
  render(next)
  save(next)
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createGrid, type GridTile, type GridTrack } from 'gesture-os/grid'
import { MGridView } from 'mastok/home'

const limits = { columns: 6, rows: 8 }
const tiles = shallowRef<GridTile[]>([
  { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
  { id: 'music', col: 2, row: 0, width: 4, height: 2 },
])
const preview = shallowRef<GridTile[] | null>(null)     // where everything would land
const held = shallowRef<GridTrack | null>(null)         // the tile under the pointer

const grid = createGrid({ limits, tiles: tiles.value })
grid.on('preview', (plan) => { preview.value = plan })
grid.on('track', (track) => { held.value = track })
grid.on('commit', ({ tiles: next }) => {
  tiles.value = next
  grid.setTiles(next)
})

const board = useTemplateRef('board')
onMounted(() => {
  grid.setHost(board.value)
  grid.setGap(8)                                        // the same gap as MGridView
  // MGridView draws the tiles and their handles, the grid reads the pointer on them
  for (const el of board.value!.querySelectorAll<HTMLElement>('[data-mhm-tile]')) {
    grid.mount({
      id: el.dataset.mhmTile!,
      root: el,
      grip: el.querySelector<HTMLElement>('[data-mhm-grip]')!,
      resize: el.querySelector<HTMLElement>('[data-mhm-resize]')!,
    })
  }
})
onUnmounted(() => grid.destroy())
</script>

<template>
  <div ref="board" style="height: 480px">
    <MGridView :tiles="preview ?? tiles" :limits="limits" gap="8px" edit :held="held">
      <template #tile="{ tile }">{{ tile.id }}</template>
    </MGridView>
  </div>
</template>
```

</details>
<!-- /example -->

```css
#board { position: relative }
[data-tile] { position: absolute; top: 0; left: 0; transition: transform .2s }
[data-gos-dragging], [data-gos-resizing] { transition: none; z-index: 1 }
```

## The model

```mermaid
sequenceDiagram
  participant U as User
  participant G as Grid controller
  participant A as Your app
  U->>G: drag a tile
  G-->>A: track (the box follows the pointer)
  G-->>A: preview (the whole plan, pushed tiles included)
  U->>G: release
  G-->>A: commit { kind, id, tile, tiles, source }
  A->>A: tiles = next · save
  A->>G: setTiles(next)
```

- **A tile** is `{ id, col, row, width, height }`: `col` and `row` from 0 at the top left, sizes in cells. Tiles are
  never mutated; every function returns new arrays.
- **Pushing.** The tile being moved stays where it is put; every other tile it covers goes down under the ones that
  block it, in cascade (`resolveGrid`). If a tile would have to leave by the bottom, the move is refused (`push`).
- **Gestures.** On the tile body a mouse drags at once (past `dragPx`); a finger must **hold** `touchHoldMs` first, so
  a quick swipe still scrolls the page. The `grip` and the `resize` handle drag at once, finger included. A tap selects;
  a tap on an empty cell emits `cell`.
- **`cells`.** `'fill'` (default): the cells fill the host's width and height (`limits.rows` rows). `'square'`: a
  cell is as high as it is wide, and the rows grow with the content (`rowsToShow(tiles, limits)` says how many to draw).

A press on `button`, `a`, `input`, `select`, `textarea` or `[data-gos-no-drag]` (a photo being reframed, a slider)
never starts a move.

## Allowed sizes

`limits.sizeOf(id)` returns a `SizeRange` in cells (`{ w, h }`). Without it, or without an answer, a tile may go from
1 × 1 to the whole grid.

```ts
const sizes: Record<string, SizeRange> = {
  clock:   { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } },
  music:   { min: { w: 2, h: 2 }, max: { w: 4, h: 3 }, tall: { maxW: 2, maxH: 6 } },  // narrow may go tall
  ticker:  { min: { w: 2, h: 1 }, max: { w: 4, h: 1 }, long: { maxH: 1, maxW: 8 } },  // short may go long
}
const limits: GridLimits = { columns: 6, rows: 12, sizeOf: (id) => sizes[id] }
```

- `tall { maxW, maxH }`: a tile at most `maxW` columns wide may reach `maxH` rows instead of `max.h` (a column of
  bars that runs top to bottom).
- `long { maxH, maxW }`: the same sideways.
- `fitSize(id, limits, w, h)` gives the allowed size nearest to any request (keeping the most cells); the resize handle
  and `resizeTo` use it, and `tileBounds`, `maxHeightFor` and `maxWidthFor` answer "how big can it get?".

## Events

| Event | Payload |
| --- | --- |
| `preview` | The plan as it would be when the gesture ends, or `null` when nothing differs. |
| `track` | The dragged tile: `{ kind, id, box, col, row, width, height, valid, inside }`, `null` at the end. `box` follows the pointer; `col`… are the last valid spot. |
| `tiles` | The plan, after a `setTiles` that changed it (a tile added, gone, moved or resized). |
| `commit` | `{ kind: 'move' \| 'resize' \| 'place', id, tile, tiles, source: 'pointer' \| 'key' \| 'api' }`: apply `tiles`. |
| `refused` | `{ id, kind, reason: 'edge' \| 'min' \| 'max' \| 'push', edge, source, requested, granted, fresh }`. `fresh` once per contact. |
| `select` | `{ id, double }`: a tap (or a held finger released) on a tile. |
| `cell` | `{ col, row, double }`: a tap on an empty cell. |
| `cancel` | `{ kind, id }`: Escape, blur, a lost pointer, a tile that left, `grid.cancel()`. |
| `metrics` | `{ cellW, cellH, gap }` after a resize of the host, or `null` while it has no size. |
| `holdProgress` | `{ id, phase, progress, x, y, endReason? }` while a finger waits on a tile body: draw a ring. |

**Programmatic changes** follow the same rules and emit `commit` / `refused` with `source: 'api'`:
`grid.moveTo(id, col, row)`, `grid.resizeTo(id, w, h)`, `grid.placeAt(tile)` (each returns whether it committed).

**Keyboard** is off by default. With `keys: true`, on a focused tile the arrows move it and Enter selects it; on its
resize handle the arrows resize it.

**Attributes.** On a tile root: `data-gos-tile` (its id), `data-gos-lifted`, `data-gos-dragging`,
`data-gos-resizing`. On the host: `data-gos-active="move|resize|place"` while a gesture runs.

## Dropping from a tray

```ts
for (const item of tray.querySelectorAll<HTMLElement>('[data-widget]')) {
  item.addEventListener('pointerdown', (e) => {
    const id = item.dataset.widget!
    grid.beginPlace(id, { width: 2, height: 2 }, e)     // false when it cannot start
  })
}

grid.on('track', (t) => { if (t?.kind === 'place') ghost(t.box, t.inside) })   // inside = over the grid
grid.on('commit', (c) => { if (c.kind === 'place') addWidget(c.id) })
```

A ghost follows the pointer, the plan is previewed where it would land, releasing over the grid (within `placeMargin`)
commits `place`, elsewhere cancels. To add a tile with a tap instead, find a spot yourself:

```ts
const spot = firstFreeSpot(tiles, { width: 2, height: 2 }, limits)       // null when full
if (spot) grid.placeAt({ id: 'photo', ...spot, width: 2, height: 2 })
```

> [!WARNING]
> `beginPlace` starts the drag at once from the `pointerdown` you pass. On a touch screen, decide yourself whether the
> finger is tapping, scrolling the tray or holding before you call it.

## Portrait and landscape

One layout can serve both orientations: store it in portrait coordinates and show it transposed on a landscape screen.
`transposed(tile)` swaps columns and rows (its own inverse), `transposedRange(range)` swaps the allowed sizes (`tall`
becomes `long`).

```ts
const landscape = innerWidth > innerHeight
const shown = landscape ? tiles.map(transposed) : tiles
const limitsShown: GridLimits = landscape
  ? { columns: 12, rows: 6, sizeOf: (id) => transposedRange(sizes[id]) }
  : { columns: 6, rows: 12, sizeOf: (id) => sizes[id] }

grid.setLimits(limitsShown)
grid.setTiles(shown)
grid.on('commit', ({ tiles: next }) => save(landscape ? next.map(transposed) : next))
```

## Vue

```ts
// the board component (an ancestor of the tiles)
import { provideGrid, useGrid } from 'gesture-os/grid/vue'

const board = ref<HTMLElement | null>(null)
const grid = provideGrid({ tiles, limits, host: board, cells: 'square' })   // refs or getters
grid.on('commit', ({ tiles: next }) => { tiles.value = next })
```

```vue
<!-- Tile.vue, a descendant -->
<script setup lang="ts">
import { ref } from 'vue'
import { useGridTile } from 'gesture-os/grid/vue'

const props = defineProps<{ id: string }>()
const root = ref<HTMLElement | null>(null)
const grip = ref<HTMLElement | null>(null)
const corner = ref<HTMLElement | null>(null)
const { box, dragging, resizing } = useGridTile(() => props.id, { root, grip, resize: corner })
</script>

<template>
  <article v-if="box" ref="root" class="tile" :style="{
    transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.width}px`, height: `${box.height}px`,
  }">
    <button ref="grip" class="grip" aria-label="Move" />
    <slot />
    <button ref="corner" class="corner" aria-label="Resize" />
  </article>
</template>
```

`useGrid()` (in a descendant) gives `{ grid, tiles, plan, preview, track, metrics, busy }`; draw `plan`, which is the
preview while a gesture runs and your tiles otherwise. `useGridTile` throws when no `provideGrid` is above it. `box`
follows the pointer while that tile is dragged.

## Config

Under `grid` in the [config file](configuration.md). `resolveGridConfig(...layers)` reads `layer.grid` of each layer;
`checkGridConfig(layer)` returns the warnings.

| Key | Default | Meaning |
| --- | ---: | --- |
| `gap` | 8 | Pixels between cells (or `grid.setGap(px)`). |
| `dragPx` | 6 | Movement before a mouse press becomes a drag (`null`: the press config's `tapPx`). |
| `touchHoldMs` | 220 | Touch: hold on a tile body before it lifts (a quick swipe scrolls instead). |
| `edgeScrollZone` | 72 | Pixels from the scroller's edge where a drag auto-scrolls. |
| `edgeScrollSpeed` | 18 | Maximum auto-scroll, px per frame. |
| `placeMargin` | 24 | A tray drop counts if released within this margin of the host. |
| `clickGuardMs` | 350 | Window in which the click that ends a drag is swallowed. |

## On the server

```ts
import { sanitizeGrid } from 'gesture-os/grid'

const clean = sanitizeGrid(untrusted, limits, { accept: (id) => knownWidgets.has(id) })
```

Lenient, never throws: drops entries that are not tiles and repeated ids (the first wins), rounds and clamps positions
and sizes, pushes overlaps down, drops what no longer fits at the bottom, and keeps the input order.

**Notes.** The grid claims `tap` / `doubleTap` at priority 10 on its own press handlers; a shared `Gestures` is
accepted (`gestures`). A tile that moved swallows the click that follows. The host must not be scaled with
`transform`.

## API reference

### `createGrid(options)` → `Grid`

```ts
interface GridOptions {
  limits: GridLimits
  tiles?: readonly GridTile[]
  config?: GridConfig | (() => GridConfig)
  gestures?: Gestures                          // share the app's instance
  press?: PressConfig | (() => PressConfig)    // tolerances of the private instance
  cells?: 'fill' | 'square'                    // default 'fill'
  keys?: boolean                               // default false
  lockBody?: boolean                           // lock text selection during a drag. Default true
  window?: Window
  frame?: (cb: () => void) => () => void
  now?, setTimeout?, clearTimeout?             // injectable clock and timers
}
```

| `Grid` member | Description |
| --- | --- |
| `setHost(el)` · `setTiles(tiles)` · `setLimits(limits)` · `setGap(px \| null)` | Inputs. A gesture whose tile left is cancelled. |
| `mount({ id, root, grip?, resize? })` | Returns `unmount()`, with `unmount.update({ grip?, resize? })`. |
| `beginPlace(id, { width, height }, pointerEvent)` | Start a drop from outside. |
| `moveTo` · `resizeTo` · `placeAt` | Programmatic requests (`source: 'api'`). |
| `cancel()` | Cancel the gesture in progress. |
| `box(tile \| id)` | Where to draw it, in host px, or `null` before the host is measured. |
| `tiles` · `limits` · `config` · `metrics` · `preview` · `track` · `busy` | Read-only state. |
| `recentlyDragged()` | A drag ended a moment ago (for what is not a click). |
| `on(type, fn)` · `destroy()` | Events; tear down. |

### `createGridStage(host, grid, options?)` → `GridStage`

[The default renderer](#the-default-renderer). Call the result to undo; `stage.el(id)` is a tile's element.

### Pure geometry

| Function | Purpose |
| --- | --- |
| `resolveGrid(tiles, pinnedId, limits)` | No overlap: everything but `pinnedId` goes down. `null` when a tile would leave. |
| `moveTile` · `resizeTile` · `placeTile` · `removeTile` | Edit a layout (return the new array or `null`). |
| `fitSize(id, limits, w, h, room?)` · `clampTile(tile, limits)` | Bring a size / a tile into what is allowed. |
| `tileBounds` · `maxHeightFor` · `maxWidthFor` | Size bounds of a tile. |
| `sanitizeGrid(input, limits, { accept?, maxIdLength? })` | Read an untrusted layout. |
| `firstFreeSpot(tiles, size, limits)` | Where a new tile fits without pushing. |
| `gridMetrics(w, h \| null, limits, gap)` · `tileBox(tile, metrics)` | Cells and boxes in px. |
| `cellAt(x, y, metrics, limits)` · `tileAtCell(tiles, col, row)` | Hit tests. |
| `snapOrigin` · `snapSize` | Pixel position / corner → cells. |
| `rowsToShow(tiles, limits, { spare?, min? })` · `usedRows(tiles)` | Rows to draw. |
| `sameLayout(a, b)` · `tilesOverlap(a, b)` | Comparisons. |
| `transposed(tile)` · `transposedRange(range)` | Orientation. |
| `positionRefusals` · `sizeRefusals` | What would be refused, and why. |
| `sizeLabel(w, h)` | `"2 × 1"`. |
| `edgeScrollSpeed(y, top, bottom, zone?, max?)` | Auto-scroll speed near an edge. |

### Types

```ts
interface GridTile { id: string; col: number; row: number; width: number; height: number }
interface GridLimits { columns: number; rows: number; sizeOf?: (id: string) => SizeRange | undefined }
interface SizeRange { min: CellSize; max: CellSize; tall?: { maxW: number; maxH: number }; long?: { maxH: number; maxW: number } }
interface CellSize { w: number; h: number }
interface GridMetrics { cellW: number; cellH: number; gap: number }
interface TileBox { x: number; y: number; width: number; height: number }
```

### Vue: `gesture-os/grid/vue`

```ts
function provideGrid(options: ProvideGridOptions): Grid      // tiles, limits, host?, gap? as refs or getters
function useGrid(): { grid, tiles, plan, preview, track, metrics, busy }
function useGridTile(id: MaybeRefOrGetter<string>, parts: { root, grip?, resize? }): { tile, box, dragging, resizing }
const gridKey, gridTilesKey                                  // injection keys
```

### Config

`DEFAULT_GRID`, `resolveGridConfig(...layers)`, `checkGridConfig(layer)`, type `GridConfig`.

---

<div align="center">

[← Panels](panels.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Hands →](hands.md)

</div>
