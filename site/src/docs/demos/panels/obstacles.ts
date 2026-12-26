import { createPanels } from 'gesture-os/panels'
import { defineDemo } from '../define'

export default defineDemo({
  height: 600,
  html: (s) => `
    <div class="col">
      <div><button type="button" class="btn" id="remove">${s.t('Remove the obstacles', 'Retirer les obstacles')}</button>
        <span class="hint">${s.t('Drag a panel against the dashed boxes.', 'Poussez une fenêtre contre les zones en pointillés.')}</span></div>
      <div class="area" id="host">
        <div class="zone" id="toolbar">${s.t('Toolbar', 'Barre d’outils')}</div>
        <div class="zone" id="drawer">${s.t('Drawer: a wall', 'Tiroir : un mur')}</div>
        <div class="zone" id="legend">${s.t('Legend (16, 400)', 'Légende (16, 400)')}</div>
        <div id="notes" class="panel"><div class="bar">Notes</div><div class="body"><p>…</p></div></div>
        <div id="logs" class="panel"><div class="bar">${s.t('Logs', 'Journal')}</div><div class="body"><p>…</p></div></div>
      </div>
    </div>`,
  css: `
    .panel { position: absolute; top: 0; left: 0; min-width: 0; }
    .panel:not([data-gos-ready]) { visibility: hidden }
    .panel:not([data-gos-visible]) { display: none }
    .panel[data-gos-collapsed] .body, .panel[data-gos-collapsed] .grip { display: none }
    .panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }
    .panel { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
    .panel:not([data-gos-visible]) { display: none }
    .panel .bar { display: flex; flex: none; gap: 6px; align-items: center; justify-content: space-between; min-height: 44px; padding: 0 0 0 14px; border-radius: 11px 11px 0 0; background: var(--muted); font-weight: 600; cursor: grab; user-select: none; -webkit-user-select: none; touch-action: none; }
    .panel[data-gos-pinned] .bar { cursor: default }
    .panel .body { flex: 1; min-height: 0; padding: 4px 14px; overflow: auto; font-size: 13px; }
    .panel .grip { align-self: flex-end; flex: none; width: 44px; height: 32px; border: 0; background: none; color: var(--muted-foreground); cursor: nwse-resize; touch-action: none; }
    .panel .grip::after { content: '◢' }
    .area { position: relative; height: 100%; border: 1px dashed var(--border); border-radius: 12px; }
    .btn { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .btn:disabled { opacity: .45; cursor: default }
    .btn[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground) }
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    .col { display: flex; flex-direction: column; height: 100% }
    .col .area { flex: 1; min-height: 0; height: auto }
    .zone { position: absolute; display: grid; place-items: center; border: 2px dashed var(--primary); border-radius: 10px; font-size: 12px; text-align: center; }
    #toolbar { top: 0; left: 0; right: 0; height: 44px }
    #drawer { top: 56px; bottom: 90px; right: 0; width: 72px }
    #legend { left: 16px; top: 400px; width: 220px; height: 64px }
  `,
  ambient: (s) => {
    const panels = createPanels()
    panels.setHost(s.root.querySelector<HTMLElement>('#host'))
    for (const [id, y] of [['notes', 70], ['logs', 230]] as const) {
      const root = s.root.querySelector<HTMLElement>(`#${id}`)!
      panels.define({ id, width: 160, defaultPosition: { anchor: 'top-left', x: 8, y } }).mount({ root, bar: root.querySelector<HTMLElement>('.bar')! })
    }
    const toolbar = s.root.querySelector<HTMLElement>('#toolbar')!
    const drawer = s.root.querySelector<HTMLElement>('#drawer')!
    return { panels, toolbar, drawer }
  },
  ready: (s, module) => {
    const button = s.root.querySelector<HTMLButtonElement>('#remove')!
    button.onclick = () => {
      ;(module.removeObstacles as () => void)()
      for (const zone of s.root.querySelectorAll<HTMLElement>('.zone')) zone.style.opacity = '0.25'
      button.disabled = true
    }
  },
  mastok: {
    height: 576,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .toolbar { display: flex; align-items: center; padding: 0 8px; border: 2px dashed var(--primary); border-radius: 10px }
      .toolbar button { min-height: 44px; margin: 0 !important }
      aside { border: 2px dashed var(--primary); border-radius: 10px; background: var(--muted); max-width: 45% }
    `,
    ambient: () => ({}),
    ready: () => {},
  },
})
