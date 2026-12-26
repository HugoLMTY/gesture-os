import type { HandSource } from 'gesture-os/hands'
declare const camera: HandSource
declare const canvas: HTMLCanvasElement
// ---8<---
const pen = canvas.getContext('2d')!

camera.onFrame((frame) => {
  pen.clearRect(0, 0, canvas.width, canvas.height)
  for (const hand of frame.hands) {
    for (const point of hand.points) {                // 0..1, not mirrored: flip x for a mirror view
      pen.fillRect((1 - point.x) * canvas.width - 2, point.y * canvas.height - 2, 4, 4)
    }
  }
})
