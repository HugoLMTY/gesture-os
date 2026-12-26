<script setup lang="ts">
import { onUnmounted } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { panelCommands } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const panels = providePanels()
const os = createCommands({
  bindings: { 'panel.pin': ['key:Alt+L'], 'panel.collapse': ['key:Alt+C'], 'panel.close': ['key:Alt+W'] },
})
const unregister = panelCommands(panels, os)
const detach = attachKeys(window, os)
onUnmounted(() => {
  detach()
  unregister()
})
</script>

<template>
  <button @click="os.run('panel.open', { id: 'logs' })">Logs</button>
  <div style="position: relative; height: 480px">
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
