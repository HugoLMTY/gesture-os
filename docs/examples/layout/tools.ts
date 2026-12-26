declare const host: HTMLElement
declare const scene: { grid: boolean; view: string }
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['move', 'views', '|', 'grid', 'top', 'front'] },
    viewbar: { kind: 'strip', items: ['fit', 'reset'] },   // shown while its tool is active
  },
  items: {
    move: { type: 'tool', icon: 'move', label: 'Move' },
    views: { type: 'tool', icon: 'eye', label: 'Views', strip: 'viewbar' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
    top: { type: 'toggle', choice: 'view', option: 'top', icon: 'square', label: 'Top' },
    front: { type: 'toggle', choice: 'view', option: 'front', icon: 'box', label: 'Front' },
    fit: { type: 'action', icon: 'maximize', label: 'Fit' },
    reset: { type: 'action', icon: 'rotate-ccw', label: 'Reset' },
  },
}

const layout = createLayout(host, spec, { actions: { fit: () => true, reset: () => true } })

// A toggle item follows the commands toggle of its name, a `choice` item one value of a choice.
layout.commands.toggle('grid', { get: () => scene.grid, set: (v) => { scene.grid = v } })
layout.commands.choice('view', {
  options: ['top', 'front'],
  get: () => scene.view,
  set: (v) => { scene.view = v },
})

layout.setTool('bottom', 'views')       // the zone that holds the tool, not the strip; null clears
