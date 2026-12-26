import type { Marquee, Rect } from 'gesture-os'
declare const canvas: HTMLElement
declare const boxes: (Rect & { id: string })[]
declare function drawRect(m: Marquee): void
declare function hideRect(): void
declare function select(b: Rect[]): void
// ---8<---
import { createGestures, attach, marquee, marqueeTakes } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true            // the drag is mine
  const m = marquee(e)                            // computed again at each event
  if (e.phase !== 'end') return drawRect(m)       // m.crossing: "touches" (right to left, or Shift), else "contains"
  hideRect()
  if (!e.cancelled && !m.empty) select(boxes.filter((b) => marqueeTakes(m, b)))
})
