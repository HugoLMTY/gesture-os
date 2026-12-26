import type { Commands } from 'gesture-os'
import type { Panels } from 'gesture-os/panels'
import type { Pages } from 'gesture-os/pages'
import type { Apps } from 'gesture-os/apps'
declare const os: Commands
declare const panels: Panels
declare const pages: Pages
declare const apps: Apps<unknown>
// ---8<---
import { panelCommands } from 'gesture-os/panels'
import { pageCommands } from 'gesture-os/pages'
import { appCommands } from 'gesture-os/apps'

const off = [
  panelCommands(panels, os),                  // panel.pin, panel.toggle… and the value panel.opacity
  pageCommands(pages, os),                    // pages.next, pages.prev, pages.go
  appCommands(apps, os),                      // app.open, app.close, app.home, app.switcher…
]

// they register no binding: add yours, such as "pages.next": ["key:ArrowRight", "hand:flick"]
os.run('pages.go', { id: 'media' })
os.run('panel.collapse', { id: 'tools' })

off.forEach((undo) => undo())                 // each helper returns its own undo
