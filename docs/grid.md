<div align="center">

<img src="media/brand/icons/grid.svg" width="72" alt="" />

# Grid

**A dashboard of tiles on whole cells: move, resize, push the others down, drop new ones from a tray. You own the data.**

<code>import { createGrid } from 'gesture-os/grid'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`gesture-os/grid` lays tiles (widgets) on a grid of cells. People move and resize them, a tile that is covered is pushed
down, and new ones can be dragged in from a tray. Your app owns the tiles and chooses their look, and the geometry is
pure, so a server can check a layout with the same rules. For free-floating windows that do not push each other, see
[Panels](panels.md).

> [!TIP]
> To try it, run `npm ci && npm run build`, serve the repository root (`npx serve .`) and open
> [`/examples/grid/`](../examples/grid/).

## Minimal

<!-- example: grid/minimal -->
```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({
  limits: { columns: 6, rows: 8 },
  tiles: [
    { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'music', col: 2, row: 0, width: 4, height: 2 },
  ],
})

// one element per tile, mounted and placed; what is in it is yours
createGridStage(document.querySelector<HTMLElement>('#board')!, grid, {
  tile: (el, tile) => { el.textContent = tile.id },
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

// MGridView draws the tiles; the grid reads the pointer on them
const board = useTemplateRef('board')
onMounted(() => {
  grid.setHost(board.value)
  grid.setGap(8)                                        // the same gap as MGridView
  for (const el of board.value!.querySelectorAll<HTMLElement>('[data-mhm-tile]')) {
    grid.mount({ id: el.dataset.mhmTile!, root: el })
  }
})
onUnmounted(() => grid.destroy())
</script>

<template>
  <div ref="board" style="height: 480px">
    <MGridView :tiles="preview ?? tiles" :limits="limits" gap="8px" :held="held">
      <template #tile="{ tile }">{{ tile.id }}</template>
    </MGridView>
  </div>
</template>

<style>
[data-mhm-tile] { background: #8882; border-radius: 12px; cursor: grab; }
</style>
```

</details>
<!-- /example -->

The grid does not style its host, so `#board` needs a position and a size. It should have no padding or border.

```css
#board { position: relative; height: 480px }
[data-gos-grid-tile] { background: #8882; border-radius: 12px }
```

`createGridStage` is the default renderer. It makes one element per tile, places it, and applies each move to the grid.
A mouse drags a tile by its body; a finger holds it first, so that a quick swipe still scrolls the page.

## Step by step

`board`, `limits` (6 columns, 8 rows) and `tiles` are yours.

### Fill and style the tiles

`tile(el, tile)` runs once, when a tile's element is made. What it returns runs when the tile leaves.

<!-- example: grid/tiles -->
```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })

createGridStage(board, grid, {
  tile: (el, tile) => {
    el.className = 'card'
    const title = el.appendChild(document.createElement('h3'))
    title.textContent = tile.id
    const time = el.appendChild(document.createElement('time'))
    const tick = () => { time.textContent = new Date().toLocaleTimeString() }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)          // called when the tile leaves the grid
  },
})
```
<!-- /example -->

```css
[data-gos-grid-tile] { transition: transform .2s, width .2s, height .2s }
[data-gos-dragging], [data-gos-resizing] { transition: none; z-index: 1 }
[data-gos-lifted] { box-shadow: 0 12px 32px #0006 }
```

- The stage writes `position`, `left`, `top`, `width`, `height` and `transform` on a tile; the rest is your CSS.
- `tile` is not called again after a move or a resize (use container queries, or listen to `tiles`).
- The element never moves in the DOM, so a canvas or an iframe in it does not reload.

### A resize handle

<!-- example: grid/resize -->
```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })

createGridStage(board, grid, {
  resize: true,                                // adds a [data-gos-grid-resize] child to each tile
  tile: (el, tile) => {
    el.textContent = tile.id
    const slider = el.appendChild(document.createElement('input'))
    slider.type = 'range'                      // a press on a field or a button never moves the tile
  },
})
```
<!-- /example -->

```css
[data-gos-grid-resize] { position: absolute; right: 0; bottom: 0; width: 32px; height: 32px; cursor: nwse-resize }
```

- The handle has no size or look of its own. It drags at once, even under a finger.
- A press on `button`, `a`, `input`, `select`, `textarea` or `[data-gos-no-drag]` never starts a move.
- `grip: true` adds a `[data-gos-grid-grip]` child to each tile, which drags it at once, even under a finger. It has no
  size or look either. A function, `grip: (el, tile) => element`, gives your own element instead (`null`: no grip for
  that tile).
- The handles the stage makes are named (`Resize clock`, `Move clock`) and, with `keys: true`, reachable with Tab. Your
  own grip is left as it is.

### Save the layout

Save on each `commit`, and read back through `sanitizeGrid`, which drops or repairs what no longer fits.

<!-- example: grid/save -->
```ts
import { createGrid, createGridStage, sanitizeGrid } from 'gesture-os/grid'

const saved = localStorage.getItem('board')
const grid = createGrid({ limits, tiles: saved ? sanitizeGrid(JSON.parse(saved), limits) : tiles })
createGridStage(board, grid, { tile })

// after a move or a resize: the stage has applied it, you keep it
grid.on('commit', ({ tiles: next }) => localStorage.setItem('board', JSON.stringify(next)))
```
<!-- /example -->

