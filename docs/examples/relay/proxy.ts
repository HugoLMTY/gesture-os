import type { IncomingMessage } from 'node:http'
import type { Who } from 'gesture-os/server'
declare const authenticate: (req: IncomingMessage) => Who | null
// ---8<---
import { createRelay } from 'gesture-os/server'

export const relay = createRelay({
  authenticate,
  // Read only the header your own proxy sets: a client can send any other. Default: req.socket.remoteAddress.
  address: (req) => {
    const ip = req.headers['x-real-ip']
    return typeof ip === 'string' ? ip : undefined         // undefined: this connection has no "nearby"
  },
})
