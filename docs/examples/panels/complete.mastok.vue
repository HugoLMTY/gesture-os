<!-- MapView.vue -->
<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { layeredStore, localStorageStore, panelCommands, type PanelStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatObstacle, vFloatOpener } from 'mastok'

const props = defineProps<{ mapId: string; server: PanelStore }>()
const WINDOWS = [
  { id: 'layers', title: 'Layers', width: 220, order: 0, anchor: 'top-left' as const, scrollable: false },
  { id: 'logs', title: 'Logs', width: 300, order: 1, anchor: 'bottom-left' as const, scrollable: true },
]

const panels = providePanels({
  store: layeredStore(localStorageStore('app.panels.v1'), props.server),
  scope: `map:${props.mapId}`,
  autosave: false,
  escape: () => !document.querySelector('dialog[open]'),
})

const dirty = ref(false)
const offline = ref(false)
panels.on('dirty', (d) => { dirty.value = d })
panels.on('saved', (outcome) => { offline.value = outcome === 'offline' })

const os = createCommands({ bindings: { 'panel.collapse': ['key:Alt+C'], 'panel.close': ['key:Alt+W'] } })
const off = [panelCommands(panels, os), attachKeys(window, os)]
onUnmounted(() => off.forEach((stop) => stop()))            // the panels are destroyed with the component
</script>

<template>
  <div style="position: relative; height: 100vh">
    <nav v-float-obstacle class="toolbar">
      <button v-for="w in WINDOWS" :key="w.id" v-float-opener="w.id" @click="panels.get(w.id)?.toggle()">
        {{ w.title }}
      </button>
      <button :disabled="!dirty" @click="panels.save()">Save</button>
      <button :disabled="!dirty" @click="panels.revert()">Revert</button>
      <span v-if="offline" role="status">Saved on this device only</span>
    </nav>

    <MFloat
      v-for="w in WINDOWS"
      :key="w.id"
      :id="w.id"
      :title="w.title"
      :width="w.width"
      :arrange-order="w.order"
      :scrollable="w.scrollable"
      :default-position="{ anchor: w.anchor, x: 8, y: 8 }"
    >…</MFloat>
  </div>
</template>

<style>
.toolbar { position: absolute; top: 0; right: 0; z-index: 100; display: flex; gap: 8px; }
</style>
