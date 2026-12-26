declare const hostEl: HTMLElement                       // <div id="apps">, with a size
// ---8<---
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })            // an application's box is its own element's
createAppStage(hostEl, apps)                            // the stage makes one element per open application

apps.register({
  id: 'clock',
  name: 'Clock',
  mount(el) {
    const timer = setInterval(() => (el.textContent = new Date().toLocaleTimeString()), 1000)
    return { unmount: () => clearInterval(timer) }      // the only required hook
  },
})

apps.open('clock')
