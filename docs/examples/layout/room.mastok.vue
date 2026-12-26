<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', fit: 'end', items: ['undo', 'redo', 'layers', 'help'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    layers: { type: 'action', icon: 'layers', label: 'Layers' },
    help: { type: 'action', icon: 'circle-help', label: 'Help' },
  },
}
const height = ref(360)

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <input v-model.number="height" type="range" min="120" max="360" aria-label="Height of the view">
  <!-- MLayoutRail measures its items: shorten the view and the last ones leave -->
  <div ref="host" :style="{ position: 'relative', height: `${height}px` }">
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
