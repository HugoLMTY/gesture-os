declare const host: HTMLElement
declare const addSeparator: HTMLButtonElement
declare const addSpacer: HTMLButtonElement
// ---8<---
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['pen', 'rubber', 'undo'], accepts: true } },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    rubber: { type: 'tool', icon: 'eraser', label: 'Rubber' },
    undo: { type: 'action', icon: 'undo', label: 'Undo' },
  },
}

const layout = createLayout(host, spec, { actions: { undo: () => true } })

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type === 'item') {
        const button = bar.appendChild(document.createElement('button'))
        button.textContent = entry.item.label
        layout.item(button, entry.item.id, zone.id)
      } else if (entry.type === 'separator' || entry.type === 'spacer') {
        const mark = bar.appendChild(document.createElement('button'))
        mark.dataset.mark = entry.type                       // style a line, or a gap with flex: 1
        mark.setAttribute('aria-label', `Remove the ${entry.type}`)
        mark.onclick = () => layout.removeMark(zone.id, entry.at!)   // a zone's entry always has its `at`
      }
    }
  }
  addSeparator.disabled = !layout.canPlaceMark('separator', 'bottom')
  addSpacer.disabled = !layout.canPlaceMark('spacer', 'bottom')
}
layout.subscribe(render)
render(layout.view())

addSeparator.onclick = () => layout.addMark('separator', 'bottom', 2)   // before the third ref of the list
addSpacer.onclick = () => layout.addMark('spacer', 'bottom', 1)         // pushes what follows to the far end
