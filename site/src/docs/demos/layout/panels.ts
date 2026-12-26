import { defineDemo } from '../define'

// Only the Mastok variant has something to try: the .ts file draws nothing, and the stage says so.
export default defineDemo({
  height: 150,
  html: (s) => `<p class="hint">${s.t('This file drives the layout and draws nothing: drawing is your renderer’s part. Choose “GestureOS × Mastok” above to try it drawn.', 'Ce fichier pilote la disposition sans rien dessiner : le dessin revient à votre moteur de rendu. Choisissez « GestureOS × Mastok » ci-dessus pour l’essayer dessiné.')}</p><div id="host"></div>`,
  css: `
    #host { position: relative; height: 40px }
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const windowEl = host.appendChild(document.createElement('div'))
    windowEl.hidden = true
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
