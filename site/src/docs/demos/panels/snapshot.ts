import { createPanels } from 'gesture-os/panels'
import { defineDemo, type DemoStage } from '../define'

const hint = (s: DemoStage) =>
  s.t('Move the panel, keep the arrangement, move it again, then put it back.',
    'Déplacez la fenêtre, gardez la disposition, déplacez encore, puis remettez.')

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="col">
      <p class="hint">${hint(s)}</p>
      <div>
        <button type="button" class="btn" id="keep">${s.t('Keep this arrangement', 'Garder cette disposition')}</button>
        <button type="button" class="btn" id="apply">${s.t('Put it back', 'La remettre')}</button>
      </div>
      <div class="area"><div id="logs" class="panel"><div class="bar">${s.t('Logs', 'Journal')}</div><div class="body"><p>…</p></div></div></div>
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
  `,
  ambient: (s) => {
    const panels = createPanels()
    const root = s.root.querySelector<HTMLElement>('#logs')!
    panels.define({ id: 'logs', width: 200 }).mount({ root, bar: root.querySelector<HTMLElement>('.bar')! })
    const keepButton = s.root.querySelector<HTMLButtonElement>('#keep')!
    const applyButton = s.root.querySelector<HTMLButtonElement>('#apply')!
    return { panels, keepButton, applyButton }
  },
  mastok: {
    height: 608,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
    `,
    ambient: () => ({}),
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = hint(s)
    },
  },
})
