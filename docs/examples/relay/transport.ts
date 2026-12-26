declare function show(note: unknown): void
// ---8<---
import { broadcastTransport, relayTransport } from 'gesture-os/transport'

// Between tabs of one browser: no server
const link = broadcastTransport({ name: 'Desk' })
// Between devices: the relay
// const link = relayTransport('/api/gos', { name: 'Desk' })

link.onPeers((peers) => console.log(peers.map((p) => p.name)))
link.on('app:notes', (msg) => show(msg.body))
link.send({ channel: 'app:notes', type: 'add', body: { text: 'Hello' } })
