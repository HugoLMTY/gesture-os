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
