import type { Layout } from 'gesture-os/layout'
declare const layout: Layout                 // with a preset "sculpt" written in its JSON
declare const list: HTMLElement              // one button per arrangement
declare const saveButton: HTMLButtonElement
declare const updateButton: HTMLButtonElement
declare const removeButton: HTMLButtonElement
declare const draftButton: HTMLButtonElement
// ---8<---
import { createArrangements } from 'gesture-os/layout'

const KEY = 'app.arrangements.v1'
const read = (): unknown => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
const arrangements = createArrangements(layout, { initial: read() })

function render() {
  const { list: all, draft, active } = arrangements.state()
  localStorage.setItem(KEY, JSON.stringify(arrangements.toJSON()))
  list.replaceChildren(...all.map(({ id, name }) => {
    const button = document.createElement('button')
    button.textContent = active?.id === id && active.changed ? `${name} *` : name
    button.setAttribute('aria-pressed', String(active?.id === id))
    button.onclick = () => arrangements.choose(id)      // moves saved nowhere become the draft
    return button
  }))
  const current = all.find((a) => a.id === active?.id)
  updateButton.disabled = !active?.changed || !!current?.preset
  removeButton.disabled = !current || !!current.preset
  draftButton.disabled = !draft
}
arrangements.subscribe(render)
render()

saveButton.onclick = () => arrangements.save()                              // "Arrangement 1", 2…
updateButton.onclick = () => arrangements.update(arrangements.state().active!.id)
removeButton.onclick = () => arrangements.remove(arrangements.state().active!.id)
draftButton.onclick = () => arrangements.choose(null)                       // back to the unsaved one
