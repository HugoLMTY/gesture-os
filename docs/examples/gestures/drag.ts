import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function pan(dx: number, dy: number): void
declare function keepPan(): void
declare function resetPan(): void
declare function grab(x: number, y: number): boolean
declare function moveTo(x: number, y: number): void
declare function commitMove(): void
declare function undoMove(): void
// ---8<---
// move at once: pan the view
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true                  // true: the whole drag is mine
  if (e.phase === 'move') pan(e.dx, e.dy)               // travel since the press
  if (e.phase === 'end') e.cancelled ? resetPan() : keepPan()
})

// hold first, then move: carry an object
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)      // false: nothing under the press
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
})
