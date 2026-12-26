<script setup lang="ts">
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
</script>

<template>
  <div style="position: relative; height: 480px">            <!-- the area the panel floats in -->
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
