declare const host: HTMLElement
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    top: { kind: 'dock', side: 'top', label: 'File', items: ['open', 'save'] },
    right: { kind: 'rail', items: [['undo', 'redo'], '|', 'help'] },   // an array is a group
    left: { kind: 'launcher', items: ['chat', 'map'], collapsed: true },
  },
  items: {
    open: { type: 'action', icon: 'folder-open', label: 'Open' },
    save: { type: 'action', icon: 'save', label: 'Save' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
    redo: { type: 'action', icon: 'redo-2', label: 'Redo' },
    help: { type: 'action', icon: 'circle-help', label: 'Help' },
    chat: { type: 'panel', icon: 'message-circle', label: 'Chat' },
    map: { type: 'panel', icon: 'map', label: 'Map' },
  },
}

const layout = createLayout(host, spec)

layout.toggleCollapsed('left')            // what the launcher's button calls
layout.setCollapsed('left', true)
