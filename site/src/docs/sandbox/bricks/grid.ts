import type { Brick, Contribution } from '../contract.ts'

// The dashboard and what a commit changed, the same in both flavours.
const data = `const NAMES: Record<string, string> = { clock: 'Clock', weather: 'Weather', music: 'Music', notes: 'Notes' }
const DETAILS: Record<string, string> = { clock: '14:32', weather: '18° · light rain', music: 'Tycho · Awake', notes: '3 notes' }

const limits: GridLimits = { columns: 4, rows: 6 }
const START: GridTile[] = [
  { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
  { id: 'weather', col: 2, row: 0, width: 2, height: 2 },
  { id: 'music', col: 0, row: 2, width: 2, height: 2 },
  { id: 'notes', col: 2, row: 2, width: 2, height: 2 },
]

const REFUSALS: Record<GridRefusalReason, string> = {
  edge: 'That is the edge of the board.',
  min: 'It cannot be smaller.',
  max: 'It cannot be larger.',
  push: 'No room to push the other tiles.',
}

/** What a commit changed, in a sentence: the tile itself, then those it pushed. */
function summary({ kind, tile }: GridCommit, before: readonly GridTile[], after: readonly GridTile[]) {
  const pushed = after
    .filter((t) => t.id !== tile.id && before.some((b) => b.id === t.id && (b.col !== t.col || b.row !== t.row)))
    .map((t) => \`\${NAMES[t.id]} to row \${t.row + 1}\`)
  const what =
    kind === 'resize'
      ? \`\${NAMES[tile.id]} resized to \${tile.width} × \${tile.height}\`
      : \`\${NAMES[tile.id]} moved to column \${tile.col + 1}, row \${tile.row + 1}\`
  return pushed.length ? \`\${what}; pushed \${pushed.join(', ')}.\` : \`\${what}.\`
}`

const core = `import {
  createGrid, createGridStage,
  type GridCommit, type GridLimits, type GridRefusalReason, type GridTile,
} from 'gesture-os/grid'

${data}

export function startGrid(root: HTMLElement) {
  const board = root.querySelector<HTMLElement>('.grid-board')
  const reset = root.querySelector<HTMLButtonElement>('.grid-reset')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!board || !reset || !note) return

  const grid = createGrid({ limits, tiles: START })
  let plan: readonly GridTile[] = START

  // The stage makes one element per tile, places it and applies each accepted move.
  createGridStage(board, grid, {
    resize: true,
    tile: (el, { id }) => {
      const title = el.appendChild(document.createElement('h3'))
      title.textContent = NAMES[id] ?? id
      const detail = el.appendChild(document.createElement('p'))
      detail.textContent = DETAILS[id] ?? ''
    },
  })

  grid.on('commit', (commit) => {
    note.textContent = summary(commit, plan, commit.tiles)
    plan = commit.tiles
  })
  grid.on('refused', ({ reason, fresh }) => {
    if (fresh) note.textContent = REFUSALS[reason]
  })
  reset.addEventListener('click', () => {
    plan = START
    grid.setTiles(START)
    note.textContent = 'Layout reset.'
  })
}`

const vue = `<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import {
  createGrid, removeTile,
  type GridCommit, type GridLimits, type GridMount, type GridRefusalReason, type GridTile, type GridTrack,
} from 'gesture-os/grid'
import { MGridView } from 'mastok/home'

${data}

const tiles = shallowRef<GridTile[]>(START)
const preview = shallowRef<GridTile[] | null>(null) // where everything would land
const held = shallowRef<GridTrack | null>(null) // the tile under the pointer
const shown = computed(() => tiles.value.map((t) => preview.value?.find((p) => p.id === t.id) ?? t))
const note = ref('Drag a tile onto another, or pull its corner.')

const grid = createGrid({ limits, tiles: START })
function apply(next: GridTile[]) {
  tiles.value = next
  grid.setTiles(next)
}
grid.on('preview', (plan) => (preview.value = plan))
grid.on('track', (track) => (held.value = track))
grid.on('commit', (commit) => {
  note.value = summary(commit, tiles.value, commit.tiles)
  apply(commit.tiles)
})
grid.on('refused', ({ reason, fresh }) => {
  if (fresh) note.value = REFUSALS[reason]
})

// MGridView draws the veil (move), the corner (resize) and the cross; the grid reads the pointer on the first two.
const board = useTemplateRef<HTMLElement>('board')
const mounts = new Map<string, { el: HTMLElement; unmount: GridMount }>()
function mount() {
  for (const { id } of tiles.value) {
    const el = board.value?.querySelector<HTMLElement>(\`[data-mhm-tile="\${id}"]:not(.mhm-tile-leave-active)\`)
    if (!el || mounts.get(id)?.el === el) continue
    const grip = el.querySelector<HTMLElement>('[data-mhm-grip]')
    const resize = el.querySelector<HTMLElement>('[data-mhm-resize]')
    if (grip && resize) mounts.set(id, { el, unmount: grid.mount({ id, root: el, grip, resize }) })
  }
  for (const [id, m] of mounts) {
    if (tiles.value.some((t) => t.id === id)) continue
    m.unmount()
    mounts.delete(id)
  }
}
watch(tiles, mount, { flush: 'post' })
onMounted(() => {
  grid.setHost(board.value)
  grid.setGap(8) // the same gap as MGridView
  mount()
})
onUnmounted(() => grid.destroy())

function remove(tile: GridTile) {
  apply(removeTile(tiles.value, tile.id))
  note.value = \`\${NAMES[tile.id]} removed. Reset brings it back.\`
}

function reset() {
  apply(START)
  note.value = 'Layout reset.'
}
</script>

<template>
  <section class="zone" id="grid">
    <h2>Grid</h2>
    <button type="button" class="grid-reset" @click="reset">Reset</button>
    <div class="zone-body">
      <div ref="board" class="grid-board">
        <MGridView
          :tiles="shown"
          :limits="limits"
          gap="8px"
          edit
          :held="held"
          :edit-label="(part, tile) => \`\${part} \${NAMES[tile.id]}\`"
          @remove="remove"
        >
          <template #tile="{ tile }">
            <h3>{{ NAMES[tile.id] }}</h3>
            <p>{{ DETAILS[tile.id] }}</p>
          </template>
        </MGridView>
      </div>
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`

