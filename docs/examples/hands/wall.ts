import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
declare const track: { follow(pages: number): void; settle(): void; go(step: 1 | -1): void }
declare const game: { open: boolean }
declare function volume(steps: number): void
declare function openMenu(x: number, y: number): void
// ---8<---
hands.use('wall', {
  roles: ['hand'],                                   // the main hand only; default: both
  context: () => ({ fist: !game.open, pinchDrags: game.open }),   // read at every frame
})

hands.on('hand:fistDrag', (e) => {
  if (e.phase === 'start') return true                // take it: the moves and the end follow
  if (e.phase === 'move') {
    track.follow(e.detail.offset ?? 0)                // pages since the grab, negative towards the next
    if (e.detail.steps) volume(e.detail.steps)        // a vertical drag: up is positive
  } else track.settle()                               // the end, cancelled or not: back to rest
})
// every page change: a quick swipe, or a drag released far enough (after its 'end')
hands.on('hand:flick', (e) => { track.go(e.detail.page === 'next' ? 1 : -1); return true })

// the secondary click: a long pinch, or a fist that grabbed and stayed still
hands.on('hand:pinchHold', (e) => { openMenu(e.x, e.y); return true })
hands.on('hand:grabHold', (e) => { openMenu(e.x, e.y); return true })
