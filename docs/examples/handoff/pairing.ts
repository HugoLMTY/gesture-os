import type { HandoffSpatial } from 'gesture-os/handoff'
declare const spatial: HandoffSpatial
declare const host: HTMLElement
declare const question: { open(text: string): Promise<boolean>; close(): void }
// ---8<---
import { watchEdgeEntries } from 'gesture-os/handoff'

watchEdgeEntries(host, spatial)                                // reports a drag that arrives over an edge

spatial.on('pairing', async (e) => {
  if (e.phase === 'exit') return                               // a drag left by an edge with no neighbour
  if (e.phase !== 'proposed') return question.close()          // accepted, declined or expired
  if (await question.open(`Place ${e.to.name} on the ${e.edge} of ${e.from.name}?`)) spatial.acceptPairing(e.id)
  else spatial.declinePairing(e.id)
})
