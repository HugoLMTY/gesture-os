declare const host: HTMLElement
declare const menuEl: HTMLElement         // an empty `position: fixed` element
// ---8<---
import { createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['add'] } },
  items: {
    add: { type: 'menu', icon: 'plus', label: 'Add shape', items: ['cube', 'ball'] },
    cube: { type: 'action', label: 'Cube' },
    ball: { type: 'action', label: 'Ball' },
  },
}

const layout = createLayout(host, spec, {
  actions: { cube: () => { console.log('add a cube'); return true }, ball: () => { console.log('add a ball'); return true } },
})

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const button = bar.appendChild(document.createElement('button'))
      button.textContent = entry.item.label
      button.dataset.item = entry.item.id
      button.setAttribute('aria-expanded', String(entry.item.active))    // lit while its menu is open
      layout.item(button, entry.item.id, zone.id)                       // a tap opens and closes the menu
    }
  }
}
layout.subscribe(render)
render(layout.view())

// The menu hangs from the button: `anchor` is that button's rectangle.
layout.menu.subscribe((menu) => {
  menuEl.hidden = !menu
  menuEl.replaceChildren(...(menu?.entries ?? []).flatMap((entry) => {
    if (entry.type !== 'item') return []
    const option = document.createElement('button')
    option.textContent = entry.item.label
    option.onclick = () => layout.menu.activate(entry.item.id)
    return [option]
  }))
  if (!menu?.anchor) return
  menuEl.style.left = `${menu.anchor.x}px`
  menuEl.style.bottom = `${innerHeight - menu.anchor.y + 8}px`        // above the dock
})

// A press outside closes the menu. A press on its own button is left to the tap.
addEventListener('pointerdown', (e) => {
  const item = layout.menu.view()?.item
  const el = e.target as Element
  if (item && !menuEl.contains(el) && !el.closest(`[data-item="${item}"]`)) layout.menu.close()
}, true)
