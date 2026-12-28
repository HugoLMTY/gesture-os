import type { Layout, ItemView } from 'gesture-os/layout'
declare const host: HTMLElement
declare const layout: Layout       // a rail: { type: 'menu', label: 'Add shape', short: 'Add', ... }
// ---8<---
// The name to write on a narrow button: the short one when the layout gives one.
const name = (item: ItemView) => item.short ?? item.label

const render = () => {
  const items = layout.view().zones.flatMap((zone) => zone.entries.flatMap((e) => (e.type === 'item' ? [e.item] : [])))
  host.replaceChildren(...items.map((item) => {
    const button = document.createElement('button')
    button.textContent = name(item)
    button.title = item.label                                  // the full name on hover
    button.setAttribute('aria-label', item.label)
    button.setAttribute(item.expands ? 'aria-expanded' : 'aria-pressed', String(item.active))
    button.onclick = (e) => layout.emit(item.id, 'tap', {
      zone: 'side', anchor: (e.currentTarget as Element).getBoundingClientRect(),
    })
    return button
  }))
}
layout.subscribe(render)
render()
