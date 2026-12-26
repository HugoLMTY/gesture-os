declare function objectAt(x: number, y: number): string | null
declare function use(id: unknown): void
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })

gestures.on('tap', (e) => {
  if (!e.target) return false             // what `targetAt` returned at the press
  use(e.target)
  return true
})

pointer.move(120, 80)                     // where the cursor is
pointer.down()                            // the "button" goes down
pointer.up()                              // released: a tap, or a hold if it lasted holdMs
