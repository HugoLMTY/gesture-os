import { createHome, createHomeStage } from 'gesture-os/home'
import { defineDemo } from '../define'

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Go to the other page, then reload: you come back to it.', 'Passez à l’autre page, puis rechargez : vous y revenez.')}</p>
    <nav id="pages"></nav>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #pages { display: flex; flex-wrap: wrap; gap: 8px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    button[aria-current] { background: var(--primary); color: var(--primary-foreground); }
    #host { position: relative; flex: 1; min-height: 0; }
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
    const nav = s.root.querySelector<HTMLElement>('#pages')!
    const draw = () => {
      const reload = document.createElement('button')
      reload.type = 'button'
      reload.textContent = s.t('Reload the page', 'Recharger la page')
      reload.onclick = () => location.reload()
      nav.replaceChildren(...home.pages.list.map((page) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = page.id
        button.ariaCurrent = page.id === home.pages.current ? 'page' : null
        button.onclick = () => home.pages.go(page.id)
        return button
      }), reload)
    }
    home.pages.on('change', draw)
    draw()
    return { home }
  },
})
