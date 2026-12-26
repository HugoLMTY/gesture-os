// ---8<---
import { createPanels, layeredStore, localStorageStore, type PanelStore } from 'gesture-os/panels'

const server: PanelStore = {
  async load(scope) {
    const res = await fetch(`/layouts/${scope}`)
    if (!res.ok) throw new Error(`load: ${res.status}`)     // the local copy is used instead
    return res.json()
  },
  async save(scope, changed) {                              // only the panels that changed
    const res = await fetch(`/layouts/${scope}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(changed),
    })
    return res.ok ? 'saved' : 'offline'                     // 'offline': sent again later
  },
}

const panels = createPanels({
  store: layeredStore(localStorageStore('app.panels.v1'), server),
})
