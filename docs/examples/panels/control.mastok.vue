<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
const logs = useTemplateRef<InstanceType<typeof MFloat>>('logs')
const open = ref(true)                                      // false while collapsed

function show() {
  logs.value?.panel.show()
  logs.value?.panel.bringToFront()
}
function park() {
  logs.value?.panel.moveTo(100, 40)
}
</script>

<template>
  <button @click="show">Logs</button>
  <button @click="park">Move to the corner</button>
  <div style="position: relative; height: 480px">
    <!-- the pin, collapse, opacity and close buttons are built in -->
    <MFloat ref="logs" id="logs" title="Logs" :subtitle="open ? 'open' : 'collapsed'" v-model:open="open">…</MFloat>
  </div>
</template>
