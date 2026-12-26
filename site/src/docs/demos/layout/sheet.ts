import { defineDemo } from '../define'

export default defineDemo({
  gos: false,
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
      p.textContent = s.t('Tap “Layers”, then drag the sheet by its grab bar between its stops.', 'Touchez « Layers », puis tirez la feuille par sa poignée d’un cran à l’autre.')
    },
  },
})
