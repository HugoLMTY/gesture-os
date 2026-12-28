import { createLayout, type ItemView, type Layout, type LayoutView } from 'gesture-os/layout'
import { defineDemo } from '../define'

/** The demo's own drawing of a layout: a bar per zone, a button per item. */
function draw(layout: Layout, host: HTMLElement) {
  let offs: (() => void)[] = []
  const button = (item: ItemView, zone: string) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.textContent = item.label
    el.disabled = !item.enabled
    el.setAttribute('aria-pressed', String(item.active))
    offs.push(layout.item(el, item.id, zone))
    return el
  }
  const render = (view: LayoutView) => {
    offs.forEach((off) => off())
    offs = []
    host.querySelectorAll('nav[data-zone]').forEach((el) => el.remove())
    for (const zone of view.zones) {
      if (!zone.visible || zone.kind === 'panels') continue
      const bar = host.appendChild(document.createElement('nav'))
      bar.dataset.zone = zone.id
      if (zone.collapsible) {
        const fold = bar.appendChild(document.createElement('button'))
        fold.textContent = zone.collapsed ? '+' : '−'
        fold.setAttribute('aria-label', zone.id)
        fold.onclick = () => layout.toggleCollapsed(zone.id)
      }
      if (!zone.collapsed) {
        for (const entry of zone.entries) {
          if (entry.type === 'separator') bar.append(document.createElement('hr'))
          else if (entry.type === 'spacer') bar.append(Object.assign(document.createElement('span'), { style: 'flex: 1' }))
          else if (entry.type === 'item') bar.append(button(entry.item, zone.id))
          else bar.append(...entry.items.map((item) => button(item, zone.id)))
        }
      }
      offs.push(layout.zone(bar, zone.id))
    }
  }
  layout.subscribe(render)
  render(layout.view())
}

export default defineDemo({
  height: 380,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Fold the side bar (−), then reload: it is still folded. The card’s Reset forgets it.', 'Repliez la barre de côté (−), puis rechargez : elle reste repliée. Le bouton de réinitialisation de la carte l’oublie.')}</p>
      <button type="button" class="btn" id="reload">${s.t('Reload the page', 'Recharger la page')}</button>
    </div>`,
  css: `
    .host { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
    nav[data-zone] { position: absolute; z-index: 2; display: flex; gap: 6px; padding: 6px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); }
    nav[data-zone="bottom"] { left: 50%; bottom: 36px; translate: -50% 0; width: max-content; max-width: calc(100% - 12px); overflow-x: auto; }
    nav[data-zone="right"] { right: 6px; top: 6px; flex-direction: column; }
    nav [role="group"] { display: flex; flex-direction: inherit; gap: 2px; }
    nav hr { align-self: stretch; margin: 0; border: 0; border-left: 1px solid var(--border); }
    nav[data-zone="right"] hr { border-left: 0; border-top: 1px solid var(--border); }
    nav button, .btn { position: relative; flex: none; min-width: 44px; min-height: 44px; padding: 0 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; }
    nav button[aria-pressed="true"], nav button[aria-expanded="true"] { background: var(--primary); color: var(--primary-foreground); }
    nav button:disabled, .btn:disabled { opacity: .4; cursor: default; }
    .hint { margin: 0; padding: 8px 10px; font-size: 13px; color: var(--muted-foreground); }
    #reload { margin: 0 10px; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    s.root.querySelector<HTMLButtonElement>('#reload')!.onclick = () => location.reload()
    const layout = createLayout(host, {
      version: 1,
      zones: {
        bottom: { kind: 'dock', items: ['pen', 'grid'] },
        right: { kind: 'rail', collapsible: true, items: ['layers', 'help'] },
      },
      items: {
        pen: { type: 'tool', icon: 'pen', label: 'Pen' },
        grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
        layers: { type: 'action', icon: 'layers', label: 'Layers' },
        help: { type: 'action', icon: 'circle-help', label: 'Help' },
      },
    })
    draw(layout, host)
    return { layout }
  },
})
