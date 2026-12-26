<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { provideApps } from 'gesture-os/apps/vue'
import { homeCommands, type HomeRules } from 'gesture-os/home'
import { provideHome } from 'gesture-os/home/vue'
import { MAppStage } from 'mastok/apps'
import { MHome, type HomeTileChoice } from 'mastok/home'

const apps = provideApps()
apps.register({ id: 'notes', name: 'Notes',mount(el) { el.textContent = 'Notes'; return { unmount() {} } } })
apps.on('error', ({ app, phase }) => console.error(`${app}: ${phase} failed`))

const rules: HomeRules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }
const home = provideHome({ apps, rules, doc: { v: 1, pages: [
  { id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'notes', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
  ] },
  { id: 'more', kind: 'grid', tiles: [] },
] } })
try {
  home.restore(JSON.parse(localStorage.getItem('home') ?? 'null'))
} catch {
  localStorage.removeItem('home')
}
const save = () => {
  try {
    localStorage.setItem('home', JSON.stringify(home.snapshot()))
  } catch {
    console.warn('the home screen was not saved')
  }
}
home.on('commit', ({ doc }) => home.setDoc(doc))
home.on('doc', save)
home.on('view', save)

const os = createCommands({ bindings: { 'home.show': ['key:Escape'] } })
const off = [homeCommands(home, os), attachKeys(window, os)]
onBeforeUnmount(() => off.forEach((undo) => undo()))

const front = shallowRef(apps.front())
apps.on('front', (e) => (front.value = e.front))
const editing = ref(false)
const choices: HomeTileChoice[] = [{ type: 'widget', ref: 'timer', name: 'Timer', width: 2, height: 1 }]
</script>

<template>
  <div style="position: relative; height: 600px">
    <MHome v-model:editing="editing" edit-button overview-button :choices="choices">
      <template #widget="{ tile, page }">
        <button type="button" @click="home.openTile(page.id, tile.id)">{{ tile.ref }}</button>
      </template>
      <template #back="{ tile, close }">
        <p>About {{ tile.ref }}</p>
        <button type="button" @click="close()">Done</button>
      </template>
    </MHome>
    <div v-show="front" style="position: absolute; inset: 0">
      <MAppStage />
      <button type="button" style="position: absolute; top: 8px; right: 8px" @click="apps.home()">Home</button>
    </div>
  </div>
</template>
