// ---8<---
import { createGestures } from 'gesture-os'

const gestures = createGestures()
gestures.on('drag', (e) => { console.log(e.phase, e.dx); return true })

gestures.pointerDown({ x: 10, y: 20 })        // pointerId 1, mouse, left button
gestures.pointerMove({ x: 60, y: 20 })        // start 50
gestures.pointerUp({ x: 60, y: 20 })          // end 50
