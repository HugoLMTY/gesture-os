import type { HandSource } from 'gesture-os/hands'
declare const camera: HandSource                 // createCameraSource(…), see the hands guide
declare const scene: HTMLCanvasElement           // a surface of your own
declare function pick(x: number, y: number): unknown
declare function open(target: unknown): void
// ---8<---
import { createAirPointer, createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const gestures = createGestures()                // the scene's
gestures.on('tap', (e) => { open(e.target); return true })

const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene,                 // over the scene…
  fallback: createVirtualPointer(gestures, { targetAt: pick }),   // …this one presses
})
const hands = createHands({ pointer: air })
hands.use('finder')
hands.attach(camera)
