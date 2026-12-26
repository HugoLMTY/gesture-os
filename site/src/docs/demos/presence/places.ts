import { createGestures } from 'gesture-os'
import { createPlaces, type Presence } from 'gesture-os/presence'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { BOARD_CSS, join, pair, wander } from './lib/people'

/** Grace, who shows the 3D view and moves her pointer on it until she closes it. */
function graceOn(s: DemoStage, her: Presence) {
  const view = createPlaces({ presence: her }).canvas('view3d', { shown: true })
  wander((at) => view.shown && view.cursor(at))
  onAct(s.root, 'her', (button) => {
    view.show(!view.shown)
    button.setAttribute('aria-pressed', String(view.shown))
  })
}

const herButton = (s: DemoStage) => `<button type="button" data-act="her" aria-pressed="true">${s.t('Grace shows the view', 'Grace affiche la vue')}</button>`

let mine: Presence
const props: Record<string, unknown> = {}

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated. Close your viewer, then follow her: the example opens it again.', 'Grace est simulée. Fermez votre visionneuse puis suivez-la : l’exemple la rouvre.')}</p>
      <div class="kit-bar">
        <button type="button" data-act="close">${s.t('Close my viewer', 'Fermer ma visionneuse')}</button>
        <button type="button" data-act="follow" aria-pressed="false">${s.t('Follow Grace', 'Suivre Grace')}</button>
        ${herButton(s)}
      </div>
      <p data-avatars></p>
      <div class="board">3D</div>
    </div>`,
  css: `${KIT_CSS} ${BOARD_CSS} .board { display: grid; place-items: center; font-size: 40px; color: var(--muted-foreground); }`,
  ambient: (s) => {
    const { hub, transport, other } = pair('Desk', 'Grace')
    void transport.close()
    const presence = join(hub, s.t('You', 'Vous'))
    graceOn(s, other)
    const viewerEl = find(s.root, '.board')
    onAct(s.root, 'close', () => (viewerEl.style.display = 'none'))
    onAct(s.root, 'follow', (button) => {
      const follow = presence.self.following !== other.self.id
      presence.follow(follow ? other.self.id : null)
      button.setAttribute('aria-pressed', String(follow))
    })
    const line = find(s.root, '[data-avatars]')
    return {
      presence,
      gestures: createGestures(),
      viewerEl,
      drawAvatars: (names: string[]) => (line.textContent = `drawAvatars: ${names.join(', ') || '—'}`),
      showViewer: () => (viewerEl.style.display = ''),
    }
  },
  mastok: {
    height: 600,
    html: (s) => `
      <div class="kit">
        <p class="kit-hint">${s.t('Grace is simulated. Only those who show the view appear above it.', 'Grace est simulée. Seuls ceux qui affichent la vue apparaissent au-dessus.')}</p>
        <div class="kit-bar">${herButton(s)}</div>
        <div data-demo-mount></div>
      </div>`,
    css: '[data-demo-mount] { border: 1px solid var(--border); border-radius: 12px; }',
    ambient: (s) => {
      const { hub, transport, other } = pair('Desk', 'Grace')
      void transport.close()
      mine = join(hub, s.t('You', 'Vous'))
      graceOn(s, other)
      return {}
    },
    props,
    app: () => {
      props.presence = mine
    },
  },
})
