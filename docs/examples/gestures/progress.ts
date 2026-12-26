import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare const ring: HTMLElement
// ---8<---
gestures.on('holdProgress', (e) => {
  if (e.phase === 'end') { ring.hidden = true; return }  // held, released, moved away, cancelled
  if (e.elapsed! < 150) return                           // only for a press that lasts
  ring.hidden = false
  ring.style.translate = `${e.x0}px ${e.y0}px`
  ring.style.setProperty('--p', String(e.progress))      // 0..1
})
