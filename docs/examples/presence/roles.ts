import type { Transport } from 'gesture-os/transport'
declare const hostLink: Transport
declare const guestLink: Transport
declare const invited: Set<string>                          // peer ids of the guests
declare const hostId: string
// ---8<---
import { createPresence } from 'gesture-os/presence'

// The host's screen: owner and `full` by default. It lets in its own screens and the invited guests.
const host = createPresence({
  transport: hostLink, name: 'Host',
  audience: (peer) => peer.kind === 'own' || invited.has(peer.id),
})

// The guest's screen: it believes the host, and lets the host in
const guest = createPresence({
  transport: guestLink, name: 'Guest', owner: false,
  trust: (peer) => peer.kind === 'own' || peer.id === hostId,
  audience: (peer) => peer.kind === 'own' || peer.id === hostId,
})

host.setRole(guest.self.id, 'comment')                      // `observer` until then; both screens agree

export function invite(peerId: string) {
  invited.add(peerId)
  host.refresh()                                            // the app changed its mind: ask `audience` again
}
