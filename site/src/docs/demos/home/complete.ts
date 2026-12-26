import { defineDemo } from '../define'

const layers = `
  #stack { position: relative; height: 100%; }
  #home { position: absolute; inset: 0; user-select: none; -webkit-user-select: none; }
  #apps { position: absolute; inset: 0; border: 1px solid var(--border); border-radius: 12px; background: var(--card); }
  #apps[hidden] { display: none; }
  #apps [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 24px; }
  #apps [data-gos-state="paused"] { display: none; }
`

export default defineDemo({
  height: 520,
  html: (s) => `
    <p class="hint">${s.t('Tap Notes to open it, Escape closes it. Drag sideways or use the arrows for the other page.', 'Touchez « Notes » pour l’ouvrir, Échap la ferme. Faites glisser ou utilisez les flèches pour l’autre page.')}</p>
    <div id="stack"><div id="home"></div><div id="apps"></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    ${layers}
    #stack { flex: 1; min-height: 0; height: auto; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: pointer; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#home')!
    const appsHost = s.root.querySelector<HTMLElement>('#apps')!
    return { host, appsHost }
  },
  mastok: {
    ambient: () => ({}),
    height: 632,
    html: '',
    css: `#demo { display: block; } [data-mhm-tile] button { min-width: 44px; min-height: 44px; } .mhm-tile button { cursor: pointer; }`,
  },
})
