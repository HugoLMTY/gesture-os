import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { appCommands } from 'gesture-os/apps'

const os = createCommands({
  bindings: { 'app.home': ['key:Escape'], 'app.next': ['key:Alt+ArrowRight'], 'app.switcher': ['key:F2'] },  // none are added for you
})
const off = appCommands(apps, os, {
  always: ['key:Escape'],        // taken even when the application in front claims it: the way out
  choice: true,                  // the choice app.front: `home` and the registered ids
})
attachKeys(window, os)

os.run('app.open', { id: 'clock' })
export const stop = () => off()
