import type { V3, ViewCamera } from 'gesture-os/view'
declare const canvas: HTMLCanvasElement
declare const camera: ViewCamera
declare function selectionCentre(): V3 | null
// ---8<---
import { createViewNav } from 'gesture-os/view'

const nav = createViewNav(canvas, camera, {
  pivot: selectionCentre,          // turn and zoom about the selection; null: about the point pressed
  minDistance: () => 1,
  maxDistance: () => 200,
  up: [0, 1, 0],
})
