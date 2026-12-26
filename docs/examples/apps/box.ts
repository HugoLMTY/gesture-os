import type { Apps } from 'gesture-os/apps'
declare const apps: Apps                // made with `createApps({ box: elementBox })`
// ---8<---
apps.register({
  id: 'map',
  name: 'Map',
  mount(el, ctx) {
    // the box of this application's element, never the window's
    const draw = () => (el.textContent = ctx.box().landscape ? 'wide' : 'tall')
    draw()
    return {
      resize: draw,                     // called only when the box changed
      unmount: () => (el.textContent = ''),
    }
  },
})
