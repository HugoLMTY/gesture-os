import { createHandoff, createMemoryHub } from 'gesture-os/handoff'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from './lib/kit'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The tablet is simulated. It sends a link, and the example adds it to this page. You can also send the link of this page to the tablet.', 'La tablette est simulée. Elle envoie un lien, et l’exemple l’ajoute à cette page. Vous pouvez aussi envoyer le lien de cette page à la tablette.')}</p>
      <div class="kit-cols">
        <section class="kit-screen">
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <a data-chip href="https://example.org/recipe">example.org/recipe</a>
          <div class="kit-bar"><button type="button" data-act="send-mine">${s.t('Send this link to the tablet', 'Envoyer ce lien à la tablette')}</button></div>
          <ul data-links></ul>
        </section>
        <section class="kit-screen kit-other">
          <strong>Tablet (${s.t('simulated', 'simulé')})</strong>
          <div class="kit-bar"><button type="button" data-act="send">${s.t('Send a link from the tablet', 'Envoyer un lien depuis la tablette')}</button></div>
          <ul data-theirs></ul>
        </section>
      </div>
    </div>`,
  css: `${KIT_CSS} [data-chip] { color: var(--primary); }`,
  ambient: (s) => {
    const hub = createMemoryHub()
    const handoff = createHandoff({ transport: hub.join({ name: s.t('This screen', 'Cet écran') }) })
    const tablet = createHandoff({ transport: hub.join({ name: 'Tablet' }) })
    let sent = 0
    const theirs = find(s.root, '[data-theirs]')
    tablet.register({}, { kind: 'link', serialize: () => `https://example.org/page-${++sent}`, hydrate: (url) => addLine(theirs, String(url)) })
    onAct(s.root, 'send', () => {
      const to = tablet.targets()[0]
      if (to) void tablet.send(to.id, { mode: 'copy' })
    })
    const links = find(s.root, '[data-links]')
    return {
      handoff,
      chip: find<HTMLAnchorElement>(s.root, '[data-chip]'),
      addLink: (url: string) => addLine(links, url),
    }
  },
  ready: (s, module) => {
    onAct(s.root, 'send-mine', () => void (module.sendLink as () => Promise<void>)())
  },
})
