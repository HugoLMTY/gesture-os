type Pin = { id: string }
declare function pinAt(x: number, y: number): Pin | null
declare function distanceTo(pin: Pin, x: number, y: number): number
declare function select(pin: Pin): void
declare const map: { offset(): { x: number; y: number }; moveTo(x: number, y: number): void }
// ---8<---
import { createPointerField } from 'gesture-os'

type Target = { pin: Pin } | { map: true }
// pinAt and distanceTo are your map's own. Give pins a generous radius: an eye is imprecise.
const targetAt = (x: number, y: number): Target => { const pin = pinAt(x, y); return pin ? { pin } : { map: true } }
const field = createPointerField<Target>({ targetAt })

let eyeOn: Target | null = null                         // what the eye's press is on
let rest = { x: 0, y: 0, t: 0 }, held = false, done = false
let heldAt = { x: 0, y: 0 }                             // where the eye was when the ring filled

field.on('press', (e) => {
  if (e.actor !== 'eye') return                         // the hands keep the ordinary press: a pinch is their button
  const target = (eyeOn = e.target as Target), x0 = e.x, y0 = e.y
  // Until the dwell is over the eye must stay where it began: on its pin, or within 48 px on the bare map.
  const stays = (x: number, y: number) => 'pin' in target
    ? distanceTo(target.pin, x, y) <= 60
    : Math.hypot(x - x0, y - y0) <= 48 && !pinAt(x, y)
  return { sticky: true, holdMs: 800, inside: (x, y) => held || stays(x, y) }
})

field.on('held', (e) => {
  if (e.actor !== 'eye') return
  held = true; heldAt = { x: e.x, y: e.y }; rest = { ...rest, t: performance.now() }
  const target = e.target as Target
  if ('pin' in target) { select(target.pin); done = true; field.up('eye') }   // the eye chooses
})
field.on('cancel', (e) => { if (e.actor === 'eye') held = false })

let grabbing = 0
let glide: { x: number; y: number } | null = null       // read by your render loop: the map moves that way
let from = { x: 0, y: 0 }
field.on('holdDrag', (e) => {
  if (e.actor === 'eye') {                              // dwelled on the map, then looked aside
    if (e.phase === 'end') { glide = null; return true }
    const x = e.x - heldAt.x, y = e.y - heldAt.y
    glide = Math.hypot(x, y) > 36 ? { x, y } : null     // a dead zone: the tremble alone starts the drag
    return true
  }
  if (e.phase === 'start') {                            // a hand pinched, held, and now carries the map
    grabbing++; from = map.offset()
    if (eyeOn && 'map' in eyeOn) field.cancel('eye')    // the eye lets go of the map
  }
  map.moveTo(from.x + e.dx, from.y + e.dy)
  if (e.phase === 'end') grabbing--
  return true
})

// Every frame: the eye from your tracker, the hands from gesture-os/hands or any other source.
function frame(gaze: { x: number; y: number }, hands: { side: string; x: number; y: number; pinched: boolean }[]) {
  field.sync([
    { actor: 'eye', x: gaze.x, y: gaze.y },             // no `down`: the eye's press is decided just below
    ...hands.map((h) => ({ actor: h.side, x: h.x, y: h.y, down: h.pinched })),
  ])
  const t = performance.now()
  if (Math.hypot(gaze.x - rest.x, gaze.y - rest.y) > 24) { rest = { ...gaze, t }; done = false }
  const eye = field.pointers().find((p) => p.actor === 'eye')!
  const target = targetAt(gaze.x, gaze.y)
  if (!eye.isDown && !done && ('pin' in target || grabbing === 0)) { held = false; field.down('eye') }
  else if (eye.isDown && held && t - rest.t >= 1200) { held = false; done = true; field.up('eye') }
}
