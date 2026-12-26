<script setup lang="ts">
import { shallowRef } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { provideHome } from 'gesture-os/home/vue'
import { MAppStage } from 'mastok/apps'
import { MHome } from 'mastok/home'

const apps = provideApps()
for (const id of ['notes', 'particles', 'sky']) {
  apps.register({ id, name: id, mount(el) { el.textContent = id; return { unmount() {} } } })
}
provideHome({
  apps,
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [
    { id: 'main', kind: 'grid', backdrop: 'sky', tiles: [
      { id: 'notes', type: 'app', ref: 'notes', col: 0, row: 0, width: 1, height: 1 },
    ] },
    { id: 'play', kind: 'app', app: 'particles', tiles: [] },
  ] },
})
const front = shallowRef(apps.front())
apps.on('front', (e) => (front.value = e.front))
</script>

<template>
  <div style="position: relative; height: 600px">
    <MHome />
    <div v-show="front" style="position: absolute; inset: 0">
      <MAppStage />
      <button type="button" style="position: absolute; top: 8px; right: 8px" @click="apps.home()">Home</button>
    </div>
  </div>
</template>
