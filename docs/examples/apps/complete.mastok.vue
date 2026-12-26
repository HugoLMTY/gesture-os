<script setup lang="ts">
import { onBeforeUnmount, shallowRef } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { appCommands, resolveProfile } from 'gesture-os/apps'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppIcon, MAppStage, MAppSwitcher, type VueAppDefinition } from 'mastok/apps'

const { definitions, settings } = defineProps<{ definitions: VueAppDefinition[]; settings: unknown }>()

const os = createCommands({ bindings: { 'app.home': ['key:Escape'], 'app.switcher': ['key:F2'] } })
const apps = provideApps({ profile: resolveProfile('tablet', settings), commands: os })
const off = [appCommands(apps, os, { always: ['key:Escape'] }), attachKeys(window, os)]

apps.on('error', ({ app, phase }) => console.error(`${app}: ${phase} failed`))
for (const app of definitions) apps.register(app)

// `useApps()` gives these as refs in a descendant; here, in the component that provides, follow the events
const list = shallowRef(apps.list())
const front = shallowRef(apps.front())
apps.on('list', (now) => (list.value = now))
apps.on('front', (e) => (front.value = e.front))

const saved = localStorage.getItem('apps')
if (saved) apps.restore(JSON.parse(saved))
const save = () => localStorage.setItem('apps', JSON.stringify(apps.snapshot()))
apps.on('front', save)
window.addEventListener('pagehide', save)

onBeforeUnmount(() => {
  window.removeEventListener('pagehide', save)
  off.forEach((undo) => undo())
})
</script>

<template>
  <div style="position: relative; display: grid; grid-template-rows: auto 1fr; height: 100vh">
    <nav style="display: flex; gap: 16px">
      <MAppIcon v-for="app in list" :key="app.id" :app="app" @open="apps.open(app.id)" />
      <button type="button" @click="apps.setSwitcher(true)">Open applications</button>
      <button v-if="front" type="button" @click="apps.home()">Home</button>
    </nav>
    <MAppStage />
    <MAppSwitcher />
  </div>
</template>
