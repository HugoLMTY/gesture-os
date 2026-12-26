<script setup lang="ts">
import { ref } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const toolbarShown = ref(true)
const panels = providePanels({
  keepOut: (area) => toolbarShown.value ? [{ x: area.width - 56, y: 0, width: 56, height: area.height }] : [],
})
const canRearrange = ref(false)
panels.on('change', () => { canRearrange.value = panels.canRearrange })

function toggleToolbar() {
  toolbarShown.value = !toolbarShown.value
  panels.relayout()
}
</script>

<template>
  <button @click="toggleToolbar">Toolbar</button>
  <button :disabled="!canRearrange" @click="panels.rearrange()">Rearrange</button>
  <div style="position: relative; height: 480px">
    <MFloat id="layers" title="Layers" :width="220" :arrange-order="0">…</MFloat>
    <MFloat id="logs" title="Logs" :arrange-order="1">…</MFloat>
  </div>
</template>
