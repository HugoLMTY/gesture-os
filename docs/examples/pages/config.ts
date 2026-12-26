declare const appFile: unknown                          // parsed JSON: { "pages": { "idleMs": 60000 } }
declare const userSettings: unknown                     // { "pages": { "loop": false } }
declare const loopSwitch: HTMLInputElement
declare function warn(message: string): void
// ---8<---
import { checkPagesConfig, createPages, resolvePagesConfig } from 'gesture-os/pages'

for (const message of checkPagesConfig(userSettings)) warn(message)    // unknown keys, bad values

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'music' }],
  config: resolvePagesConfig(appFile, userSettings),     // defaults < app < user, always complete
})

// `pages.config` is frozen: change it with `configure`
loopSwitch.onchange = () => pages.configure({ loop: loopSwitch.checked })

pages.on('config', ({ config, changed }) => {
  if (changed.includes('loop')) loopSwitch.checked = config.loop
})
