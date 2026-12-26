import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 260,
  html: (s) => `
    <p class="hint">${s.t('One tap or click selects a note. Two quick ones rename it.', 'Un toucher ou un clic sélectionne une note. Deux rapides la renomment.')}</p>
    <div id="board"><div class="note">Note 1</div><div class="note">Note 2</div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { flex: 1; display: flex; gap: 16px; align-items: center; justify-content: center; border: 1px dashed var(--border); border-radius: 12px; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
    .note { display: grid; place-items: center; width: 40%; max-width: 160px; height: 96px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); cursor: pointer; }
    .note[data-selected] { border-color: var(--primary); }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const gestures = createGestures()
    attach(board, gestures)
    const noteAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('.note')
    const select = (x: number, y: number) => {
      const note = noteAt(x, y)
      for (const el of board.querySelectorAll('.note')) el.toggleAttribute('data-selected', el === note)
      s.say(`select(${Math.round(x)}, ${Math.round(y)})`)
    }
    const rename = (x: number, y: number) => {
      const note = noteAt(x, y)
      if (note) note.textContent += ' ✎'
      s.say(`rename(${Math.round(x)}, ${Math.round(y)})`)
    }
    return { gestures, select, rename }
  },
})
