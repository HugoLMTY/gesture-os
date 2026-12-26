import { createMemoryHub, createPresence, type Presence, type Transport } from 'gesture-os/presence'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, addLine, find, onAct } from '../handoff/lib/kit'
import { join } from './lib/people'

// Léa is a second guest, not invited at first: what her screen sees shows what `invite()` of the example does.
let lea: Presence
let guestLink: Transport
let host: string

/** A line with who `presence` sees, and their roles. */
function sees(line: HTMLElement, presence: Presence, t: DemoStage['t']) {
  const draw = () => {
    const others = presence.participants().filter((p) => !p.self)
    line.textContent = others.length ? others.map((p) => `${p.name} (${p.role})`).join(', ') : t('nobody', 'personne')
  }
  presence.on('participants', draw)
  draw()
}

const bridged = { account: 'host' as const }
const props: Record<string, unknown> = {}
let mine: Presence

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The guests are simulated. Sam was invited from the start; Léa is not until you call the example’s invite().', 'Les personnes invitées sont simulées. Sam l’était dès le départ ; Léa ne l’est pas tant que vous n’appelez pas invite(), la fonction de l’exemple.')}</p>
      <div class="kit-cols">
        <section class="kit-screen"><strong>${s.t('Sam’s screen hears', 'L’écran de Sam reçoit')}</strong><ul data-sam></ul></section>
        <section class="kit-screen kit-other">
          <strong>Léa (${s.t('simulated', 'simulée')})</strong>
          <p>${s.t('She sees:', 'Elle voit :')} <span data-lea></span></p>
          <div class="kit-bar"><button type="button" data-act="invite">${s.t('Invite Léa', 'Inviter Léa')}</button></div>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const hub = createMemoryHub()
    const hostLink = hub.join({ name: 'Host', account: bridged.account })
    guestLink = hub.join({ name: 'Sam', account: 'sam' })
    hub.bridge(hostLink.self.id, guestLink.self.id)
    host = hostLink.self.id
    const log = find(s.root, '[data-sam]')
    guestLink.on('presence', (msg) => {
      const body = msg.body as { name?: string; role?: string }
      if (msg.type === 'hello' || msg.type === 'role') addLine(log, `${msg.type}: ${body.name ?? ''} ${body.role ?? ''}`)
    })
    const link = hub.join({ name: 'Léa', account: 'lea' })
    hub.bridge(hostLink.self.id, link.self.id)
    lea = createPresence({ transport: link, name: 'Léa', owner: false, trust: (p) => p.id === host, audience: (p) => p.id === host })
    sees(find(s.root, '[data-lea]'), lea, s.t)
    return { hostLink, guestLink, invited: new Set([guestLink.self.id]), hostId: host }
  },
  ready: (s, module) => {
    onAct(s.root, 'invite', (button) => {
      ;(module.invite as (peerId: string) => void)(lea.self.id)
      button.disabled = true
    })
  },
  mastok: {
    height: 480,
    html: (s) => `
      <div class="kit">
        <p class="kit-hint">${s.t('The tablet and Sam (another account) are simulated. Open the menu of an avatar to change a role.', 'La tablette et Sam (un autre compte) sont simulés. Ouvrez le menu d’un avatar pour changer un rôle.')}</p>
        <div data-demo-mount></div>
        <div class="kit-cols">
          <section class="kit-screen kit-other"><strong>Tablet</strong><p data-tablet></p></section>
          <section class="kit-screen kit-other"><strong>Sam</strong><p data-sam></p></section>
        </div>
      </div>`,
    css: '[data-demo-mount] { min-height: 64px; }',
    ambient: (s) => {
      const hub = createMemoryHub()
      const sam = hub.join({ name: 'Sam', account: 'sam' })
      mine = join(hub, s.t('You', 'Vous'), { account: bridged.account, audience: () => true })
      hub.bridge(mine.self.id, sam.self.id)
      const tablet = join(hub, 'Tablet', { account: bridged.account })
      const guest = createPresence({ transport: sam, name: 'Sam', owner: false, trust: (p) => p.id === mine.self.id, audience: () => true })
      const role = (selector: string, presence: Presence) => {
        const line = find(s.root, selector)
        const draw = () => (line.textContent = `${s.t('My role:', 'Mon rôle :')} ${presence.self.role}`)
        presence.on('role', draw)
        draw()
      }
      role('[data-tablet]', tablet)
      role('[data-sam]', guest)
      return {}
    },
    // The gos button is not in this markup.
    ready: () => {},
    props,
    app: () => {
      props.presence = mine
    },
  },
})
