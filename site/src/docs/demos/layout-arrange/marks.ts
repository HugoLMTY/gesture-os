import { defineDemo } from '../define'
import { CSS } from '../layout-draw'

export default defineDemo({
  height: 260,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Add a separator or a spacer to the dock, then press one to remove it.', 'Ajoutez un séparateur ou un espaceur à la barre, puis appuyez dessus pour le retirer.')}</p>
      <div class="row">
        <button type="button" class="btn" id="separator">${s.t('Add a separator', 'Ajouter un séparateur')}</button>
        <button type="button" class="btn" id="spacer">${s.t('Add a spacer', 'Ajouter un espaceur')}</button>
      </div>
    </div>`,
  css: `${CSS}
    nav[data-zone="bottom"] { width: calc(100% - 12px); }
    nav button[data-mark="separator"] { min-width: 17px; padding: 0; border: 0; background: linear-gradient(var(--foreground), var(--foreground)) center / 1px 70% no-repeat; }
    nav button[data-mark="spacer"] { flex: 1; min-width: 44px; border-style: dashed; background: none; }`,
  ambient: (s) => ({ host: s.root.querySelector('#host'), addSeparator: s.root.querySelector('#separator'), addSpacer: s.root.querySelector('#spacer') }),
})
