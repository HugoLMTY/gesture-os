declare const host: HTMLElement
declare const windowEl: HTMLElement          // your element for the Layers window, inside the host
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
const zones = layoutKeepOut(() => layout)
let reading = false
const panels = createPanels({
  keepOut: (box) => {                                  // windows stay off the zones
    if (reading) return []                             // zones() reads the windows back: see Rules and limits
    reading = true
    try { return zones(box) } finally { reading = false }
  },
})
panels.setHost(host)
panels.define({ id: 'layers', width: 220, defaultPosition: { anchor: 'top-right', x: 8, y: 8 } })
  .mount({ root: windowEl })

layout = createLayout(host, spec, { panels })            // the item lights up with the window and toggles it
