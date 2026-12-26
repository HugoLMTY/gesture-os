<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, layoutKeepOut, type Layout } from 'gesture-os/layout'
import { providePanels } from 'gesture-os/panels/vue'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    right: { kind: 'rail', items: ['layers'] },
    float: { kind: 'panels', items: ['layers'], narrow: { kind: 'sheet' } },
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

const zones = layoutKeepOut(() => layout.value)
let reading = false
const panels = providePanels({
  autosave: false,
  keepOut: (box) => {
    if (reading) return []
    reading = true
    try { return zones(box) } finally { reading = false }
  },
})

onMounted(() => {
  panels.setHost(host.value)                 // MLayoutPanels does not give the windows their host
  layout.value = createLayout(host.value!, spec, { panels })
})
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 420px">
    <MLayout v-if="layout" :layout="layout" :panel-defaults="{ width: 220 }">
      <template #panel-layers>Your layer list</template>
    </MLayout>
  </div>
</template>
