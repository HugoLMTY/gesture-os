import type { ViewCamera } from 'gesture-os/view'
declare const canvas: HTMLCanvasElement
declare const camera: ViewCamera
declare function render(): void
declare const tooltip: HTMLElement
// ---8<---
import { createViewNav } from 'gesture-os/view'

let queued = false
const draw = () => {
  if (queued) return
  queued = true
  requestAnimationFrame(() => { queued = false; render() })
}

const nav = createViewNav(canvas, camera, {
  onChange: draw,                                       // render on demand
  onStart: ({ action }) => { tooltip.hidden = true; canvas.dataset.gesture = action },
  onEnd: () => { delete canvas.dataset.gesture },
})

canvas.addEventListener('pointermove', () => {
  if (!nav.busy()) tooltip.hidden = false               // not while it moves, coasts or eases
})

function flyHome() {
  nav.stop()                                            // no coasting on top of your animation
  // …animate your camera
}
