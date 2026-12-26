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
