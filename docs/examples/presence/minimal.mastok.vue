<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { createPresence } from 'gesture-os/presence'
import type { Transport } from 'gesture-os/transport'
import { MPresence, MPresenceAvatars, usePresencePointer } from 'mastok/presence'

const props = defineProps<{ transport: Transport }>()
const presence = createPresence({ transport: props.transport, session: 'project-42', name: 'Ann' })
onUnmounted(() => presence.destroy())

const board = useTemplateRef('board')
usePresencePointer(presence, board)                     // publishes my pointer, 0..1 of the element
</script>

<template>
  <MPresenceAvatars :presence="presence" />
  <div ref="board" style="position: relative; height: 400px">
    <MPresence :presence="presence" />                   <!-- the others' cursors -->
  </div>
</template>
