declare const host: HTMLElement
declare const menuEl: HTMLElement
declare function draw(layout: Layout, host: HTMLElement, menuEl: HTMLElement): void   // the drawing of the first example
// ---8<---
import { createLayout, type Layout } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'

const spec = {
  version: 1,
  zones: { bar: { kind: 'menubar', items: ['file'] } },
  items: {
    file: { type: 'menu', label: 'File', key: 'Alt+F', items: ['save', 'export'] },   // Alt+F opens it
    save: { type: 'action', label: 'Save', key: 'Mod+S' },                            // Mod+S saves, menu closed
    export: { type: 'action', label: 'Export', key: 'Mod+E' },
  },
}

let layout: Layout | undefined
const os = createCommands({ bindings: () => resolveBindings(layout?.bindings()) })   // read at each key press
layout = createLayout(host, spec, {
  commands: os,
  actions: { save: () => { console.log('saved'); return true }, export: () => { console.log('exported'); return true } },
})
attachKeys(window, os)
draw(layout, host, menuEl)
