import type { Gestures, VirtualPointer } from 'gesture-os'
declare const gestures: Gestures
declare const pointer: VirtualPointer
declare const player: { screenX: number; screenY: number }
declare const keys: { action: boolean; escape: boolean }
declare function interact(target: unknown): void
declare function openWheel(target: unknown): void
declare function showBar(x: number, y: number, progress: number): void
declare function hideBar(): void
// ---8<---
gestures.on('tap', (e) => (e.target ? (interact(e.target), true) : false))
gestures.on('held', (e) => { if (e.target) openWheel(e.target) })
gestures.on('holdProgress', (e) => (e.phase === 'end' ? hideBar() : showBar(player.screenX, player.screenY, e.progress!)))

function frame() {
  pointer.move(player.screenX, player.screenY)          // the character is the cursor
  if (keys.action && !pointer.isDown) pointer.down()    // the action key is the button
  if (!keys.action && pointer.isDown) pointer.up()
  if (keys.escape) pointer.cancel()                     // reason 'api'
  requestAnimationFrame(frame)
}
frame()
