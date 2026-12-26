import type { Panels } from 'gesture-os/panels'
declare const panels: Panels
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { panelCommands } from 'gesture-os/panels'

const os = createCommands({
  bindings: {                                               // there are no default ones
    'panel.pin': ['key:Alt+L'],
    'panel.collapse': ['key:Alt+C'],
    'panel.close': ['key:Alt+W'],
  },
})
const unregister = panelCommands(panels, os)                // panelCommands(panels, os, { prefix: 'window' })
attachKeys(window, os)

os.run('panel.open', { id: 'logs' })                        // by id
os.run('panel.collapse')                                    // without one: the panel on top
os.run('panels.save')
