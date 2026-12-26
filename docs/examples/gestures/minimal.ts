declare const canvas: HTMLElement
declare function select(x: number, y: number): void
// ---8<---
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)                  // mouse, finger, pen; Escape and lost focus cancel

gestures.on('tap', (e) => {
  select(e.x, e.y)                        // client pixels
  return true                             // true: "this one is mine"
})
