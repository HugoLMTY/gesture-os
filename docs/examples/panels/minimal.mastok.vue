<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels({ store: localStorageStore('app.panels.v1') })   // places survive a reload
const inspector = useTemplateRef('inspector')
</script>

<template>
  <div style="position: relative; height: 480px">            <!-- the area the windows float in -->
    <button @click="inspector?.panel.toggle()">Inspector</button>
    <MFloat ref="inspector" id="inspector" title="Inspector" scrollable :width="320"
      :default-position="{ anchor: 'bottom-left', x: 8, y: 8 }">
      …
    </MFloat>
  </div>
</template>
