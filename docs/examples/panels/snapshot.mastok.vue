<script setup lang="ts">
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const panels = providePanels()

function keep() {
  localStorage.setItem('view.review', JSON.stringify(panels.snapshot()))
}
function apply() {
  const saved = localStorage.getItem('view.review')
  if (saved) panels.restore(JSON.parse(saved))
}
</script>

<template>
  <button @click="keep">Keep this arrangement</button>
  <button @click="apply">Put it back</button>
  <div style="position: relative; height: 480px">
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
