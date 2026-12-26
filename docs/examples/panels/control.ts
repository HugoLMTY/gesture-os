import type { Panel } from 'gesture-os/panels'
declare const logs: Panel                                   // the panel of the minimal example, mounted
declare const openButton: HTMLButtonElement
declare const closeButton: HTMLButtonElement                // inside the title bar
declare const pinButton: HTMLButtonElement                  // inside the title bar
declare const status: HTMLElement
// ---8<---
closeButton.onclick = () => logs.hide()
openButton.onclick = () => {
  logs.show()                                               // shows it, on top of the others
  logs.bringToFront()                                       // for when it was already shown
}
pinButton.onclick = () => logs.pin()                        // toggles; pin(true) sets

logs.on('change', ({ pinned, collapsed }) => {
  pinButton.setAttribute('aria-pressed', String(pinned))
  status.textContent = collapsed ? 'collapsed' : 'open'
})

logs.moveTo(100, 40)                                        // kept inside the host
logs.collapse(false)
logs.setOpacity(0.8)
