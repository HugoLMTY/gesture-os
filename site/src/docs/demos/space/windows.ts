import { createApps } from 'gesture-os/apps'
import { createSpace, createSpaceStage } from 'gesture-os/space'
import { defineDemo } from '../define'
import { frame, registerApps, shell, stageCss, windowAt } from './lib/page'

export default defineDemo({
  height: 520,
  html: (s) =>
    shell(s.t, s.t(
      'The example has opened a “Notes” window from code, then moved, resized and pinned it. You can go on by hand.',
      'L’exemple a ouvert depuis le code une fenêtre « Notes », puis l’a déplacée, redimensionnée et épinglée. Vous pouvez continuer à la main.',
    )),
  css: stageCss,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const apps = createApps()
    registerApps(apps, s.t)
    const space = createSpace({ apps, page: { v: 1, elements: [windowAt('clock', 'clock', 16, 250, 220, 140)] } })
    space.on('commit', ({ page }) => space.setPage(page))
    createSpaceStage(host, space, { frame })
    return { space, say: s.say }
  },
})
