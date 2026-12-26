<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { createPings, type PingPoint, type Presence } from 'gesture-os/presence'
import { MPresence, usePresencePointer } from 'mastok/presence'

declare function centreOn(at: PingPoint): void
// ---8<---
const props = defineProps<{ presence: Presence }>()
const pings = createPings({ presence: props.presence })
onUnmounted(() => pings.destroy())

const board = useTemplateRef('board')
usePresencePointer(props.presence, board)
</script>

<template>
  <div ref="board" style="position: relative; height: 400px">
    <!-- "!", middle click or ⌘/Ctrl click pings; a click on a mark asks to centre on it -->
    <MPresence :presence="props.presence" :pings="pings" @ping-pick="(p) => centreOn(p.at)" />
  </div>
</template>
