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
  height: 340,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Pin something, press Save, pin something else and go back to what you saved.', 'Épinglez quelque chose, appuyez sur Save, épinglez autre chose puis revenez à ce que vous avez enregistré.')}</p>
      <div class="row" id="pins"></div>
      <div class="row" id="saved"></div>
    </div>`,
  css: `${CSS} .row, .hint { margin-right: 90px; } .row { margin-bottom: 8px; }
    #saved button { min-height: 44px; margin: 0 6px 6px 0; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #saved button[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground); }`,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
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
    pins(layout, s.root.querySelector<HTMLElement>('#pins')!, ['export', 'grid', 'undo'])
    // Vue replaces the element it is mounted on with its own content.
    const menuEl = s.root.querySelector<HTMLElement>('#saved')!
    return { layout, menuEl }
  },
})
