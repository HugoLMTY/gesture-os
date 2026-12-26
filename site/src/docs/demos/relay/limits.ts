import { createMemoryHub } from 'gesture-os/transport'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from '../handoff/lib/kit'

export default defineDemo({
  height: 400,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The other screen is simulated. The buttons call the example’s sendPage().', 'L’autre écran est simulé. Les boutons appellent sendPage(), la fonction de l’exemple.')}</p>
      <div class="kit-bar">
        <button type="button" data-act="small">${s.t('Send a short page', 'Envoyer une petite page')}</button>
        <button type="button" data-act="big">${s.t('Send a 300 KB page', 'Envoyer une page de 300 Ko')}</button>
      </div>
      <p data-answer role="status"></p>
      <section class="kit-screen kit-other"><strong>Tablet (${s.t('simulated', 'simulé')})</strong><ul data-log></ul></section>
    </div>`,
  css: `${KIT_CSS} .kit-screen { flex: 1; }`,
  ambient: (s) => {
    const hub = createMemoryHub()
    const link = hub.join({ name: 'Desk' })
    const log = find(s.root, '[data-log]')
    hub.join({ name: 'Tablet' }).on('app:notes', (msg) => {
      addLine(log, `${s.t('Received a page of', 'Page reçue,')} ${JSON.stringify(msg.body).length} ${s.t('characters', 'caractères')}`)
    })
    const answer = find(s.root, '[data-answer]')
    return { link, tooBig: () => (answer.textContent = s.t('tooBig(): not sent.', 'tooBig() : rien n’est parti.')) }
  },
  ready: (s, module) => {
    const send = module.sendPage as (content: unknown) => void
    const answer = find(s.root, '[data-answer]')
    onAct(s.root, 'small', () => ((answer.textContent = ''), send({ title: 'Page', text: 'x'.repeat(80) })))
    onAct(s.root, 'big', () => ((answer.textContent = ''), send({ title: 'Page', text: 'x'.repeat(300 * 1024) })))
  },
})
