import type { Layout } from 'gesture-os/layout'
declare const layout: Layout
declare const host: HTMLElement
// ---8<---
import type { ItemView, LayoutView, ZoneView } from 'gesture-os/layout'

let cleanups: Array<() => void> = []

function button(item: ItemView, zone: ZoneView): HTMLButtonElement {
  const el = document.createElement('button')
  el.textContent = item.label
  el.setAttribute('aria-label', item.ariaLabel ?? item.label)
  el.title = item.title ?? item.keyLabel ?? ''
  el.disabled = !item.enabled
  el.setAttribute(item.expands ? 'aria-expanded' : 'aria-pressed', String(item.active))
  el.toggleAttribute('data-armed', item.armed)          // waiting for the confirming tap
  el.toggleAttribute('data-modified', item.modified)
  el.toggleAttribute('data-focused', item.focused)      // keyboard or hand navigation
  if (item.badge !== null) el.dataset.badge = String(item.badge)
  // Enter and Space click a button without a pointer; pointers are read by layout.item.
  el.onclick = (e) => { if (e.detail === 0) layout.emit(item.id, 'tap', { source: 'key', zone: zone.id }) }
  cleanups.push(layout.item(el, item.id, zone.id))
  return el
}

function render(view: LayoutView) {
  cleanups.forEach((off) => off())
  cleanups = []
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    if (!zone.visible) continue
    const bar = document.createElement('nav')
    bar.dataset.zone = zone.id
    bar.dataset.side = zone.side ?? ''
    bar.setAttribute('aria-label', zone.label ?? zone.id)
    if (zone.collapsible) {
      const toggle = document.createElement('button')
      toggle.textContent = zone.collapsed ? '+' : '−'
      toggle.setAttribute('aria-expanded', String(!zone.collapsed))
      toggle.onclick = () => layout.toggleCollapsed(zone.id)
      bar.append(toggle)
    }
    if (!zone.collapsed) {
      for (const entry of zone.entries) {
        if (entry.type === 'separator') bar.append(document.createElement('hr'))
        else if (entry.type === 'spacer') bar.append(Object.assign(document.createElement('span'), { style: 'flex: 1' }))
        else if (entry.type === 'item') bar.append(button(entry.item, zone))
        else {
          const group = document.createElement('div')
          group.setAttribute('role', 'group')
          group.append(...entry.items.map((item) => button(item, zone)))
          bar.append(group)
        }
      }
    }
    host.append(bar)
    cleanups.push(layout.zone(bar, zone.id))
  }
}

layout.subscribe(render)
render(layout.view())
