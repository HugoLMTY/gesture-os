declare const host: HTMLElement
declare const history2: { undo(): void }
// ---8<---
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {                                          // in an app: layout.json
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['select', 'pen', '|', 'grid', 'undo'] },
  },
  items: {
    select: { type: 'tool', icon: 'mouse-pointer', label: 'Select', key: 'V' },
    pen: { type: 'tool', icon: 'pen', label: 'Pen', key: 'P' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', active: 'grid' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo' },
  },
}

const app = { grid: false, canUndo: true }

const layout = createLayout(host, spec, {
  state: () => app,                                     // read by when / active / show
  lang: 'en',
  actions: {                                            // an action is named after its item
    grid: () => { app.grid = !app.grid; layout.refresh(); return true },
    undo: () => { history2.undo(); return true },
  },
})

// The layout draws nothing: MLayout of mastok does, or a renderer of yours like this one.
function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    if (!zone.visible) continue
    const bar = document.createElement('nav')
    bar.dataset.zone = zone.id
    host.append(bar)
    layout.zone(bar, zone.id)                           // measured: keepOut, insets
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = document.createElement('button')
      button.textContent = entry.item.label
      button.disabled = !entry.item.enabled
      button.setAttribute('aria-pressed', String(entry.item.active))
      bar.append(button)
      layout.item(button, entry.item.id, zone.id)       // tap, hold, doubleTap → actions and layout.on
    }
  }
}
layout.subscribe(render)
render(layout.view())
