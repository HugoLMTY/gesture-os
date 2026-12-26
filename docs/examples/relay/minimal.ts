import type { IncomingMessage } from 'node:http'
declare function sessionOf(req: IncomingMessage): Promise<{ accountId: string; userId: string } | null>
// ---8<---
// On the server (Node)
import { createServer } from 'node:http'
import { createRelay } from 'gesture-os/server'

const relay = createRelay({
  authenticate: async (req) => {                        // who is speaking? null: refused
    const s = await sessionOf(req)
    return s ? { account: s.accountId, user: s.userId } : null
  },
})
createServer(relay.http('/api/gos')).listen(3000)
