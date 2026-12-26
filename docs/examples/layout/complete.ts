declare const host: HTMLElement
declare const windowEl: HTMLElement          // the Layers window
declare const view3d: { undo(): void; setCentre(x: number, y: number): void; fit(): void }
declare function render(layout: import('gesture-os/layout').Layout): void   // the renderer above
// ---8<---
import { checkLayout, createLayout, layoutCommands, layoutKeepOut, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'
import { createPanels, localStorageStore } from 'gesture-os/panels'

const spec = {                                                        // layout.json
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'views', '|', 'layers'] },
    right: { kind: 'rail', fit: 'end', items: ['undo', 'redo'], narrow: { items: ['undo'] } },
    viewbar: { kind: 'strip', items: ['fit'] },
    float: { kind: 'panels', items: ['layers'] },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select', key: 'V' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit', key: 'F' },
    layers: { type: 'panel', icon: 'layers', label: 'Layers' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo', key: 'Mod+Shift+Z', when: 'canRedo' },
  },
}
const { errors, warnings } = checkLayout(spec)                        // also worth a test
if (errors.length) throw new Error(errors.join('\n'))
warnings.forEach((w) => console.warn(w))

const app = { canUndo: true, canRedo: false }
let layout: Layout | undefined

const os = createCommands({
  state: () => ({ ...app, ...layout?.layoutState() }),
  bindings: () => resolveBindings(layout?.bindings(), LAYOUT_BINDINGS, { 'layout:focus': ['key:F6'] }),
})

const zoneRects = layoutKeepOut(() => layout)
let reading = false
const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  keepOut: (box) => {
    if (reading) return []
    reading = true
    try { return zoneRects(box) } finally { reading = false }
  },
})
panels.setHost(host)
panels.define({ id: 'layers', width: 220, defaultPosition: { anchor: 'top-left', x: 8, y: 8 } })
  .mount({ root: windowEl })

layout = createLayout(host, spec, {
  commands: os,
  panels,
  state: () => app,
  actions: {
    undo: () => { view3d.undo(); app.canRedo = true; layout?.refresh(); return true },
    fit: () => { view3d.fit(); return true },
  },
})
layoutCommands(layout, os)
attachKeys(window, os)

const KEY = 'app.layout.v1'
try {
  layout.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
} catch { /* unreadable: keep the layout as written */ }
layout.subscribe(() => localStorage.setItem(KEY, JSON.stringify(layout!.snapshot())))

layout.subscribeInsets(({ top, right, bottom, left }) => view3d.setCentre((left - right) / 2, (top - bottom) / 2))
render(layout)