### Ask a server before applying

With `apply: false` a `commit` changes nothing until you call `setTiles`.

<!-- example: grid/controlled -->
```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
createGridStage(board, grid, { tile, apply: false })     // the stage no longer applies commits

grid.on('commit', async (commit) => {
  board.setAttribute('aria-busy', 'true')                // the tile waits at its old place
  try {
    const accepted = await ask(commit)                   // commit.tiles is the whole new plan
    if (accepted) grid.setTiles(accepted)
  } catch {
    // unreachable: the board stays as it was
  } finally {
    board.removeAttribute('aria-busy')
  }
})
```
<!-- /example -->

### Say why a move was refused

<!-- example: grid/refused -->
```ts
import { createGrid, createGridStage, type GridRefusalReason } from 'gesture-os/grid'

const reasons: Record<GridRefusalReason, string> = {
  edge: 'That is the edge of the board',
  min: 'It cannot be smaller',
  max: 'It cannot be larger',
  push: 'No room to push the other tiles',
}

const grid = createGrid({ limits, tiles })
const stage = createGridStage(board, grid, { tile, resize: true })

grid.on('refused', ({ id, reason, fresh }) => {
  if (!fresh) return                             // once per contact, not at every pointer move
  status.textContent = reasons[reason]
  // `translate`, because the stage places the tile with `transform`
  stage.el(id)?.animate({ translate: ['0', '-6px', '4px', '0'] }, 300)
})
```
<!-- /example -->

### Allowed sizes

Without `sizeOf`, a tile may go from 1 × 1 to the whole grid.

<!-- example: grid/sizes -->
```ts
import { createGrid, createGridStage, type SizeRange } from 'gesture-os/grid'

const sizes: Record<string, SizeRange> = {
  clock:  { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } },
  // at most 2 columns wide, it may go 6 rows high
  music:  { min: { w: 2, h: 2 }, max: { w: 4, h: 3 }, tall: { maxW: 2, maxH: 6 } },
  // at most 1 row high, it may go 6 columns wide
  ticker: { min: { w: 2, h: 1 }, max: { w: 4, h: 1 }, long: { maxH: 1, maxW: 6 } },
}

const grid = createGrid({ limits: { ...limits, sizeOf: (id) => sizes[id] }, tiles })
createGridStage(board, grid, { tile, resize: true })
```
<!-- /example -->

- `tall { maxW, maxH }` lets a narrow tile be higher than `max.h`; `long { maxH, maxW }` lets a short one be wider than
  `max.w`.
- `fitSize(id, limits, w, h)` gives the allowed size nearest to a request, keeping the most cells. The handle and
  `resizeTo` use it.

### Square cells and rows that grow

By default the cells fill the host's width and height. With `cells: 'square'` a cell is as high as it is wide, and you
set the host's height.

<!-- example: grid/square -->
```ts
import { createGrid, createGridStage, rowsToShow, type GridTile as Tile } from 'gesture-os/grid'

// `rows` is now the most the layout may use, not what is on screen
const grid = createGrid({ limits: { ...limits, rows: 40 }, tiles, cells: 'square' })
createGridStage(board, grid, { tile })

// the grid does not size its host: give it the height of the rows in use, plus two empty ones
const fit = (plan: readonly Tile[] = grid.tiles) => {
  const m = grid.metrics
  if (!m) return
  board.style.height = `${rowsToShow(plan, grid.limits) * (m.cellH + m.gap) - m.gap}px`
}
grid.on('metrics', () => fit())
grid.on('tiles', () => fit())
grid.on('preview', (plan) => fit(plan ?? grid.tiles))
fit()
```
<!-- /example -->

### Taps on tiles and empty cells

<!-- example: grid/taps -->
```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
const stage = createGridStage(board, grid, { tile })

grid.on('select', ({ id, double }) => {
  if (double) return openSettings(id)            // the first tap of the two has already selected it
  for (const t of grid.tiles) stage.el(t.id)?.classList.toggle('selected', t.id === id)
})
grid.on('cell', ({ col, row }) => openAddMenu(col, row))   // a tap where there is no tile
```
<!-- /example -->

### Dropping from a tray

Call `beginPlace` from a `pointerdown`: a ghost follows the pointer, and releasing over the grid commits `place`.
A tap goes through `firstFreeSpot` and `placeAt` instead.

