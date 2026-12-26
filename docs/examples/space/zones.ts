import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
// ---8<---
apps.register({
  id: 'editor',
  name: 'Editor',
  mount(el, ctx) {
    const tools = document.createElement('div')
    const handle = document.createElement('span')
    handle.textContent = 'Tools'
    tools.append(handle)
    el.append(tools)

    const place = ctx.place('tools')                   // the zone's name
    const show = () => {
      (place.el ?? el).append(tools)                   // taken out, or back
      // In the window a press here is the application's; once out, the stage moves the zone by the handle
      tools.toggleAttribute('data-gos-no-grab', !place.out)
      handle.toggleAttribute('data-gos-handle', place.out)
    }
    show()
    const off = place.on(show)

    handle.addEventListener('pointerdown', (e) => {
      if (place.out || !place.can()) return            // once out, the stage handles the press
      place.grab({ at: { x: e.clientX, y: e.clientY }, rect: tools.getBoundingClientRect(), pointerId: e.pointerId })
    })
    return { unmount: () => { off(); tools.remove() } }
  },
})
