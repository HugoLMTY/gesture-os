import type { Layout } from 'gesture-os/layout'
declare const layout: Layout               // its `add` item is placed in no zone
declare const button: HTMLButtonElement    // a button of your own page
// ---8<---
// `item()` reads any item, placed or not: enough to draw a button of your own.
const draw = () => {
  const add = layout.item('add')!
  button.textContent = add.label
  button.disabled = !add.enabled
  button.setAttribute('aria-expanded', String(add.active))
}
layout.subscribe(draw)
draw()

// Open its menu under that button. It returns false when the menu has nothing to show.
button.onclick = () => {
  if (layout.menu.view()?.item === 'add') layout.menu.close()
  else layout.menu.open({ item: 'add', anchor: button.getBoundingClientRect() })
}