<!-- example: grid/tray -->
```ts
import { createGrid, createGridStage, firstFreeSpot } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
createGridStage(board, grid, { tile: (el, tile) => { el.textContent = tile.id } })

const size = { width: 2, height: 2 }
const buttons = Array.from(tray.querySelectorAll<HTMLButtonElement>('[data-widget]'))
for (const button of buttons) {
  const id = button.dataset.widget!
  // dragged: a ghost follows the pointer and drops the tile where it is released
  button.addEventListener('pointerdown', (e) => grid.beginPlace(id, size, e))
  // tapped, or Enter: the first free spot
  button.addEventListener('click', () => {
    if (grid.recentlyDragged()) return
    const spot = firstFreeSpot(grid.tiles, size, grid.limits)      // null when the board is full
    if (spot) grid.placeAt({ id, ...spot, ...size })
  })
}

// a widget that is on the board cannot be added twice
const sync = () => {
  for (const b of buttons) b.disabled = grid.tiles.some((t) => t.id === b.dataset.widget)
}
grid.on('tiles', sync)
sync()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createGrid, firstFreeSpot, type GridTile, type GridTrack } from 'gesture-os/grid'
import { MGridView } from 'mastok/home'

const limits = { columns: 6, rows: 8 }
const widgets = ['photo', 'weather']
const size = { width: 2, height: 2 }
const tiles = shallowRef<GridTile[]>([{ id: 'clock', col: 0, row: 0, width: 2, height: 2 }])
const preview = shallowRef<GridTile[] | null>(null)
const track = shallowRef<GridTrack | null>(null)
const shown = () => tiles.value.map((t) => preview.value?.find((p) => p.id === t.id) ?? t)
const onBoard = (id: string) => tiles.value.some((t) => t.id === id)

const grid = createGrid({ limits, tiles: tiles.value })
grid.on('preview', (plan) => { preview.value = plan })
grid.on('track', (t) => { track.value = t })

const board = useTemplateRef('board')
const mounted = new Set<string>()
function mount() {
  for (const el of board.value!.querySelectorAll<HTMLElement>('[data-mhm-tile]')) {
    const id = el.dataset.mhmTile!
    if (mounted.has(id)) continue
    mounted.add(id)
    grid.mount({ id, root: el })
  }
}
grid.on('commit', async ({ tiles: next }) => {
  tiles.value = next
  grid.setTiles(next)
  await nextTick()
  mount()                                               // the new tile's element
})
onMounted(() => {
  grid.setHost(board.value)
  grid.setGap(8)
  mount()
})
onUnmounted(() => grid.destroy())

function add(id: string) {
  if (grid.recentlyDragged() || onBoard(id)) return
  const spot = firstFreeSpot(tiles.value, size, limits)
  if (spot) grid.placeAt({ id, ...spot, ...size })
}
</script>

<template>
  <button
    v-for="id in widgets"
    :key="id"
    type="button"
    class="chip"
    :disabled="onBoard(id)"
    @pointerdown="grid.beginPlace(id, size, $event)"
    @click="add(id)"
  >{{ id }}</button>

  <div ref="board" style="height: 480px">
    <!-- `drop` draws the cells the new tile would take and the ghost under the pointer -->
    <MGridView
      :tiles="shown()"
      :limits="limits"
      gap="8px"
      :held="track?.kind === 'place' ? null : track"
      :drop="track?.kind === 'place' ? track : null"
    >
      <template #tile="{ tile }">{{ tile.id }}</template>
      <template #ghost>{{ track?.id }}</template>
    </MGridView>
  </div>
</template>

<style>
[data-mhm-tile] { background: #8882; border-radius: 12px; cursor: grab; }
/* further than `placeMargin` from the board, or a tap on a chip would drop the tile there */
.chip { min-height: 44px; margin-bottom: 32px; touch-action: none; }
</style>
```

</details>
<!-- /example -->

```css
[data-widget] { touch-action: none }
[data-gos-grid-ghost] { background: #8884; pointer-events: none; z-index: 2 }
```

- `beginPlace` starts the drag at once. If the tray scrolls under a finger, drop `touch-action: none` and decide yourself
  whether the finger is scrolling or holding before you call it.
- Releasing within `placeMargin` (24 px) of the grid counts as over it, a tap included: keep the tray further away.

### Change the layout from code

<!-- example: grid/commands -->
```ts
import { createGrid, createGridStage, removeTile } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
createGridStage(board, grid, { tile })

// the same rules as with the pointer, and the same events, with source 'api'
grid.moveTo('music', 0, 2)                       // false when refused or when nothing would change
grid.resizeTo('clock', 3, 2)
grid.placeAt({ id: 'photo', col: 0, row: 0, width: 2, height: 2 })   // what it covers is pushed down

// there is no request to remove: the tiles are yours, give the grid the new list
grid.setTiles(removeTile(grid.tiles, 'photo'))
```
<!-- /example -->

### Keyboard

The grid reads no key unless you ask. With `keys: true` the arrows move a focused tile and Enter selects it; on a focused
resize handle the arrows resize. The stage's handles are then tab stops; on the stage's own grip the arrows move the tile.

<!-- example: grid/keyboard -->
```ts
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles, keys: true })
createGridStage(board, grid, {
  resize: true,                                // with `keys`, the handle is a tab stop
  tile: (el, t) => { el.setAttribute('aria-label', t.id); tile(el, t) },
})

grid.on('select', ({ id }) => openSettings(id))  // Enter on a focused tile, or a tap
```
<!-- /example -->

### Portrait and landscape

Store one layout in portrait cells and show it transposed on a landscape screen. `transposed(tile)` swaps columns and
rows and is its own inverse; `transposedRange(range)` does the same for sizes, so `tall` becomes `long`.

