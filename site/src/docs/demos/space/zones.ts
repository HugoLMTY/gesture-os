import { createApps, elementBox, type Apps } from 'gesture-os/apps'
import { createSpace, createSpaceStage } from 'gesture-os/space'
import { defineDemo } from '../define'
import { frame, shell, stageCss, windowAt } from './lib/page'

let apps: Apps

export default defineDemo({
  height: 520,
  html: (s) =>
    shell(s.t, s.t(
      'Drag “Tools” out of the window: it becomes a part of the page. Drag it back onto the window to put it back.',
      'Glissez « Tools » hors de la fenêtre : elle devient un morceau de la page. Ramenez-la sur la fenêtre pour la replacer.',
    )),
  css: `
    ${stageCss}
    .stage [data-gos-kind="zone"] { box-sizing: border-box; padding: 4px; border: 1px solid var(--primary); border-radius: 12px; background: var(--card); }
    .stage [data-gos-attach] { outline: 2px solid var(--primary); }
    .stage .content > div > div, .stage [data-gos-kind="zone"] > div { display: flex; align-items: center; justify-content: center; min-width: 140px; min-height: 44px; margin: 8px; border-radius: 10px; background: var(--muted); }
    .stage [data-gos-kind="zone"] > div { margin: 0; }
    .stage .content span { display: block; padding: 0 20px; line-height: 44px; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    .stage [data-gos-handle] { padding: 0 20px; line-height: 44px; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
  `,
  ambient: () => {
    apps = createApps({ box: elementBox })
    return { apps }
  },
  // The example has registered its application: the page can open a window of it.
  ready: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const space = createSpace({ apps, page: { v: 1, elements: [windowAt('editor', 'editor', 16, 16, 260, 220)] } })
    space.on('commit', ({ page }) => space.setPage(page))
    createSpaceStage(host, space, { frame })
  },
})
