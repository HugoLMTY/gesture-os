import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div class="area">
      <div id="logs" class="panel">
        <div class="bar">${s.t('Logs', 'Journal')}</div>
        <div class="body">
          <p>${s.t('Drag me by the title bar.', 'Déplacez-moi par la barre de titre.')}</p>
          <p>${s.t('A double tap on it collapses the panel.', 'Un double appui dessus replie la fenêtre.')}</p>
        </div>
      </div>
    </div>`,
  // The first lines are those of the panels guide.
  css: `
    .panel { position: absolute; top: 0; left: 0; }
    .panel:not([data-gos-ready]) { visibility: hidden }
    .panel:not([data-gos-visible]) { display: none }
    .panel[data-gos-collapsed] .body { display: none }
    .panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }

    .area { position: relative; height: 100%; border: 1px dashed var(--border); border-radius: 12px; }
    .panel { border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px rgb(0 0 0 / .18); overflow: hidden; }
    .panel .bar { display: flex; align-items: center; min-height: 44px; padding: 0 14px; background: var(--muted); font-weight: 600; cursor: grab; user-select: none; -webkit-user-select: none; }
    .panel .body { padding: 4px 14px; font-size: 13px; }
  `,
  mastok: {
    height: 512,
    css: '.area { border: 0; }',
  },
})
