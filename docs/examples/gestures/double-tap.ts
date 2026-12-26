import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function select(x: number, y: number): void
declare function rename(x: number, y: number): void
// ---8<---
gestures.on('tap', (e) => { select(e.x, e.y); return true })

// the second of two quick taps arrives here, and not as a second 'tap'
gestures.on('doubleTap', (e) => { rename(e.x, e.y); return true })
