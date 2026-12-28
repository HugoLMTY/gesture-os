import { defineDemo } from '../define'
import { CSS } from '../layout-draw'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Open “View” then “Zoom”, toggle “Grid”, and add a shape from the side button.', 'Ouvrez « View » puis « Zoom », basculez « Grid » et ajoutez une forme avec le bouton de côté.')}</p>
    </div>
    <div id="menu" hidden></div>`,
  css: `${CSS}
    .hint { margin-top: 60px; max-width: calc(100% - 90px); }
    nav[data-zone="side"] { top: 50%; translate: 0 -50%; }
  `,
  ambient: (s) => ({ host: s.root.querySelector('#host'), menuEl: s.root.querySelector('#menu') }),
})
