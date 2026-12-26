<script setup lang="ts">
import { ref } from 'vue'
import { provideHome } from 'gesture-os/home/vue'
import { MHome, type HomeTileChoice } from 'mastok/home'

const home = provideHome({
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [
    { id: 'main', kind: 'grid', tiles: [
      { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    ] },
    { id: 'more', kind: 'grid', tiles: [] },
  ] },
})
home.on('commit', ({ doc }) => {                             // every edit arrives here
  home.setDoc(doc)
  localStorage.setItem('home', JSON.stringify(doc))
})

const choices: HomeTileChoice[] = [{ type: 'widget', ref: 'timer', name: 'Timer', width: 2, height: 1 }]
const editing = ref(false)
const overview = ref(false)
</script>

<template>
  <div style="height: 600px">
    <!-- tiles move, resize, go and come; the overview reorders, adds and removes pages -->
    <MHome v-model:editing="editing" v-model:overview="overview" edit-button overview-button edit-pages :choices="choices">
      <template #widget="{ tile }">{{ tile.ref }}</template>
    </MHome>
  </div>
</template>
