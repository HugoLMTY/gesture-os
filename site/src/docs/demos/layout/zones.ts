import { defineDemo } from '../define'

export default defineDemo({
  gos: false,
  mastok: {
    height: 450,
    css: `
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    `,
    ambient: () => ({}),
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = s.t('Three kinds of zones: a dock at the top, a rail with a group, and a launcher on the left.', 'Trois sortes de zones : une barre en haut, une colonne avec un groupe, et un lanceur à gauche.')
    },
  },
})
