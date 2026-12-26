<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Insets, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['pen'] },
    right: { kind: 'rail', items: ['undo'] },
  },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
  },
}
const covered = ref<Insets>({ top: 0, right: 0, bottom: 0, left: 0 })

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <!-- the view stays centred in the free area -->
    <div
      style="position: absolute; display: grid; place-items: center"
      :style="{ top: `${covered.top}px`, right: `${covered.right}px`, bottom: `${covered.bottom}px`, left: `${covered.left}px` }"
    >
      Your view
    </div>
    <MLayout v-if="layout" :layout="layout" @insets="covered = $event" />
  </div>
</template>
