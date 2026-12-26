import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
// ---8<---
import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'music' }],
  config: { idleMs: 60_000 },
  apps,                                 // the wait stops while an application is in front, and restarts when it leaves
})

pages.setApps(null)                     // unplug the applications; setApps(apps) plugs them back
pages.configure({ idleInApp: true })    // or go back to the idle page even under an application
