import type { Layout } from 'gesture-os/layout'
import { defineDemo } from '../define'
import { CSS, drawMenu, drawZones } from '../layout-draw'

export default defineDemo({
  height: 300,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Press “File”, then use ← and → to read through the bar. Esc closes.', 'Appuyez sur « File », puis parcourez la barre avec ← et →. Échap ferme.')}</p>
    </div>
    <div id="menu" hidden></div>`,
  css: `${CSS} .hint { margin-top: 60px; }`,
  ambient: (s) => ({
    host: s.root.querySelector('#host'),
    menuEl: s.root.querySelector('#menu'),
    draw: (layout: Layout, host: HTMLElement, menuEl: HTMLElement) => {
      drawZones(layout, host)
      drawMenu(layout, menuEl)
    },
  }),
})
