import { createGestures, createVirtualPointer, insideOf, resolveConfig } from 'gesture-os'
declare const room: Element
declare function targetAt(x: number, y: number): Element | null
declare function toggle(target: unknown): void
declare function level(target: unknown): number
declare function setLevel(target: unknown, percent: number): void
declare function clamp(percent: number): number
// ---8<---
const gestures = createGestures({ config: () => resolveConfig({ press: { holdMs: 800, holdDragPx: 36 } }).press })
const eye = createVirtualPointer(gestures, { targetAt })

let rest = { x: 0, y: 0, t: 0 }, held = false, done = false
let heldY = 0                                              // where the eye was when the ring filled

// Until the dwell is over, the eye must stay on the lamp, or a glance would switch it 800 ms later.
// After it, the eye is free to travel in the room, and looking outside the room cancels.
gestures.on('press', (e) => {
  const onLamp = insideOf(e.target as Element, 24), inRoom = insideOf(room, 0)
  return { sticky: true, inside: (x, y) => (held ? inRoom : onLamp)(x, y) }
})
gestures.on('held', (e) => { held = true; heldY = e.y; rest = { ...rest, t: performance.now() } })
gestures.on('cancel', () => { held = false })

gestures.on('hold', (e) => { toggle(e.target); return true })   // dwelled, then stayed still

let from = 0
gestures.on('holdDrag', (e) => {                                // dwelled, then looked up or down
  if (e.phase === 'start') from = level(e.target)
  // 3 px of travel for one percent, and the level it had if the eye left the room
  setLevel(e.target, e.cancelled ? from : clamp(from - (e.y - heldY) / 3))
  return true
})

// When is the eye at rest? When it has not moved more than 24 px for 500 ms.
function onGaze(x: number, y: number) {
  const t = performance.now()
  eye.move(x, y)
  if (Math.hypot(x - rest.x, y - rest.y) > 24) rest = { x, y, t }   // it moved: a new rest starts here
  const target = targetAt(x, y)
  if (!target) done = false
  if (target && !done && !eye.isDown) { held = false; eye.down() }
  else if (eye.isDown && held && t - rest.t >= 500) { held = false; done = true; eye.up() }
}
