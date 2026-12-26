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
