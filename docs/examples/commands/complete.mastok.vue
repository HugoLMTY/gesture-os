<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import {
  createGestures, attach, createCommands, attachKeys, resolveBindings, checkBindings,
  type BindingsLayer, type CommandsSnapshot,
} from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MLayout, MContextMenu } from 'mastok/layout'

declare const appFile: { bindings?: BindingsLayer }
declare const view: { zoom: number; grid: boolean; orbit(dx: number, dy: number): void; redraw(): void }
declare const history2: { undo(): void; redo(): void; push(entry: unknown): void }
// ---8<---
const defaults: BindingsLayer = {
  orbit: ['mouse:drag', 'touch:drag'],
  undo: ['key:Mod+Z', 'touch2:tap'],
  redo: ['key:Mod+Shift+Z', 'touch3:tap'],
  menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  zoom: [{ trigger: 'mouse:Alt+drag', map: 'y', gain: 3 }, { trigger: 'key:+', step: 0.25 }, { trigger: 'key:-', step: -0.25 }],
}
const spec = {                                            // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['undo', 'redo', '|', 'grid'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z' },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', key: 'G' },
  },
  menus: { '*': { items: ['undo', 'redo', '|', 'grid'] } },  // `menu` opens it
}
const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T } catch { return fallback }
}
const user = read<BindingsLayer>('bindings', {})
for (const warning of checkBindings(user)) console.warn(warning)

const host = useTemplateRef('host')
const canvas = useTemplateRef('canvas')
const layout = shallowRef<Layout>()
const gestures = createGestures()
const os = createCommands({
  gestures,
  bindings: () => resolveBindings(layout.value?.bindings(), defaults, appFile.bindings, user),
})

os.command('orbit', { start: () => true, move: (e) => view.orbit(e.gesture!.dx, e.gesture!.dy) })
os.command('undo', () => history2.undo(), { label: 'Undo' })
os.command('redo', () => history2.redo(), { label: 'Redo' })
os.value('zoom', {
  range: [0.5, 4], snap: [1], smooth: 80, label: 'Zoom',
  get: () => view.zoom,
  set: (v) => { view.zoom = v; view.redraw() },
  commit: (from, to) => history2.push({ zoom: [from, to] }),
})
os.toggle('grid', { label: 'Grid', get: () => view.grid, set: (v) => { view.grid = v; view.redraw() } })
os.restore(read<Partial<CommandsSnapshot>>('view', {}))
os.watch('*', () => localStorage.setItem('view', JSON.stringify(os.snapshot())))

const off: (() => void)[] = []
onMounted(() => {
  layout.value = createLayout(host.value!, spec, { commands: os })
  off.push(attach(canvas.value!, gestures), attachKeys(window, os))
})
onUnmounted(() => {
  off.forEach((undo) => undo())
  layout.value?.destroy()
  os.destroy()
  gestures.destroy()
})
</script>

<template>
  <div ref="host" style="position: relative; height: 100vh">
    <div ref="canvas" style="position: absolute; inset: 0; touch-action: none" />
    <template v-if="layout">
      <MLayout :layout="layout" />
      <MContextMenu :layout="layout" />
    </template>
  </div>
</template>
