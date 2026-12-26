import { createCommands } from 'gesture-os'
import { createHandoff, createMemoryHub } from 'gesture-os/handoff'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from './lib/kit'

export default defineDemo({
  height: 460,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The tablet is simulated. Set its text size, then send: the text arrives with that setting. Keep saves this screen as it is, Put back returns to it.', 'La tablette est simulée. Réglez la taille de son texte, puis envoyez : le texte arrive avec ce réglage. Garder enregistre cet écran tel quel, Remettre y revient.')}</p>
      <div class="kit-cols">
        <section class="kit-screen" data-doc>
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <p data-text>${s.t('Waiting for the tablet.', 'En attente de la tablette.')}</p>
          <div class="kit-bar">
            <button type="button" data-act="keep">${s.t('Keep', 'Garder')}</button>
            <button type="button" data-act="put-back">${s.t('Put back', 'Remettre')}</button>
          </div>
        </section>
        <section class="kit-screen kit-other">
          <strong>Tablet (${s.t('simulated', 'simulé')})</strong>
          <p data-tablet>${s.t('Written on the tablet', 'Écrit sur la tablette')}</p>
          <div class="kit-bar">
            <button type="button" data-act="bigger">A+</button>
            <button type="button" data-act="smaller">A−</button>
            <button type="button" data-act="send">${s.t('Send', 'Envoyer')}</button>
          </div>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const hub = createMemoryHub()
    // Each screen has its own commands, so each its own settings.
    const settings = (el: HTMLElement, start: number) => {
      const os = createCommands()
      let size = start
      el.style.fontSize = `${size}px`
      os.value('text-size', {
        range: [12, 28],
        get: () => size,
        set: (v: number) => {
          size = v
          el.style.fontSize = `${v}px`
        },
      })
      return { os, step: (by: number) => ((size = Math.min(28, Math.max(12, size + by))), (el.style.fontSize = `${size}px`)) }
    }
    const text = find(s.root, '[data-text]')
    const theirs = find(s.root, '[data-tablet]')
    const mine = settings(text, 13)
    const other = settings(theirs, 20)
    const tablet = createHandoff({ transport: hub.join({ name: 'Tablet' }), os: other.os })
    tablet.register({}, { kind: 'doc', serialize: () => theirs.textContent, hydrate: () => {} })
    onAct(s.root, 'bigger', () => other.step(2))
    onAct(s.root, 'smaller', () => other.step(-2))
    onAct(s.root, 'send', () => {
      const to = tablet.targets()[0]
      if (to) void tablet.send(to.id, { mode: 'copy' })
    })
    // This page has no menus or windows: these two parts have nothing to carry.
    const nothing = { snapshot: () => null, restore: () => {} }
    return {
      transport: hub.join({ name: s.t('This screen', 'Cet écran') }),
      os: mine.os,
      layout: nothing,
      panels: nothing,
      el: find(s.root, '[data-doc]'),
      doc: { export: () => text.textContent, import: (content: unknown) => (text.textContent = String(content)) },
    }
  },
  ready: (s, module) => {
    onAct(s.root, 'keep', () => void (module.keep as () => Promise<void>)().then(() => s.say('keep()')))
    onAct(s.root, 'put-back', () => void (module.putBack as () => Promise<void>)().then(() => s.say('putBack()')))
  },
})
