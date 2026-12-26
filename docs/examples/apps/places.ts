import type { AppDefinition, AppEmbed } from 'gesture-os/apps'
declare const embed: AppEmbed                      // the run your host draws in a window or a card
declare const dockEl: HTMLElement                  // where your host puts a zone that left the application
declare function drawDock(el: HTMLElement): void
// ---8<---
export const player: AppDefinition = {
  id: 'player',
  name: 'Player',
  mount(el, ctx) {
    const place = ctx.place('dock')                 // a zone of the application's layout
    const own = el.appendChild(document.createElement('nav'))
    const draw = () => drawDock(place.el ?? own)    // the host's element while the zone is out
    const stop = place.on(draw)                     // told when `el` or `can()` may have changed
    own.onpointerdown = (e) => {
      if (!place.can()) return
      const { x, y, width, height } = own.getBoundingClientRect()
      const grab = place.grab({ at: { x: e.clientX, y: e.clientY }, rect: { x, y, width, height }, pointerId: e.pointerId })
      if (!grab) return                             // with a pointerId, a host that listens to pointers carries it
    }
    draw()
    return { unmount: stop }
  },
}

// the host side
embed.setPlacer({
  can: (zone) => zone === 'dock',
  grab: (zone) => ({ move() {}, drop: () => { embed.place(zone, dockEl); return true }, cancel() {} }),
  home: (zone) => { embed.place(zone, null); return true },
})
