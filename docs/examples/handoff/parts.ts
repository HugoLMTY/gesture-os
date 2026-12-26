import type { Commands } from 'gesture-os'
import type { Layout } from 'gesture-os/layout'
import type { Panels } from 'gesture-os/panels'
import type { Transport } from 'gesture-os/transport'
declare const transport: Transport
declare const os: Commands
declare const layout: Layout
declare const panels: Panels
declare const el: HTMLElement
declare const doc: { export(): unknown; import(s: unknown): void }
// ---8<---
import { createHandoff } from 'gesture-os/handoff'

// Settings, menus and windows now travel with the content
const handoff = createHandoff({ transport, os, layout, panels })
handoff.register(el, { kind: 'doc', serialize: () => doc.export(), hydrate: (c) => doc.import(c) })

// The same state without a transport: keep it, and put it back later
export async function keep() {
  localStorage.setItem('doc.state', JSON.stringify(await handoff.capture()))
}
export async function putBack() {
  const saved = localStorage.getItem('doc.state')
  if (saved) await handoff.apply(JSON.parse(saved))
}
