import { createHome } from 'gesture-os/home'
import { defineDemo } from '../define'

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Right-click a tile (or hold it, where the browser allows) to open it. Escape closes it.', 'Clic droit sur une tuile (ou appui long, si le navigateur le permet) pour l’ouvrir. Échap la referme.')}</p>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #host { position: relative; flex: 1; min-height: 0; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: context-menu; }
    [data-gos-home-tile][data-gos-opened] { z-index: 1; background: var(--primary); color: var(--primary-foreground); box-shadow: 0 12px 32px #0006; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const home = createHome({
      rules: { limits: { columns: 4, rows: 6 } },
      doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
        { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
        { id: 'weather', type: 'widget', ref: 'weather', col: 2, row: 0, width: 2, height: 1 },
      ] }] },
    })
    return { home, host }
  },
  // A tap on the tile turns it over.
  mastok: {
    ambient: () => ({}),
    height: 632,
    html: '',
    css: '#demo { display: block; } [data-mhm-tile] button { width: 100%; height: 100%; border: 0; border-radius: 12px; background: #8882; color: inherit; cursor: pointer; } button { min-height: 44px; min-width: 44px; }',
  },
})
