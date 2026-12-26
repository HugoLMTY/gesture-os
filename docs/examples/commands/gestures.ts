declare const canvas: HTMLElement
declare function openMenu(at?: { x: number; y: number }): void
// ---8<---
import { createGestures, attach, createCommands } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)                      // the element that receives the pointer

const os = createCommands({
  gestures,                                   // its gestures become triggers
  bindings: { menu: ['mouse:rightClick', 'touch:hold', 'touch2:tap'] },
})
os.command('menu', (e) => openMenu(e.at))     // e.at: where, in client pixels
