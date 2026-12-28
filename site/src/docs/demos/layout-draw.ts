// The drawing the layout demos of the menu and arrangement guides share: plain DOM, as a page without Mastok would.
// Not a harness (a harness lives in a folder named after its guide).
import type { ItemView, Layout, LayoutView, MenuEntry, MenuView } from 'gesture-os/layout'

/** A bar per zone and a button per item. `empty` also draws the zones that accept items and hold none. */
export function drawZones(layout: Layout, host: HTMLElement, opts: { empty?: boolean } = {}) {
  let offs: (() => void)[] = []
  const button = (item: ItemView, zone: string) => {
    const el = document.createElement('button')
    el.type = 'button'
    el.textContent = item.short ?? item.label
    el.title = item.label
    el.disabled = !item.enabled
    el.dataset.item = item.id
    el.setAttribute(item.expands ? 'aria-expanded' : 'aria-pressed', String(item.active))
    offs.push(layout.item(el, item.id, zone))
    return el
  }
  const render = (view: LayoutView) => {
    offs.forEach((off) => off())
    offs = []
    host.querySelectorAll(':scope > nav[data-zone]').forEach((el) => el.remove())
    for (const zone of view.zones) {
      if (!zone.visible && !(opts.empty && zone.accepts)) continue
      const bar = host.appendChild(document.createElement('nav'))
      bar.dataset.zone = zone.id
      for (const entry of zone.entries) {
        if (entry.type === 'separator') bar.append(document.createElement('hr'))
        else if (entry.type === 'spacer') bar.appendChild(document.createElement('span')).dataset.spacer = ''
        else if (entry.type === 'item') bar.append(button(entry.item, zone.id))
        else bar.append(...entry.items.map((item) => button(item, zone.id)))
      }
      offs.push(layout.zone(bar, zone.id))
    }
  }
  layout.subscribe(render)
  render(layout.view())
}

/** The open menu, hung from the button that opened it, and closed by a press elsewhere. */
export function drawMenu(layout: Layout, menuEl: HTMLElement) {
  const list = (entries: MenuEntry[], menu: MenuView): Node[] => entries.flatMap((entry): Node[] => {
    if (entry.type === 'separator') return [document.createElement('hr')]
    if (entry.type !== 'item' && entry.type !== 'submenu') return []
    const item = entry.item
    const row = document.createElement('button')
    row.type = 'button'
    row.textContent = item.label
    if (item.keyLabel) row.appendChild(document.createElement('kbd')).textContent = item.keyLabel
    row.disabled = !item.enabled
    row.toggleAttribute('data-focused', menu.focus === item.id)
    row.onclick = () => layout.menu.activate(item.id)
    return [row]
  })
  layout.menu.subscribe((menu) => {
    menuEl.hidden = !menu
    menuEl.replaceChildren(...(menu ? list(menu.entries, menu) : []))
    if (!menu?.anchor) return
    const { x, y, width, height } = menu.anchor
    const side = menu.zone === 'side'
    const below = y < innerHeight / 2
    menuEl.style.left = `${side ? x - menuEl.offsetWidth - 8 : Math.min(x, innerWidth - menuEl.offsetWidth - 4)}px`
    menuEl.style.top = `${side ? y : below ? y + height + 4 : y - menuEl.offsetHeight - 8}px`
  })
  addEventListener('pointerdown', (e) => {
    const item = layout.menu.view()?.item
    const el = e.target as Element
    if (item && !menuEl.contains(el) && !el.closest(`[data-item="${item}"]`)) layout.menu.close()
  }, true)
}

/** What the demos of the two guides look like. */
export const CSS = `
  .host { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
  nav[data-zone] { position: absolute; z-index: 2; display: flex; gap: 6px; padding: 6px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); max-width: calc(100% - 12px); box-sizing: border-box; }
  nav[data-zone="bottom"] { left: 50%; bottom: 8px; translate: -50% 0; width: max-content; }
  nav[data-zone="bar"] { left: 0; right: 0; top: 0; max-width: none; border-width: 0 0 1px; border-radius: 0; }
  nav[data-zone="right"], nav[data-zone="side"] { right: 6px; top: 6px; flex-direction: column; }
  nav hr { align-self: stretch; margin: 0; border: 0; border-left: 1px solid var(--border); }
  nav [data-spacer] { flex: 1; min-width: 16px; min-height: 16px; }
  nav button, .btn { flex: none; min-width: 44px; min-height: 44px; padding: 0 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
  nav button { touch-action: none; user-select: none; -webkit-user-select: none; }
  button[aria-pressed="true"], button[aria-expanded="true"] { background: var(--primary); color: var(--primary-foreground); }
  button:disabled { opacity: .4; cursor: default; }
  .hint { margin: 0; padding: 8px 10px; font-size: 13px; color: var(--muted-foreground); }
  .row { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 10px; }
  #menu { position: fixed; z-index: 50; display: flex; flex-direction: column; min-width: 160px; padding: 6px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 12px 32px rgb(0 0 0 / .25); }
  #menu[hidden] { display: none; }
  #menu button { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 40px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; cursor: pointer; }
  #menu button:hover, #menu button[data-focused] { background: var(--muted); }
  #menu hr { width: 100%; border: 0; border-top: 1px solid var(--border); }
  #menu div { display: flex; flex-direction: column; padding-left: 12px; }
  kbd { font: inherit; font-size: 12px; color: var(--muted-foreground); }
`
