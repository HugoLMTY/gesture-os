import type { AppContext } from 'gesture-os/apps'
declare const ctx: AppContext                               // what a gesture-os/apps application receives
declare const root: HTMLElement
declare const bar: HTMLElement
declare const grip: HTMLButtonElement
declare const dockButton: HTMLButtonElement
// ---8<---
import { createPanels } from 'gesture-os/panels'

const panels = createPanels({ place: ctx.place })           // without it, nothing below happens
const inspector = panels.define({ id: 'inspector', width: 220, place: 'page' })   // 'page' | 'view'
inspector.mount({ root, bar, resize: grip })

inspector.on('change', ({ out }) => { dockButton.hidden = !out })
dockButton.onclick = () => inspector.home()                 // false if it is not out, or the page refuses
