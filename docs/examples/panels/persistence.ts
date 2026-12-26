declare const mapId: string
declare const saveButton: HTMLButtonElement
declare const revertButton: HTMLButtonElement
declare const status: HTMLElement
// ---8<---
import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({
  store: localStorageStore('app.panels.v1'),
  scope: `map:${mapId}`,                                    // one layout per map. Default 'default'
  autosave: false,                                          // the default, true, saves after each gesture
})

panels.on('dirty', (dirty) => {
  saveButton.disabled = !dirty
  revertButton.disabled = !dirty
})
saveButton.onclick = async () => {
  const outcome = await panels.save()                       // 'saved' | 'offline' | 'nothing'
  if (outcome === 'offline') status.textContent = 'The layout could not be saved'
}
revertButton.onclick = () => panels.revert()                // back to the saved layout
await panels.ready                                          // the store has answered, or failed
