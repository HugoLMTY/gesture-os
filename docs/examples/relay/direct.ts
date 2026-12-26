// ---8<---
import { directTransport, relayTransport } from 'gesture-os/transport'

const relay = relayTransport('/api/gos', { name: 'Kitchen tablet' })   // keep it: the bridges are here
const link = directTransport(relay)                                    // a Transport like the others

link.onRoute((peerId, route) => console.log(peerId, route))            // 'direct' | 'relay'
link.onPeers((peers) => console.log(peers.map((p) => [p.name, link.route(p.id)])))
