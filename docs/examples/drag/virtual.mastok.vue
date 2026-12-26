<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
declare function move(id: string, into: string): void
declare const tracker: { on(fn: (at: { x: number; y: number; closed: boolean }) => void): () => void }
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const gestures = createGestures()
const hand = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })
const stop = tracker.on(({ x, y, closed }) => {
  hand.move(x, y)
  if (closed) hand.down()
  else hand.up()
})
onBeforeUnmount(() => { stop(); gestures.destroy() })

const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
</script>

<template>
  <!-- MDrag attaches its own root too: a mouse and a finger still work -->
  <MDrag :gestures="gestures" @drop="drop">
    <p v-drag-source="'rose'">rose</p>
    <p v-drop-target="'lessons'">lessons</p>
  </MDrag>
</template>
