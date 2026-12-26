declare const host: HTMLElement
declare const bar: HTMLElement              // your own element over the view, not a zone
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', fit: 'end', items: ['undo', 'redo', 'layers', 'help'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', keep: true },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    layers: { type: 'action', icon: 'layers', label: 'Layers' },
    help: { type: 'action', icon: 'circle-help', label: 'Help', hideBelow: 500 },
  },
}

const layout = createLayout(host, spec)

// `fit` needs the length of the items, which only the renderer knows.
layout.setItemExtents('right', { undo: 48, redo: 48, layers: 48, help: 48 }, { gap: 8, padding: 24 })

const stop = layout.trackObstacle('bar', bar, { edge: 'bottom' })
console.log(layout.room('right'))           // px left along the rail, null while unknown
stop()
