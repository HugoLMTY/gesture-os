import type { AppDefinition } from 'gesture-os/apps'
declare const game: AppDefinition        // { id: 'game', … }
declare const settingsApp: AppDefinition // { id: 'settings', … }
declare const hostEl: HTMLElement
// ---8<---
import { createApps, createAppStage, resolveProfile } from 'gesture-os/apps'

const apps = createApps({ profile: resolveProfile('kiosk', { kiosk: 'game' }) })
createAppStage(hostEl, apps)
apps.register(game)                  // the base: opened at once
apps.register(settingsApp)

await apps.open('settings')          // over the base, which is paused and stays mounted
apps.home()                          // closes `settings`: the base is in front again
await apps.close('game')             // false: refused, reason `kiosk`
