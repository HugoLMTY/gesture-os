import { defineDemo } from '../define'
import { CSS } from '../layout-draw'

export default defineDemo({
  height: 280,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t(
        'Drag a separator or a spacer into the bar, or press to add it. Drag anything in the bar to move it. A mark dragged out, or pressed, is removed.',
        'Faites glisser un séparateur ou un espaceur dans la barre, ou appuyez pour l’ajouter. Tout s’y déplace en glissant. Un repère sorti de la barre, ou touché, est retiré.',
      )}</p>
      <div class="row">
        <button type="button" class="btn" id="separator">${s.t('Separator', 'Séparateur')}</button>
        <button type="button" class="btn" id="spacer">${s.t('Spacer', 'Espaceur')}</button>
      </div>
    </div>`,
  css: `${CSS}
    nav[data-zone="bottom"] { width: calc(100% - 12px); }
    nav button[data-mark="separator"] { min-width: 17px; padding: 0; border: 0; background: linear-gradient(var(--foreground), var(--foreground)) center / 1px 70% no-repeat; }
    nav button[data-mark="spacer"] { flex: 1; min-width: 44px; border-style: dashed; background: none; }
    nav button, .btn { position: relative; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    [data-dragged] { z-index: 3; opacity: .85; cursor: grabbing !important; }
    [data-dragged]:not([data-mark]) { background-color: var(--background); }
    [data-drop]::after { content: ''; position: absolute; top: -2px; bottom: -2px; width: 3px; border-radius: 2px; background: var(--primary); }
    [data-drop="before"]::after { left: -5px; }
    [data-drop="after"]::after { right: -5px; }`,
  ambient: (s) => ({ host: s.root.querySelector('#host'), addSeparator: s.root.querySelector('#separator'), addSpacer: s.root.querySelector('#spacer') }),
  mastok: {
    height: 320,
    html: (s) => `<p class="hint">${s.t(
      'Drag a separator or a spacer into the bar, or press to add it. Drag anything in the bar to move it. A mark dragged out is removed.',
      'Faites glisser un séparateur ou un espace dans la barre, ou appuyez pour l’ajouter. Tout s’y déplace en glissant. Un repère sorti de la barre est retiré.',
    )}</p>`,
    css: `
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .hint { margin: 0 0 8px; }
    `,
    ambient: () => ({}),
  },
})
