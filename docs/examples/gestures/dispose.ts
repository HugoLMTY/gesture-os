declare const canvas: HTMLElement
declare function select(x: number, y: number): void
// ---8<---
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures)
const off = gestures.on('tap', (e) => { select(e.x, e.y); return true })

off()                  // this handler only: a tool that is switched off
gestures.cancel()      // the press in progress: its owner gets `end` with `cancelled: true`

// the view goes away
gestures.cancel()      // first, so that a drag in progress is told
detach()               // the listeners on the element and the window
gestures.destroy()     // the timers and the handlers
