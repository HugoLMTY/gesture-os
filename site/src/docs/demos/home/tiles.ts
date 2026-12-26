import { createHome } from 'gesture-os/home'
import { defineDemo } from '../define'

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('The example is on “music”. Drag sideways to see “main”, where the clock tile got a class.', 'L’exemple est sur « music ». Faites glisser sur le côté pour voir « main », où la tuile horloge a reçu une classe.')}</p>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #host { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; cursor: grab; user-select: none; -webkit-user-select: none; }
    [data-gos-home-tile] { display: grid; place-items: center; padding: 8px; text-align: center; background: #8882; border-radius: 12px; }
    [data-gos-home-tile].accent { background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const home = createHome({
      rules: { limits: { columns: 4, rows: 6 } },
      doc: { v: 1, pages: [
        { id: 'main', kind: 'grid', tiles: [{ id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 }] },
        { id: 'music', kind: 'grid', tiles: [{ id: 'player', type: 'widget', ref: 'player', col: 0, row: 0, width: 3, height: 2 }] },
      ] },
    })
    return { home, host }
  },
})
