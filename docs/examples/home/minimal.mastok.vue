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
