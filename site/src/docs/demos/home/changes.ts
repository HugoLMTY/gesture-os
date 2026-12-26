import { createHome, createHomeStage, withTile, type HomeDoc } from 'gesture-os/home'
import { defineDemo } from '../define'

export default defineDemo({
  height: 512,
  html: (s) => `
    <nav id="pages"></nav>
    <button type="button" id="remote">${s.t('Another device adds a tile', 'Un autre appareil ajoute une tuile')}</button>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    #pages { display: flex; gap: 8px; flex-wrap: wrap; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    button[aria-current] { background: var(--primary); color: var(--primary-foreground); }
    #host { position: relative; flex: 1; min-height: 0; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; }
  `,
  ambient: (s) => {
    const home = createHome({
      rules: { limits: { columns: 4, rows: 6 } },
      doc: { v: 1, pages: [
        { id: 'main', kind: 'grid', tiles: [
          { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
          { id: 'weather', type: 'widget', ref: 'weather', col: 2, row: 0, width: 2, height: 1 },
        ] },
        { id: 'more', kind: 'grid', tiles: [] },
      ] },
    })
    createHomeStage(s.root.querySelector<HTMLElement>('#host')!, home)
    const nav = s.root.querySelector<HTMLElement>('#pages')!
    const draw = () => nav.replaceChildren(...home.pages.list.map((page) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = page.id
      button.ariaCurrent = page.id === home.pages.current ? 'page' : null
      button.onclick = () => home.pages.go(page.id)
      return button
    }))
    home.pages.on('list', draw)
    home.pages.on('change', draw)
    draw()

    let changed: ((doc: unknown) => void) | undefined
    let count = 0
    s.root.querySelector<HTMLButtonElement>('#remote')!.onclick = () => {
      const id = `radio${++count}`
      const doc = withTile(home.doc, home.pages.current!, { id, type: 'widget', ref: id, col: 0, row: 0, width: 1, height: 1 })
      changed?.(doc)
    }
    const server = {
      save: async (doc: HomeDoc) => s.say(`server.save(${doc.pages.map((p) => p.id).join(', ')})`),
      onChange: (fn: (doc: unknown) => void) => { changed = fn },
    }
    return { home, server }
  },
  mastok: { ambient: () => ({}), height: 632, html: '', css: '[data-mhm-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; }' },
})
