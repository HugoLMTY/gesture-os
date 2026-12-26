declare const library: HTMLElement
declare function move(id: string, into: string): void
declare const tracker: { on(fn: (at: { x: number; y: number; closed: boolean }) => void): void }
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createDrag } from 'gesture-os/drag'

const gestures = createGestures()
createDrag(library, {
  gestures,
  attach: false,                       // no mouse, no finger: only the virtual pointer (leave out to keep both)
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})
const hand = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })

tracker.on(({ x, y, closed }) => {     // your hand, gaze or gamepad
  hand.move(x, y)                      // closed and moving: the drag
  if (closed) hand.down()              // a fist closes over a card
  else hand.up()                       // it opens over a folder: onDrop
})
