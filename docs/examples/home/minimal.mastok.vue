<script setup lang="ts">
import { provideApps } from 'gesture-os/apps/vue'
import { provideHome } from 'gesture-os/home/vue'
import { MHome } from 'mastok/home'

const apps = provideApps()                              // register your applications on it

const home = provideHome({
  apps,
  rules: { limits: { columns: 6, rows: 12 } },
  doc: {
    v: 1,
    pages: [
      { id: 'main', kind: 'grid', tiles: [
        { id: 't1', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
        { id: 't2', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
      ] },
      { id: 'play', kind: 'app', app: 'particles', tiles: [] },
    ],
  },
})
home.on('commit', ({ doc }) => home.setDoc(doc))        // controlled: save it here, then give it back
</script>

<template>
  <div style="height: 600px">
    <MHome>
      <template #widget="{ tile }">{{ tile.ref }}</template>
    </MHome>
  </div>
</template>
