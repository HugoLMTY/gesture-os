declare function canMove(id: string, into: string): boolean
declare function move(id: string, into: string): void
declare function expand(id: string): void
// ---8<---
// <ul id="library">
//   <li data-gos-drop data-id="g1"><div data-gos-drag data-id="g1">Folder</div><ul>…</ul></li>
//   <li data-gos-drag data-id="rose">Rose</li>
// </ul>
import { createDrag } from 'gesture-os/drag'

const drag = createDrag(document.querySelector<HTMLElement>('#library')!, {
  accept: (src, dst) => canMove(src.dataset.id!, dst.dataset.id!),
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),   // changing your data is up to you
  onOpen: ({ target }) => expand(target.dataset.id!),                             // hovered for 800 ms: open the folder
})
