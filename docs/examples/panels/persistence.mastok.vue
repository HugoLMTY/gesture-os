<!-- App.vue -->
<script setup lang="ts">
import { ref } from 'vue'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const props = defineProps<{ mapId: string }>()
const panels = providePanels({
  store: localStorageStore('app.panels.v1'),
  scope: `map:${props.mapId}`,
  autosave: false,
})
const dirty = ref(false)
panels.on('dirty', (d) => { dirty.value = d })
</script>

<template>
  <button :disabled="!dirty" @click="panels.save()">Save</button>
  <button :disabled="!dirty" @click="panels.revert()">Revert</button>
  <div style="position: relative; height: 480px">
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
