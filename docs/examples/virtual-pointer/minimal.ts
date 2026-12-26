declare function objectAt(x: number, y: number): string | null
declare function use(target: unknown): void
declare const x: number, y: number
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })

gestures.on('tap', (e) => (e.target ? (use(e.target), true) : false))

pointer.move(x, y)   // every frame: where the cursor is (a character, a gamepad, a gaze…)
pointer.down()       // the "button" goes down
pointer.up()         // released: a tap, or a hold if it lasted holdMs
