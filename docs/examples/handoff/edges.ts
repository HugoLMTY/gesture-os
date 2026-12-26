import type { Handoff, Incoming } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
declare const handoff: Handoff
declare const transport: Transport
declare const host: HTMLElement
declare const card: HTMLElement
declare function drawIncoming(incoming: Incoming | null): void
// ---8<---
import { createHandoffSpatial, trackHandoffSpatial, approxSizeMm } from 'gesture-os/handoff'

const spatial = createHandoffSpatial({
  handoff, transport,
  device: 'desk',                                              // the stable id of this screen
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})

// The plan, in millimetres: this screen, and the screen whose device id is 'phone' on its right
const here = approxSizeMm(innerWidth, innerHeight)
spatial.place({ x: 0, y: 0, ...here })
spatial.place({ x: here.width + 10, y: 40, width: 70, height: 150 }, 'phone')

trackHandoffSpatial(host, spatial)                             // data-gos-handoff* and --gos-handoff-* for your CSS
spatial.on('incoming', drawIncoming)                           // a card another screen is dragging towards this one

// Your drag feeds the controller, in coordinates relative to the host
const at = (e: PointerEvent) => {
  const r = host.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
card.onpointerdown = (e) => { if (spatial.start(at(e))) card.setPointerCapture(e.pointerId) }
card.onpointermove = (e) => spatial.move(at(e))
card.onpointerup = (e) => void spatial.end(at(e))              // resolves to the send, or null: nothing left
card.onpointercancel = () => spatial.cancel()
