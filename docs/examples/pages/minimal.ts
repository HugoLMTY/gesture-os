declare const viewport: HTMLElement                     // the visible window
declare const track: HTMLElement                        // inside it: the pages side by side
// ---8<---
import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }],
})

attachPager(viewport, pages)                            // drag with a mouse, a finger, a pen

const render = () => {
  const x = -(pages.index + pages.drag.offset) * 100    // the track follows the finger while dragging
  track.style.transform = `translateX(${x}%)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
}
pages.on('change', render)
pages.on('drag', render)
render()
