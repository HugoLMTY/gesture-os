import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function openMenu(x: number, y: number): void
declare function openSwitcher(): void
// ---8<---
// a brief tap with two fingers; x, y is between them
gestures.on('multiTap', (e) => {
  if (e.fingers !== 2) return false
  openMenu(e.x, e.y)
  return true
})

// two fingers travelling together, upwards
gestures.on('multiDrag', (e) => {
  if (e.fingers !== 2) return false
  if (e.phase === 'start') return true                   // take it, decide on the way
  if (e.phase === 'move' && e.dy < -120 && !e.data.done) {
    e.data.done = true                                   // `data` lasts as long as the gesture
    openSwitcher()
  }
})
