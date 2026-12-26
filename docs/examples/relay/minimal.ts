declare function show(note: unknown): void
// ---8<---
import { broadcastTransport } from 'gesture-os/transport'

const link = broadcastTransport({ name: 'Desk' })          // the tabs of one browser: no server

link.on('app:notes', (msg) => show(msg.body))
link.onPeers((peers) => {
  console.log(peers.map((p) => p.name))
  if (peers.length) link.send({ channel: 'app:notes', type: 'add', body: { text: 'Hello' } })
})
