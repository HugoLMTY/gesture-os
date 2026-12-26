import { defineDemo } from '../define'
import { KIT_CSS, addLine, find } from '../handoff/lib/kit'
import { BOARD_CSS, dot } from './lib/people'

export default defineDemo({
  height: 400,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('This example needs nothing from the page. Grace is scripted by it; the board and the list show what it logs.', 'Cet exemple n’attend rien de la page. Il écrit lui-même le scénario de Grace ; le tableau et la liste montrent ce qu’il journalise.')}</p>
      <div class="board"></div>
      <ul data-log></ul>
    </div>`,
  css: `${KIT_CSS} ${BOARD_CSS} .dot { transition: left .3s, top .3s; }`,
  ambient: (s) => {
    const board = find(s.root, '.board')
    const list = find(s.root, '[data-log]')
    console.log = (...parts: unknown[]) => {
      const [name, x, y] = parts
      if (typeof x !== 'number' || typeof y !== 'number') return
      dot(board, String(name), { x, y }, String(name))
      addLine(list, `console.log: ${String(name)} ${x} ${y}`, 3)
    }
    return {}
  },
})
