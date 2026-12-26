import { reactive } from 'vue'
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('The example mounts a Vue application that draws the zones. “Undo” follows the state of your app.', 'L’exemple monte une application Vue qui dessine les zones. « Undo » suit l’état de votre application.')}</p>
      <button type="button" class="btn" id="edit">${s.t('Make a change (canUndo)', 'Faire une modification (canUndo)')}</button>
    </div>`,
  css: `
    .host { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
    nav[data-zone] { position: absolute; z-index: 2; display: flex; gap: 6px; padding: 6px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); }
    nav[data-zone="bottom"] { left: 50%; bottom: 36px; translate: -50% 0; width: max-content; max-width: calc(100% - 12px); overflow-x: auto; }
    nav[data-zone="right"] { right: 6px; top: 6px; flex-direction: column; }
    nav [role="group"] { display: flex; flex-direction: inherit; gap: 2px; }
    nav hr { align-self: stretch; margin: 0; border: 0; border-left: 1px solid var(--border); }
    nav[data-zone="right"] hr { border-left: 0; border-top: 1px solid var(--border); }
    nav button, .btn { position: relative; flex: none; min-width: 44px; min-height: 44px; padding: 0 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; }
    nav button[aria-pressed="true"], nav button[aria-expanded="true"] { background: var(--primary); color: var(--primary-foreground); }
    nav button:disabled, .btn:disabled { opacity: .4; cursor: default; }
    .hint { margin: 0; padding: 8px 10px; font-size: 13px; color: var(--muted-foreground); }
    #edit { margin: 0 10px; }
    nav[data-zone] { position: fixed; }
    nav[data-zone="bottom"] { bottom: 52px; }
    nav[data-zone="right"] { right: 22px; top: 130px; }
  `,
  ambient: (s) => {
    const hostEl = s.root.querySelector<HTMLElement>('#host')!
    const appState = reactive({ canUndo: false })
    s.root.querySelector<HTMLButtonElement>('#edit')!.onclick = () => { appState.canUndo = !appState.canUndo }
    const spec = {
      version: 1,
      zones: { bottom: { kind: 'dock', items: ['pen', '|', 'grid'] }, right: { kind: 'rail', items: ['undo'] } },
      items: {
        pen: { type: 'tool', icon: 'pen', label: 'Pen' },
        grid: { type: 'action', icon: 'grid-3x3', label: 'Grid' },
        undo: { type: 'action', icon: 'undo-2', label: 'Undo', when: 'canUndo' },
      },
    }
    return { hostEl, spec, appState }
  },
})
