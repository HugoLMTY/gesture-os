import { createPings, type Ping, type Presence } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { BOARD_CSS, join, pair } from './lib/people'

/** Grace pings a spot every few seconds. */
function graceAt(her: Presence) {
  const pings = createPings({ presence: her })
  const spots = [{ x: 0.7, y: 0.3 }, { x: 0.3, y: 0.65 }, { x: 0.75, y: 0.75 }]
  let n = 0
  const ping = () => pings.ping(spots[n++ % spots.length]!)
  setTimeout(ping, 600)
  setInterval(ping, 4500)
}

let mine: Presence
const props: Record<string, unknown> = {}

export default defineDemo({
  height: 380,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated and pings now and then. Click the board, keep the pointer on it and type “!”. A click on a mark centres on it.', 'Grace est simulée et fait signe de temps en temps. Cliquez sur le tableau, gardez-y le pointeur et tapez « ! ». Un clic sur un repère le recentre.')}</p>
      <div class="board"><div class="aim" hidden></div></div>
    </div>`,
  css: `${KIT_CSS} ${BOARD_CSS}
    .board .mark { position: absolute; margin: -22px 0 0 -22px; min-width: 44px; height: 44px; padding: 0; border-radius: 50%; border: 3px solid var(--primary); }
    .aim { position: absolute; width: 72px; height: 72px; margin: -36px 0 0 -36px; border: 2px dashed var(--foreground); border-radius: 12px; pointer-events: none; }
  `,
  ambient: (s) => {
    const { hub, transport, other } = pair('Desk', 'Grace')
    void transport.close()
    const presence = join(hub, s.t('You', 'Vous'))
    graceAt(other)
    const board = find(s.root, '.board')
    // What the page does beside the example: it says where this pointer is.
    board.addEventListener('pointermove', (e) => {
      const box = board.getBoundingClientRect()
      presence.cursor({ x: (e.clientX - box.x) / box.width, y: (e.clientY - box.y) / box.height })
    })
    const aim = find(s.root, '.aim')
    return {
      presence,
      marks: board,
      drawMark: (ping: Ping) => {
        const mark = board.appendChild(document.createElement('button'))
        mark.type = 'button'
        mark.className = 'mark'
        mark.dataset.ping = ping.id
        mark.textContent = (presence.get(ping.from)?.name ?? '?').slice(0, 1)
        mark.style.left = `${ping.at.x * 100}%`
        mark.style.top = `${ping.at.y * 100}%`
      },
      removeMark: (id: string) => board.querySelector(`[data-ping="${CSS.escape(id)}"]`)?.remove(),
      centreOn: (at: Ping['at']) => {
        aim.hidden = false
        aim.style.left = `${at.x * 100}%`
        aim.style.top = `${at.y * 100}%`
        s.say(`centreOn(${at.x.toFixed(2)}, ${at.y.toFixed(2)})`)
      },
    }
  },
  mastok: {
    height: 480,
    html: (s) => `
      <div class="kit">
        <p class="kit-hint">${s.t('Grace is simulated and pings now and then. “!”, a middle click or ⌘/Ctrl click pings; click a mark to be told where to centre.', 'Grace est simulée et fait signe de temps en temps. « ! », un clic central ou ⌘/Ctrl clic font signe ; cliquez un repère pour recevoir l’endroit à centrer.')}</p>
        <div data-demo-mount></div>
      </div>`,
    css: '[data-demo-mount] { border: 1px solid var(--border); border-radius: 12px; }',
    ambient: (s) => {
      const { hub, transport, other } = pair('Desk', 'Grace')
      void transport.close()
      mine = join(hub, s.t('You', 'Vous'))
      graceAt(other)
      return { centreOn: (at: { x: number; y: number }) => s.say(`centreOn(${at.x.toFixed(2)}, ${at.y.toFixed(2)})`) }
    },
    props,
    app: () => {
      props.presence = mine
    },
  },
})
