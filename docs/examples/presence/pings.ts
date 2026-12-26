import type { Presence, Ping } from 'gesture-os/presence'
declare const presence: Presence
declare function drawMark(ping: Ping): void
declare function removeMark(id: string): void
declare function centreOn(at: Ping['at']): void
declare const marks: HTMLElement
// ---8<---
import { createPings } from 'gesture-os/presence'

const pings = createPings({ presence })                      // 8 s each, 3 per person
pings.on('ping', ({ ping }) => drawMark(ping))               // new, mine included
pings.on('gone', ({ ping }) => removeMark(ping.id))

addEventListener('keydown', (e) => { if (e.key === '!') pings.ping() })   // where my cursor is
marks.onclick = (e) => {
  const ping = pings.get((e.target as HTMLElement).dataset.ping ?? '')
  if (ping) centreOn(ping.at)                                // moving the view is the app's job
}
