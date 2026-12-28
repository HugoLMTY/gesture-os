import { defineDemo } from '../define'
import { CSS } from '../layout-draw'

export default defineDemo({
  height: 460,
  html: (s) => `
    <div class="app">
      <p class="hint">${s.t('Pin options to the rail, save, try the “Drawing” preset, then reload: everything is still there.', 'Épinglez des options sur la barre, enregistrez, essayez le préréglage « Drawing », puis rechargez : tout est encore là.')}</p>
      <div class="row" id="options"></div>
      <div class="row" id="saved"></div>
      <div class="row"><button type="button" class="btn" id="reload">${s.t('Reload the page', 'Recharger la page')}</button></div>
      <div class="host" id="host"></div>
    </div>`,
  css: `${CSS}
    .app { display: flex; flex-direction: column; gap: 8px; height: 100%; }
    .app > .host { flex: 1; min-height: 200px; height: auto; }
    .row { padding: 0; }
    .row button { min-height: 44px; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .row button[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    s.root.querySelector<HTMLButtonElement>('#reload')!.onclick = () => location.reload()
    return { host: s.root.querySelector('#host'), options: s.root.querySelector('#options'), saved: s.root.querySelector('#saved') }
  },
})
