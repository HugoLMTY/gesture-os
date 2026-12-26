import { createApps } from 'gesture-os/apps'
import { createSpace, createSpaceStage } from 'gesture-os/space'
import { defineDemo } from '../define'
import { frame, registerApps, shell, stageCss, windowAt } from './lib/page'

export default defineDemo({
  height: 520,
  html: (s) =>
    shell(s.t, s.t(
      'The example ends on the tablet profile in 3 columns: the windows are tiled and stay above the 72 px toolbar.',
      'L’exemple finit sur le profil tablette en 3 colonnes : les fenêtres sont en mosaïque et restent au-dessus de la barre d’outils de 72 px.',
    )),
  css: `
    ${stageCss}
    .toolbar { position: absolute; inset: auto 0 0; display: grid; place-items: center; height: 72px; border-top: 1px solid var(--border); background: var(--muted); color: var(--muted-foreground); z-index: 100; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const apps = createApps()
    registerApps(apps, s.t)
    const space = createSpace({
      apps,
      page: { v: 1, elements: [windowAt('a', 'notes', 16, 16), windowAt('b', 'clock', 120, 120, 200, 140), windowAt('c', 'notes', 220, 220, 200, 140)] },
    })
    space.on('commit', ({ page }) => space.setPage(page))
    createSpaceStage(host, space, { frame })
    const toolbar = host.appendChild(document.createElement('div'))
    toolbar.className = 'toolbar'
    toolbar.textContent = s.t('Your toolbar', 'Votre barre d’outils')
    return { space, host, tabIsShown: true }
  },
})
