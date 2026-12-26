import type { RelayTransport } from 'gesture-os/transport'
declare const nearbySwitch: HTMLInputElement
declare function choose(screens: { handle: string; name: string }[]): Promise<string | undefined>
// ---8<---
export function visibleNearby(link: RelayTransport) {             // the screen that can be picked
  nearbySwitch.hidden = !link.bridge.canNearby()
  link.bridge.on('nearby', ({ available }) => { nearbySwitch.hidden = !available })
  nearbySwitch.onchange = () => link.bridge.setNearby(nearbySwitch.checked)   // off by default
}

export async function connectNearby(link: RelayTransport) {       // the screen that picks
  const screens = await link.bridge.nearby()                      // other accounts, same public address
  const handle = await choose(screens)
  if (handle) await link.bridge.ask(handle)                       // the other side gets `request`
}
