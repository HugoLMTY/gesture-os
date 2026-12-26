<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { attach, createCommands, createGestures } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MContextMenu } from 'mastok/layout'

const spec = {
  version: 1,
  zones: {},
  items: {
    copy: { type: 'action', icon: 'copy', label: 'Copy', key: 'Mod+C' },
    remove: { type: 'action', icon: 'trash-2', label: 'Delete {target.name}', activeLabel: 'Sure?', confirm: true },
    lock: { type: 'toggle', icon: 'lock', label: 'Locked', active: 'target.locked' },
  },
  menus: { piece: { label: '{target.name}', items: ['copy', 'lock', '|', 'remove'] } },
}
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()
const gestures = createGestures()
const os = createCommands({ gestures, bindings: { menu: ['mouse:rightClick', 'touch:hold'] } })
let detach = () => {}

onMounted(() => {
  layout.value = createLayout(host.value!, spec, {
    commands: os,
    target: () => ({ type: 'piece', id: 'p1', data: { name: 'Beam', locked: false } }),
    actions: { remove: () => true },
  })
  detach = attach(host.value!, gestures)
})
onUnmounted(() => {
  detach()
  layout.value?.destroy()
  os.destroy()
})
</script>

<template>
  <div ref="host" style="height: 320px">Right click or hold here</div>
  <!-- place, submenus, keyboard and outside press are MContextMenu's -->
  <MContextMenu v-if="layout" :layout="layout" />
</template>
