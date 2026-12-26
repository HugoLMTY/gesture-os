declare const appFile: unknown          // parsed JSON: { "maxAlive": 6, "grid": { "columns": 10 } }
declare function warn(message: string): void
declare const phoneQuery: MediaQueryList
// ---8<---
import { checkProfile, createApps, resolveProfile } from 'gesture-os/apps'

for (const message of checkProfile(appFile)) warn(message)

const screen = () => resolveProfile(phoneQuery.matches ? 'phone' : 'tablet', appFile)   // base, then layers
const apps = createApps({ profile: screen() })

phoneQuery.onchange = () => apps.setProfile(screen())                                   // live
apps.on('profile', (profile) => console.log(profile.id, profile.maxAlive))
