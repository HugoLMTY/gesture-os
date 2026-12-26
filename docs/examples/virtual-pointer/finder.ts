import type { Gestures } from 'gesture-os'
import type { HandSource } from 'gesture-os/hands'
declare const gestures: Gestures
declare const camera: HandSource                 // createCameraSource(…), see the hands guide
declare function objectAt(x: number, y: number): unknown
// ---8<---
import { createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const pointer = createVirtualPointer(gestures, { targetAt: objectAt })
const hands = createHands({ pointer })
hands.use('finder')            // the L-shaped hand aims; lowering the index is a tap
hands.attach(camera)
