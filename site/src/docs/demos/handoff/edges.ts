import { approxSizeMm, createHandoff, createHandoffSpatial, createMemoryHub, type Handoff, type HandoffSpatial, type Incoming } from 'gesture-os/handoff'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find, onAct } from './lib/kit'
import { dragToSide } from './lib/drag'

const PHONE = { width: 300, height: 600 }

const markup = (s: DemoStage, hint: string, view: string) => `
  <div class="kit">
    <p class="kit-hint">${hint}</p>
    <div class="desk">
      ${view}
      <section class="kit-screen kit-other phone">
        <strong>${s.t('Phone (simulated)', 'Téléphone (simulé)')}</strong>
        <p data-phone>—</p>
        <div class="kit-bar"><button type="button" data-act="back" disabled>${s.t('Drag it back', 'Le renvoyer')}</button></div>
      </section>
    </div>
  </div>`

const CSS = `${KIT_CSS}
  .desk { display: flex; gap: 8px; flex: 1; min-height: 0; }
  .host { position: relative; flex: 1; min-width: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; }
  .phone { flex: none; width: 108px; padding: 6px; }
  .phone button { padding: 0 6px; font-size: 12px; }
  .card { box-sizing: border-box; position: absolute; left: 16px; top: 55%; width: 140px; min-height: 76px; padding: 10px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 6px 18px rgb(0 0 0 / .18); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
  .host[data-gos-handoff="aiming"] .card { left: calc(var(--gos-handoff-x) * 1px); top: calc(var(--gos-handoff-y) * 1px); translate: -50% -50%; cursor: grabbing; }
  .host[data-gos-handoff-edge="right"] { box-shadow: inset calc(var(--gos-handoff-progress) * -14px) 0 0 var(--primary); }
  .host[data-gos-handoff-edge="left"] { box-shadow: inset calc(var(--gos-handoff-progress) * 14px) 0 0 var(--primary); }
  .incoming { position: absolute; padding: 8px; border: 2px dashed var(--primary); border-radius: 10px; background: var(--card); translate: 0 -50%; }
`

/** The phone: its own handoff and spatial controller, under the device id the example names. */
function phone(s: DemoStage, hub: ReturnType<typeof createMemoryHub>) {
  const transport = hub.join({ name: s.t('Phone', 'Téléphone') })
  const handoff = createHandoff({ transport })
  const spatial = createHandoffSpatial({ handoff, transport, device: 'phone', size: () => PHONE })
  const shown = find(s.root, '[data-phone]')
  const back = onAct(s.root, 'back', () => dragToSide(spatial, 'left', PHONE, 0.25))
  let held: string | null = null
  const show = () => {
    shown.textContent = held ?? '—'
    back.disabled = held === null
  }
  handoff.register({}, {
    kind: 'doc',
    serialize: () => held,
    hydrate: (c) => ((held = String(c)), show()),
    close: () => ((held = null), show()),
  })
  return spatial
}

/** The card of this screen: what leaves and what comes back. */
function card(s: DemoStage, handoff: Handoff, el: HTMLElement) {
  handoff.register(el, {
    kind: 'doc',
    serialize: () => el.textContent!.trim(),
    hydrate: (c) => {
      el.textContent = String(c)
      el.hidden = false
    },
    close: () => (el.hidden = true),
  })
}

const props: Record<string, unknown> = {}
let mine: { handoff: Handoff; spatial: HandoffSpatial }

export default defineDemo({
  height: 440,
  html: (s) =>
    markup(
      s,
      s.t('The phone on the right is simulated. Drag the card to the right edge of this screen, in its lower half.', 'Le téléphone à droite est simulé. Faites glisser la carte vers le bord droit de cet écran, dans sa moitié basse.'),
      `<div class="host"><div class="card">${s.t('A card to send', 'Une carte à envoyer')}</div></div>`,
    ),
  css: CSS,
  ambient: (s) => {
    const hub = createMemoryHub()
    const transport = hub.join({ name: s.t('This screen', 'Cet écran') })
    const handoff = createHandoff({ transport })
    const host = find(s.root, '.host')
    const el = find(s.root, '.card')
    card(s, handoff, el)
    phone(s, hub)
    const ghost = document.createElement('div')
    ghost.className = 'incoming'
    ghost.textContent = s.t('Coming…', 'En approche…')
    return {
      handoff,
      transport,
      host,
      card: el,
      drawIncoming: (incoming: Incoming | null) => {
        if (!incoming) return ghost.remove()
        ghost.style.top = `${incoming.pos * 100}%`
        ghost.style.left = incoming.edge === 'left' ? `${incoming.progress * 24}px` : 'auto'
        ghost.style.right = incoming.edge === 'right' ? `${incoming.progress * 24}px` : 'auto'
        host.append(ghost)
      },
    }
  },
  mastok: {
    height: 500,
    html: (s) =>
      markup(
        s,
        s.t('The phone on the right is simulated. Drag the handle in the top corner to the right edge of this screen, in its lower half: it carries the card.', 'Le téléphone à droite est simulé. Faites glisser la poignée du coin vers le bord droit de cet écran, dans sa moitié basse : elle emporte la carte.'),
        '<div class="host" data-demo-mount></div>',
      ),
    ambient: (s) => {
      const hub = createMemoryHub()
      const transport = hub.join({ name: s.t('This screen', 'Cet écran') })
      const handoff = createHandoff({ transport })
      const host = find(s.root, '.host')
      const size = () => ({ width: host.clientWidth, height: host.clientHeight })
      const spatial = createHandoffSpatial({ handoff, transport, device: 'desk', size })
      phone(s, hub)
      const here = approxSizeMm(innerWidth, innerHeight)
      spatial.place({ x: 0, y: 0, ...here })
      spatial.place({ x: here.width + 10, y: 40, width: 70, height: 150 }, 'phone')
      mine = { handoff, spatial }
      return {}
    },
    props,
    app: () => {
      Object.assign(props, mine)
    },
    // The card goes on the component's screen area, once it is there.
    ready: (s) => {
      const el = document.createElement('div')
      el.className = 'card'
      el.textContent = s.t('A card to send', 'Une carte à envoyer')
      find(s.root, '[data-mh-host]').append(el)
      card(s, mine.handoff, el)
    },
  },
})
