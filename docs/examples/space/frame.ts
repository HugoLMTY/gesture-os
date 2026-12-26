import type { Space } from 'gesture-os/space'
declare const host: HTMLElement
declare const space: Space
// ---8<---
import { createSpaceStage } from 'gesture-os/space'

createSpaceStage(host, space, {
  // once per node: draw the frame, return the element that receives the application
  frame(node, placed) {
    if (placed.element.kind !== 'window') return
    const { id, app } = placed.element
    const bar = document.createElement('div')
    bar.className = 'bar'
    bar.textContent = space.apps?.get(app)?.name ?? app

    const close = document.createElement('button')
    close.textContent = 'Close'
    close.dataset.gosNoGrab = ''                        // a press here does not move the window
    close.onclick = () => space.close(id)
    bar.append(close)

    const body = document.createElement('div')
    body.className = 'body'
    node.append(bar, body)
    return body
  },
  // at every pass, after the data-gos-* attributes are written
  update(node, placed) {
    node.classList.toggle('maximised', placed.element.kind === 'window' && placed.element.max === true)
  },
})
