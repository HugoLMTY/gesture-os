declare function pick(x: number, y: number): string | null
declare function select(target: unknown): void
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const gestures = createGestures()
gestures.on('tap', (e) => { select(e.target); return true })   // the same handler as for a finger

const pointer = createVirtualPointer(gestures, { targetAt: pick })
const hands = createHands({ pointer, screen: () => ({ width: innerWidth, height: innerHeight }) })
hands.use('finder')
