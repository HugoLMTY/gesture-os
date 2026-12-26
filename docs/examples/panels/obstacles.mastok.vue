<script setup lang="ts">
import { ref } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatObstacle } from 'mastok'

providePanels()
const drawerOpen = ref(false)
</script>

<template>
  <div style="position: relative; height: 480px">
    <nav class="toolbar" v-float-obstacle>
      <button @click="drawerOpen = !drawerOpen">Drawer</button>
    </nav>
    <aside v-if="drawerOpen" v-float-obstacle="{ gap: 12, snap: false, pass: false }">…</aside>
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>

<style>
.toolbar { position: absolute; top: 0; left: 0; right: 0; height: 48px; z-index: 100; }
aside { position: absolute; top: 48px; right: 0; bottom: 0; width: 220px; z-index: 100; }
</style>
