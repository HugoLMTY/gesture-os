declare const library: HTMLElement
declare function moveAll(ids: string[], into: string): void
// ---8<---
// CSS, the badge on the ghost:
// [data-gos-ghost][data-gos-count]::after {
//   content: attr(data-gos-count); position: absolute; top: -10px; right: -10px;
//   min-width: 26px; line-height: 26px; border-radius: 13px; text-align: center; background: #e5484d; color: #fff;
// }
import { createDrag } from 'gesture-os/drag'

createDrag(library, {
  // or `true`: may `candidate` join the held `source`?
  multiple: (source, candidate) => candidate.dataset.kind === source.dataset.kind,
  onAdd: ({ added, sources }) => console.log(`${added.dataset.id} joins, ${sources.length} held`),
  onRemove: ({ removed }) => console.log(`${removed.dataset.id} leaves`),
  onDrop: ({ sources, target }) =>                    // the held one first
    moveAll(sources.map((el) => el.dataset.id!), target.dataset.id!),
})
