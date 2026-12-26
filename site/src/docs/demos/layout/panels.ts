import { defineDemo } from '../define'

// The .ts file draws no bar (the renderer’s part); the window is the page’s own, and the example moves it.
export default defineDemo({
  height: 240,
  html: (s) => `
    <p class="hint">${s.t('This file draws no bars: drawing them is your renderer’s part. The window is yours: drag it by its title bar. Choose “GestureOS × Mastok” above to see the bars.', 'Ce fichier ne dessine pas les barres : c’est le travail de votre moteur de rendu. La fenêtre est la vôtre : tirez sa barre de titre. Choisissez « GestureOS × Mastok » ci-dessus pour voir les barres.')}</p>
    <div id="host"><div id="window" class="panel"><div class="bar">${s.t('Layers', 'Calques')}</div><p>${s.t('Walls, floor, roof', 'Murs, sol, toit')}</p></div></div>`,
  css: `
    #host { position: relative; height: 150px; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
    .panel { position: absolute; top: 0; left: 0; box-sizing: border-box; border: 1px solid var(--border); border-radius: 12px; background: var(--card); font-size: 13px; }
    .panel:not([data-gos-ready]) { visibility: hidden }
    .panel:not([data-gos-visible]) { display: none }
    .panel .bar { display: flex; align-items: center; min-height: 44px; padding: 0 14px; font-weight: 600; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    .panel p { margin: 0 14px 10px }
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const windowEl = s.root.querySelector<HTMLElement>('#window')!
    return { host, windowEl }
  },
  mastok: {
    height: 512,
    css: `
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    `,
    ambient: () => ({}),
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = s.t('The button shows and hides the window; drag its title bar, it stays off the rail.', 'Le bouton montre et cache la fenêtre ; tirez sa barre de titre, elle reste hors de la barre de côté.')
    },
  },
})
