import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
declare const scene: {
  rotate(dx: number, dy: number): void
  zoom(scale: number, turn: number): void
  explode(ds: number): void
  recenter(): void
}
// ---8<---
hands.use('view', { modes: ['rotate', 'zoom', 'explode', 'reset'] })     // omit `modes` for all, aiming included

let at = { dx: 0, dy: 0 }
hands.on('hand:pinchDrag', (e) => {
  if (e.phase === 'start') at = { dx: 0, dy: 0 }
  else if (e.phase === 'move') {
    const { dx = 0, dy = 0 } = e.detail               // the path since the start, in picture heights
    scene.rotate(dx - at.dx, dy - at.dy)
    at = { dx, dy }
  }
  return true
})
hands.on('hands:grab', (e) => {                       // two pinches: scale and turn since the start
  if (e.phase === 'move') scene.zoom(e.detail.scale, e.detail.turn)
  return true
})
hands.on('hands:spread', (e) => {                     // two open hands moving apart
  if (e.phase === 'move') scene.explode(e.detail.ds)
  return true
})
hands.on('hands:still', () => { scene.recenter(); return true })   // two open hands held still ('reset' mode)
