declare const gestures: import('gesture-os').Gestures
// ---8<---
// CSS:
// .marquee { position: fixed; pointer-events: none; border: 1px solid #60a5fa; background: rgb(96 165 250 / 12%) }
// .marquee[data-crossing='true'] { border-style: dashed; border-color: #2dd4bf; background: rgb(45 212 191 / 12%) }
import { marquee, type Marquee } from 'gesture-os'

const box = document.createElement('div')
box.className = 'marquee'
box.hidden = true
document.body.append(box)

function draw(m: Marquee) {
  box.hidden = false
  box.dataset.crossing = String(m.crossing)          // style the two modes
  Object.assign(box.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.width}px`, height: `${m.height}px` })
}

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'end') box.hidden = true
  else draw(marquee(e))                              // at each event: direction and Shift count live
  return true
})
