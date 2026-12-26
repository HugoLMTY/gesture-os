import type { Handoff } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
declare const handoff: Handoff
declare const transport: Transport
declare const host: HTMLElement
declare const card: HTMLElement
// ---8<---
import { createHandoffSpatial, trackHandoffSpatial, approxSizeMm } from 'gesture-os/handoff'

// Each screen knows where its neighbours are (a plan in millimetres); dragging to an edge sends the view over
const spatial = createHandoffSpatial({
  handoff, transport,
  device: 'desk',                                     // the stable id of this screen
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})
spatial.place({ x: 0, y: 0, ...approxSizeMm(innerWidth, innerHeight) })   // this screen
spatial.place({ x: 330, y: 40, width: 70, height: 150 }, 'phone')     // a neighbour on its right
trackHandoffSpatial(host, spatial)                      // sets data-gos-handoff* and --gos-handoff-* for your styles

// the drag of your card feeds the controller
card.onpointerdown = (e) => spatial.start({ x: e.clientX, y: e.clientY })
card.onpointermove = (e) => spatial.move({ x: e.clientX, y: e.clientY })
card.onpointerup = (e) => void spatial.end({ x: e.clientX, y: e.clientY })   // sent, or null: the card comes back
