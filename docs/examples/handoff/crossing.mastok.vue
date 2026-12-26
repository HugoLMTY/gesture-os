<script setup lang="ts">
import { onUnmounted } from 'vue'
import { attachCursorCrossing, createCursorCrossing, type HandoffSpatial } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
import { MCrossing } from 'mastok/handoff'
// ---8<---
const props = defineProps<{ transport: Transport; spatial: HandoffSpatial }>()

const crossing = createCursorCrossing({
  transport: props.transport,
  spatial: props.spatial,
  size: () => ({ width: innerWidth, height: innerHeight }),
})
const binding = attachCursorCrossing(crossing)
onUnmounted(() => {
  binding.destroy()
  crossing.destroy()
})
</script>

<template>
  <!-- the guests' cursors, the hint at the edge and the notice while the mouse is away -->
  <MCrossing :crossing="crossing" />
</template>
