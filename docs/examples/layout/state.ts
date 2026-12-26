declare const host: HTMLElement
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { right: { kind: 'rail', items: ['undo', 'trash', 'admin'] } },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo', badge: 'steps' },
    trash: { type: 'action', icon: 'trash-2', label: 'Empty', activeLabel: 'Sure?', confirm: true },
    admin: { type: 'action', icon: 'shield', label: 'Admin', show: 'isAdmin', modified: 'dirty' },
  },
}
const app = { canUndo: false, steps: 0, isAdmin: false, dirty: false }

const layout = createLayout(host, spec, {
  state: () => app,                     // called at each read: return the current values
  actions: { trash: () => { console.log('emptied'); return true } },
})

// Nothing watches a plain object: say when it changed.
app.canUndo = true
app.steps = 3
layout.refresh()
