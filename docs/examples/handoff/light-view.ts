import type { Handoff } from 'gesture-os/handoff'
declare const handoff: Handoff
declare const chip: HTMLAnchorElement
declare function addLink(url: string): void
// ---8<---
handoff.register(chip, {
  kind: 'link',
  parts: false,                  // only the content: no settings, menus or windows
  implicit: false,               // never the view taken when none is named
  serialize: () => chip.href,
  hydrate: (url) => addLink(String(url)),
})

export async function sendLink() {
  const [first] = handoff.targets(chip)                        // the screens that accept a 'link'
  if (first) await handoff.send(first.id, { view: chip, mode: 'copy' })
}
