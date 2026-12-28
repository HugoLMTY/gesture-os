import type { Layout } from 'gesture-os/layout'
import { defineDemo } from '../define'
import { CSS, drawMenu, drawZones } from '../layout-draw'

export default defineDemo({
  height: 300,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Click here first, then try Alt+F, Ctrl+S (⌘S on a Mac) or Ctrl+E. “File” opens with a click too.', 'Cliquez d’abord ici, puis essayez Alt+F, Ctrl+S (⌘S sur Mac) ou Ctrl+E. « File » s’ouvre aussi au clic.')}</p>
    </div>
    <div id="menu" hidden></div>`,
  css: `${CSS} .hint { margin-top: 60px; }`,
  ambient: (s) => ({
    host: s.root.querySelector('#host'),
    menuEl: s.root.querySelector('#menu'),
    draw: (layout: Layout, host: HTMLElement, menuEl: HTMLElement) => {
      drawZones(layout, host)
      drawMenu(layout, menuEl)
      // The arrows and Esc of an open menu, which the first example leaves to the next step.
      addEventListener('keydown', (e) => { if (layout.menu.view() && layout.menu.key(e.key)) e.preventDefault() })
    },
  }),
})
