<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['select', 'pen', '|', 'grid'] } },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', active: 'grid' },
  },
}
const app = { grid: false }

// Icons come from your own set. With Lucide, `import * as lucide from '@lucide/vue'` and give MLayout
// :icons="(name) => lucide[pascalCase(name)]". Without it each tile shows initials.

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  const made = createLayout(host.value!, spec, {
    state: () => app,
    actions: { grid: () => { app.grid = !app.grid; made.refresh(); return true } },
  })
  layout.value = made
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
