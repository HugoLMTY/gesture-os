declare const gestures: import('gesture-os').Gestures
declare const items: { id: string; element: HTMLElement }[]
declare const selected: Set<string>
declare function show(ids: Set<string>): void
// ---8<---
import { marquee, marqueeTakes } from 'gesture-os'

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  const m = marquee(e)
  const add = e.mods.ctrl || e.mods.meta                  // Shift already means "touches"
  const next = new Set(add ? selected : [])
  if (!m.empty) {
    for (const item of items) {
      if (marqueeTakes(m, item.element.getBoundingClientRect())) next.add(item.id)   // a DOMRect works as is
    }
  }
  if (e.phase !== 'end') {
    show(next)                                            // preview while dragging
    return true
  }
  if (!e.cancelled) {
    selected.clear()
    for (const id of next) selected.add(id)
  }
  show(selected)
  return true
})