<!-- example: grid/orientation -->
```ts
import { createGrid, createGridStage, transposed, transposedRange } from 'gesture-os/grid'

const portrait = { columns: 6, rows: 12, sizeOf: (id: string) => sizes[id] }
const sideways = { columns: 12, rows: 6, sizeOf: (id: string) => transposedRange(sizes[id]) }
const landscape = matchMedia('(orientation: landscape)')
let layout = tiles                               // always in portrait cells

const grid = createGrid({ limits: portrait, tiles: layout })
createGridStage(board, grid, { tile })

const show = () => {
  grid.cancel()                                  // no gesture survives the turn
  grid.setLimits(landscape.matches ? sideways : portrait)
  grid.setTiles(landscape.matches ? layout.map(transposed) : layout)
}
landscape.addEventListener('change', show)
show()

grid.on('commit', ({ tiles: next }) => {
  layout = landscape.matches ? next.map(transposed) : next
  save(layout)
})
```
<!-- /example -->

### Place the tiles yourself

Skip the stage when your framework already renders the tiles, or a grip in a place of your own. Mount each element, and draw it
where `box` or `track` says.

<!-- example: grid/own-renderer -->
```ts
import { createGrid } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
grid.setHost(board)                              // its size gives the cells theirs

for (const { id } of tiles) {
  const root = nodeOf(id)
  grid.mount({
    id,
    root,                                        // drag (mouse), hold then drag (finger), tap
    grip: root.querySelector<HTMLElement>('.grip')!,      // drags at once, finger included
    resize: root.querySelector<HTMLElement>('.corner')!,  // resizes
  })
}

const draw = () => {
  for (const tile of grid.preview ?? grid.tiles) {       // while dragging: where everything would land
    const held = grid.track?.id === tile.id ? grid.track.box : null
    const box = held ?? grid.box(tile)                   // the dragged tile follows the pointer
    if (!box) continue                                   // the host has no size yet
    Object.assign(nodeOf(tile.id).style, {
      transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.width}px`, height: `${box.height}px`,
    })
  }
}
for (const type of ['metrics', 'preview', 'track', 'tiles'] as const) grid.on(type, draw)
draw()

grid.on('commit', ({ tiles: next }) => grid.setTiles(next))   // nothing changes until you give it back
```
<!-- /example -->

Style these tiles through `[data-gos-tile]`; `[data-gos-grid-tile]` is only set by the stage.

### Vue

`gesture-os/grid/vue` has three composables. `provideGrid` goes in the board component; `useGridTile` and `useGrid` in its
descendants.

<!-- example: grid/vue -->
```ts
import { createApp, defineComponent, h, ref, shallowRef } from 'vue'
import { provideGrid, useGrid, useGridTile } from 'gesture-os/grid/vue'

const Tile = defineComponent({
  props: { id: { type: String, required: true } },
  setup(props) {
    const root = ref<HTMLElement | null>(null)
    const grip = ref<HTMLElement | null>(null)
    const corner = ref<HTMLElement | null>(null)
    // mounts the tile whenever `root` exists, and unmounts it with the component
    const { box, dragging } = useGridTile(() => props.id, { root, grip, resize: corner })
    return () => box.value && h('article', {
      ref: root,
      class: { tile: true, dragging: dragging.value },
      style: {
        position: 'absolute',
        transform: `translate(${box.value.x}px, ${box.value.y}px)`,
        width: `${box.value.width}px`,
        height: `${box.value.height}px`,
      },
    }, [
      h('button', { ref: grip, class: 'grip' }, 'Move'),
      props.id,
      h('button', { ref: corner, class: 'corner' }, 'Resize'),
    ])
  },
})

// a descendant of the component that called provideGrid
const Tiles = defineComponent({
  setup() {
    const { plan } = useGrid()                   // the preview during a gesture, else your tiles
    return () => plan.value.map(({ id }) => h(Tile, { key: id, id }))
  },
})

const Board = defineComponent({
  setup() {
    const host = ref<HTMLElement | null>(null)
    const mine = shallowRef(tiles)
    const grid = provideGrid({ tiles: mine, limits, host })      // refs, getters or plain values
    grid.on('commit', ({ tiles: next }) => { mine.value = next })
    // the host needs a size and a position: the grid reads the first and places tiles against the second
    return () => h('div', { ref: host, style: { position: 'relative', height: '480px' } }, h(Tiles))
  },
})

createApp(Board).mount(board)
```
<!-- /example -->

`useGrid` and `useGridTile` throw when no ancestor called `provideGrid`.

### On the server

`gesture-os/grid` touches no DOM at import, so the same rules run in Node. `sanitizeGrid` never throws.

<!-- example: grid/server -->
```ts
import { moveTile, sanitizeGrid, type GridLimits, type SizeRange } from 'gesture-os/grid'

const sizes: Record<string, SizeRange> = { clock: { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } } }
const limits: GridLimits = { columns: 6, rows: 8, sizeOf: (id) => sizes[id] }

// a whole layout: whatever comes in, what comes out is a valid one
const clean = sanitizeGrid(body, limits, { accept: (id) => known.has(id) })
respond(clean)

// a single move, with the rules of the screen: null when it would push a tile out of the grid
const next = moveTile(clean, 'music', 4, 0, limits)
if (next) respond(next)
```
<!-- /example -->

It drops entries that are not tiles and repeated ids (the first wins), rounds and clamps positions and sizes, pushes
overlaps down, drops what no longer fits at the bottom and keeps the input order. It reads at most 2000 entries and
keeps at most `columns × rows`; a tile whose `accept` throws is dropped.

## Complete example

A dashboard with a tray, removal, saved layout and messages. It expects the handle and ghost CSS shown above.

<!-- example: grid/complete -->
```ts
import {
  createGrid, createGridStage, firstFreeSpot, removeTile, sanitizeGrid,
  type GridLimits, type GridRefusalReason, type GridTile, type SizeRange,
} from 'gesture-os/grid'

