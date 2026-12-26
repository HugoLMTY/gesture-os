import { attach, attachKeys, createCommands, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <p class="hint">${s.t('Move the slider. Or click the drawing, then Alt + drag up and down, or press E and Shift + E. Each finished change goes to undo once.', 'Bougez la réglette. Ou cliquez le dessin, puis Alt + glisser en haut et en bas, ou tapez E et Maj + E. Chaque changement fini part une fois vers l’annulation.')}</p>
    <input type="range" min="0" max="1" step="0.01" value="0" aria-label="explode">
    <div id="board"><i></i><i></i><i></i></div>
    <p class="undo"></p>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    input { width: 100%; min-height: 44px; margin: 0; accent-color: var(--primary); }
    #board { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: calc(var(--e, 0) * 36px); border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; }
    #board i { width: 120px; height: 28px; border: 2px solid var(--primary); border-radius: 8px; background: var(--card); }
    .undo { margin: 0; min-height: 20px; font: 12px 'IBM Plex Mono', ui-monospace, monospace; }
  `,
  ambient: (s) => {
    const slider = s.root.querySelector<HTMLInputElement>('input')!
    const board = s.root.querySelector<HTMLElement>('#board')!
    const line = s.root.querySelector<HTMLElement>('.undo')!
    const gestures = createGestures()
    attach(board, gestures)
    const os = createCommands({
      gestures,
      bindings: {
        explode: [{ trigger: 'mouse:Alt+drag', map: 'y' }, { trigger: 'key:E', step: 0.25 }, { trigger: 'key:Shift+E', step: -0.25 }],
      },
    })
    attachKeys(window, os, { editable: true })
    let explode = 0
    const view = {
      get explode() { return explode },
      set explode(v: number) {
        explode = v
        board.style.setProperty('--e', String(v))
      },
    }
    const undo = {
      push(entry: unknown) {
        const [from, to] = (entry as { explode: [number, number] }).explode
        line.textContent = `undo.push: ${from.toFixed(2)} → ${to.toFixed(2)}`
      },
    }
    return { os, view, undo, slider }
  },
})
