import { defineDemo } from '../define'

export default defineDemo({
  gos: false,
  mastok: {
    height: 420,
    css: `
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    `,
    ambient: () => ({}),
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = s.t('“Views” shows its strip, with the slider the component puts there.', '« Views » montre sa barre, avec le curseur que le composant y place.')
    },
  },
})
