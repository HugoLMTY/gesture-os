import { createCommands } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 300,
  html: (s) => `
    <p class="hint">${s.t('On load the code opens the menu at (10, 20), sets explode to 0.5 and saves a snapshot. Then the button runs undo.', 'Au chargement, le code ouvre le menu en (10, 20), met explode à 0.5 et prend un instantané. Ensuite, le bouton lance undo.')}</p>
    <button type="button" id="undo">${s.t('Undo', 'Annuler')}</button>
    <progress max="1" value="0"></progress>
    <ol id="log"></ol>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    progress { width: 100%; accent-color: var(--primary); }
    #log { margin: 0; padding-left: 20px; font: 13px/1.7 'IBM Plex Mono', ui-monospace, monospace; }
  `,
  ambient: (s) => {
    const button = s.root.querySelector<HTMLButtonElement>('#undo')!
    const bar = s.root.querySelector('progress')!
    const log = s.root.querySelector<HTMLElement>('#log')!
    const note = (text: string) => {
      log.appendChild(document.createElement('li')).textContent = text
      while (log.children.length > 5) log.firstElementChild!.remove()
    }
    const os = createCommands()
    let explode = 0
    os.value('explode', {
      range: [0, 1],
      get: () => explode,
      set: (v) => {
        explode = v
        bar.value = v
        note(`explode = ${v}`)
      },
    })
    os.command('undo', () => note('undo'))
    os.command('menu', (e) => note(`menu at ${e.at?.x}, ${e.at?.y} (source: ${e.source})`))
    return { os, button }
  },
})
