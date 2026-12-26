import { createApps } from 'gesture-os/apps'
import { createPages } from 'gesture-os/pages'
import { createPlaces } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { join, pair } from './lib/people'

const PAGES = ['home', 'plan']
const pages = () => {
  const made = createPages()
  made.setPages(PAGES.map((id) => ({ id })))
  return made
}

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated. Change pages on either side: the example draws who shares a page with you.', 'Grace est simulée. Changez de page d’un côté ou de l’autre : l’exemple dessine qui partage une page avec vous.')}</p>
      <div class="kit-cols">
        <section class="kit-screen">
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <div class="kit-bar">${PAGES.map((id) => `<button type="button" data-act="me-${id}" aria-pressed="false">${id}</button>`).join('')}</div>
          <p data-avatars></p>
        </section>
        <section class="kit-screen kit-other">
          <strong>Grace (${s.t('simulated', 'simulée')})</strong>
          <div class="kit-bar">${PAGES.map((id) => `<button type="button" data-act="her-${id}" aria-pressed="false">${id}</button>`).join('')}</div>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const { hub, transport } = pair('Desk', 'Alan')
    void transport.close()
    const presence = join(hub, s.t('You', 'Vous'))
    const mine = pages()
    const theirs = pages()
    createPlaces({ presence: join(hub, 'Grace'), pages: theirs })
    for (const [who, side] of [['me', mine], ['her', theirs]] as const) {
      const press = () => {
        for (const id of PAGES) find(s.root, `[data-act="${who}-${id}"]`).setAttribute('aria-pressed', String(side.current === id))
      }
      for (const id of PAGES) onAct(s.root, `${who}-${id}`, () => (side.go(id), press()))
      press()
    }
    const line = find(s.root, '[data-avatars]')
    return {
      presence,
      pages: mine,
      apps: createApps(),
      drawAvatars: (names: string[]) => (line.textContent = `drawAvatars: ${names.join(', ') || '—'}`),
    }
  },
})
