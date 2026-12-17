// A free page on a surface with no DOM (a wall seen by a camera, several hands): the pointer field of gesture-os drives a `Space`.
// No DOM. EXPERIMENTAL: see src/space/index.ts.
import type { PointerField } from '../field.ts'
import type { GestureEvent } from '../types.ts'
import type { Space, SpaceEdge, SpaceGrab } from './core.ts'

export type SpaceFieldTarget = { id: string; part: 'bar' | 'body' | SpaceEdge }

/** For `createPointerField({ targetAt })`: the element under a cursor (`space.hit`). */
export function spaceTargetAt(space: Space, o?: { bar?: number; edge?: number }): (x: number, y: number) => SpaceFieldTarget | null {
  return (x, y) => space.hit({ x, y }, o)
}

const isTarget = (t: unknown): t is SpaceFieldTarget =>
  typeof t === 'object' && t !== null && typeof (t as SpaceFieldTarget).id === 'string' && typeof (t as SpaceFieldTarget).part === 'string'

/**
 * Each actor of the field moves and resizes the elements of the space, the actor being the pointer of the grab:
 * - a `drag` that starts on a bar moves the element, on an edge or a corner resizes it, on a body does nothing (the body
 *   belongs to the application); it is claimed only when the space gives the grab (a refusal, for instance `busy` when
 *   another actor holds the element, leaves the drag to others). Alt (`e.mods.alt`) skips the magnet; a cancelled drag
 *   cancels the grab, an ended one drops it;
 * - a `tap` raises the element (claimed only when it changed something);
 * - a `doubleTap` on a bar maximises the window or gives it back.
 * Returns what undoes it (the grabs it holds are cancelled). Use the field with `targetAt: spaceTargetAt(space)`.
 */
export function connectSpaceField(space: Space, field: PointerField<SpaceFieldTarget>): () => void {
  const grabs = new Map<string, SpaceGrab>()
  const who = (e: GestureEvent) => e.actor ?? String(e.pointerId)
  const offs = [
    field.on('drag', (e) => {
      const key = who(e)
      if (e.phase === 'start') {
        const t = e.target
        if (!isTarget(t) || t.part === 'body') return false
        const at = { x: e.x0, y: e.y0 }
        const grab = t.part === 'bar'
          ? space.grab(t.id, { at, pointer: key })
          : space.grab(t.id, { at, pointer: key, kind: 'resize', edge: t.part })
        if (!grab) return false
        grabs.set(key, grab)
        grab.move({ x: e.x, y: e.y }, { free: e.mods.alt })
        return true
      }
      const grab = grabs.get(key)
      if (!grab) return false
      if (e.phase === 'move') grab.move({ x: e.x, y: e.y }, { free: e.mods.alt })
      else if (e.phase === 'end') {
        grabs.delete(key)
        if (e.cancelled) grab.cancel()
        else { grab.move({ x: e.x, y: e.y }, { free: e.mods.alt }); grab.drop() }
      }
      return true
    }),
    field.on('tap', (e) => (isTarget(e.target) ? space.raise(e.target.id) : false)),
    field.on('doubleTap', (e) => (isTarget(e.target) && e.target.part === 'bar' ? space.max(e.target.id) : false)),
  ]
  return () => {
    for (const off of offs) off()
    for (const g of grabs.values()) g.cancel()
    grabs.clear()
  }
}
