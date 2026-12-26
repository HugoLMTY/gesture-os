// ---8<---
import { createAirPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

const hands = createHands({ pointer: createAirPointer({ slop: 8 }) })
hands.use('finder')                     // the L hand aims; lowering the index clicks what is under the ring
