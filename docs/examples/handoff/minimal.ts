declare const el: HTMLElement
declare const doc: { id: string; export(): unknown; import(s: unknown): void }
declare function closeDoc(): void
declare function showTargets(t: unknown): void
// ---8<---
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })   // the tabs and windows of this browser
const handoff = createHandoff({ transport })            // add os, layout, panels: each part given travels

// What can leave: how to serialize it, how to receive it
handoff.register(el, {
  kind: 'doc',
  serialize: () => doc.export(),
  hydrate: (state) => doc.import(state),
  close: () => closeDoc(),                              // after a send (not after a copy)
})

handoff.on('targets', (targets) => showTargets(targets))   // the screens that can receive

async function sendTo(target: string) {
  const res = await handoff.send(target)                // or handoff.copy(target)
  if (!res.ok) console.warn(res.reason)
}
