import { defineDemo } from '../define'

// Only the Mastok variant has something to try: the .ts file is the root component's setup, it draws nothing.
export default defineDemo({
  height: 150,
  html: (s) => `<p class="hint">${s.t('This file is the setup of a root component: it draws nothing by itself. Choose “GestureOS × Mastok” above to try it.', 'Ce fichier est le setup d’un composant racine : il ne dessine rien à lui seul. Choisissez « GestureOS × Mastok » ci-dessus pour essayer.')}</p>`,
  css: `
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
  `,
  mastok: {
    height: 576,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      #demo > div > div[style] > nav { position: absolute; top: 0; right: 0; z-index: 100; padding: 8px }
    `,
  },
})
