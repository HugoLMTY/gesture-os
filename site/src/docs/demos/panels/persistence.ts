import { defineDemo } from '../define'

export default defineDemo({
  gos: false,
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
