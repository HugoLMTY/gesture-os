import { createLayout, type Layout } from 'gesture-os/layout'
import { defineDemo } from '../define'
import { CSS, drawZones } from '../layout-draw'

/** The demo's own buttons that pin and unpin, so that there is something to arrange. */
function pins(layout: Layout, into: HTMLElement, items: string[]) {
  const render = () => into.replaceChildren(...items.map((id) => {
    const zone = layout.zoneOf(id)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'btn'
    button.textContent = `${zone ? 'Unpin' : 'Pin'} ${layout.item(id)!.label}`
    button.onclick = () => zone ? layout.removeItem(id) : layout.addItem(id, 'right')
    return button
  }))
  layout.subscribe(render)
  render()
}

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Pin something and save. Pin another thing, then choose an arrangement: “Unsaved” brings your changes back.', 'Épinglez quelque chose et enregistrez. Épinglez autre chose, puis choisissez un rangement : « Unsaved » ramène vos changements.')}</p>
      <div class="row" id="pins"></div>
      <div class="row" id="list"></div>
      <div class="row">
        <button type="button" class="btn" id="save">Save</button>
        <button type="button" class="btn" id="update">Update</button>
        <button type="button" class="btn" id="remove">Remove</button>
        <button type="button" class="btn" id="draft">Unsaved</button>
      </div>
    </div>`,
  css: `${CSS} .row, .hint { margin-right: 90px; } #list button { min-height: 44px; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #list button[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground); }
    .row { margin-bottom: 8px; }`,
  ambient: (s) => {
    const q = <T extends HTMLElement = HTMLButtonElement>(id: string) => s.root.querySelector<T>(id)!
    const host = q<HTMLElement>('#host')
    const layout: Layout = createLayout(host, {
      version: 1,
      zones: { right: { kind: 'rail', items: ['undo'], accepts: true } },
      items: {
        more: { type: 'menu', icon: 'ellipsis', label: 'More', items: ['export', 'grid', 'undo'] },
        undo: { type: 'action', icon: 'undo-2', label: 'Undo' },
        export: { type: 'action', icon: 'download', label: 'Export' },
        grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
      },
      arrangements: { sculpt: { label: s.t('Sculpt', 'Sculpture'), zones: { right: ['grid', 'undo'] } } },
    })
    drawZones(layout, host, { empty: true })
    pins(layout, q<HTMLElement>('#pins'), ['export', 'grid', 'undo'])
    return { layout, list: q<HTMLElement>('#list'), saveButton: q('#save'), updateButton: q('#update'), removeButton: q('#remove'), draftButton: q('#draft') }
  },
})
