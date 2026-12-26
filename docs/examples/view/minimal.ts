// your three.js objects
type V3 = [number, number, number]
interface Vector { toArray(): V3; fromArray(v: V3): unknown }
declare const canvas: HTMLCanvasElement
declare const camera: { position: Vector; lookAt(v: unknown): void; updateMatrixWorld(): void }
declare const target: Vector
declare const scene: unknown
declare const renderer: { render(scene: unknown, camera: unknown): void }
declare const raycaster: {
  ray: { origin: Vector; direction: Vector }
  setFromCamera(point: { x: number; y: number }, camera: unknown): void
}
// ---8<---
import { createViewNav } from 'gesture-os/view'

function aim(x: number, y: number) {                    // x, y: a point of the window
  const box = canvas.getBoundingClientRect()
  raycaster.setFromCamera({ x: ((x - box.left) / box.width) * 2 - 1, y: -((y - box.top) / box.height) * 2 + 1 }, camera)
  return { origin: raycaster.ray.origin.toArray(), dir: raycaster.ray.direction.toArray() }
}

canvas.style.touchAction = 'none'

const nav = createViewNav(canvas, {
  pose: () => ({ pos: camera.position.toArray(), target: target.toArray() }),
  setPose: (p) => {
    camera.position.fromArray(p.pos)
    target.fromArray(p.target)
    camera.lookAt(target)
    camera.updateMatrixWorld()                          // so that the next ray sees the new pose
  },
  ray: aim,
  anchor: (x, y) => {                                   // the point the gesture holds: here, on the ground
    const { origin, dir } = aim(x, y)
    const t = dir[1] < 0 ? -origin[1] / dir[1] : 20
    return [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t]
  },
}, { onChange: () => renderer.render(scene, camera) })
