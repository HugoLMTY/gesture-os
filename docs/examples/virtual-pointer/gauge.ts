declare const button: HTMLElement
declare const ring: HTMLElement
declare function activate(): void
// ---8<---
import { createGestures, createVirtualPointer, createGauge, insideOf } from 'gesture-os'

const gauge = createGauge({ fillMs: 800, drainMs: 400 })    // one per target
gauge.on('full', () => activate())

export function addCursor(id: string) {
  const gestures = createGestures()                         // one per cursor: each has its own press
  const cursor = createVirtualPointer(gestures)
  gestures.on('press', () => ({ sticky: true, holdMs: null, inside: insideOf(button, 6) }))

  // call this every frame with the cursor's position, and whether it is over the button
  return (x: number, y: number, over: boolean) => {
    cursor.move(x, y)
    if (over && !cursor.isDown) cursor.down()
    if (cursor.isDown) gauge.hold(id)
    else gauge.release(id)                                  // false as soon as `inside` cancelled
  }
}

function frame() {
  ring.style.setProperty('--p', String(gauge.read()))      // reading it is what makes it advance
  requestAnimationFrame(frame)
}
frame()
