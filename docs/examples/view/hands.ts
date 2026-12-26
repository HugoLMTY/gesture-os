import type { Hands } from 'gesture-os/hands'
import type { ViewCamera, ViewPose } from 'gesture-os/view'
declare const hands: Hands                              // with a source attached (see the hands guide)
declare const camera: ViewCamera
declare function explode(amount: number): void
declare function recentre(): void
// ---8<---
import { add, cross, length, normalize, orbit, scale, sub, yawAbout } from 'gesture-os/view'

hands.use('view', { modes: ['rotate', 'pan', 'zoom', 'dolly', 'explode', 'reset'] })

// Every measure is the travel since the start of the gesture, so it applies to the pose it started from
let from: ViewPose = camera.pose()
const begin = () => { from = camera.pose(); return true }
// Each handler takes the gesture at 'start' and acts on 'move' only: 'end' carries no measure

/** The pose moved sideways and up by fractions of its distance. */
function shifted(p: ViewPose, right: number, up: number): ViewPose {
  const forward = normalize(sub(p.target, p.pos))
  const x = normalize(cross(forward, [0, 1, 0]))
  const y = cross(x, forward)
  const d = length(sub(p.target, p.pos))
  const move = add(scale(x, right * d), scale(y, up * d))
  return { pos: add(p.pos, move), target: add(p.target, move) }
}
const closer = (p: ViewPose, factor: number): ViewPose => ({ pos: add(p.target, scale(sub(p.pos, p.target), factor)), target: p.target })

hands.on('hand:pinchDrag', (e) => {                     // one pinching hand: orbit
  if (e.phase === 'start') return begin()
  if (e.phase !== 'move') return true
  const { dx = 0, dy = 0 } = e.detail                   // picture heights, y down
  camera.setPose(orbit(from, from.target, -dx * 2 * Math.PI, -dy * 2 * Math.PI))
  return true
})

hands.on('hand:fistDrag', (e) => {                      // one fist: pan
  if (e.phase === 'start') return begin()
  if (e.phase !== 'move') return true
  const { dx = 0, dy = 0 } = e.detail
  camera.setPose(shifted(from, -dx, dy))
  return true
})

let grip = 0
hands.on('hands:grab', (e) => {                         // two hands: zoom, turn and move together
  if (e.phase === 'start') { grip = 0; return begin() }
  if (e.phase !== 'move') return true
  const g = e.detail
  if (g.grip !== grip) { grip = g.grip; begin() }       // taken again: measures start over
  const moved = shifted(closer(from, g.scale), g.from.x - g.to.x, g.to.y - g.from.y)
  camera.setPose({ pos: yawAbout(moved.pos, moved.target, -g.turn), target: moved.target })
  return true
})

hands.on('hand:threeDrag', (e) => {                     // three fingers up or down: zoom
  if (e.phase === 'start') return begin()
  if (e.phase !== 'move') return true
  camera.setPose(closer(from, e.detail.ratio ?? 1))
  return true
})

hands.on('hands:spread', (e) => {                       // two open hands moving apart
  if (e.phase === 'move') explode(e.detail.ds ?? 0)
  return true
})

hands.on('hands:still', () => { recentre(); return true })
