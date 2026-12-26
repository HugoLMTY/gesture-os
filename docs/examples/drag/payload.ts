declare function addModel(model: string, x: number, y: number): void
// ---8<---
// <ul id="parts"> <li data-model="lamp">Lamp</li> <li data-model="desk">Desk</li> </ul>
// <canvas data-view></canvas>
import { createDrag } from 'gesture-os/drag'

createDrag(document.querySelector<HTMLElement>('#parts')!, {
  source: 'li[data-model]',                 // inside #parts
  target: '[data-view]',                    // anywhere in the document
  data: (el) => el.dataset.model!,          // read once, when the drag starts
  onDrop: ({ data, x, y }) => addModel(data as string, x, y),     // x, y: client pixels
})
