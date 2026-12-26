import type { Space } from 'gesture-os/space'
declare const space: Space
declare function say(text: string): void
// ---8<---
const id = space.open('notes', { size: { width: 360, height: 240 }, state: { text: 'Hello' } })

if (id !== null) {
  space.moveTo(id, { x: 40, y: 40 })
  space.resizeTo(id, { width: 480, height: 320 })
  space.pin(id, 'view')                                // stays on screen when the page changes
  space.max(id, true)                                  // without the second argument: toggle
  space.raise(id)
}

// can() answers silently; use it to enable a button
const front = space.resolved.elements.filter((e) => e.element.kind === 'window').at(-1)
if (front && space.can('max', front.id)) space.max(front.id)

space.on('refused', ({ what, id, reason }) => say(`${what} ${id}: ${reason}`))
