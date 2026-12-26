import { createPages } from 'gesture-os/pages'
import { defineDemo } from '../define'

export default defineDemo({
  height: 260,
  html: (s) => `
    <p class="hint">${s.t('Pick a page, then reload: you come back to it.', 'Choisissez une page, puis rechargez : vous y revenez.')}</p>
    <h2 id="name"></h2>
    <nav id="dots"></nav>
    <p><button type="button" id="reload">${s.t('Reload the page', 'Recharger la page')}</button></p>`,
  css: `
    #demo { text-align: center; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    button { min-height: 44px; margin: 0 4px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    button[aria-current] { background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const pages = createPages({ pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }] })
    const draw = () => {
      s.root.querySelector('#name')!.textContent = pages.list[pages.index]!.name!
      s.root.querySelector('#dots')!.replaceChildren(...pages.list.map((p) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = p.name!
        button.ariaCurrent = p.id === pages.current ? 'page' : null
        button.onclick = () => pages.go(p.id)
        return button
      }))
    }
    pages.on('change', draw)
    draw()
    s.root.querySelector<HTMLButtonElement>('#reload')!.onclick = () => location.reload()
    return { pages }
  },
})
