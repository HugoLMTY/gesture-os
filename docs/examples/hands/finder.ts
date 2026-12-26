import type { Gestures } from 'gesture-os'
import type { HandSource } from 'gesture-os/hands'
declare const gestures: Gestures
declare const camera: HandSource
declare function objectAt(x: number, y: number): unknown
// ---8<---
import { createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

// The hand becomes a pointer: it aims, a pinch presses, your gesture handlers answer
const hands = createHands({
  pointer: createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) }),
  screen: () => ({ width: innerWidth, height: innerHeight }),
})
hands.use('finder')
hands.attach(camera)
