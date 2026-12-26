declare const list: HTMLElement
declare function move(id: string, into: string): void
// ---8<---
import { createDrag } from 'gesture-os/drag'

createDrag(list, {
  ghost: (source) => {                                   // instead of 'clone' (false: none)
    const chip = document.createElement('div')           // a new element each time: it is removed after
    chip.className = 'chip'
    chip.textContent = source.textContent
    return chip
  },
  // ghostScale: 0.8,                                    // size of the clone, when you keep it
  scroll: { zone: 80, speed: 24 },                       // false: no scrolling at the edge
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})
