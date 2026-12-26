declare const host: HTMLElement
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['layers'] },
    drawer: {
      kind: 'sheet', items: ['layers'],
      detents: ['header', { share: 0.5, header: 90 }, 'content'],
      detent: 1, detentMax: 0.9,
    },
  },
  items: { layers: { type: 'panel', icon: 'layers', label: 'Layers' } },
}

const layout = createLayout(host, spec)

const drawer = () => layout.view().zones.find((z) => z.id === 'drawer')!
console.log(drawer().detents, drawer().detent)     // your renderer sizes the sheet from these
layout.setDetent('drawer', 2)                      // and calls this when a drag snaps to a stop
