import { createHandoff, createHandoffSpatial, createMemoryHub, type Handoff, type HandoffSpatial } from 'gesture-os/handoff'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find, onAct, questions } from './lib/kit'
import { dragToSide } from './lib/drag'

const TABLET = { width: 700, height: 500 }

const markup = (s: DemoStage, view: string) => `
  <div class="kit">
    <p class="kit-hint">${s.t('The tablet is simulated. Make it drag its view off its right edge, then bring your pointer (or finger) in through the left edge of this screen.', 'La tablette est simulée. Faites-lui sortir sa vue par son bord droit, puis faites entrer votre pointeur (ou votre doigt) par le bord gauche de cet écran.')}</p>
    <div class="kit-bar"><button type="button" data-act="drag">${s.t('The tablet drags its view out', 'La tablette sort sa vue')}</button><span data-state role="status"></span></div>
    ${view}
  </div>`

const CSS = `${KIT_CSS}
  .host { position: relative; display: grid; place-items: center; flex: 1; min-height: 0; overflow: hidden; border: 2px solid var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; }
`

/** This screen's controller and a tablet's, neither of them placed yet. */
function screens(s: DemoStage, host: HTMLElement) {
  const hub = createMemoryHub()
  const transport = hub.join({ name: s.t('This screen', 'Cet écran') })
  const handoff = createHandoff({ transport })
  // A long window: the reader has to read before moving the pointer.
  const spatial = createHandoffSpatial({ handoff, transport, device: 'desk', size: () => ({ width: host.clientWidth, height: host.clientHeight }), pairWindow: 30_000 })
  const link = hub.join({ name: s.t('Tablet', 'Tablette') })
  const theirs = createHandoff({ transport: link })
  theirs.register({}, { kind: 'doc', serialize: () => 'x', hydrate: () => {} })
  const tablet = createHandoffSpatial({ handoff: theirs, transport: link, device: 'tablet', size: () => TABLET })
  const state = find(s.root, '[data-state]')
  onAct(s.root, 'drag', () => {
    state.textContent = s.t('Now come in from the left.', 'Entrez maintenant par la gauche.')
    dragToSide(tablet, 'right', TABLET, 0.5)
  })
  spatial.on('pairing', (e) => {
    if (e.phase === 'accepted') state.textContent = s.t('Both screens are placed.', 'Les deux écrans sont placés.')
    else if (e.phase === 'declined') state.textContent = s.t('Declined.', 'Refusé.')
  })
  return { handoff, spatial }
}

const props: Record<string, unknown> = {}
let mine: { handoff: Handoff; spatial: HandoffSpatial }

export default defineDemo({
  height: 440,
  html: (s) => markup(s, `<div class="host">${s.t('This screen', 'Cet écran')}</div>`),
  css: CSS,
  ambient: (s) => {
    const host = find(s.root, '.host')
    const { spatial } = screens(s, host)
    const { ask, close } = questions(s.root, s.t('Yes', 'Oui'), s.t('No', 'Non'))
    return { spatial, host, question: { open: ask, close } }
  },
  mastok: {
    height: 480,
    html: (s) => markup(s, '<div class="host" data-demo-mount></div>'),
    ambient: (s) => {
      mine = screens(s, find(s.root, '.host'))
      return {}
    },
    props,
    app: () => {
      Object.assign(props, mine)
    },
  },
})
