import { defineDemo } from '../define'

export default defineDemo({
  height: 460,
  html: (s) => `
    <p class="hint">${s.t('Tap “notes” to open it, then “Home” to leave it. Swipe sideways to reach the “particles” page. “sky” runs behind the tiles.', 'Touchez « notes » pour l’ouvrir, puis « Accueil » pour la quitter. Glissez sur le côté pour atteindre la page « particles ». « sky » tourne derrière les tuiles.')}</p>
    <div id="stack"><div id="home"></div><div id="apps"><button type="button" id="back">${s.t('Home', 'Accueil')}</button></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #stack { position: relative; flex: 1; min-height: 0; }
    #home { position: absolute; inset: 0; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    #back { position: absolute; z-index: 1; top: 8px; right: 8px; min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    [data-gos-kind="app"] [data-gos-app] { display: grid; place-items: center; font-size: 24px; }
    #apps { position: absolute; inset: 55% 0 0; border: 1px solid var(--primary); border-radius: 12px; background: var(--card); }
    #apps[hidden] { display: none; }
    #apps [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 24px; }
    [data-gos-home-backdrop] { display: flex; justify-content: flex-end; align-items: flex-start; padding: 8px 12px; color: var(--muted-foreground); }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: pointer; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#home')!
    const appsHost = s.root.querySelector<HTMLElement>('#apps')!
    const back = s.root.querySelector<HTMLButtonElement>('#back')!
    return { host, appsHost, back }
  },
  // The component has the pages, the icon and a button back home.
  mastok: { ambient: () => ({}), height: 632, html: '', css: '#demo { display: block; } button { min-height: 44px; min-width: 44px; }' },
})
