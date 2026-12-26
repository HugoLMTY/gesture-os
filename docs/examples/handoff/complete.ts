declare const host: HTMLElement
declare const card: HTMLElement
declare const doc: { export(): unknown; import(content: unknown): void; clear(): void }
declare const ui: {
  ask(question: string): Promise<boolean>
  toast(text: string): void
  notes(notes: readonly unknown[]): void
}
// ---8<---
import {
  createHandoff, createHandoffSpatial, createNotes, createCursorCrossing, attachCursorCrossing,
  relayTransport, trackHandoffSpatial, trackWindowPlacement, watchEdgeEntries,
} from 'gesture-os/handoff'
import { createCommands, attachKeys } from 'gesture-os'

// Stable ids: `device` per window, `desktop` shared by the windows of this browser
const keep = (storage: Storage, key: string) => {
  const value = storage.getItem(key) ?? crypto.randomUUID()
  storage.setItem(key, value)
  return value
}
const device = keep(sessionStorage, 'device')
const desktop = keep(localStorage, 'desktop')
const stored = (key: string) => ({
  load: () => JSON.parse(localStorage.getItem(key) ?? 'null'),
  save: (value: unknown) => localStorage.setItem(key, JSON.stringify(value)),
})
const size = () => ({ width: host.clientWidth, height: host.clientHeight })

const transport = relayTransport('/api/gos', { name: document.title })
const os = createCommands({ bindings: { 'handoff.throwRight': ['key:Mod+Alt+ArrowRight'] } })
attachKeys(window, os)

const handoff = createHandoff({
  transport, os, size, timeoutMs: 30_000,
  accept: (offer) => offer.peer.kind === 'own' || ui.ask(`Take the ${offer.kind} from ${offer.peer.name}?`),
})
handoff.register(card, {
  kind: 'doc',
  serialize: () => doc.export(),
  hydrate: (content) => doc.import(content),                   // check what another account sends
  close: () => doc.clear(),
})
handoff.on('transfer', (t) => {
  if (t.phase === 'failed') ui.toast(`Not sent: ${t.message ?? t.reason}`)
})

// Screens side by side: the plan, the edges, pairing, the windows of this computer
const spatial = createHandoffSpatial({
  handoff, transport, os, device, desktop, size,
  store: stored('screens'),
  neighbours: { reach: 'direction' },
})
trackHandoffSpatial(host, spatial)
watchEdgeEntries(host, spatial)
trackWindowPlacement(spatial)
spatial.on('pairing', async (e) => {
  if (e.phase !== 'proposed') return
  if (await ui.ask(`Place ${e.to.name} on the ${e.edge} of ${e.from.name}?`)) spatial.acceptPairing(e.id)
  else spatial.declinePairing(e.id)
})

// The view is dragged by its card
const at = (e: PointerEvent) => {
  const r = host.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
card.style.touchAction = 'none'
card.onpointerdown = (e) => { if (spatial.start(at(e))) card.setPointerCapture(e.pointerId) }
card.onpointermove = (e) => spatial.move(at(e))
card.onpointerup = (e) => void spatial.end(at(e))
card.onpointercancel = () => spatial.cancel()

// Notes and the cursor crossing use the same handoff, transport and plan (both only under `next`)
const notes = createNotes({ handoff, name: document.title, store: stored('notes') })
notes.on('change', ui.notes)
const crossing = createCursorCrossing({ transport, spatial, size: () => ({ width: innerWidth, height: innerHeight }) })
attachCursorCrossing(crossing)
