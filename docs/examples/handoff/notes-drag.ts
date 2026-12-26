import type { HandoffSpatial, Notes } from 'gesture-os/handoff'
declare const notes: Notes
declare const spatial: HandoffSpatial
declare const header: HTMLElement
declare const noteId: string
declare function at(e: PointerEvent): { x: number; y: number }
// ---8<---
// The header of a note is dragged to a neighbouring screen
header.onpointerdown = (e) => {
  const mode = notes.aim(noteId)                               // 'move', or 'copy' when the note is pinned
  if (mode && spatial.start(at(e), { view: notes.view, mode })) header.setPointerCapture(e.pointerId)
}
header.onpointermove = (e) => spatial.move(at(e))
header.onpointerup = async (e) => {
  await spatial.end(at(e))
  notes.aim(null)
}
header.onpointercancel = () => {
  spatial.cancel()
  notes.aim(null)
}
