// ---8<---
// <div id="host"> <div id="inspector"><header>Inspector</header><div class="body">…</div><i class="grip"></i></div> </div>
import { createPanels, localStorageStore } from 'gesture-os/panels'

const panels = createPanels({ store: localStorageStore('app.panels.v1') })   // places survive a reload
panels.setHost(document.querySelector<HTMLElement>('#host')!)                // the area the panels float in

const root = document.querySelector<HTMLElement>('#inspector')!
const panel = panels.define({
  id: 'inspector',
  width: 320,
  resize: 'xy',
  defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 },
})
panel.mount({
  root,
  bar: root.querySelector<HTMLElement>('header')!,      // the move handle
  resize: root.querySelector<HTMLElement>('.grip')!,    // the resize handle
  content: root.querySelector<HTMLElement>('.body')!,
})

panel.hide()
panel.show()
