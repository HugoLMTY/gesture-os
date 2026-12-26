import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare function showCard(id: string, picture: string | null): void
// ---8<---
import { createSpace } from 'gesture-os/space'

apps.register({
  id: 'viewer',
  name: 'Viewer',
  gl: true,                                            // counts against profile.contexts
  sizes: { min: { width: 320, height: 240 }, initial: { width: 640, height: 480 } },
  mount(el) {
    const canvas = document.createElement('canvas')
    el.append(canvas)
    return {
      pause() {},                                      // stop your frame loop here
      resume() {},
      thumbnail: () => canvas.toDataURL('image/png'),  // shown once the window is unmounted
      unmount: () => canvas.remove(),
    }
  },
})

const space = createSpace({ apps, profile: 'phone' })
space.on('budget', ({ budget }) => console.log(budget.animated, budget.frozen, budget.unmounted))
space.on('thumbnail', ({ id, thumbnail }) => showCard(id, thumbnail))
void space.captureThumbnail('viewer').then((picture) => showCard('viewer', picture))