const WIDGETS: Record<string, { name: string; width: number; height: number; range: SizeRange }> = {
  clock:   { name: 'Clock',   width: 2, height: 2, range: { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } } },
  music:   { name: 'Music',   width: 4, height: 2, range: { min: { w: 2, h: 2 }, max: { w: 6, h: 4 } } },
  weather: { name: 'Weather', width: 2, height: 3, range: { min: { w: 2, h: 2 }, max: { w: 4, h: 4 } } },
}
const limits: GridLimits = { columns: 6, rows: 8, sizeOf: (id) => WIDGETS[id]?.range }
const START: GridTile[] = [{ id: 'clock', col: 0, row: 0, width: 2, height: 2 }]
const REFUSALS: Record<GridRefusalReason, string> = {
  edge: 'Edge of the board', min: 'Smallest size', max: 'Largest size', push: 'No room for the others',
}

const load = (): GridTile[] => {
  try {
    const saved = localStorage.getItem('dashboard')
    return saved ? sanitizeGrid(JSON.parse(saved), limits, { accept: (id) => id in WIDGETS }) : START
  } catch {
    return START                                   // unreadable, or storage is blocked
  }
}
const save = () => {
  try { localStorage.setItem('dashboard', JSON.stringify(grid.tiles)) }
  catch { status.textContent = 'This layout could not be saved' }
}

const grid = createGrid({ limits, tiles: load() })
const stage = createGridStage(board, grid, {
  resize: true,
  tile: (el, { id }) => {
    el.innerHTML = '<h3></h3><button type="button">Remove</button>'
    el.querySelector('h3')!.textContent = WIDGETS[id]!.name
    el.querySelector('button')!.addEventListener('click', () => {
      grid.setTiles(removeTile(grid.tiles, id))    // your own change: no commit, save it here
      save()
    })
  },
})

const buttons = Object.entries(WIDGETS).map(([id, widget]) => {
  const button = tray.appendChild(document.createElement('button'))
  button.type = 'button'
  button.textContent = widget.name
  button.style.touchAction = 'none'                // or the browser scrolls instead of dragging
  button.addEventListener('pointerdown', (e) => grid.beginPlace(id, widget, e))
  button.addEventListener('click', () => {
    if (grid.recentlyDragged()) return
    const spot = firstFreeSpot(grid.tiles, widget, limits)
    if (spot) grid.placeAt({ id, ...spot, width: widget.width, height: widget.height })
    else status.textContent = `No room left for ${widget.name}`
  })
  return { id, button }
})
const syncTray = () => {
  for (const { id, button } of buttons) button.disabled = grid.tiles.some((t) => t.id === id)
}
syncTray()

grid.on('tiles', syncTray)
grid.on('commit', () => { status.textContent = ''; save() })   // the stage has already applied it
grid.on('refused', ({ reason, fresh }) => { if (fresh) status.textContent = REFUSALS[reason] })

/** When the page or the component that holds the board goes away. */
export function stop() {
  stage()
  grid.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import {
  createGrid, firstFreeSpot, removeTile, sanitizeGrid,
  type GridLimits, type GridMount, type GridRefusalReason, type GridTile, type GridTrack, type SizeRange,
} from 'gesture-os/grid'
import { MGridView } from 'mastok/home'

const WIDGETS: Record<string, { name: string; width: number; height: number; range: SizeRange }> = {
  clock:   { name: 'Clock',   width: 2, height: 2, range: { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } } },
  music:   { name: 'Music',   width: 4, height: 2, range: { min: { w: 2, h: 2 }, max: { w: 6, h: 4 } } },
  weather: { name: 'Weather', width: 2, height: 3, range: { min: { w: 2, h: 2 }, max: { w: 4, h: 4 } } },
}
const limits: GridLimits = { columns: 6, rows: 8, sizeOf: (id) => WIDGETS[id]?.range }
const START: GridTile[] = [{ id: 'clock', col: 0, row: 0, width: 2, height: 2 }]
const REFUSALS: Record<GridRefusalReason, string> = {
  edge: 'Edge of the board', min: 'Smallest size', max: 'Largest size', push: 'No room for the others',
}

const load = (): GridTile[] => {
  try {
    const saved = localStorage.getItem('dashboard')
    return saved ? sanitizeGrid(JSON.parse(saved), limits, { accept: (id) => id in WIDGETS }) : START
  } catch {
    return START
  }
}

const tiles = shallowRef<GridTile[]>(load())
const preview = shallowRef<GridTile[] | null>(null)
const track = shallowRef<GridTrack | null>(null)
const status = ref('')
const shown = computed(() => tiles.value.map((t) => preview.value?.find((p) => p.id === t.id) ?? t))
const onBoard = (id: string) => tiles.value.some((t) => t.id === id)

