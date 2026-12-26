declare const list: HTMLElement
declare const status: HTMLElement
declare const codeButton: HTMLButtonElement
declare const codeInput: HTMLInputElement
declare function showCode(text: string): void
declare function show(note: unknown): void
declare function ask(question: string): Promise<boolean>
// ---8<---
// Page
import { directTransport, relayTransport } from 'gesture-os/transport'
import { bridgeLink, readBridgeCode } from 'gesture-os/handoff'

const relay = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const link = directTransport(relay)                          // direct between screens when the network allows

link.onStatus((s) => { status.textContent = s })
link.onPeers((peers) => {
  list.replaceChildren(...peers.map((p) => {
    const item = document.createElement('li')
    item.textContent = p.kind === 'bridge' ? `${p.user ?? p.name} (guest)` : p.name
    item.onclick = () => link.send({ channel: 'app:notes', type: 'add', to: p.id, body: { text: 'For you' } })
    return item
  }))
})
link.on('app:notes', (msg) => show(msg.body))

relay.bridge.on('request', async ({ id, from }) => {
  if (await ask(`${from.user ?? from.name} wants to connect`)) await relay.bridge.accept(id)
  else await relay.bridge.decline(id)
})
codeButton.onclick = async () => {
  const r = await relay.bridge.offer()
  showCode(r.ok ? `${r.code} ${bridgeLink(location.href, r.code)}` : `No code: ${r.reason}`)
}
codeInput.onchange = async () => {
  const code = readBridgeCode(codeInput.value)
  if (code) await relay.bridge.join(code)
}
