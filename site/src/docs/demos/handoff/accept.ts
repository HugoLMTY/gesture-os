import { createHandoff, createMemoryHub } from 'gesture-os/handoff'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct, questions } from './lib/kit'

export default defineDemo({
  height: 520,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The two other screens are simulated: a tablet of the same account, and the phone of somebody else.', 'Les deux autres écrans sont simulés : une tablette du même compte, et le téléphone de quelqu’un d’autre.')}</p>
      <div class="kit-cols">
        <section class="kit-screen" data-doc>
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <p data-content>${s.t('Nothing received yet.', 'Rien reçu pour le moment.')}</p>
        </section>
        <section class="kit-screen kit-other">
          <strong>${s.t('The other screens (simulated)', 'Les autres écrans (simulés)')}</strong>
          <div class="kit-bar">
            <button type="button" data-act="tablet">${s.t('Send from my tablet', 'Envoyer depuis ma tablette')}</button>
            <button type="button" data-act="guest">${s.t('Send from Sam’s phone', 'Envoyer depuis le téléphone de Sam')}</button>
          </div>
          <ul data-log></ul>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const hub = createMemoryHub()
    const transport = hub.join({ name: s.t('This screen', 'Cet écran'), account: 'me' })
    const log = find(s.root, '[data-log]')
    const other = (name: string, account: string, content: unknown, button: string) => {
      const link = hub.join({ name, account })
      if (account !== 'me') hub.bridge(transport.self.id, link.self.id)
      const handoff = createHandoff({ transport: link, timeoutMs: 30_000 })
      handoff.register({}, { kind: 'doc', serialize: () => content, hydrate: () => {} })
      onAct(s.root, button, () => {
        const to = handoff.targets()[0]
        if (!to) return
        void handoff.send(to.id, { mode: 'copy' }).then((r) => {
          addLine(log, `${name}: ${r.ok ? s.t('taken', 'accepté') : r.reason}`)
        })
      })
    }
    other('Tablet', 'me', { id: 'recipe-7' }, 'tablet')
    other('Sam', 'sam', { content: s.t('Sam’s sketch', 'le croquis de Sam') }, 'guest')

    const show = find(s.root, '[data-content]')
    const { ask } = questions(s.root, s.t('Take it', 'Accepter'), s.t('Refuse', 'Refuser'))
    return {
      transport,
      el: find(s.root, '[data-doc]'),
      doc: {
        id: 'plan-1',
        excerpt: () => ({ title: 'Plan' }),
        load: (id: string) => (show.textContent = `doc.load("${id}")`),
        import: (content: unknown) => (show.textContent = `doc.import(${JSON.stringify(content)})`),
      },
      ask,
    }
  },
})
