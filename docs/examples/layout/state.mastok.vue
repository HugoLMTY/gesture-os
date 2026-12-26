<script setup lang="ts">
import { onMounted, onUnmounted, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', items: ['undo', 'trash', 'admin'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo', badge: 'steps' },
    trash: { type: 'action', icon: 'trash-2', label: 'Empty', activeLabel: 'Sure?', confirm: true },
    admin: { type: 'action', icon: 'shield', label: 'Admin', show: 'isAdmin', modified: 'dirty' },
  },
}
const app = reactive({ canUndo: true, steps: 3, isAdmin: false, dirty: false })

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => {
  layout.value = createLayout(host.value!, spec, {
    state: () => app,
    actions: { trash: () => { app.steps = 0; return true } },
  })
})
watch(app, () => layout.value?.refresh())
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 320px">
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
