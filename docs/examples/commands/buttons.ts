declare const host: HTMLElement
declare const undoButton: HTMLElement
declare const gridButton: HTMLElement
declare const history2: { undo(): void }
declare const view: { grid: boolean }
// ---8<---
import { createCommands, attachKeys } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'

const spec = {                                            // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['undo', 'grid'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', key: 'G' },
  },
}

let layout: Layout | undefined
const os = createCommands({ bindings: () => layout?.bindings() ?? {} })   // the items' keys
os.command('undo', () => history2.undo())                                 // named after its item
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })

layout = createLayout(host, spec, { commands: os })
layout.item(undoButton, 'undo')                           // your own elements: a tap runs the command
layout.item(gridButton, 'grid')
attachKeys(window, os)
