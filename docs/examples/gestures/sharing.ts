declare const canvas: HTMLElement                // the drawing
declare const library: HTMLElement               // next to it, with [data-gos-drag] cards and a [data-gos-drop] bin
declare function select(x: number, y: number): void
declare function remove(id: string): void
// ---8<---
import { createGestures, attach } from 'gesture-os'
import { createDrag } from 'gesture-os/drag'

const gestures = createGestures()                // one press at a time for both
attach(canvas, gestures)
const drag = createDrag(library, {
  gestures,                                      // it attaches `library` itself
  onDrop: (e) => remove(e.source.dataset.id!),
})

gestures.on('tap', (e) => {
  if (!canvas.contains(e.target as Node)) return false
  select(e.x, e.y)
  return true
}, { id: 'canvas.select', label: 'Select' })

console.log(gestures.describe())                 // canvas.select and drag.press, drag.drag…
