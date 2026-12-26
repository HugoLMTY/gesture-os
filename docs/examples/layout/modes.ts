declare const host: HTMLElement
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'pen', 'export'], narrow: { items: ['select', 'pen'] } },
    right: { kind: 'rail', items: ['undo'], narrow: false },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    export: { type: 'action', icon: 'download', label: 'Export' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
    play: { type: 'action', icon: 'play', label: 'Play' },
  },
  modes: { preview: { bottom: ['play'], right: null } },   // replaces items; null hides the zone
}

const layout = createLayout(host, spec)     // measures the host and sets `narrow` itself

layout.setMode('preview')
layout.setMode(null)                        // back to the zones as written
