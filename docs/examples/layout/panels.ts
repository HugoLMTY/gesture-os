declare const host: HTMLElement
declare const windowEl: HTMLElement          // your element for the Layers window, with a .bar, inside the host
// ---8<---
import { createLayout, layoutKeepOut, type Layout } from 'gesture-os/layout'
import { createPanels } from 'gesture-os/panels'

const spec = {
  version: 1,
  zones: {
    right: { kind: 'rail', items: ['layers'] },          // the button
    float: { kind: 'panels', items: ['layers'] },        // the window: the same item, placed once more
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}

let layout: Layout | undefined
const panels = createPanels({
  keepOut: layoutKeepOut(() => layout),                // windows stay off the zones
})
panels.setHost(host)
panels.define({ id: 'layers', width: 220, defaultPosition: { anchor: 'top-right', x: 8, y: 8 } })
  .mount({ root: windowEl, bar: windowEl.querySelector<HTMLElement>('.bar')! })   // drag the bar to move it

layout = createLayout(host, spec, { panels })            // the item lights up with the window and toggles it
