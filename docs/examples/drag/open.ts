declare function move(id: string, into: string): void
// ---8<---
// CSS: li[data-gos-drop]:not([data-open]) > ul { display: none }
import { createDrag } from 'gesture-os/drag'

createDrag(document.querySelector<HTMLElement>('#library')!, {
  openDelayMs: 600,                                             // default 800; null: never
  onOpen: ({ target }) => target.setAttribute('data-open', ''), // the drag goes on, into the folder
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})
