import { defineDemo } from '../define'

export default defineDemo({
  gos: false,
  mastok: {
    height: 470,
    css: `
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    `,
    ambient: () => ({}),
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = s.t('Shorten the view with the slider: the last items leave the rail.', 'Raccourcissez la vue avec le curseur : les derniers éléments quittent la barre.')
    },
  },
})
