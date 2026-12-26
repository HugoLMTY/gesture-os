import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function select(x: number, y: number): void
declare function openMenu(x: number, y: number): void
// ---8<---
gestures.on('tap', (e) => { select(e.x, e.y); return true })

// the delay has passed and the pointer is still down: say so
gestures.on('held', () => { navigator.vibrate?.(10) })

// released after the delay without having moved
gestures.on('hold', (e) => { openMenu(e.x, e.y); return true })
