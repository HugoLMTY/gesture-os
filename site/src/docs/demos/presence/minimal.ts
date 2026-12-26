import { broadcastTransport, createPresence, type Presence } from 'gesture-os/presence'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find, ownChannel } from '../handoff/lib/kit'
import { BOARD_CSS, dot, wander } from './lib/people'

const markup = (s: DemoStage, view: string) => `
  <div class="kit">
    <p class="kit-hint">${s.t('Grace is simulated, in this frame. Move your pointer over your board: her screen, below, shows it.', 'Grace est simulée, dans ce cadre. Passez le pointeur sur votre tableau : son écran, en dessous, le montre.')}</p>
    ${view}
    <section class="kit-screen kit-other mini" data-grace><strong>${s.t('Grace’s screen (simulated)', 'L’écran de Grace (simulé)')}</strong></section>
  </div>`

function grace(s: DemoStage): Presence {
  const her = createPresence({ transport: broadcastTransport({ name: 'Grace' }), session: 'project-42', name: 'Grace' })
  const screen = find(s.root, '[data-grace]')
  her.on('cursor', ({ id, cursor }) => dot(screen, id, cursor, her.get(id)?.name))
  wander((at) => her.cursor(at))
  return her
}

export default defineDemo({
  height: 460,
  html: (s) => markup(s, '<p data-people></p><div id="board" class="board"></div>'),
  css: `${KIT_CSS} ${BOARD_CSS}`,
  ambient: (s) => {
    ownChannel(`${s.variant}:presence/minimal`)
    grace(s)
    const board = find(s.root, '#board')
    const people = find(s.root, '[data-people]')
    return {
      board,
      drawPeople: (names: string[]) => (people.textContent = `drawPeople: ${names.join(', ')}`),
      drawCursor: (id: string, at: { left: number; top: number } | null) =>
        dot(board, id, at && { x: at.left / board.clientWidth, y: at.top / board.clientHeight }, 'Grace'),
    }
  },
  mastok: {
    height: 640,
    html: (s) => markup(s, '<div data-demo-mount></div>'),
    css: '[data-demo-mount] { border: 1px solid var(--border); border-radius: 12px; }',
    ambient: (s) => {
      ownChannel(`${s.variant}:presence/minimal`)
      grace(s)
      return {}
    },
  },
})
