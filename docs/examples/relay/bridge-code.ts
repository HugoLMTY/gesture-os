import type { RelayTransport } from 'gesture-os/transport'
declare function showCode(text: string): void
declare function ask(question: string): Promise<boolean>
declare function say(text: string): void
// ---8<---
import { bridgeLink, readBridgeCode } from 'gesture-os/handoff'

export function beReached(link: RelayTransport) {                  // the screen that shows the code
  link.bridge.on('request', async ({ id, from }) => {
    if (await ask(`${from.user ?? from.name} wants to connect`)) await link.bridge.accept(id)
    else await link.bridge.decline(id)
  })
  void link.bridge.offer().then((r) => {                          // 6 characters, 5 minutes, one use
    if (r.ok) showCode(`${r.code}\n${bridgeLink(location.href, r.code)}`)   // the link is what a QR holds
  })
}

export async function join(link: RelayTransport, typed: string) {  // the other account's screen
  link.bridge.on('opened', ({ peer }) => say(`Connected to ${peer.user ?? peer.name}`))
  link.bridge.on('declined', () => say('They said no'))
  link.bridge.on('closed', ({ reason }) => say(`Disconnected (${reason})`))
  const code = readBridgeCode(typed)                              // 'k7m 2qx', a pasted link or a scanned QR
  if (!code) return say('Not a code')
  const r = await link.bridge.join(code)
  if (!r.ok) say(`Refused: ${r.reason}`)
}
