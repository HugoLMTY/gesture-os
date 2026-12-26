import type { IncomingMessage } from 'node:http'
declare function sessionOf(req: IncomingMessage): Promise<{ accountId: string; displayName: string } | null>
// ---8<---
// Server
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({
  authenticate: async (req) => {
    if (req.headers.origin && req.headers.origin !== 'https://app.example') return null
    const session = await sessionOf(req)
    return session ? { account: session.accountId, user: session.displayName } : null
  },
  address: (req) => {                                       // behind a reverse proxy that sets X-Real-IP
    const ip = req.headers['x-real-ip']
    return typeof ip === 'string' ? ip : undefined
  },
})
const mount = relay.http('/api/gos')

const server = createServer((req, res) => {
  if (req.url === '/api/gos-stats') return res.end(JSON.stringify(relay.core.stats()))   // keep it private
  if (!mount(req, res)) res.writeHead(404).end()
})
server.listen(8080)

process.once('SIGTERM', () => { relay.close(); server.close() })    // ends every stream; clients reconnect
