import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const card: HTMLElement
declare const backdrop: HTMLElement
declare const preview: HTMLImageElement
// ---8<---
import { createAppStage } from 'gesture-os/apps'

// one embed, its element given by hand
const small = apps.embed('clock', 'card', { role: 'page' })     // run `clock@card`
const ready = new Promise<void>((resolve) => {                  // the mount is asynchronous
  const off = apps.on('state', ({ run, state }) => {
    if (run === small.run && state === 'active') { off(); resolve() }
  })
})
small.attach(card)                                              // mounted, `paused`
small.setActive(true)                                           // `active`; several embeds can be

// or a stage per role, which gives each embed of that role its element
createAppStage(backdrop, apps, { role: 'backdrop' })
apps.embed('clock', 'wall', { role: 'backdrop', state: { dim: true } }).setActive(true)

await ready                                                     // before that, there is nothing to capture
const shot = await small.capture()                              // a thumbnail now, else the last kept, else null
if (shot) preview.src = shot
small.suspend()                                                 // unmounted, state and thumbnail kept
small.wake()
small.stop()                                                    // gone
