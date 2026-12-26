<script setup lang="ts">
import { onMounted, onUnmounted, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import { attach, attachKeys, createCommands, createGestures, resolveBindings } from 'gesture-os'
import { checkLayout, createLayout, layoutCommands, layoutKeepOut, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MContextMenu, MLayout, MLayoutItem } from 'mastok/layout'

const spec = {                                                        // layout.json
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'views', '|', 'layers'] },
    right: { kind: 'rail', fit: 'end', items: ['undo', 'redo'], narrow: { items: ['undo'] } },
    viewbar: { kind: 'strip', items: ['fit'] },
    float: { kind: 'panels', items: ['layers'], narrow: { kind: 'sheet' } },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select', key: 'V' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit', key: 'F' },
    layers: { type: 'panel', icon: 'layers', label: 'Layers' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo', key: 'Mod+Shift+Z', when: 'canRedo' },
  },
  menus: { '*': ['fit', '|', 'undo', 'redo'] },
}
const { errors } = checkLayout(spec)
if (errors.length) throw new Error(errors.join('\n'))

const app = reactive({ canUndo: true, canRedo: false, zoom: 1 })
const host = useTemplateRef<HTMLElement>('host')
const layout = shallowRef<Layout>()

const gestures = createGestures()
const os = createCommands({
  gestures,
  state: () => ({ ...app, ...layout.value?.layoutState() }),
  bindings: () => resolveBindings(layout.value?.bindings(), LAYOUT_BINDINGS, {
    'layout:focus': ['key:F6'],
    menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  }),
})

const zoneRects = layoutKeepOut(() => layout.value)
let reading = false
const panels = providePanels({
  store: localStorageStore('app.panels.v1'),
  keepOut: (box) => {
    if (reading) return []
    reading = true
    try { return zoneRects(box) } finally { reading = false }
  },
})

const KEY = 'app.layout.v1'
let detach: Array<() => void> = []

onMounted(() => {
  panels.setHost(host.value)
  const made = createLayout(host.value!, spec, {
    commands: os,
    panels,
    state: () => app,
    actions: {
      undo: () => { app.canRedo = true; return true },
      fit: () => { app.zoom = 1; return true },
    },
  })
  try {
    made.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch { /* unreadable: keep the layout as written */ }
  made.subscribe(() => localStorage.setItem(KEY, JSON.stringify(made.snapshot())))
  layout.value = made

  detach = [attach(host.value!.querySelector<HTMLElement>('.view')!, gestures), attachKeys(window, os), layoutCommands(made, os)]
})
watch(app, () => layout.value?.refresh())
onUnmounted(() => {
  detach.forEach((off) => off())
  layout.value?.destroy()
  os.destroy()
})
</script>

<template>
  <div ref="host" style="position: relative; height: 480px; overflow: hidden">
    <div class="view" style="position: absolute; inset: 0">Your view, zoom {{ app.zoom }}</div>
    <template v-if="layout">
      <MLayout :layout="layout" :panel-defaults="{ width: 220 }">
        <!-- MLayout's strip draws only its slot -->
        <template #strip-viewbar="{ zone }">
          <template v-for="entry in zone.entries">
            <MLayoutItem v-if="entry.type === 'item'" :key="entry.item.id" :item="entry.item" :zone="zone.id" />
          </template>
        </template>
        <template #panel-layers>Your layer list</template>
      </MLayout>
      <MContextMenu :layout="layout" />
    </template>
  </div>
</template>
