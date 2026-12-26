import { defineDemo } from '../define'

export default defineDemo({
  height: 460,
  html: (s) => `
    <p class="hint">${s.t('The last line opened Notes, as a tap on its icon would: it is drawn in the lower box, over the home. “sky” runs behind the tiles.', 'La dernière ligne a ouvert « Notes », comme un appui sur son icône : elle est dessinée dans le cadre du bas, par-dessus l’accueil. « sky » tourne derrière les tuiles.')}</p>
    <div id="stack"><div id="home"></div><div id="apps"></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #stack { position: relative; flex: 1; min-height: 0; }
    #home { position: absolute; inset: 0; }
    #apps { position: absolute; inset: 55% 0 0; border: 1px solid var(--primary); border-radius: 12px; background: var(--card); }
    #apps[hidden] { display: none; }
    #apps [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 24px; }
    [data-gos-home-backdrop] { display: flex; justify-content: flex-end; align-items: flex-start; padding: 8px 12px; color: var(--muted-foreground); }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: pointer; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#home')!
    const appsHost = s.root.querySelector<HTMLElement>('#apps')!
    return { host, appsHost }
  },
  // The component has the pages, the icon and a button back home.
  mastok: { ambient: () => ({}), height: 632, html: '', css: '#demo { display: block; } button { min-height: 44px; min-width: 44px; }' },
})
