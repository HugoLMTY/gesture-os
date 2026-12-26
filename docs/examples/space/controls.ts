import type { Space } from 'gesture-os/space'
declare const host: HTMLElement
declare const space: Space
declare function showAppPicker(): void
// ---8<---
import { createSpaceStage, withElement } from 'gesture-os/space'

// a control is an element of the page that you draw: no size, so the stage measures it
space.propose(withElement(space.page, {
  id: 'add', kind: 'control', control: 'add', width: null, height: null,
  at: { to: 'view', corner: 'bottom-left', x: 16, y: 16 },
}))

createSpaceStage(host, space, {
  frame(node, placed) {
    if (placed.element.kind !== 'control' || placed.element.control !== 'add') return
    const button = document.createElement('button')
    button.textContent = 'Add a window'
    button.dataset.gosNoGrab = ''
    button.onclick = showAppPicker
    node.append(button)
  },
})
