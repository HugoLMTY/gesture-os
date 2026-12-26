declare function pick(x: number, y: number): Element | null
declare function activate(target: unknown): void
// ---8<---
import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'

const gestures = createGestures()
const eye = createVirtualPointer(gestures, { targetAt: pick })

gestures.on('press', (e) => ({ sticky: true, holdMs: 800, inside: insideOf(e.target as Element, 24) }))
gestures.on('held', (e) => { activate(e.target); eye.up() })

// every sample of your tracker, once filtered: raw gaze trembles too much to be a cursor
export function onGaze(x: number, y: number) {
  eye.move(x, y)
  if (pick(x, y) && !eye.isDown) eye.down()
}
