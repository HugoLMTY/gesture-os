declare const viewport: HTMLElement
declare const track: HTMLElement
// ---8<---
import { createPages, attachPager } from 'gesture-os/pages'

const pages = createPages({ pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] })

const detach = attachPager(viewport, pages, {
  axis: 'y',                              // pages one under the other
  grab: '[data-pages-grab]',              // a drag starts only inside such an element
  noGrab: '.map, .editor',                // and never here (nor on a button, a slider, a canvas…)
  size: () => track.clientHeight / 3,     // the length of one page in px; default the element's
})

// you draw the track: `index` and, while dragging, `offset` are in pages
const draw = () => {
  const y = -(pages.index + pages.drag.offset) * (track.clientHeight / 3)
  track.style.transform = `translateY(${y}px)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
}
pages.on('drag', draw)
pages.on('change', draw)
draw()

// another source (a wheel, a hand, a gamepad) drives the same drag itself, in pages
let turned = 0
let release: ReturnType<typeof setTimeout>
viewport.addEventListener('wheel', (event) => {
  event.preventDefault()                  // the track moves, not the page around it
  if (!pages.drag.active) { turned = 0; pages.beginDrag() }
  turned += event.deltaY / viewport.clientHeight
  pages.dragTo(turned)                    // positive: towards the next page
  clearTimeout(release)
  release = setTimeout(() => pages.endDrag(), 150)
}, { passive: false })

export const stop = () => detach()
