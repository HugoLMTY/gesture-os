declare const host: HTMLElement          // the zones
declare const options: HTMLElement       // the list of options to pin
declare const saved: HTMLElement         // the named arrangements
// ---8<---
import { createArrangements, createLayout, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['pen', 'file'] },
    right: { kind: 'rail', items: ['undo'], accepts: true },
  },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    file: { type: 'menu', icon: 'folder', label: 'File', items: ['export', 'grid', 'undo'] },
    export: { type: 'action', icon: 'download', label: 'Export' },
    grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
    undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
  },
  arrangements: { drawing: { label: 'Drawing', zones: { right: ['undo', 'grid'] } } },   // a preset
}
const PINNABLE = ['export', 'grid', 'undo']

const layout = createLayout(host, spec)
const read = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
layout.setItems(read('app.items'))                                    // where the user left things
layout.subscribeItems(() => localStorage.setItem('app.items', JSON.stringify(layout.items())))
const arrangements = createArrangements(layout, { initial: read('app.arrangements') })

const make = (parent: HTMLElement, text: string) => {
  const button = parent.appendChild(document.createElement('button'))
  button.textContent = text
  return button
}

function renderZones(view: LayoutView) {
  host.replaceChildren()
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      layout.item(make(bar, entry.item.label), entry.item.id, zone.id)
    }
  }
  options.replaceChildren()
  for (const id of PINNABLE) {
    const zone = layout.zoneOf(id)
    const button = make(options, `${zone ? 'Unpin' : 'Pin'} ${layout.item(id)!.label}`)
    button.disabled = !zone && !layout.canPlace(id, 'right')
    button.onclick = () => zone ? layout.removeItem(id) : layout.addItem(id, 'right')
  }
}

function renderSaved() {
  const { list, draft, active } = arrangements.state()
  localStorage.setItem('app.arrangements', JSON.stringify(arrangements.toJSON()))
  saved.replaceChildren()
  for (const { id, name } of list) {
    const button = make(saved, name)
    button.setAttribute('aria-pressed', String(active?.id === id))
    button.onclick = () => arrangements.choose(id)
  }
  make(saved, 'Save').onclick = () => arrangements.save()
  const back = make(saved, 'Unsaved')
  back.disabled = !draft
  back.onclick = () => arrangements.choose(null)
}

layout.subscribe(renderZones)
arrangements.subscribe(renderSaved)
renderZones(layout.view())
renderSaved()
