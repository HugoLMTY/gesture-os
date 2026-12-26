declare const el: HTMLElement
declare function select(x: number, y: number): void
declare function grab(x: number, y: number): boolean
declare function moveTo(x: number, y: number): void
declare function undoMove(): void
declare function commitMove(): void
// ---8<---
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(el, gestures)             // mouse, finger, pen, Escape, lost focus

gestures.on('tap', (e) => { select(e.x, e.y); return true })      // true: "this one is mine"

gestures.on('holdDrag', (e) => {                // long press, then drag
  if (e.phase === 'start') return grab(e.x0, e.y0)                // true: the whole drag is mine
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
}, { id: 'part.move', label: 'Move a part', priority: 10 })

// when the view goes away
detach()
gestures.destroy()
