declare const canvas: HTMLElement                                    // CSS: touch-action: none
declare const boxes: { id: string; x: number; y: number; width: number; height: number }[]   // client pixels
declare function select(ids: string[]): void
// ---8<---
import { createGestures, attach, marquee, marqueeTakes } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

gestures.on('drag', (e) => {
  if (e.phase !== 'end') return true              // true at 'start': the drag is mine
  const m = marquee(e)                            // from e.x0, e.y0 to e.x, e.y, plus Shift
  if (!e.cancelled && !m.empty) select(boxes.filter((b) => marqueeTakes(m, b)).map((b) => b.id))
})
