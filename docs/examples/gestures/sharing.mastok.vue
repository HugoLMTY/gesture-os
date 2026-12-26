<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
declare function select(x: number, y: number): void
declare function remove(id: string): void
declare const files: { id: string; name: string }[]
// ---8<---
import { attach, createGestures } from 'gesture-os'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const gestures = createGestures()                // one press at a time for both
const canvas = useTemplateRef('canvas')
let detach = () => {}
onMounted(() => { detach = attach(canvas.value!, gestures) })
onBeforeUnmount(() => { detach(); gestures.destroy() })

gestures.on('tap', (e) => {
  if (!canvas.value?.contains(e.target as Node)) return false
  select(e.x, e.y)
  return true
}, { id: 'canvas.select', label: 'Select' })

const dropped = (e: MDragEvent) => remove((e.source as { id: string }).id)
</script>

<template>
  <div ref="canvas" style="height: 320px; touch-action: none" />

  <MDrag :gestures="gestures" @drop="dropped">
    <ul>
      <li v-for="file in files" :key="file.id" v-drag-source="{ id: file.id }">{{ file.name }}</li>
    </ul>
    <div v-drop-target="{ id: 'bin' }">Bin</div>
  </MDrag>
</template>
