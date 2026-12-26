<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout, MLayoutItem } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['move', 'views', '|', 'grid'] },
    viewbar: { kind: 'strip', items: ['fit'] },
  },
  items: {
    move: { type: 'tool', icon: 'move', label: 'Move' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit' },
  },
}
const zoom = ref(1)
const grid = ref(true)

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  const made = createLayout(host.value!, spec, { actions: { fit: () => { zoom.value = 1; return true } } })
  made.commands.toggle('grid', { get: () => grid.value, set: (v) => { grid.value = v } })
  made.setTool('bottom', 'views')
  layout.value = made
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <MLayout v-if="layout" :layout="layout">
      <!-- a strip shows what you put in its slot: your controls, and its items if you want them -->
      <template #strip-viewbar="{ zone }">
        <div style="display: flex; align-items: center; gap: 8px">
          <input v-model.number="zoom" type="range" min="0.5" max="2" step="0.1" aria-label="Zoom">
          <template v-for="entry in zone.entries">
            <MLayoutItem v-if="entry.type === 'item'" :key="entry.item.id" :item="entry.item" :zone="zone.id" />
          </template>
        </div>
      </template>
    </MLayout>
  </div>
</template>
