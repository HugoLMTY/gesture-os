<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { createCursorChat, type Presence } from 'gesture-os/presence'
import { MPresence, usePresencePointer } from 'mastok/presence'
// ---8<---
const props = defineProps<{ presence: Presence }>()
const chat = createCursorChat({ presence: props.presence })
onUnmounted(() => chat.destroy())

const board = useTemplateRef('board')
usePresencePointer(props.presence, board)
</script>

<template>
  <div ref="board" style="position: relative; height: 400px">
    <MPresence :presence="props.presence" :chat="chat" />   <!-- others' bubbles, and my input on "/" -->
  </div>
</template>
