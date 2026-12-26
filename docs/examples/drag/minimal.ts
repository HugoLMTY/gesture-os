// ---8<---
// <div id="board">
//   <ul data-gos-drop> <li data-gos-drag>Rose</li> <li data-gos-drag>Zebra</li> </ul>
//   <ul data-gos-drop></ul>
// </div>
import { createDrag } from 'gesture-os/drag'

createDrag(document.querySelector<HTMLElement>('#board')!, {
  onDrop: ({ source, target }) => target.append(source),     // nothing moves unless you move it
})
