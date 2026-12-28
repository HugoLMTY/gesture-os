<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout, MLayoutMark } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['pen', 'rubber', 'undo'], accepts: true } },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    rubber: { type: 'tool', icon: 'eraser', label: 'Rubber' },
    undo: { type: 'action', icon: 'undo', label: 'Undo' },
  },
}

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec, { actions: { undo: () => true } }) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 180px">
    <template v-if="layout">
      <!-- `arrange`: marks are picked up, moved, and removed when dragged out of the dock -->
      <MLayout :layout="layout" arrange />
      <!-- the two sources of new marks: drag one into the dock, or press it -->
      <div style="position: relative; display: flex; gap: 8px; padding: 10px">
        <MLayoutMark mark="separator" :layout="layout" />
        <MLayoutMark mark="spacer" :layout="layout" />
      </div>
    </template>
  </div>
</template>
