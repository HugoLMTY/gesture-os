import type { Handoff } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
declare const handoff: Handoff
declare const transport: Transport
declare const host: HTMLElement
// ---8<---
import { createHandoffSpatial, trackWindowPlacement } from 'gesture-os/handoff'

// One id per window, and one key shared by all the windows of this browser profile
const device = sessionStorage.getItem('device') ?? crypto.randomUUID()
sessionStorage.setItem('device', device)
const desktop = localStorage.getItem('desktop') ?? crypto.randomUUID()
localStorage.setItem('desktop', desktop)

const spatial = createHandoffSpatial({
  handoff, transport, device, desktop,
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
  neighbours: { reach: 'direction' },                          // windows of a desktop are rarely tiled
})
trackWindowPlacement(spatial)                                  // places each window where it really is
