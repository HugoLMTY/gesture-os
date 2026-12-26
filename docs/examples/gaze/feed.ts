declare function oneEuro(options?: { minCutoff?: number; beta?: number; dCutoff?: number }): (x: number, t: number) => number
declare const tracker: { onSample(listener: (sample: { x: number; y: number; t: number }) => void): void }
declare function onGaze(x: number, y: number): void
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const eye = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })
const fx = oneEuro({ minCutoff: 0.35, beta: 0.004 }), fy = oneEuro({ minCutoff: 0.35, beta: 0.004 })

tracker.onSample(({ x, y, t }) => onGaze(fx(x, t), fy(y, t)))   // `tracker` is yours: see "Where the gaze can come from"
