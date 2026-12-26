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

/** What the example's `showTargets` was last told: where its `sendTo` can send. */
let seen: { id: string; name: string }[] = []

export default defineDemo({
  height: 440,
  html: (s) =>
    markup(
      s,
      `<strong>${s.t('This screen', 'Cet écran')}</strong>
       <textarea data-doc rows="3">${s.t('The document of this screen', 'Le document de cet écran')}</textarea>
       <div class="kit-bar"><button type="button" data-act="send-mine" disabled>${s.t('Send to the tablet', 'Envoyer à la tablette')}</button></div>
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
      showTargets: (targets: { id: string; name: string }[]) => {
        seen = targets
        const button = s.root.querySelector<HTMLButtonElement>('[data-act="send-mine"]')
        if (button) button.disabled = !targets.length
        line.textContent = `showTargets: ${targets.map((t) => t.name).join(', ') || '—'}`
      },
    }
  },
  ready: (s, module) => {
    // The Mastok variant sends with its own handle.
    if (!module.sendTo) return
    onAct(s.root, 'send-mine', () => {
      const [to] = seen
      if (to) void (module.sendTo as (id: string) => Promise<void>)(to.id)
    })
  },
  mastok: {
    inherit: true,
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
