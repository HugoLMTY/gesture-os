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
  height: 360,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Tap or hold a button: the line below says the gesture that was watched.', 'Touchez ou maintenez un bouton : la ligne du bas dit le geste observé.')}</p>
      <p class="hint" id="camera">${s.t('Camera: not moved', 'Caméra : pas déplacée')}</p>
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
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const layout = createLayout(host, {
      version: 1,
      zones: { bottom: { kind: 'dock', items: ['front', 'pen', 'save'] } },
      items: {
        front: { type: 'action', icon: 'box', label: 'Front' },
        pen: { type: 'action', icon: 'pen', label: 'Pen' },
        save: { type: 'action', icon: 'save', label: 'Save' },
      },
    }, { state: () => ({ canEdit: true }) })
    draw(layout, host)
    let calls = 0
    const camera = {
      front: () => { s.root.querySelector('#camera')!.textContent = `${s.t('Camera: front', 'Caméra : de face')} (${++calls})` },
    }
    return { layout, camera }
  },
})
