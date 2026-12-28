import { defineDemo } from '../define'
import { CSS } from '../layout-draw'

export default defineDemo({
  height: 300,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Pin Export to the empty rail, use it there, then take it out. It is also in the File menu.', 'Épinglez Export sur la barre vide, utilisez-le là, puis retirez-le. Il est aussi dans le menu File.')}</p>
      <div class="row"><button type="button" class="btn" id="pin"></button></div>
    </div>`,
  css: CSS,
  ambient: (s) => ({ host: s.root.querySelector('#host'), pin: s.root.querySelector('#pin') }),
})
