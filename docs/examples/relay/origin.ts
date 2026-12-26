import type { IncomingMessage } from 'node:http'
declare function sessionOf(req: IncomingMessage): Promise<{ accountId: string } | null>
// ---8<---
import { createRelay } from 'gesture-os/server'

const ALLOWED = 'https://app.example'

export const relay = createRelay({
  authenticate: async (req) => {
    // Cookies are sent from other sites too. A cross-origin request names its origin: refuse any other than ours.
    if (req.headers.origin && req.headers.origin !== ALLOWED) return null
    const session = await sessionOf(req)
    return session ? { account: session.accountId } : null
  },
  maxBytes: 512 * 1024,                                    // default 256 KiB
  resumeMs: 20_000,                                        // default 10 s, 0 turns the grace period off
})
