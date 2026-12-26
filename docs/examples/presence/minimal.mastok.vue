<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { broadcastTransport, createPresence } from 'gesture-os/presence'
import { MPresence, MPresenceAvatars, usePresencePointer } from 'mastok/presence'
// ---8<---
const transport = broadcastTransport({ name: 'Desk' })
const presence = createPresence({ transport, session: 'project-42', name: 'Ann' })
onUnmounted(() => { presence.destroy(); transport.close() })

const board = useTemplateRef('board')
usePresencePointer(presence, board)                     // publishes my pointer, 0..1 of the element
</script>

<template>
  <MPresenceAvatars :presence="presence" />
  <div ref="board" style="position: relative; height: 400px">
    <MPresence :presence="presence" />                   <!-- cursors and the follow banner -->
  </div>
</template>
