import { broadcastTransport, createHandoff } from 'gesture-os/handoff'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, addLine, find, onAct, ownChannel } from './lib/kit'

const markup = (s: DemoStage, view: string) => `
  <div class="kit">
    <p class="kit-hint">${s.t('The second screen, “Tablet”, is simulated in this frame.', 'Le second écran, « Tablet », est simulé dans ce cadre.')}</p>
    <div class="kit-cols">
      <section class="kit-screen">${view}</section>
      <section class="kit-screen kit-other">
        <strong>Tablet (${s.t('simulated', 'simulé')})</strong>
        <textarea data-tablet rows="2">${s.t('Note written on the tablet', 'Note écrite sur la tablette')}</textarea>
        <div class="kit-bar"><button type="button" data-act="send">${s.t('Send from the tablet', 'Envoyer depuis la tablette')}</button></div>
        <ul data-log></ul>
      </section>
    </div>
  </div>`

/** The other screen: its own handoff on the same channel, with a document of its own. */
function tablet(s: DemoStage) {
  const text = find<HTMLTextAreaElement>(s.root, '[data-tablet]')
  const log = find(s.root, '[data-log]')
  const handoff = createHandoff({ transport: broadcastTransport({ name: 'Tablet' }) })
  handoff.register(text, {
    kind: 'doc',
    serialize: () => text.value,
    hydrate: (content) => {
      text.value = String(content)
      addLine(log, s.t('A document arrived.', 'Un document est arrivé.'))
    },
  })
  onAct(s.root, 'send', () => {
    const to = handoff.targets()[0]
    if (!to) return addLine(log, s.t('No screen to send to yet.', 'Aucun écran disponible pour le moment.'))
    void handoff.send(to.id, { mode: 'copy' }).then((r) => {
      addLine(log, r.ok ? s.t(`Copied to ${to.name}.`, `Copié sur ${to.name}.`) : r.reason)
    })
  })
}

export default defineDemo({
  height: 440,
  html: (s) =>
    markup(
      s,
      `<strong>${s.t('This screen', 'Cet écran')}</strong>
       <textarea data-doc rows="3">${s.t('The document of this screen', 'Le document de cet écran')}</textarea>
       <p data-targets>${s.t('Looking for screens…', 'Recherche d’écrans…')}</p>`,
    ),
  css: KIT_CSS,
  ambient: (s) => {
    ownChannel(`${s.variant}:handoff/minimal`)
    tablet(s)
    const el = find<HTMLTextAreaElement>(s.root, '[data-doc]')
    const line = find(s.root, '[data-targets]')
    return {
      el,
      doc: {
        id: 'note-1',
        export: () => el.value,
        import: (content: unknown) => {
          el.value = String(content)
          s.say('doc.import()')
        },
      },
      closeDoc: () => {
        el.value = ''
        s.say('closeDoc()')
      },
      showTargets: (targets: { name: string }[]) => {
        line.textContent = `showTargets: ${targets.map((t) => t.name).join(', ') || '—'}`
      },
    }
  },
  mastok: {
    height: 520,
    html: (s) => markup(s, '<div data-demo-mount></div>'),
    css: '[data-demo-mount] { position: relative; flex: 1; min-height: 120px; } [data-demo-mount] textarea { height: 90px; }',
    ambient: (s) => {
      ownChannel(`${s.variant}:handoff/minimal`)
      tablet(s)
      return {}
    },
  },
})
