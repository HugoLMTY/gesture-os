import { createLayout } from 'gesture-os/layout'
import { defineDemo } from '../define'
import { CSS, drawZones } from '../layout-draw'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Drag an option onto a bar. The side rail takes anything, the bottom dock takes toggles only.', 'Faites glisser une option sur une barre. La barre de côté prend tout, le dock du bas seulement les interrupteurs.')}</p>
      <div class="row" id="palette"></div>
    </div>`,
  css: `${CSS}
    #palette button { min-height: 44px; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: grab; }
    .row, .hint { margin-right: 90px; }
    nav[data-zone="right"] { min-width: 58px; min-height: 180px; border-style: dashed; }
    nav[data-zone="bottom"] { min-width: 180px; min-height: 58px; }
    nav[data-allowed] { border-color: var(--primary); border-width: 2px; border-style: solid; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const palette = s.root.querySelector<HTMLElement>('#palette')!
    const layout = createLayout(host, {
      version: 1,
      zones: {
        bottom: { kind: 'dock', items: ['pen'], accepts: ['toggle'] },
        right: { kind: 'rail', items: [], accepts: true },
      },
      items: {
        pen: { type: 'tool', icon: 'pen', label: 'Pen' },
        more: { type: 'menu', icon: 'ellipsis', label: 'More', items: ['export', 'grid', 'snap'] },
        export: { type: 'action', icon: 'download', label: 'Export' },
        grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid' },
        snap: { type: 'toggle', icon: 'magnet', label: 'Snap' },
      },
    }, { actions: { export: () => { s.say('export'); return true } } })
    for (const id of ['export', 'grid', 'snap']) {
      const tile = palette.appendChild(document.createElement('button'))
      tile.type = 'button'
      tile.draggable = true
      tile.dataset.item = id
      tile.textContent = layout.item(id)!.label
    }
    drawZones(layout, host, { empty: true })
    return { host, palette, layout }
  },
})
