import type { Hands, HandSource } from 'gesture-os/hands'
declare const hands: Hands
declare const camera: HandSource
declare const mark: HTMLElement
declare const ring: HTMLElement
// ---8<---
camera.onFrame(() => {
  const wall = hands.wall('hand')                    // null until use('wall')
  mark.hidden = !wall?.engaged                       // engaged: the hand is followed
  if (!wall) return
  mark.style.translate = `${wall.x * innerWidth}px ${wall.y * innerHeight}px`
  mark.toggleAttribute('data-pinched', wall.pinched)
  ring.style.setProperty('--progress', String(wall.hold?.progress ?? wall.pinchHold))
})
