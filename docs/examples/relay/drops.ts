import type { RelayTransport } from 'gesture-os/transport'
declare const banner: HTMLElement
declare const draft: { text: string }
// ---8<---
export function watch(link: RelayTransport) {
  link.onStatus((status) => {                             // 'connecting' | 'open' | 'closed'
    banner.hidden = status === 'open'
    banner.textContent = status === 'closed' ? 'Disconnected' : 'Reconnecting…'
    // Nothing is replayed to a screen that was away longer than the grace period: send the state again.
    if (status === 'open') link.send({ channel: 'app:notes', type: 'draft', body: draft })
  })
  return () => link.close()                               // leaves at once, without the grace period
}
