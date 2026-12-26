declare const layersButton: HTMLButtonElement               // opens the layers panel
declare const foldButton: HTMLButtonElement
// ---8<---
import { createPanels, markOpener } from 'gesture-os/panels'

const panels = createPanels({
  escape: () => !document.querySelector('dialog[open]'),    // not while a dialog is open
})
panels.define({ id: 'layers' })                             // can be closed: it has an opener, below
panels.define({ id: 'logs', reopenable: true })             // can be closed: the app says so
panels.define({ id: 'alerts', collapsible: false })         // never collapsed, never closed

const unmark = markOpener(layersButton, 'layers')           // unmark() when the button goes away
layersButton.onclick = () => panels.get('layers')?.show()   // the mark does not wire the click

panels.on('dismissed', ({ action, ids, source }) => {
  console.info(source, action === 'collapse' ? 'collapsed' : 'closed', ids)
})
foldButton.onclick = () => panels.collapseAll()             // the same as two Escape presses
