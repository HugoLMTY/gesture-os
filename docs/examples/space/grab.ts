import type { Space } from 'gesture-os/space'
declare const space: Space
declare const surface: HTMLElement
// ---8<---
const at = (e: PointerEvent) => {
  const box = surface.getBoundingClientRect()
  return { x: e.clientX - box.left, y: e.clientY - box.top }
}

surface.addEventListener('pointerdown', (e) => {
  const hit = space.hit(at(e))                         // { id, part: 'bar' | 'body' | 'n' | 'se' | … }
  if (!hit || hit.part === 'body') return
  const pointer = String(e.pointerId)
  const grab = hit.part === 'bar'
    ? space.grab(hit.id, { at: at(e), pointer })
    : space.grab(hit.id, { at: at(e), pointer, kind: 'resize', edge: hit.part })
  if (!grab) return                                    // a `refused` event says why
  surface.setPointerCapture(e.pointerId)
  surface.onpointermove = (m) => grab.move(at(m), { free: m.altKey })   // free: no magnet
  surface.onpointerup = () => { grab.drop(); surface.onpointermove = null }
  surface.onpointercancel = () => { grab.cancel(); surface.onpointermove = null }
})

space.on('grab', ({ grabs, ended }) => console.log(grabs.map((g) => g.rect), ended))
