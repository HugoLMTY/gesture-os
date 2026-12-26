import type { Handoff } from 'gesture-os/handoff'
declare const handoff: Handoff
declare const progress: { show(text: string): void; hide(): void }
// ---8<---
handoff.on('transfer', (t) => {
  if (t.role !== 'source') return
  if (t.phase === 'offering') progress.show(`Sending to ${t.peer.name}…`)
  else progress.hide()                                         // done, failed or cancelled
})

export async function copyTo(target: string) {
  const res = await handoff.copy(target)                       // the same as send(target, { mode: 'copy' })
  if (!res.ok && res.reason !== 'cancelled') console.warn(res.reason, res.message)
}

export const stop = () => handoff.cancel()                            // every transfer of this screen, or cancel(id)
