import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function wireAt(x: number, y: number): string | null
declare function pickWire(id: string): void
declare function selectPart(x: number, y: number, add: boolean): void
declare function duplicate(x: number, y: number): void
// ---8<---
// asked first: it passes the tap on when there is no wire under it
gestures.on('tap', (e) => {
  const wire = wireAt(e.x, e.y)
  if (!wire) return false
  pickWire(wire)
  return true
}, { priority: 10, id: 'wire.pick', label: 'Pick a wire' })

gestures.on('tap', (e) => { selectPart(e.x, e.y, e.mods.shift); return true },
  { id: 'part.select', label: 'Select a part' })

// `when` is checked before the handler is called
gestures.on('tap', (e) => { duplicate(e.x, e.y); return true },
  { priority: 20, id: 'part.copy', label: 'Alt + click: duplicate', when: { button: 'left', mods: { alt: true } } })
