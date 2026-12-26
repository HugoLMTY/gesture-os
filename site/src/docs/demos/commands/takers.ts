import { attachKeys, createCommands } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Tap items to select them, then press Escape: the selection is emptied first; with nothing selected, Escape closes the panel.', 'Touchez des éléments pour les sélectionner, puis faites Échap : la sélection se vide d’abord ; sans sélection, Échap ferme le panneau.')}</p>
    <div class="row"><button type="button" class="item" aria-pressed="false">A</button><button type="button" class="item" aria-pressed="false">B</button><button type="button" class="item" aria-pressed="false">C</button></div>
    <div class="row"><button type="button" class="esc">Escape</button><button type="button" class="open">${s.t('Open the panel', 'Ouvrir le panneau')}</button></div>
    <div class="panel">${s.t('Panel', 'Panneau')}</div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .row { display: flex; gap: 8px; }
    .item[aria-pressed='true'] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .panel { flex: 1; display: grid; place-items: center; border: 2px solid var(--border); border-radius: 12px; background: var(--muted); }
    .panel[hidden] { display: none; }
  `,
  ambient: (s) => {
    const items = [...s.root.querySelectorAll<HTMLButtonElement>('.item')]
    const panel = s.root.querySelector<HTMLElement>('.panel')!
    const os = createCommands({ bindings: { deselect: ['key:Escape'], close: ['key:Escape'] } })
    attachKeys(window, os)
    for (const item of items) item.onclick = () => item.setAttribute('aria-pressed', String(item.getAttribute('aria-pressed') !== 'true'))
    // For a screen with no keyboard: the same key, sent to the window.
    s.root.querySelector<HTMLButtonElement>('.esc')!.onclick = () => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    s.root.querySelector<HTMLButtonElement>('.open')!.onclick = () => (panel.hidden = false)
    const selection = {
      get length() {
        return items.filter((item) => item.getAttribute('aria-pressed') === 'true').length
      },
      clear() {
        for (const item of items) item.setAttribute('aria-pressed', 'false')
        s.say('selection.clear()')
      },
    }
    const closePanel = () => {
      panel.hidden = true
      s.say('closePanel()')
    }
    return { os, selection, closePanel }
  },
})
