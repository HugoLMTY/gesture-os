declare const wss: { on(ev: 'connection', fn: (ws: any, req: { url: string }) => void): void }
// ---8<---
// Server (Node, with `ws`): the hub takes sockets, it opens no port
import { createSocketHub } from 'gesture-os/server'
const hub = createSocketHub()
wss.on('connection', (ws, req) => hub.accept(ws, { room: new URL(req.url, 'http://x').searchParams.get('room') ?? undefined }))

// Page: a Transport like the others
import { socketTransport } from 'gesture-os/transport'
const link = socketTransport('ws://192.168.1.20:9400/?room=lounge', { room: 'lounge', self: { name: 'Controller' } })
