<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {
    top: { kind: 'dock', side: 'top', label: 'File', items: ['open', 'save'] },
    right: { kind: 'rail', items: [['undo', 'redo'], '|', 'help'] },
    left: { kind: 'launcher', items: ['chat', 'map'] },
  },
  items: {
    open: { type: 'action', icon: 'folder-open', label: 'Open' },
    save: { type: 'action', icon: 'save', label: 'Save' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    help: { type: 'action', icon: 'circle-help', label: 'Help' },
    chat: { type: 'panel', icon: 'message-circle', label: 'Chat' },
    map: { type: 'panel', icon: 'map', label: 'Map' },
  },
}

const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

onMounted(() => { layout.value = createLayout(host.value!, spec) })
onUnmounted(() => layout.value?.destroy())
</script>

<template>
  <div ref="host" style="position: relative; height: 360px">
    <MLayout v-if="layout" :layout="layout" rail-top="64px" />
  </div>
</template>
