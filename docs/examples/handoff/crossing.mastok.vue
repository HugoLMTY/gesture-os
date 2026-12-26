<script setup lang="ts">
import { onUnmounted } from 'vue'
import { attachCursorCrossing, createCursorCrossing, type HandoffSpatial } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
import { MCrossing } from 'mastok/handoff'

const props = defineProps<{ transport: Transport; spatial: HandoffSpatial }>()

// Experimental: the mouse leaves by an edge and goes on to the neighbouring screen
const crossing = createCursorCrossing({
  transport: props.transport,
  spatial: props.spatial,
  size: () => ({ width: innerWidth, height: innerHeight }),
})
const binding = attachCursorCrossing(crossing)          // Pointer Lock on the screen it leaves
onUnmounted(() => {
  binding.destroy()
  crossing.destroy()
})
</script>

<template>
  <MCrossing :crossing="crossing" />   <!-- the edge hint, the note, and the guests' cursors -->
</template>
