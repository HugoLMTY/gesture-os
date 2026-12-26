declare const host: HTMLElement
// ---8<---
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {                                          // in an app: layout.json
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['select', 'pen', '|', 'grid'] } },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', active: 'grid' },
  },
}
const app = { grid: false }

const layout = createLayout(host, spec, {
  state: () => app,                                     // read by active / when / show
  actions: { grid: () => { app.grid = !app.grid; layout.refresh(); return true } },
})

// The smallest renderer: redraws every zone at each change.
function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    if (!zone.visible) continue
    const bar = document.createElement('nav')
    bar.dataset.zone = zone.id
    host.append(bar)
    layout.zone(bar, zone.id)                           // measured by the layout
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = document.createElement('button')
      button.textContent = entry.item.label
      button.setAttribute('aria-pressed', String(entry.item.active))
      bar.append(button)
      layout.item(button, entry.item.id, zone.id)       // taps go to actions and layout.on
    }
  }
}
layout.subscribe(render)
render(layout.view())