const grid = createGrid({ limits, tiles: tiles.value })
function apply(next: GridTile[]) {
  tiles.value = next
  grid.setTiles(next)
  try { localStorage.setItem('dashboard', JSON.stringify(next)) }
  catch { status.value = 'This layout could not be saved' }
}
grid.on('preview', (plan) => { preview.value = plan })
grid.on('track', (t) => { track.value = t })
grid.on('commit', ({ tiles: next }) => { status.value = ''; apply(next) })
grid.on('refused', ({ reason, fresh }) => { if (fresh) status.value = REFUSALS[reason] })

// MGridView draws the veil (move), the corner (resize) and the cross; the grid reads the pointer on the first two
const board = useTemplateRef('board')
const mounts = new Map<string, { el: HTMLElement; unmount: GridMount }>()
function mount() {
  for (const { id } of tiles.value) {
    const el = board.value?.querySelector<HTMLElement>(`[data-mhm-tile="${id}"]:not(.mhm-tile-leave-active)`)
    if (!el || mounts.get(id)?.el === el) continue
    const grip = el.querySelector<HTMLElement>('[data-mhm-grip]')!
    const resize = el.querySelector<HTMLElement>('[data-mhm-resize]')!
    mounts.set(id, { el, unmount: grid.mount({ id, root: el, grip, resize }) })
  }
  for (const [id, m] of mounts) {
    if (onBoard(id)) continue
    m.unmount()
    mounts.delete(id)
  }
}
watch(tiles, mount, { flush: 'post' })
onMounted(() => {
  grid.setHost(board.value)
  grid.setGap(8)
  mount()
})
onUnmounted(() => grid.destroy())

function add(id: string) {
  const widget = WIDGETS[id]!
  if (grid.recentlyDragged() || onBoard(id)) return
  const spot = firstFreeSpot(tiles.value, widget, limits)
  if (spot) grid.placeAt({ id, ...spot, width: widget.width, height: widget.height })
  else status.value = `No room left for ${widget.name}`
}
</script>

<template>
  <button
    v-for="(widget, id) in WIDGETS"
    :key="id"
    type="button"
    class="chip"
    :disabled="onBoard(String(id))"
    @pointerdown="grid.beginPlace(String(id), widget, $event)"
    @click="add(String(id))"
  >{{ widget.name }}</button>
  <!-- keeps the chips further than `placeMargin` (24 px) from the board -->
  <p role="status" style="min-height: 24px">{{ status }}</p>

  <div ref="board" style="height: 480px">
    <MGridView
      :tiles="shown"
      :limits="limits"
      gap="8px"
      edit
      :held="track?.kind === 'place' ? null : track"
      :drop="track?.kind === 'place' ? track : null"
      :edit-label="(part, tile) => `${part} ${WIDGETS[tile.id]?.name}`"
      @remove="(tile) => apply(removeTile(tiles, tile.id))"
    >
      <template #tile="{ tile }">{{ WIDGETS[tile.id]?.name }}</template>
      <template #ghost>{{ track && WIDGETS[track.id]?.name }}</template>
    </MGridView>
  </div>
</template>

