<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { providePanels } from 'gesture-os/panels/vue'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['layers'] },
    drawer: {
      kind: 'sheet', items: ['layers'],
      detents: ['header', { share: 0.5, header: 90 }, 'content'],
      detent: 1, detentMax: 0.9,
    },
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}
const panels = providePanels({ autosave: false })
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  panels.setHost(host.value)
  layout.value = createLayout(host.value!, spec, { panels })
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 420px">
    <MLayout v-if="layout" :layout="layout">
      <template #panel-layers>Your layer list</template>
      <!-- optional: your own header row instead of the icon, title and close button -->
      <template #sheet-header-layers="{ titleId, close }">
        <strong :id="titleId">Layers</strong>
        <button @click="close">Done</button>
      </template>
    </MLayout>
  </div>
</template>
