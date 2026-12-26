import { createPages } from 'gesture-os/pages'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <div id="view">
      <p class="hint">${s.t('Click here, then use the left and right arrow keys.', 'Cliquez ici, puis utilisez les flèches gauche et droite.')}</p>
      <h2 id="name"></h2>
      <nav id="dots"></nav>
    </div>`,
  css: `
    #view { display: flex; flex-direction: column; align-items: center; justify-content: space-between; height: 100%; border: 1px solid var(--border); border-radius: 12px; padding: 12px; text-align: center; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    nav button { min-height: 44px; margin: 0 4px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    nav button[aria-current] { background: var(--primary); color: var(--primary-foreground); }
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
    return { pages }
  },
})
