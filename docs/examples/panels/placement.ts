declare const host: HTMLElement                             // position: relative, with a size
declare const toolbarToggle: HTMLButtonElement
declare const arrangeButton: HTMLButtonElement
declare function markup(id: string): { root: HTMLElement; bar: HTMLElement }   // builds one panel inside the host
// ---8<---
import { createPanels } from 'gesture-os/panels'

let toolbarShown = true
const panels = createPanels({
  // the strip on the right is kept free of automatically placed panels
  keepOut: (area) => toolbarShown ? [{ x: area.width - 56, y: 0, width: 56, height: area.height }] : [],
})
panels.setHost(host)

panels.define({ id: 'layers', width: 220, arrangeOrder: 0 }).mount(markup('layers'))   // placed first
panels.define({ id: 'logs', width: 280, arrangeOrder: 1 }).mount(markup('logs'))       // the same corner: goes beside

toolbarToggle.onclick = () => {
  toolbarShown = !toolbarShown
  panels.relayout()                                         // reads keepOut again
}
arrangeButton.onclick = () => panels.rearrange()            // forgets the places the person chose
panels.on('change', () => { arrangeButton.disabled = !panels.canRearrange })
