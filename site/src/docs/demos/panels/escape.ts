import { defineDemo } from '../define'

// Only the Mastok variant has something to try: the .ts file draws nothing, and the stage says so.
export default defineDemo({
  height: 150,
  html: (s) => `<p class="hint">${s.t('This file defines three panels but mounts none, so there is nothing to see. Choose “GestureOS × Mastok” above to try Escape on real panels.', 'Ce fichier définit trois fenêtres mais n’en monte aucune : rien à voir ici. Choisissez « GestureOS × Mastok » ci-dessus pour essayer Échap sur de vraies fenêtres.')}</p>`,
  css: `
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
  `,
  ambient: () => {
    const layersButton = document.createElement('button')
    const foldButton = document.createElement('button')
    return { layersButton, foldButton }
  },
  mastok: {
    height: 652,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
    `,
    ambient: () => ({}),
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = s.t('Click in the frame, then press Escape twice to fold every panel, a third time to close those that can come back.',
        'Cliquez dans le cadre, puis appuyez deux fois sur Échap pour tout replier, une troisième fois pour fermer celles qu’on peut rouvrir.')
    },
  },
})
