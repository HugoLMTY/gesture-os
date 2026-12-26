// ---8<---
// main.ts or App.vue's setup: the root component, once
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'

const panels = providePanels({ store: localStorageStore('app.panels.v1'), autosave: false })
panels.on('dirty', (dirty) => console.info('unsaved layout', dirty))   // the root uses what is returned
