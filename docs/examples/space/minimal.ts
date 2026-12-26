declare const host: HTMLElement
// ---8<---
import { createApps } from 'gesture-os/apps'
import { createSpace, createSpaceStage } from 'gesture-os/space'

const apps = createApps()
apps.register({
  id: 'notes',
  name: 'Notes',
  mount(el) {
    el.innerHTML = '<textarea aria-label="Notes"></textarea>'
    return { unmount: () => { el.textContent = '' } }
  },
})

const space = createSpace({
  apps,
  page: {
    v: 1,
    elements: [
      { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 240,
        at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    ],
  },
})

createSpaceStage(host, space)                          // one div per element; follows the size of host
space.on('commit', ({ page }) => space.setPage(page))  // apply what is proposed: nothing changes by itself
