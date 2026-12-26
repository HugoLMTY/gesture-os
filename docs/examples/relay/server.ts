import type { IncomingMessage } from 'node:http'
declare function sessionOf(req: IncomingMessage): Promise<{ accountId: string; displayName: string } | null>
// ---8<---
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({
  authenticate: async (req) => {                          // every request; null answers 401
    const session = await sessionOf(req)
    return session ? { account: session.accountId, user: session.displayName } : null
  },
})
const mount = relay.http('/api/gos')                      // or app.use(mount) in Express / Connect
createServer((req, res) => { if (!mount(req, res)) res.writeHead(404).end() }).listen(8080)
