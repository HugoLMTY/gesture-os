declare function say(text: string): void
// ---8<---
// <ul id="library" data-gos-drop data-id="root">
//   <li data-gos-drop data-id="lessons"> <div data-gos-drag data-id="lessons">Lessons</div>
//     <ul> <li data-gos-drag data-id="rose">Rose</li> </ul>
//   </li>
// </ul>
import { createDrag } from 'gesture-os/drag'

const parent: Record<string, string> = { lessons: 'root', rose: 'lessons' }

function canMove(id: string, into: string): boolean {
  if (parent[id] === into) return false                           // already there
  for (let f: string | undefined = into; f; f = parent[f]) if (f === id) return false   // into itself
  return true
}

createDrag(document.querySelector<HTMLElement>('#library')!, {
  accept: (source, target) => canMove(source.dataset.id!, target.dataset.id!),
  onDrop: ({ source, target }) => {                              // only ever an accepting target
    parent[source.dataset.id!] = target.dataset.id!
  },
  onCancel: ({ reason, target }) => {
    if (reason === 'refused') say(`It cannot go into ${target!.dataset.id}`)
  },
})
