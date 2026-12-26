import { createTransportBase, type RelayTransport } from 'gesture-os/transport'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from '../handoff/lib/kit'

// The link of this demo: a real transport whose status the buttons change.
let base: ReturnType<typeof createTransportBase>

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The server link is simulated: cut it and bring it back with the buttons.', 'La liaison avec le serveur est simulée : coupez-la et rétablissez-la avec les boutons.')}</p>
      <p data-banner class="banner" role="status" hidden></p>
      <textarea data-draft rows="2">${s.t('A draft being written', 'Un brouillon en cours')}</textarea>
      <div class="kit-bar">
        <button type="button" data-act="connecting">${s.t('Cut the network', 'Couper le réseau')}</button>
        <button type="button" data-act="open">${s.t('Network back', 'Réseau rétabli')}</button>
        <button type="button" data-act="closed">${s.t('Give up', 'Abandonner')}</button>
      </div>
      <section class="kit-screen"><strong>${s.t('Sent to the server', 'Envoyé au serveur')}</strong><ul data-sent></ul></section>
    </div>`,
  css: `${KIT_CSS} .banner { margin: 0; padding: 8px 12px; border-radius: 8px; background: var(--muted); font-weight: 600; } .kit-screen { flex: 1; }`,
  ambient: (s) => {
    const sent = find(s.root, '[data-sent]')
    base = createTransportBase({
      self: { id: 'me', name: 'Desk', kind: 'own' },
      post: (env) => {
        addLine(sent, `${env.type}: ${JSON.stringify(env.body)}`)
        return true
      },
    })
    for (const status of ['connecting', 'open', 'closed'] as const) onAct(s.root, status, () => base.setStatus(status))
    const text = find<HTMLTextAreaElement>(s.root, '[data-draft]')
    return {
      banner: find(s.root, '[data-banner]'),
      draft: {
        get text() {
          return text.value
        },
      },
    }
  },
  ready: (_stage, module) => {
    ;(module.watch as (link: RelayTransport) => void)(base.transport as RelayTransport)
  },
})
