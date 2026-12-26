declare const viewport: HTMLElement
declare const track: HTMLElement
// ---8<---
import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }],
  config: { idleMs: 60_000, idlePage: 'home' },         // back to the home page after a minute without input
})

const detach = attachPager(viewport, pages)             // drag with a mouse, a finger, a pen

const render = () => {
  const x = -(pages.index + pages.drag.offset) * 100    // the track follows the finger while dragging
  track.style.transform = `translateX(${x}%)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
}
pages.on('change', render)
pages.on('drag', render)

pages.next()
pages.go('photos')
