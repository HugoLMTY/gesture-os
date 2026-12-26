import { createApps } from 'gesture-os/apps'
import { createSpace, createSpaceStage } from 'gesture-os/space'
import { defineDemo } from '../define'
import { frame, moveHint, registerApps, shell, stageCss, windowAt } from './lib/page'

export default defineDemo({
  height: 520,
  html: (s) => shell(s.t, `${moveHint(s.t)} ${s.t('Here the pointer events of the example drive the grabs.', 'Ici, ce sont les événements de pointeur de l’exemple qui mènent les prises.')}`),
  css: `${stageCss} .title { touch-action: none; }`,
  ambient: (s) => {
    const surface = s.root.querySelector<HTMLElement>('#host')!
    const apps = createApps()
    registerApps(apps, s.t)
    const space = createSpace({ apps, page: { v: 1, elements: [windowAt('a', 'notes', 16, 16), windowAt('b', 'clock', 100, 220, 220, 140)] } })
    space.on('commit', ({ page }) => space.setPage(page))
    // The stage only draws: it listens to no pointer.
    createSpaceStage(surface, space, { pointers: false, frame })
    return { space, surface }
  },
})
