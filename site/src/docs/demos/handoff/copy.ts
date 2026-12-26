import { createHandoff, createMemoryHub } from 'gesture-os/handoff'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from './lib/kit'

let tabletId: string

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The tablet is simulated and takes two seconds to answer. The two buttons are the demo’s: they call the example’s copyTo() and stop(). The progress line is the example’s.', 'La tablette est simulée et met deux secondes à répondre. Les deux boutons sont ceux de la démo : ils appellent copyTo() et stop() de l’exemple. La ligne de progression est celle de l’exemple.')}</p>
      <div class="kit-cols">
        <section class="kit-screen">
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <textarea data-doc rows="2">${s.t('A document to copy', 'Un document à copier')}</textarea>
          <div class="kit-bar">
            <button type="button" data-act="copy">${s.t('Copy to the tablet', 'Copier sur la tablette')}</button>
            <button type="button" data-act="cancel">${s.t('Cancel', 'Annuler')}</button>
          </div>
          <p data-progress role="status"></p>
        </section>
        <section class="kit-screen kit-other">
          <strong>Tablet (${s.t('simulated', 'simulé')})</strong>
          <ul data-log></ul>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const hub = createMemoryHub()
    const handoff = createHandoff({ transport: hub.join({ name: s.t('This screen', 'Cet écran') }) })
    const text = find<HTMLTextAreaElement>(s.root, '[data-doc]')
    handoff.register(text, { kind: 'doc', serialize: () => text.value, hydrate: () => {} })

    const link = hub.join({ name: 'Tablet' })
    const tablet = createHandoff({ transport: link, accept: () => new Promise((yes) => setTimeout(() => yes(true), 2000)) })
    const log = find(s.root, '[data-log]')
    tablet.register({}, { kind: 'doc', serialize: () => '', hydrate: (c) => addLine(log, `${s.t('Received', 'Reçu')}: ${String(c)}`) })

    tabletId = link.self.id
    const line = find(s.root, '[data-progress]')
    return {
      handoff,
      progress: {
        show: (value: string) => (line.textContent = value),
        hide: () => (line.textContent = ''),
      },
    }
  },
  ready: (s, module) => {
    onAct(s.root, 'copy', () => void (module.copyTo as (id: string) => Promise<void>)(tabletId))
    onAct(s.root, 'cancel', () => (module.stop as () => void)())
  },
})
