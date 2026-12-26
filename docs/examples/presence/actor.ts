import type { Presence } from 'gesture-os/presence'
declare const presence: Presence
declare const seatAt: (x: number, y: number) => string | null
declare function claim(seat: string, participantId: string): void
// ---8<---
import { createPointerField } from 'gesture-os'

// Every participant's cursor presses as an actor of a pointer field, named by their participant id
const field = createPointerField<string>({ targetAt: seatAt, kind: 'touch' })
field.on('tap', (e) => (e.target ? (claim(e.target, e.actor), true) : false))

presence.on('cursor', () => field.sync(presence.participants().flatMap((p) =>
  p.self || !p.cursor ? [] : [{ actor: p.id, x: p.cursor.x * innerWidth, y: p.cursor.y * innerHeight, down: p.cursor.down }])))
