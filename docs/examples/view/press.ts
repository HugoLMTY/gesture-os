import type { ViewCamera } from 'gesture-os/view'
declare const canvas: HTMLCanvasElement
declare const camera: ViewCamera
declare function partUnder(x: number, y: number): boolean
declare function startPartDrag(pointerId: number): void
// ---8<---
import { attach, createGestures } from 'gesture-os'
import { createViewNav } from 'gesture-os/view'

const nav = createViewNav(canvas, camera, {
  // false: the view ignores this gesture until the pointer is released
  allow: (g) => !(g.kind === 'drag' && g.button === 0 && partUnder(g.x, g.y)),
})

const gestures = createGestures()
attach(canvas, gestures)

// held still: this drag does the other action (pan instead of rotate)
gestures.on('held', (e) => nav.swap(e.pointerId))

// your code takes the pointer after all: the view stops at once, without coasting
gestures.on('holdDrag', (e) => {
  if (e.phase !== 'start' || !partUnder(e.x0, e.y0)) return false
  nav.cancel(e.pointerId)
  startPartDrag(e.pointerId)
  return true
})
