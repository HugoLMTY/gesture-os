import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function openMenu(x: number, y: number): void
declare function selectBox(x0: number, y0: number, x: number, y: number, add: boolean): void
declare function scrollBoard(dx: number, dy: number): void
// ---8<---
// right click, and Ctrl + click on macOS
gestures.on('tap', (e) => { openMenu(e.x, e.y); return true }, { when: { button: 'right' } })

// a mouse or a pen draws a selection rectangle, a finger scrolls
gestures.on('drag', (e) => {
  if (e.phase !== 'start') selectBox(e.x0, e.y0, e.x, e.y, e.mods.shift)   // Shift is read live
  return true
}, { when: { button: 'left', kind: ['mouse', 'pen'] } })

gestures.on('drag', (e) => {
  if (e.phase === 'move') scrollBoard(e.dx, e.dy)
  return true
}, { when: { kind: 'touch' } })
