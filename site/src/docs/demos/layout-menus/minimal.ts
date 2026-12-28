import { defineDemo } from '../define'
import { CSS } from '../layout-draw'

export default defineDemo({
  height: 260,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Press “Add shape”, pick a shape, then open it again and press outside.', 'Appuyez sur « Add shape », choisissez une forme, puis rouvrez le menu et appuyez à côté.')}</p>
    </div>
    <div id="menu" hidden></div>`,
  css: `${CSS}
    nav[data-zone="bottom"] { bottom: 8px; }
  `,
  ambient: (s) => ({ host: s.root.querySelector('#host'), menuEl: s.root.querySelector('#menu') }),
})
