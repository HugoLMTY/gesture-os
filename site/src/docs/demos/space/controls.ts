import { createApps } from 'gesture-os/apps'
import { createSpace } from 'gesture-os/space'
import { defineDemo } from '../define'
import { registerApps, shell, stageCss, windowAt } from './lib/page'

export default defineDemo({
  height: 520,
  html: (s) => shell(s.t, s.t('The button is an element of the page: press it to open a window.', 'Le bouton est un élément de la page : appuyez dessus pour ouvrir une fenêtre.')),
  // These windows have no frame: their top 36 px move them.
  css: `
    ${stageCss}
    .stage [data-gos-kind="window"]::before { content: '⠿'; flex: none; height: 36px; line-height: 36px; text-align: center; background: var(--muted); cursor: grab; }
    .stage [data-gos-kind="window"] > textarea { flex: 1; min-height: 0; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const apps = createApps()
    registerApps(apps, s.t)
    const space = createSpace({ apps, page: { v: 1, elements: [windowAt('notes', 'notes', 16, 16)] } })
    space.on('commit', ({ page }) => space.setPage(page))
    let count = 0
    const showAppPicker = () => {
      // The page's own picker: here it opens the two applications in turn.
      space.open(count++ % 2 ? 'notes' : 'clock', { size: { width: 240, height: 160 } })
      s.say('showAppPicker()')
    }
    return { host, space, showAppPicker }
  },
})
