<script setup lang="ts">
import { ref } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import type { PanelRefusal } from 'gesture-os/panels'
import { MFloat } from 'mastok'

providePanels()
const message = ref('')
const report = (r: PanelRefusal) => { message.value = `Stopped on the ${r.edge}: ${r.reason}` }
</script>

<template>
  <p role="status">{{ message }}</p>
  <div style="position: relative; height: 480px">
    <!-- the bump and the tinted edge are built in; @refused is for anything more -->
    <MFloat id="logs" title="Logs" @refused="report">…</MFloat>
  </div>
</template>