// `tile` is what the text sits in: the stage's element, or MGridView's.
const look = (tile: string) => `/* No padding nor border here: the grid measures this box. */
.grid-board {
  position: absolute;
  inset: 12px;
}

.grid-reset {
  position: absolute;
  top: 1px;
  right: 8px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: var(--primary);
}

.grid-board ${tile} {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 12px;
  background: var(--muted);
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.grid-board h3,
.grid-board p {
  margin: 0;
  max-width: 100%;
  padding: 0 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-board h3 {
  font-size: 15px;
}

.grid-board p {
  color: var(--muted-foreground);
  font-size: 13px;
}`

const coreCss = `${look('[data-gos-grid-tile]')}

.grid-board [data-gos-grid-tile] {
  border: 1px solid var(--border);
  cursor: grab;
  transition:
    transform 0.2s,
    width 0.2s,
    height 0.2s;
}

/* The one under the pointer follows it at once. */
.grid-board [data-gos-dragging],
.grid-board [data-gos-resizing] {
  z-index: 1;
  transition: none;
  box-shadow: var(--glass-shadow);
}

[data-gos-grid-resize] {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 44px;
  height: 44px;
  cursor: nwse-resize;
}

[data-gos-grid-resize]::after {
  content: '';
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 12px;
  height: 12px;
  border-right: 2px solid var(--muted-foreground);
  border-bottom: 2px solid var(--muted-foreground);
  border-bottom-right-radius: 6px;
}

@media (prefers-reduced-motion: reduce) {
  .grid-board [data-gos-grid-tile] {
    transition: none;
  }
}`

const mastokCss = `${look('[data-mhm-tile]')}

.grid-board {
  --mhm-edit-radius: 12px;
}`

const markup = `<section class="zone" id="grid">
  <h2>Grid</h2>
  <button type="button" class="grid-reset">Reset</button>
  <div class="zone-body">
    <div class="grid-board"></div>
  </div>
  <p class="zone-note" role="status">Drag a tile onto another, or pull its corner.</p>
</section>`

const moveAndResize = 'Grid: drag a tile onto another and that one is pushed down; pull a tile’s bottom right corner to resize it.'

const tryIt = [
  moveAndResize,
  'Grid: with a finger, hold a tile still for a moment before you drag it; Reset puts the dashboard back.',
]

const brick: Brick = {
  id: 'grid',
  title: { en: 'Grid', fr: 'Grille' },
  summary: {
    en: 'A small dashboard whose tiles are moved and resized, pushing the others.',
    fr: 'Un petit tableau de bord dont les tuiles se déplacent et se redimensionnent en poussant les autres.',
  },
  family: 'surfaces',
  module: 'grid',
  guide: 'grid.md',
  core: (): Contribution => ({
    files: [{ path: 'src/grid.ts', code: core, lang: 'ts' }],
    imports: ["import { startGrid } from './grid'"],
    start: ["const gridZone = document.querySelector<HTMLElement>('#grid')", 'if (gridZone) startGrid(gridZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/GridZone.vue', code: vue, lang: 'vue' }],
    imports: ["import GridZone from './zones/GridZone.vue'"],
    markup: '<GridZone />',
    css: mastokCss,
    tryIt: [moveAndResize, 'Grid: with a finger, drag a tile at once; the cross removes it and Reset puts the dashboard back.'],
  }),
}

export default brick
