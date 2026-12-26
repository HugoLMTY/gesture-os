import type { Transport } from 'gesture-os/transport'
declare const link: Transport
declare function tooBig(): void
// ---8<---
export function sendPage(content: unknown) {
  // The limit covers the whole envelope: keep 1 KiB of margin. For non-ASCII text allow 3 bytes per character.
  const size = JSON.stringify(content).length + 1024
  if (size > (link.maxBytes ?? 256 * 1024)) return tooBig()
  if (!link.send({ channel: 'app:notes', type: 'page', body: content })) console.warn('not sent')
}
