declare const host: HTMLElement
declare const menuEl: HTMLElement          // an empty `position: fixed` element
// ---8<---
import { createLayout, type ItemView, type Layout, type MenuEntry, type MenuView } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'

const spec = {
  version: 1,
  zones: {
    bar: { kind: 'menubar', items: ['file', 'view'] },
    side: { kind: 'rail', items: ['add'] },
  },
  items: {
    file: { type: 'menu', label: 'File', items: ['save', 'export', '|', 'quit'] },
    view: { type: 'menu', label: 'View', items: ['grid', 'zoom'] },
    zoom: { type: 'menu', label: 'Zoom', items: ['fit', 'full'] },                    // a submenu
    add: { type: 'menu', icon: 'plus', label: 'Add shape', short: 'Add', items: ['cube', 'ball'] },
    save: { type: 'action', label: 'Save', key: 'Mod+S' },
    export: { type: 'action', label: 'Export', key: 'Mod+E' },
    quit: { type: 'action', label: 'Quit', when: 'signedIn' },
    grid: { type: 'toggle', label: 'Grid', key: 'G', active: 'grid' },
    fit: { type: 'action', label: 'Fit all' },
    full: { type: 'action', label: 'Full size' },
    cube: { type: 'action', label: 'Cube' },
    ball: { type: 'action', label: 'Ball' },
  },
}
const app = { grid: true, signedIn: false }

let layout: Layout | undefined
const say = (text: string) => () => { console.log(text); return true }
const os = createCommands({ bindings: () => resolveBindings(layout?.bindings()) })
layout = createLayout(host, spec, {
  commands: os,
  state: () => app,
  actions: {
    save: say('saved'), export: say('exported'), fit: say('fit all'), full: say('full size'),
    cube: say('add a cube'), ball: say('add a ball'),
    grid: () => { app.grid = !app.grid; layout!.refresh(); return say(`grid ${app.grid ? 'on' : 'off'}`)() },
  },
})
attachKeys(window, os)

// ---- the zones
function button(item: ItemView, zone?: string): HTMLButtonElement {
  const el = document.createElement('button')
  el.textContent = zone === 'side' ? item.short ?? item.label : item.label
  el.disabled = !item.enabled
  el.dataset.item = item.id
  if (item.expands) el.setAttribute('aria-expanded', String(item.active))
  if (zone) layout!.item(el, item.id, zone)
  return el
}
function renderZones() {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of layout!.view().zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    layout!.zone(bar, zone.id)
    for (const entry of zone.entries) if (entry.type === 'item') bar.append(button(entry.item, zone.id))
  }
}

// ---- the open menu, one list per level
function list(entries: MenuEntry[]): Node[] {
  return entries.flatMap((entry): Node[] => {
    if (entry.type === 'separator') return [document.createElement('hr')]
    if (entry.type !== 'item' && entry.type !== 'submenu') return []
    const item = entry.item
    const row = document.createElement('button')
    row.textContent = `${item.active && item.type === 'toggle' ? '✓ ' : ''}${item.label}${entry.type === 'submenu' ? ' ▸' : ''}`
    if (item.keyLabel) row.appendChild(document.createElement('kbd')).textContent = item.keyLabel
    row.disabled = !item.enabled
    row.toggleAttribute('data-focused', layout!.menu.view()!.focus === item.id)
    row.onclick = () => layout!.menu.activate(item.id)            // runs it, or opens the submenu
    if (entry.type !== 'submenu' || !entry.entries) return [row]
    const sub = document.createElement('div')
    sub.append(...list(entry.entries))
    return [row, sub]
  })
}
function renderMenu(menu: MenuView | null) {
  menuEl.hidden = !menu
  menuEl.replaceChildren(...list(menu?.entries ?? []))
  if (!menu?.item) return
  // ← and → give a new menu with no anchor, so the button's own rectangle is the fallback.
  const from = menu.anchor ?? rectOf(menu.item)
  const below = menu.zone !== 'side'
  menuEl.style.left = `${below ? from.x : from.x - menuEl.offsetWidth - 8}px`
  menuEl.style.top = `${below ? from.y + from.height + 4 : from.y}px`
}
function rectOf(id: string) {
  const r = host.querySelector(`[data-item="${id}"]`)!.getBoundingClientRect()
  return { x: r.x, y: r.y, width: r.width, height: r.height }
}

layout.subscribe(renderZones)
layout.menu.subscribe(renderMenu)
renderZones()

addEventListener('pointerdown', (e) => {
  const item = layout!.menu.view()?.item
  const el = e.target as Element
  if (item && !menuEl.contains(el) && !el.closest(`[data-item="${item}"]`)) layout!.menu.close()
}, true)
addEventListener('keydown', (e) => { if (layout!.menu.view() && layout!.menu.key(e.key)) e.preventDefault() })
