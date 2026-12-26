declare const folders: { id: string; name: string }[]
declare function canMove(id: string, into: string): boolean
declare function move(id: string, into: string): void
// ---8<---
// <ul id="library"> <li data-gos-drag data-id="rose">Rose <button data-move>Move to…</button></li> </ul>
import { createDrag } from 'gesture-os/drag'

const library = document.querySelector<HTMLElement>('#library')!

createDrag(library, {                        // a press on a button inside a source starts no drag
  accept: (source, target) => canMove(source.dataset.id!, target.dataset.id!),
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})

library.addEventListener('click', (e) => {
  const button = (e.target as Element).closest('[data-move]')
  if (!button) return
  const id = button.closest<HTMLElement>('[data-gos-drag]')!.dataset.id!
  const dialog = document.createElement('dialog')               // Escape closes it
  for (const folder of folders) {
    const choice = document.createElement('button')
    choice.textContent = folder.name
    choice.disabled = !canMove(id, folder.id)                   // the same rule as the drag
    choice.onclick = () => { move(id, folder.id); dialog.close() }
    dialog.append(choice)
  }
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
})
