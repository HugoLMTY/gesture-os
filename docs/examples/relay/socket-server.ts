declare const wss: { on(ev: 'connection', fn: (ws: any, req: { url: string }) => void): void }
// ---8<---
import { createSocketHub } from 'gesture-os/server'

const hub = createSocketHub({ maxPeers: 8, rate: { messages: 120, perMs: 1000 } })

// wss = new WebSocketServer({ port: 9400 }), from the `ws` package: the hub opens no port
wss.on('connection', (ws, req) => {
  const room = new URL(req.url, 'http://x').searchParams.get('room') ?? undefined
  hub.accept(ws, { room })                                 // the server's room wins over the client's
})
