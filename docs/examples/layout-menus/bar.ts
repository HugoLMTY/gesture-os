declare const host: HTMLElement
declare const menuEl: HTMLElement
declare function draw(layout: Layout, host: HTMLElement, menuEl: HTMLElement): void   // the drawing of the first example
import type { Layout } from 'gesture-os/layout'
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bar: { kind: 'menubar', items: ['file', 'edit', 'view'] } },
  items: {
    file: { type: 'menu', label: 'File', items: ['new', 'save'] },     // no icon needed in a menu bar
    edit: { type: 'menu', label: 'Edit', items: ['undo', 'redo'] },
    view: { type: 'menu', label: 'View', items: ['grid'] },
    new: { type: 'action', label: 'New' },
    save: { type: 'action', label: 'Save' },
    undo: { type: 'action', label: 'Undo' },
    redo: { type: 'action', label: 'Redo' },
    grid: { type: 'action', label: 'Show grid' },
  },
}

const layout = createLayout(host, spec)
draw(layout, host, menuEl)

// ↓ ↑ move in the menu, ← → go to the next menu of the bar, Esc closes.
addEventListener('keydown', (e) => {
  if (layout.menu.view() && layout.menu.key(e.key)) e.preventDefault()
})

// After ← or → the new menu has no `anchor`: take the rectangle of its button.
layout.menu.subscribe((menu) => {
  if (!menu?.item) return
  const button = host.querySelector(`[data-item="${menu.item}"]`)!
  const { left, bottom } = menu.anchor ? { left: menu.anchor.x, bottom: menu.anchor.y + menu.anchor.height } : button.getBoundingClientRect()
  menuEl.style.left = `${left}px`
  menuEl.style.top = `${bottom + 4}px`
})
