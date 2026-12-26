declare const back: HTMLButtonElement
declare const next: HTMLButtonElement
declare const status: HTMLElement
// ---8<---
import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'one' }, { id: 'two' }, { id: 'three' }],
  current: 'two',                                       // default: the first shown page
  config: { loop: false },                              // stop at the ends instead of wrapping
})

next.onclick = () => pages.next()
back.onclick = () => pages.prev()

pages.on('change', ({ current, previous, why }) => {
  status.textContent = `${previous} → ${current} (${why})`
  back.disabled = pages.index === 0
  next.disabled = pages.index === pages.list.length - 1
})

pages.go('three')          // true
pages.next()               // false: the last page, and no loop
pages.go('nowhere')        // false, and nothing is emitted
