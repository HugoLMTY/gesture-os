import type { Home } from 'gesture-os/home'
declare const home: Home                                     // two grid pages, 'main' and 'music'
declare const host: HTMLElement
// ---8<---
import { createHomeStage } from 'gesture-os/home'
import { attachPager } from 'gesture-os/pages'

const stage = createHomeStage(host, home, {
  gap: 12,                                                   // px between tiles, default 8
  tile(el, tile, page) {                                     // fill the element of a tile
    el.textContent = `${tile.ref} on ${page}`
    const timer = setInterval(() => (el.title = new Date().toLocaleTimeString()), 1000)
    return () => clearInterval(timer)                        // run when the element is removed
  },
})

const detach = attachPager(host, home.pages)                 // the stage has no swipe of its own
home.pages.go('music')

stage.tileEl('main', 'clock')?.classList.add('accent')       // also `pageEl(page)`

export function stop() {
  detach()
  stage()                                                    // removes what the stage made
}
