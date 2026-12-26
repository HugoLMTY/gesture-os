declare function showCode(code: string, link: string): void
declare function ask(question: string): Promise<boolean>
// ---8<---
import { createHandoff, relayTransport, bridgeLink, readBridgeCode } from 'gesture-os/handoff'

const transport = relayTransport('/api/gos', { name: 'Ann’s laptop' })   // your server mounts the relay there
const handoff = createHandoff({ transport })

// One side shows a code, to type or to scan as a QR you draw
export async function offer() {
  const r = await transport.bridge.offer()
  if (r.ok) showCode(r.code, bridgeLink(location.href, r.code))
}

// The other side opens the link, or types the code into readBridgeCode()
const code = readBridgeCode(location.href)
if (code) void transport.bridge.join(code)

// The side that showed the code is asked
transport.bridge.on('request', async ({ id, from }) => {
  if (await ask(`${from.user ?? from.name} wants to connect`)) await transport.bridge.accept(id)
  else await transport.bridge.decline(id)
})
