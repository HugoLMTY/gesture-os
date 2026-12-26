declare function activate(target: Element): void
// ---8<---
import { createGestures, createVirtualPointer, insideOf, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig({ press: { holdMs: 800 } }).press })
const targetAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[data-gaze]') ?? null
const eye = createVirtualPointer(gestures, { targetAt })

gestures.on('press', (e) => ({ sticky: true, inside: insideOf(e.target as Element, 24) }))

// The ring: 0 → 1 while the eye stays, back to 0 when the press ends, whatever the reason.
gestures.on('holdProgress', (e) => {
  (e.target as HTMLElement).style.setProperty('--dwell', String(e.phase === 'end' ? 0 : e.progress))
})

let done: Element | null = null      // the target that just fired: the eye must leave it before it can fire again
gestures.on('held', (e) => {
  activate(e.target as Element)
  done = e.target as Element
  eye.up()                           // release at once, so the tremble does not become a holdDrag
})

function onGaze(x: number, y: number) {
  eye.move(x, y)
  const target = targetAt(x, y)
  if (target !== done) done = null
  if (target && !done && !eye.isDown) eye.down()
}
