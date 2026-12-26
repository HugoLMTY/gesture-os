declare const hostEl: HTMLElement
declare function startClock(el: HTMLElement): { stop(): void }
// ---8<---
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })
createAppStage(hostEl, apps)                            // the stage makes one element per open application

apps.register({
  id: 'clock',
  name: 'Clock',
  mount(el) {
    const clock = startClock(el)
    return { unmount: () => clock.stop() }
  },
})

apps.open('clock')
