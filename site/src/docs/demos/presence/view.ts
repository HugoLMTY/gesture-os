import { defineDemo } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { BOARD_CSS, join, pair } from './lib/people'

interface View { x: number; y: number; zoom: number }

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated and keeps panning. Drag the map yourself, or press her name to follow her view.', 'Grace est simulée et se promène sur la carte. Faites glisser la carte, ou appuyez sur son nom pour suivre sa vue.')}</p>
      <div class="kit-bar" data-avatars></div>
      <p data-theirs></p>
      <div class="board"><div class="world"><b style="left: 0; top: 0">A</b><b style="left: 120px; top: -60px">B</b><b style="left: -110px; top: 50px">C</b></div></div>
    </div>`,
  css: `${KIT_CSS} ${BOARD_CSS}
    .board { cursor: grab; }
    .world { position: absolute; left: 50%; top: 50%; }
    .world b { position: absolute; display: grid; place-items: center; width: 56px; height: 56px; margin: -28px 0 0 -28px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); }
  `,
  ambient: (s) => {
    const { hub, transport, other } = pair('Desk', 'Grace')
    void transport.close()
    const presence = join(hub, s.t('You', 'Vous'))

    let a = 0
    const theirs = find(s.root, '[data-theirs]')
    setInterval(() => {
      a += 0.08
      const state = { x: Math.round(60 * Math.cos(a)), y: Math.round(40 * Math.sin(a)), zoom: 1 }
      other.view(state)
      theirs.textContent = `${s.t('Grace’s view', 'Vue de Grace')}: ${state.x}, ${state.y}`
    }, 200)

    const board = find(s.root, '.board')
    const world = find(s.root, '.world')
    const camera = {
      x: 0,
      y: 0,
      zoom: 1,
      onchange: () => {},
      set(state: unknown) {
        Object.assign(camera, state as View)
        world.style.translate = `${-camera.x}px ${-camera.y}px`
        world.style.scale = String(camera.zoom)
      },
    }
    let from: { x: number; y: number } | null = null
    board.addEventListener('pointerdown', (e) => {
      from = { x: e.clientX, y: e.clientY }
      board.setPointerCapture(e.pointerId)
    })
    board.addEventListener('pointerup', () => (from = null))
    board.addEventListener('pointermove', (e) => {
      if (!from) return
      camera.set({ x: camera.x - (e.clientX - from.x), y: camera.y - (e.clientY - from.y), zoom: camera.zoom })
      from = { x: e.clientX, y: e.clientY }
      camera.onchange()
    })

    const avatars = find(s.root, '[data-avatars]')
    const button = avatars.appendChild(document.createElement('button'))
    button.type = 'button'
    button.textContent = 'Grace'
    button.dataset.participant = other.self.id
    button.setAttribute('aria-pressed', 'false')
    presence.on('follow', ({ id }) => button.setAttribute('aria-pressed', String(!!id)))
    return { presence, camera, avatars }
  },
})
