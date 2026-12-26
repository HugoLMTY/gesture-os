import type { Layout } from 'gesture-os/layout'
declare const layout: Layout
declare const host: HTMLElement
declare const camera: { setViewOffset(fw: number, fh: number, x: number, y: number, w: number, h: number): void }
// ---8<---
// keeps a 3D model centred in what the zones leave free
const centre = ({ top, right, bottom, left }: ReturnType<typeof layout.insets>) => {
  const w = host.clientWidth
  const h = host.clientHeight
  camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h)
}
centre(layout.insets())                            // the values now
const off = layout.subscribeInsets(centre)         // then at each change
addEventListener('pagehide', off)                  // call off() when your view goes away
