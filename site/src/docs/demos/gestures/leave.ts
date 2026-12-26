import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 260,
  html: (s) => `
    <p class="hint">${s.t('Click or tap a button: it fires. Press it, slide off it and release: nothing happens.', 'Cliquez ou touchez un bouton : il se déclenche. Appuyez, glissez hors du bouton et relâchez : rien ne se passe.')}</p>
    <div id="board"><button type="button">${s.t('Fire', 'Tirer')} <b>0</b></button><button type="button">${s.t('Reload', 'Recharger')} <b>0</b></button></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { flex: 1; display: flex; gap: 24px; align-items: center; justify-content: center; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; }
    #board button { min-width: 110px; min-height: 64px; padding: 0 18px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); color: var(--foreground); cursor: pointer; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const gestures = createGestures()
    attach(board, gestures)
    const fire = (button: Element) => {
      const count = button.querySelector('b')!
      count.textContent = String(Number(count.textContent) + 1)
      s.say(`fire(${button.firstChild!.textContent!.trim()})`)
    }
    return { gestures, fire }
  },
})
