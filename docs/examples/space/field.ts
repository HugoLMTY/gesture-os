import type { Space } from 'gesture-os/space'
declare const space: Space
declare const host: HTMLElement
declare const cursors: { actor: string; x: number; y: number; down: boolean }[]
declare function hover(part: string): void
// ---8<---
import { createPointerField } from 'gesture-os'
import { connectSpaceField, spaceTargetAt, type SpaceFieldTarget } from 'gesture-os/space'

const field = createPointerField<SpaceFieldTarget>({
  targetAt: spaceTargetAt(space, { bar: 56, edge: 24 }),   // larger parts for a hand
  map: (x, y) => {
    const box = host.getBoundingClientRect()
    return { x: x - box.left, y: y - box.top }
  },
})
const off = connectSpaceField(space, field)

field.on('tap', (e) => {
  if (e.target) hover(`${e.target.id}: ${e.target.part}`)  // e.target is a SpaceFieldTarget
  return false
})

const frame = () => {
  field.sync(cursors)                                      // every frame: hands, controllers, other people
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
