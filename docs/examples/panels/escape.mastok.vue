<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatOpener } from 'mastok'

const panels = providePanels({ escape: () => !document.querySelector('dialog[open]') })
const layers = useTemplateRef<InstanceType<typeof MFloat>>('layers')
const hint = ref('')
</script>

<template>
  <button v-float-opener="'layers'" @click="layers?.panel.show()">Layers</button>
  <button @click="panels.collapseAll()">Fold all</button>
  <p role="status">{{ hint }}</p>
  <div style="position: relative; height: 480px">
    <!-- @close: the ✕, or the third Escape -->
    <MFloat ref="layers" id="layers" title="Layers" @close="hint = 'Layers is behind its button'">…</MFloat>
    <MFloat id="logs" title="Logs" reopenable>…</MFloat>
    <MFloat id="alerts" title="Alerts" :collapsible="false">…</MFloat>
  </div>
</template>
