// ---8<---
import { createLayoutCore } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['undo'] },
    right: { kind: 'rail', items: ['help'] },
  },
  items: {
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo' },
    help: { type: 'action', icon: 'circle-help', label: 'Help', hideBelow: 500 },
  },
}

const state = { canUndo: false }
const layout = createLayoutCore(spec, { state: () => state })
console.log(layout.emit('undo', 'tap'))        // false: disabled, nothing is emitted

state.canUndo = true
layout.refresh()
layout.on('undo:tap', () => { console.log('undone') })
console.log(layout.emit('undo', 'tap'))        // 'undone', then true

// without a DOM, give the sizes yourself
layout.setHostSize(1000, 800)
layout.setZoneRect('bottom', { x: 300, y: 720, width: 400, height: 64 })
layout.setZoneRect('right', { x: 930, y: 200, width: 62, height: 300 })
console.log(layout.insets())                   // { top: 0, right: 70, bottom: 80, left: 0 }
