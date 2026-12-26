import { createApps } from 'gesture-os/apps'
import { defineDemo } from '../define'

const hint = (en: string, fr: string, t: (en: string, fr: string) => string) => `<p class="hint">${t(en, fr)}</p>`

export default defineDemo({
  height: 400,
  html: (s) => `
    ${hint('Drag a page by its title, press a button below, or click here and use the arrow keys.', 'Faites glisser une page par son titre, appuyez sur un bouton, ou cliquez ici puis utilisez les flèches.', s.t)}
    <div id="viewport"><div id="track"></div></div>
    <div id="dots"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #viewport { flex: 1; min-height: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; user-select: none; -webkit-user-select: none; }
    #track { display: flex; height: 100%; }
    #track section { flex: 0 0 100%; display: grid; place-items: center; }
    [data-pages-grab] { min-height: 44px; padding: 4px 24px; border: 1px dashed var(--border); border-radius: 12px; cursor: grab; }
    #dots { display: flex; justify-content: center; gap: 8px; }
    #dots button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #dots button[data-current] { background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const apps = createApps()
    const viewport = s.root.querySelector<HTMLElement>('#viewport')!
    const track = s.root.querySelector<HTMLElement>('#track')!
    const dots = s.root.querySelector<HTMLElement>('#dots')!
    const settings = { pages: { loop: true } }
    const renderPage = (id: string) => {
      const section = document.createElement('section')
      const title = section.appendChild(document.createElement('h2'))
      title.textContent = id[0]!.toUpperCase() + id.slice(1)
      title.setAttribute('data-pages-grab', '')
      return section
    }
    return { apps, viewport, track, dots, settings, renderPage }
  },
  mastok: {
    ambient: () => ({}),
    html: '',
    css: `#demo { padding: 0; } .grab { width: fit-content; margin-inline: auto; cursor: grab; padding: 8px 24px; border: 1px dashed var(--border); border-radius: 12px; user-select: none; -webkit-user-select: none; }`,
    props: { apps: createApps(), settings: { pages: { loop: true } } },
  },
})
