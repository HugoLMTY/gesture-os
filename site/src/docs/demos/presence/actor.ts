import { createMemoryHub, type Presence } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { join } from './lib/people'

const SEATS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3']
let others: Presence[] = []

export default defineDemo({
  height: 380,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Alan and Ada are simulated. Their cursors press seats like fingers, and each press claims one.', 'Alan et Ada sont simulés. Leurs curseurs appuient sur les sièges comme des doigts, et chaque appui en réserve un.')}</p>
      <div class="seats">${SEATS.map((id) => `<div data-seat="${id}"><b>${id}</b><span></span></div>`).join('')}</div>
      <div class="kit-bar"><button type="button" data-act="free">${s.t('Free all seats', 'Libérer les sièges')}</button></div>
    </div>
    <div class="hands"></div>`,
  css: `${KIT_CSS}
    .seats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; flex: 1; min-height: 0; }
    .seats div { display: grid; place-content: center; text-align: center; border: 2px solid var(--border); border-radius: 12px; background: var(--card); }
    .seats div[data-taken] { border-color: var(--primary); }
    .hands div { position: fixed; z-index: 5; margin: -10px 0 0 -10px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--primary); pointer-events: none; transition: left .5s, top .5s; white-space: nowrap; text-indent: 24px; font-size: 12px; line-height: 20px; }
    .hands div[data-down] { background: var(--primary); }
  `,
  ambient: (s) => {
    const hub = createMemoryHub()
    const presence = join(hub, s.t('You', 'Vous'))
    others = [join(hub, 'Alan'), join(hub, 'Ada')]
    const seat = (id: string) => find(s.root, `[data-seat="${id}"]`)
    onAct(s.root, 'free', () => {
      for (const id of SEATS) {
        seat(id).removeAttribute('data-taken')
        seat(id).querySelector('span')!.textContent = ''
      }
    })
    return {
      presence,
      seatAt: (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-seat]')?.dataset.seat ?? null,
      claim: (id: string, participantId: string) => {
        seat(id).setAttribute('data-taken', '')
        seat(id).querySelector('span')!.textContent = presence.get(participantId)?.name ?? ''
      },
    }
  },
  ready: (s) => {
    const layer = find(s.root, '.hands')
    others.forEach((person, i) => {
      const mark = layer.appendChild(document.createElement('div'))
      mark.textContent = person.self.name
      let turn = i * 3
      const visit = () => {
        const box = find(s.root, `[data-seat="${SEATS[(turn += 5) % SEATS.length]}"]`).getBoundingClientRect()
        const at = { x: (box.x + box.width / 2) / innerWidth, y: (box.y + box.height / 2 + (i ? 14 : -14)) / innerHeight }
        mark.style.left = `${at.x * 100}vw`
        mark.style.top = `${at.y * 100}vh`
        person.cursor({ ...at, down: false })
        // Down once it is there, then up: a tap. Spaced, as cursors are sent at most 20 times a second.
        setTimeout(() => (mark.toggleAttribute('data-down', true), person.cursor({ ...at, down: true })), 600)
        setTimeout(() => (mark.toggleAttribute('data-down', false), person.cursor({ ...at, down: false })), 900)
      }
      setTimeout(() => (visit(), setInterval(visit, 2200)), i * 1100)
    })
  },
})
