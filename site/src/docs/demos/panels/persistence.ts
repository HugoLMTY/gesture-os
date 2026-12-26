import { defineDemo } from '../define'

// Only the Mastok variant has something to try: the .ts file draws nothing, and the stage says so.
export default defineDemo({
  height: 150,
  html: (s) => `<p class="hint">${s.t('This file wires Save and Revert but mounts no panel, so there is nothing to move. Choose “GestureOS × Mastok” above to try it.', 'Ce fichier branche Enregistrer et Annuler mais ne monte aucune fenêtre : rien à déplacer. Choisissez « GestureOS × Mastok » ci-dessus pour essayer.')}</p>`,
  css: `
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
  `,
  ambient: () => {
    const saveButton = document.createElement('button')
    const revertButton = document.createElement('button')
    const status = document.createElement('p')
    return { mapId: 'demo', saveButton, revertButton, status }
  },
  mastok: {
    height: 608,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
    `,
    ambient: () => ({}),
    props: { mapId: 'demo' },
    app: (_app, s) => {
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = s.t('Move the panel, then Save or Revert. Saved, it keeps its place after a reload.',
        'Déplacez la fenêtre, puis Save ou Revert. Enregistrée, elle garde sa place au rechargement.')
    },
  },
})
