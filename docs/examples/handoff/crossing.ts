import type { HandoffSpatial } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
declare const spatial: HandoffSpatial
declare const transport: Transport
declare function drawGuest(g: unknown): void
// ---8<---
import { createCursorCrossing, attachCursorCrossing } from 'gesture-os/handoff'

// Experimental: the mouse leaves by an edge and goes on to the neighbouring screen
const crossing = createCursorCrossing({ transport, spatial, size: () => ({ width: innerWidth, height: innerHeight }) })
attachCursorCrossing(crossing)                          // Pointer Lock on the screen it leaves

crossing.on('guest', (guest) => drawGuest(guest))       // on the screen it arrives on: the guest cursor to draw
