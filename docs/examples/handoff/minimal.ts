declare const el: HTMLElement
declare const doc: { id: string; export(): unknown; import(s: unknown): void }
declare function closeDoc(): void
declare function showTargets(t: unknown): void
// ---8<---
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })   // the tabs and windows of this browser
const handoff = createHandoff({ transport })

// What can leave: how to serialize it and how to receive it. Every screen runs this.
handoff.register(el, {
  kind: 'doc',
  serialize: () => doc.export(),
  hydrate: (content) => doc.import(content),
  close: () => closeDoc(),                                     // after a move, not after a copy
})

handoff.on('targets', (targets) => showTargets(targets))       // the screens that can receive it

export async function sendTo(target: string) {
  const res = await handoff.send(target)                       // a move
  if (!res.ok) console.warn(res.reason)
}
