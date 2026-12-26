import type { LayoutPlace } from 'gesture-os/layout'
declare const host: HTMLElement
declare const handle: HTMLElement                    // in your renderer, at the start of the zone
declare const zoneEl: HTMLElement
declare const placeFor: (zone: string) => LayoutPlace   // in an application of gesture-os/apps: ctx.place
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { tools: { kind: 'rail', items: ['pen'], place: 'page' } },
  items: { pen: { type: 'tool', icon: 'pen', label: 'Pen' } },
}

const layout = createLayout(host, spec, { place: placeFor })
layout.zone(zoneEl, 'tools')

handle.addEventListener('pointerdown', (e) => layout.grabZone('tools', e))

const draw = () => {
  const place = layout.placeOf('tools')
  handle.hidden = !place?.can()
  ;(place?.el ?? host).append(zoneEl)               // draw the zone where it is now
}
layout.subscribe(draw)
draw()
