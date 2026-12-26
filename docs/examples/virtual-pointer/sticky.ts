declare const ring: HTMLElement
declare function activate(target: unknown): void
// ---8<---
import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'

const gestures = createGestures()
export const cursor = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })

gestures.on('press', (e) => ({
  sticky: true,                                   // trembling neither drags nor disarms the hold
  holdMs: 800,
  inside: insideOf(e.target as Element, 6),       // leaving the target cancels
}))
gestures.on('held', (e) => { activate(e.target); cursor.up() })    // releasing at once keeps it from becoming a holdDrag
gestures.on('holdProgress', (e) => ring.style.setProperty('--p', String(e.phase === 'end' ? 0 : e.progress)))
