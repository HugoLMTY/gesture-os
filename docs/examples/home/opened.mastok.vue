<script setup lang="ts">
import { provideHome } from 'gesture-os/home/vue'
import { MHome } from 'mastok/home'

const home = provideHome({
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
  ] }] },
})
</script>

<template>
  <div style="height: 600px">
    <MHome>
      <template #widget="{ tile, page }">
        <button type="button" @click="home.openTile(page.id, tile.id)">{{ tile.ref }}</button>
      </template>
      <!-- with a `back` slot the opened tile becomes a card that turns over -->
      <template #back="{ tile, close }">
        <p>About {{ tile.ref }}</p>
        <button type="button" @click="close()">Done</button>
      </template>
    </MHome>
  </div>
</template>
