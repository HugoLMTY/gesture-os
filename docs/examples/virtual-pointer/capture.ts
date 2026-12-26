declare const tray: HTMLElement
declare const pill: HTMLElement                  // inside the tray
declare function follow(x: number, y: number): void
declare function drop(x: number, y: number): void
// ---8<---
import { capturePointer, holdsPointer } from 'gesture-os'

tray.addEventListener('pointerdown', (e) => {
  if (e.target !== pill) return
  pill.remove()                                  // the pressed element leaves the page…
  capturePointer(tray, e.pointerId)              // …so an element that stays takes the press
})
tray.addEventListener('pointermove', (e) => { if (holdsPointer(tray, e.pointerId)) follow(e.clientX, e.clientY) })
tray.addEventListener('pointerup', (e) => { if (holdsPointer(tray, e.pointerId)) drop(e.clientX, e.clientY) })
