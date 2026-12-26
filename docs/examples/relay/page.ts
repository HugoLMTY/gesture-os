declare function show(note: unknown): void
// ---8<---
import { relayTransport } from 'gesture-os/transport'

// Same origin as the server, so the session cookie goes along
const link = relayTransport('/api/gos', { name: 'Kitchen tablet', meta: { form: 'tablet' } })

link.on('app:notes', (msg) => show(msg.body))
link.onPeers((peers) => console.log(peers.map((p) => `${p.name} (${p.user ?? 'unknown'})`)))
link.send({ channel: 'app:notes', type: 'opened', body: { id: 42 } })   // waits in a queue until connected
