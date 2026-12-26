<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { broadcastTransport, createHandoff, createHandoffSpatial } from 'gesture-os/handoff'
import type { Space } from 'gesture-os/space'
import { MSpacePage } from 'mastok/space'

declare const space: Space
// ---8<---
const page = useTemplateRef<HTMLElement>('page')
const transport = broadcastTransport({ name: 'left' })
const handoff = createHandoff({ transport })
const spatial = createHandoffSpatial({
  handoff, transport, device: 'left',
  size: () => ({ width: page.value?.clientWidth ?? 0, height: page.value?.clientHeight ?? 0 }),
})
spatial.place({ x: 0, y: 0, width: 320, height: 200 }, 'left')
spatial.place({ x: 330, y: 0, width: 320, height: 200 }, 'right')
onUnmounted(() => { spatial.destroy(); handoff.destroy() })
</script>

<template>
  <div ref="page" style="height: 600px">
    <!-- each window's bar gets a "Send to…" button, and a drag to an edge sends it -->
    <MSpacePage :space="space" :handoff="handoff" :spatial="spatial" />
  </div>
</template>
