import type { Transport } from 'gesture-os/transport'
declare const transport: Transport
declare const el: HTMLElement
declare const doc: { id: string; excerpt(): unknown; load(id: string): void; import(content: unknown): void }
declare function ask(question: string): Promise<boolean>
// ---8<---
import { createHandoff } from 'gesture-os/handoff'

const handoff = createHandoff({
  transport,
  accept: (offer) => offer.peer.kind === 'own' || ask(`Take the ${offer.kind} from ${offer.peer.name}?`),
  timeoutMs: 30_000,                                           // leaves time to answer the question
})

handoff.register(el, {
  kind: 'doc',
  // Another account cannot read my data: send it the content, only what it may see, not a reference
  serialize: ({ target }) => target.kind === 'bridge' ? { content: doc.excerpt() } : { id: doc.id },
  hydrate: (state, { source }) => {
    const s = state as { id?: unknown; content?: unknown }
    if (source.kind === 'own' && typeof s.id === 'string') doc.load(s.id)
    else if (s.content !== undefined) doc.import(s.content)
    else throw new Error('Not a document')                     // the sender gets reason 'failed'
  },
})
