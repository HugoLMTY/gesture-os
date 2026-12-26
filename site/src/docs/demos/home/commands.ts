import { createHome, createHomeStage } from 'gesture-os/home'
import { defineDemo } from '../define'

export default defineDemo({
  height: 400,
  html: (s) => `
    <p class="hint">${s.t('The example went to the “music” page. Click here, then use the left and right arrow keys.', 'L’exemple est allé à la page « music ». Cliquez ici, puis utilisez les flèches gauche et droite.')}</p>
    <p id="current" role="status"></p>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #current { margin: 8px 0; font-weight: 600; }
    #host { position: relative; flex: 1; min-height: 0; border: 1px solid var(--border); border-radius: 12px; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; }
  `,
  ambient: (s) => {
    const home = createHome({
      rules: { limits: { columns: 4, rows: 6 } },
      doc: { v: 1, pages: [
        { id: 'main', kind: 'grid', tiles: [{ id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 }] },
        { id: 'music', kind: 'grid', tiles: [{ id: 'player', type: 'widget', ref: 'player', col: 0, row: 0, width: 3, height: 2 }] },
      ] },
    })
    createHomeStage(s.root.querySelector<HTMLElement>('#host')!, home)
    const draw = () => (s.root.querySelector('#current')!.textContent = `${s.t('Page', 'Page')} : ${home.pages.current}`)
    home.pages.on('change', draw)
    draw()
    return { home }
  },
})
