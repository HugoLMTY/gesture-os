<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { createCommands, attachKeys } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout } from 'mastok/layout'

declare const history2: { undo(): void }
declare const view: { grid: boolean }
// ---8<---
const spec = {                                            // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['undo', 'grid'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', key: 'G' },
  },
}

const host = useTemplateRef('host')
const layout = shallowRef<Layout>()
const os = createCommands({ bindings: () => layout.value?.bindings() ?? {} })
os.command('undo', () => history2.undo())                 // named after its item
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })

let detach: (() => void) | undefined
onMounted(() => {
  layout.value = createLayout(host.value!, spec, { commands: os })
  detach = attachKeys(window, os)
})
onUnmounted(() => { detach?.(); layout.value?.destroy(); os.destroy() })
</script>

<template>
  <div ref="host" style="position: relative; height: 100vh">
    <!-- the dock: a tap on a button runs the command of the same name -->
    <MLayout v-if="layout" :layout="layout" />
  </div>
</template>
