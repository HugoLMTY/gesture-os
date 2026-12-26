declare function move(axis: unknown): void
// ---8<---
import { socketTransport } from 'gesture-os/transport'

const link = socketTransport('ws://192.168.1.20:9400/?room=lounge', { room: 'lounge', self: { name: 'Controller' } })

link.on('app:pad', (msg) => move(msg.body))
link.send({ channel: 'app:pad', type: 'axis', body: { x: 0.2, y: -0.5 } })   // false while not open: nothing is queued
