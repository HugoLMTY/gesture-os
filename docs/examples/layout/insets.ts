import type { Layout } from 'gesture-os/layout'
declare const layout: Layout
declare const host: HTMLElement
declare const camera: { setViewOffset(fw: number, fh: number, x: number, y: number, w: number, h: number): void }
// ---8<---
const off = layout.subscribeInsets(({ top, right, bottom, left }) => {
  // keeps a 3D model centred in what the zones leave free
  const w = host.clientWidth
  const h = host.clientHeight
  camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h)
})

console.log(layout.insets())        // the same values now
off()
