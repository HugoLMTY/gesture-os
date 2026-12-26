declare const canvas: HTMLCanvasElement
declare const svgHost: HTMLElement
type V3 = [number, number, number]
declare const cam: { position: V3; target: V3; lookAt(pos: V3, target: V3): void }
declare function rayUnder(x: number, y: number): { origin: V3; dir: V3 }
declare function pickUnder(x: number, y: number): V3 | null
declare function pointAtLastDepth(x: number, y: number): V3
declare function draw(): void
// ---8<---
import { createViewNav, createPlaneNav } from 'gesture-os/view'

// 3D view: four functions of your camera (points are [x, y, z])
const nav = createViewNav(canvas, {
  pose: () => ({ pos: cam.position, target: cam.target }),
  setPose: ({ pos, target }) => cam.lookAt(pos, target),
  ray: (x, y) => rayUnder(x, y),                        // { origin, dir } under a point of the window
  anchor: (x, y) => pickUnder(x, y) ?? pointAtLastDepth(x, y),   // the point of the scene the gesture grabs
}, { onChange: draw })

// 2D plane (an SVG, a canvas): only read and write { x, y, k }
const view = { x: 0, y: 0, k: 1 }
const plane = createPlaneNav(svgHost, {
  get: () => view,
  set: (v) => { Object.assign(view, v); draw() },
}, { minK: () => 0.2, maxK: () => 8 })
