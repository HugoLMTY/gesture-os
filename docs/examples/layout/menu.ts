declare const host: HTMLElement           // holds <div data-gos-target="piece" data-gos-id="p1">
declare const menuEl: HTMLElement         // an empty `position: fixed` element, outside the host
// ---8<---
import { createLayout, type MenuView } from 'gesture-os/layout'
import { createCommands, attachKeys, attach, createGestures } from 'gesture-os'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['paste'] } },
  items: {
    copy: { type: 'action', icon: 'copy', label: 'Copy', key: 'Mod+C' },
    remove: { type: 'action', icon: 'trash-2', label: 'Delete {target.name}', activeLabel: 'Sure?', confirm: true },
    lock: { type: 'toggle', icon: 'lock', label: 'Locked', active: 'target.locked' },
    paste: { type: 'action', icon: 'clipboard-paste', label: 'Paste' },
  },
  menus: {
    piece: { label: '{target.name}', items: ['copy', 'lock', '|', 'remove'] },   // data-gos-target="piece"
    '*': ['paste'],                                                        // anywhere else
  },
}

const gestures = createGestures()      // mouse and touch gestures on the view become triggers
attach(host, gestures)
const os = createCommands({
  gestures,
  bindings: { menu: ['mouse:rightClick', 'touch:hold', 'touch2:tap', 'key:Shift+F10'] },  // none by default
})
const layout = createLayout(host, spec, {
  commands: os,
  target: (at) => {                                     // the thing under the point, and the data the menu reads
    const el = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('[data-gos-target]')
    return el && { type: el.dataset.gosTarget!, id: el.dataset.gosId!, data: { name: 'Beam', locked: false } }
  },
  actions: { remove: (e) => { console.log('remove', e.args.target); return true } },
})

attachKeys(window, os)

// Drawing the menu, its position and closing on an outside press are yours.
layout.menu.subscribe((menu: MenuView | null) => {
  menuEl.replaceChildren()
  menuEl.hidden = !menu
  if (!menu) return
  menuEl.style.left = `${menu.at.x}px`
  menuEl.style.top = `${menu.at.y}px`
  if (menu.title) menuEl.append(Object.assign(document.createElement('strong'), { textContent: menu.title }))
  for (const entry of menu.entries) {
    if (entry.type === 'separator') menuEl.append(document.createElement('hr'))
    if (entry.type !== 'item') continue
    const button = document.createElement('button')
    button.textContent = entry.item.label
    button.disabled = !entry.item.enabled
    button.onclick = () => layout.menu.activate(entry.item.id)
    menuEl.append(button)
  }
})
addEventListener('pointerdown', (e) => { if (!menuEl.contains(e.target as Node)) layout.menu.close() }, true)
addEventListener('keydown', (e) => { if (layout.menu.view() && layout.menu.key(e.key)) e.preventDefault() })
