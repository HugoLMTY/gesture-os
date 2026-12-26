import { createPanels } from 'gesture-os/panels'
import { defineDemo } from '../define'

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="col">
      <div><button type="button" class="btn" id="open">${s.t('Open the logs', 'Ouvrir le journal')}</button>
        <span id="status" class="hint" role="status"></span></div>
      <div class="area">
        <div id="logs" class="panel">
          <div class="bar">${s.t('Logs', 'Journal')}
            <span>
              <button type="button" class="tool" id="pin" aria-pressed="false" aria-label="${s.t('Pin', 'Épingler')}">📌</button>
              <button type="button" class="tool" id="close" aria-label="${s.t('Close', 'Fermer')}">×</button>
            </span>
          </div>
          <div class="body"><p>${s.t('It was moved to a corner, unfolded and made a little see-through.', 'La fenêtre a été placée en haut, dépliée et rendue un peu transparente.')}</p></div>
        </div>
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
    .tool { min-width: 44px; min-height: 44px; border: 0; border-radius: 10px; background: none; color: inherit; cursor: pointer; }
    .tool[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground) }
  `,
  ambient: (s) => {
    const panels = createPanels()
    const root = s.root.querySelector<HTMLElement>('#logs')!
    const logs = panels.define({ id: 'logs', width: 250 })
    logs.mount({ root, bar: root.querySelector<HTMLElement>('.bar')! })
    const openButton = s.root.querySelector<HTMLButtonElement>('#open')!
    const closeButton = s.root.querySelector<HTMLButtonElement>('#close')!
    const pinButton = s.root.querySelector<HTMLButtonElement>('#pin')!
    const status = s.root.querySelector<HTMLElement>('#status')!
    return { logs, openButton, closeButton, pinButton, status }
  },
  mastok: {
    height: 576,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
    `,
    ambient: () => ({}),
  },
})
