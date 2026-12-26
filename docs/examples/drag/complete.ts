type Item = { id: string; name: string; parent: string; folder?: boolean }
declare function load(): Promise<Item[]>
declare function save(items: Item[]): Promise<void>      // rejects when the server refuses
// ---8<---
// <ul id="library" data-gos-drop data-id="root"></ul> <p id="status" role="status"></p>
import { createDrag } from 'gesture-os/drag'

const library = document.querySelector<HTMLElement>('#library')!
const status = document.querySelector<HTMLElement>('#status')!
const open = new Set<string>()
let items = await load()

const find = (id: string) => items.find((i) => i.id === id)
function canMove(id: string, into: string): boolean {
  if (find(id)!.parent === into) return false
  for (let f: string | undefined = into; f; f = find(f)?.parent) if (f === id) return false
  return true
}

async function move(ids: string[], into: string) {
  const before = items
  items = items.map((i) => (ids.includes(i.id) && canMove(i.id, into) ? { ...i, parent: into } : i))
  render()
  try {
    await save(items)                    // the server checks the rule again
    status.textContent = 'Moved'
  } catch {
    items = before
    render()
    status.textContent = 'Not saved'
  }
}

function el(tag: string, attrs: Record<string, string>, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value)
  node.append(...children)
  return node
}

function row(item: Item): HTMLElement {
  const id = { 'data-id': item.id }
  const menu = el('button', { type: 'button', 'data-move': '' }, 'Move to…')
  if (!item.folder) return el('li', { ...id, 'data-gos-drag': '' }, item.name, menu)
  const li = el('li', { ...id, 'data-gos-drop': '' },
    el('div', { ...id, 'data-gos-drag': '' }, item.name, menu),
    el('ul', {}, ...items.filter((i) => i.parent === item.id).map(row)))
  li.toggleAttribute('data-open', open.has(item.id))      // CSS: li[data-gos-drop]:not([data-open]) > ul
  return li
}
function render() {
  library.replaceChildren(...items.filter((i) => i.parent === 'root').map(row))
}

const drag = createDrag(library, {
  multiple: true,
  accept: (source, target) => canMove(source.dataset.id!, target.dataset.id!),
  onOpen: ({ target }) => {              // no render() here: the dragged element must stay
    open.add(target.dataset.id!)
    target.setAttribute('data-open', '')
  },
  onDrop: ({ sources, target }) => void move(sources.map((s) => s.dataset.id!), target.dataset.id!),
  onCancel: ({ reason }) => { if (reason === 'refused') status.textContent = 'It cannot go there' },
})

library.addEventListener('click', (e) => {
  const clicked = e.target as Element
  const id = clicked.closest<HTMLElement>('[data-id]')?.dataset.id
  if (!id) return
  if (!clicked.closest('[data-move]')) {
    if (find(id)?.folder) { if (!open.delete(id)) open.add(id); render() }
    return
  }
  const folders = [{ id: 'root', name: 'Library' }, ...items.filter((i) => i.folder)]
  const dialog = el('dialog', {}, ...folders.map((folder) => {
    const choice = el('button', { type: 'button' }, folder.name) as HTMLButtonElement
    choice.disabled = !canMove(id, folder.id)
    choice.onclick = () => { void move([id], folder.id); dialog.close() }
    return choice
  })) as HTMLDialogElement
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
})

render()

export const destroy = () => drag.destroy()