<style>
[data-mhm-tile] { background: #8882; border-radius: 16px; }
.chip { min-height: 44px; touch-action: none; }
</style>
```

</details>
<!-- /example -->

## With Mastok

| Component | What it does |
| --- | --- |
| [`MGridView`](https://mastok.gesture-os.com/) | Draws the tiles by CSS and glides them; with `edit`, adds a veil to move, a corner and a remove button; with `drop`, the spot and ghost of a tray drag. |
| [`MResizeHandle`](https://mastok.gesture-os.com/) | The corner grip, which `MGridView` uses. |
| [`MHome`](https://mastok.gesture-os.com/) | Pages of tiles with their own editing bar and tray; it drives `createGrid` itself. See [Home](home.md). |

`MGridView` reads no gesture: you still create the grid, mount the elements it draws, keep the tiles and draw the tray.

## Reference

### createGrid options

| Option | Default | Meaning |
| --- | --- | --- |
| `limits` | required | `{ columns, rows, sizeOf?(id) }`. `rows` is the most a layout may use. |
| `tiles` | `[]` | The plan. |
| `config` | `DEFAULT_GRID` | A resolved [config](#config), or a function read at each use. |
| `cells` | `'fill'` | `'fill'` or `'square'`. |
| `keys` | `false` | Arrow keys and Enter on tiles and handles. |
| `lockBody` | `true` | Blocks text selection and sets the cursor on `<body>` during a drag. |
| `gestures` | a private one | Share your app's [`Gestures`](gestures.md) instance. |
| `press` | `DEFAULT_PRESS` | Press tolerances of the private instance. Ignored with `gestures`. |
| `window` | global `window` | For key, blur and click tracking. |
| `frame` | `requestAnimationFrame` | Next-frame scheduler that returns a cancel function. |
| `now`, `setTimeout`, `clearTimeout` | the platform's | Injectable clock and timers. |

### Grid members

| Member | Description |
| --- | --- |
| `setHost(el \| null)` | The element whose box is the grid. Default: the parent of the first mounted root. |
| `setTiles(tiles)` | The plan. A gesture follows it, and is cancelled if its tile left. |
| `setLimits(limits)`, `setGap(px \| null)` | New limits; a gap that overrides `config.gap` (`null` goes back). |
| `mount({ id, root, grip?, resize? })` | Returns `unmount()`, which has `unmount.update({ grip?, resize? })`. Mounting an id again replaces it. It sets `data-gos-tile` (with `keys`, `tabindex="0"` too); a grip or handle gets `touch-action: none`. |
| `beginPlace(id, { width, height }, pointerEvent)` | Starts a drag from outside; the ghost is held by its centre, the size clamped, and an id already in the plan moves that tile. `false` if it cannot: not the primary button, host not measured, gesture already running. |
| `moveTo(id, col, row)`, `resizeTo(id, w, h)`, `placeAt(tile)` | Requests with `source: 'api'`. `true` when a `commit` was emitted. |
| `cancel()` | Cancels the gesture in progress. |
| `box(tile \| id)` | `{ x, y, width, height }` in host px; `null` before the host is measured or for an unknown id. |
| `recentlyDragged()` | A drag ended less than `clickGuardMs` ago (the click that follows a drag is swallowed). |
| `on(type, fn)` | Subscribes; returns the unsubscribe function. |
| `destroy()` | Unmounts everything and removes the listeners. |
| `tiles`, `limits`, `config`, `metrics`, `preview`, `track`, `busy` | Read-only state. `metrics` is `{ cellW, cellH, gap }`; `busy` is true during a pointer gesture. |

### Events

| Event | When | Handler gets |
| --- | --- | --- |
| `preview` | The plan that would result changes. | `GridTile[]`, or `null` when nothing differs |
| `track` | The dragged tile moves. | `{ kind, id, box, col, row, width, height, valid, inside }` or `null` at the end. `box` follows the pointer; the cells are the last valid spot; `inside` is false when a tray drag is off the grid. |
| `commit` | A change is accepted. | `{ kind: 'move' \| 'resize' \| 'place', id, tile, tiles, source: 'pointer' \| 'key' \| 'api' }`; `tiles` is the whole new plan |
| `refused` | Something was not (fully) granted. | `{ id, kind, source, reason: 'edge' \| 'min' \| 'max' \| 'push', edge, requested, granted, fresh }`. `fresh` is true once per contact of a drag, and always for keys and calls. |
| `cancel` | Escape, blur, a lost pointer, a tile that left, `cancel()`, a tray drag dropped outside. | `{ kind, id }` |
| `select` | A tap, or a held finger released, on a tile, grip or handle; Enter with `keys`. | `{ id, double }`; a double tap emits `double: false`, then `true` |
| `cell` | A tap on an empty cell. | `{ col, row, double }` |
| `tiles` | `setTiles` changed a tile (not the order alone). | the tiles |
| `metrics` | The cell size changed. | `{ cellW, cellH, gap }`, or `null` while the host has no size |
| `holdProgress` | A finger waits on a tile body (to draw a ring). | `{ id, phase, progress, x, y, endReason? }` |

### createGridStage

`createGridStage(host, grid, options?)` returns a function that removes everything it made (it does not destroy the
grid). `stage.el(id)` is a tile's element. With `apply: false` a released tile goes back to
its old place until you call `setTiles`.

| Option | Default | Meaning |
| --- | --- | --- |
| `tile(el, tile)` | none | Fills a new tile's element; may return a cleanup. |
| `resize` | `false` | Adds a `[data-gos-grid-resize]` child to each tile. |
| `grip` | `false` | `true` adds a `[data-gos-grid-grip]` child to each tile; a function `(el, tile)` gives your own element, or `null`. |
| `apply` | `true` | A `commit` calls `grid.setTiles(tiles)`. |
| `window` | the host's | The window whose document is used. |

### Attributes

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-gos-tile="<id>"` | mounted root | A tile of the grid. |
| `data-gos-lifted` | mounted root | Held or being moved or resized. |
| `data-gos-dragging`, `data-gos-resizing` | mounted root | Being moved; being resized. |
| `data-gos-active="move\|resize\|place"` | host | A gesture is running. |
| `data-gos-grid-tile="<id>"` | stage | The element of a tile. |
| `data-gos-grid-ghost="<id>"` | stage | The empty element that follows a tray drag. |
| `data-gos-grid-resize` | stage | The resize handle. |
| `data-gos-grid-grip` | stage | The grip, when `grip` is set. |
| `data-gos-no-drag` | yours | A part of a tile that keeps its own gestures. |

### Config

The `grid` key of the [config file](configuration.md). `resolveGridConfig(...layers)` merges `layer.grid` of each layer
over `DEFAULT_GRID` and ignores bad values; `checkGridConfig(layer)` returns warnings.

| Key | Default | Meaning |
| --- | ---: | --- |
| `gap` | 8 | Pixels between cells. |
| `dragPx` | 6 | Movement before a mouse press becomes a drag (`null`: the press config's `tapPx`). |
| `touchHoldMs` | 220 | How long a finger holds a tile body before it lifts. |
| `edgeScrollZone` | 72 | Distance from the top or bottom of the scrolling ancestor (else the window) where a drag scrolls it, px. |
| `edgeScrollSpeed` | 18 | Fastest scroll, px per frame. |
| `placeMargin` | 24 | A tray drop counts this far outside the host, px. |
| `clickGuardMs` | 350 | How long the click that ends a drag is swallowed. |

### Pure geometry

All take and return plain tiles; none mutates its input.

| Function | Purpose |
| --- | --- |
| `resolveGrid(tiles, pinnedId, limits)` | Removes overlaps: everything but `pinnedId` goes down. `null` when a tile would leave. |
| `moveTile`, `resizeTile`, `placeTile` | The edited layout, or `null`. |
| `removeTile(tiles, id)` | The layout without it. |
| `sanitizeGrid(input, limits, { accept?, maxIdLength? })` | Reads an untrusted layout (ids up to 128 characters by default). |
| `firstFreeSpot(tiles, size, limits)` | Where a tile fits without pushing, or `null`. |
| `fitSize(id, limits, w, h, room?)`, `clampTile(tile, limits)` | A size, or a whole tile, brought within what is allowed. |
| `tileBounds`, `maxHeightFor`, `maxWidthFor` | Size bounds of a tile. |
| `gridMetrics(w, h \| null, limits, gap)`, `tileBox(tile, metrics)` | Cell size (square when `h` is `null`) and a tile's box in px. |
| `cellAt(x, y, metrics, limits)`, `tileAtCell(tiles, col, row)` | Hit tests. |
| `snapOrigin(x, y, tile, metrics, limits)`, `snapSize(right, bottom, tile, metrics, limits)` | From pixels to a cell or a size. |
| `usedRows(tiles)`, `rowsToShow(tiles, limits, { spare?, min? })` | Rows in use; rows to draw (2 spare, at least 1 by default). |
| `sameLayout(a, b)`, `tilesOverlap(a, b)` | Comparisons. |
| `transposed(tile)`, `transposedRange(range)` | Orientation. |
| `positionRefusals(tile, asked, limits)`, `sizeRefusals(id, limits, at, asked)` | What would be cut short, and why. |
| `sizeLabel(w, h)` | `"2 × 1"`. |
| `edgeScrollSpeed(y, top, bottom, zone?, max?)` | Scroll speed near an edge. |

### Types

| Type | Shape |
| --- | --- |
| `GridTile` | `{ id, col, row, width, height }`, `col` and `row` from 0 at the top left |
| `GridLimits` | `{ columns, rows, sizeOf?(id) }` |
| `SizeRange` | `{ min, max, tall?: { maxW, maxH }, long?: { maxH, maxW } }` |
| `CellSize`, `GridMetrics`, `TileBox` | `{ w, h }`, `{ cellW, cellH, gap }`, `{ x, y, width, height }` |
| Controller | `Grid`, `GridOptions`, `GridMount`, `GridMountParts`, `GridEvents`, `GridEventType`, `GridCommit`, `GridRefusal`, `GridTrack`, `GridHoldProgress`, `GridKind`, `GridSource` |
| Stage, config | `GridStage`, `GridStageOptions`, `GridConfig` |
| Geometry | `SanitizeGridOptions`, `RowsToShow`, `GridEdge`, `GridRefusalReason`, `PositionRefusal`, `SizeRefusal` |

### Vue exports

| Export | Description |
| --- | --- |
| `provideGrid(options)` | The grid options, with `tiles` and `limits` as values, refs or getters, plus `host?` and `gap?`. Returns the `Grid`; destroys it with the scope. |
| `useGrid()` | `{ grid, tiles, plan, preview, track, metrics, busy }`; `plan` is the preview during a gesture, else your tiles. |
| `useGridTile(id, { root, grip?, resize? })` | `{ tile, box, dragging, resizing }`; mounts while `root` exists, so `v-if` works. |
| `gridKey`, `gridTilesKey` | Injection keys. |
| `ProvideGridOptions`, `UseGrid`, `TileParts`, `UseGridTile` | Types. |

Generated reference: [`grid`](https://gesture-os.com/docs/#/grid), [`grid-vue`](https://gesture-os.com/docs/#/grid-vue).

## Rules and limits

### The model

```mermaid
sequenceDiagram
  participant U as User
  participant G as Grid controller
  participant A as Your app
  U->>G: drag a tile
  G-->>A: preview (the whole plan, pushed tiles included)
  G-->>A: track (the box follows the pointer)
  U->>G: release
  G-->>A: commit { kind, id, tile, tiles, source }
  A->>G: setTiles(tiles)
```

- The tile being moved stays where it is put; each tile it covers goes down under what blocks it, in cascade. A move that
  would push a tile off the bottom is refused.
- Tiles do not move back up: not after a removal, and not on their own.
- A resize keeps the top left corner, unless the tile would leave the grid.
- On release, `preview` and `track` go to `null` before `commit` is emitted. The stage applies the commit before your own
  `commit` handlers run.

### What to watch

- The host must not be scaled with `transform`, and should have no padding or border: boxes are measured against it.
- Until the host has a size (in fill mode, a height too), nothing is drawn and `beginPlace` returns `false`.
- The grid claims `tap` and `doubleTap` at priority 10 on its own press handlers. With a shared `gestures`, `dragPx` does
  not change that instance's press tolerance.
- An error thrown by one of your listeners is caught and logged.
- On the server, validate with the same `limits` as the screen, and check ids with `accept`.
- Not built: overlap or free positioning, several boards that exchange tiles, undo.

---

<div align="center">

[← Panels](panels.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Hands →](hands.md)

</div>
