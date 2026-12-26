import type { CrossingEdge, CrossingGuest, HandoffSpatial } from 'gesture-os/handoff'
import type { Transport } from 'gesture-os/transport'
declare const spatial: HandoffSpatial
declare const transport: Transport
declare function drawHint(edge: CrossingEdge | null): void
declare function drawCursors(guests: readonly CrossingGuest[]): void
declare function showAway(name: string | null): void
// ---8<---
import { createCursorCrossing, attachCursorCrossing } from 'gesture-os/handoff'

// Every screen runs this: it sends its own mouse out and receives the others'
const crossing = createCursorCrossing({
  transport, spatial,
  size: () => ({ width: innerWidth, height: innerHeight }),
})
const binding = attachCursorCrossing(crossing)                 // the DOM side: mouse, Pointer Lock, guest events

crossing.on('edge', drawHint)                                  // the mouse is against an edge that leads out
crossing.on('away', (away) => showAway(away?.name ?? null))    // it is on another screen
crossing.on('guest', () => drawCursors(crossing.guests()))     // other people's cursors on this screen
