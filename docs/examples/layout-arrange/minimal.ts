declare const host: HTMLElement
declare const pin: HTMLButtonElement
// ---8<---
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['pen', 'file'] },
    right: { kind: 'rail', items: [], accepts: true },      // empty, and the user may fill it
  },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    file: { type: 'menu', icon: 'folder', label: 'File', items: ['export'] },
    export: { type: 'action', icon: 'download', label: 'Export' },
  },
}

const layout = createLayout(host, spec, { actions: { export: () => { console.log('exported'); return true } } })

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = bar.appendChild(document.createElement('button'))
      button.textContent = entry.item.label
      layout.item(button, entry.item.id, zone.id)
    }
  }
  pin.textContent = layout.zoneOf('export') ? 'Unpin Export' : 'Pin Export'
}
layout.subscribe(render)
render(layout.view())

pin.onclick = () => layout.zoneOf('export') ? layout.removeItem('export') : layout.addItem('export', 'right')
