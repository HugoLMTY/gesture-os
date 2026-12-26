import { createApps } from 'gesture-os/apps'
import { createSpace } from 'gesture-os/space'
import { defineDemo } from '../define'
import { registerApps, shell, stageCss, windowAt } from './lib/page'

export default defineDemo({
  height: 520,
  html: (s) => shell(s.t, s.t('Drag a window by its bar; “Close” closes it without starting a drag.', 'Glissez une fenêtre par sa barre ; « Close » la ferme sans lancer de glissement.')),
  css: `${stageCss} .stage [data-gos-kind="window"].maximised { border-radius: 0; }`,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const apps = createApps()
    registerApps(apps, s.t)
    const space = createSpace({ apps, page: { v: 1, elements: [windowAt('a', 'notes', 16, 16), windowAt('b', 'clock', 80, 210, 220, 120)] } })
    space.on('commit', ({ page }) => space.setPage(page))
    return { host, space }
  },
})
