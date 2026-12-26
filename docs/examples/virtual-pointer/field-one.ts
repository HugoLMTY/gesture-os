import type { PointerField } from 'gesture-os'
type Tile = { id: string }
declare const field: PointerField<Tile>
declare const socket: { onMessage(fn: (m: { type: 'move' | 'down' | 'up' | 'leave'; id: string; x: number; y: number }) => void): void }
declare function light(tiles: ReadonlySet<Tile>): void
declare function drawCursor(actor: string, x: number, y: number, down: boolean): void
// ---8<---
// messages for one actor at a time
socket.onMessage((m) => {
  if (m.type === 'leave') return field.remove(m.id)    // a press in progress is cancelled
  field.move(m.id, m.x, m.y)
  if (m.type === 'down') field.down(m.id)
  if (m.type === 'up') field.up(m.id)
})

function frame() {
  for (const p of field.pointers()) drawCursor(p.actor, p.x, p.y, p.isDown)
  light(field.pressed())                              // every target held now, by anyone
  requestAnimationFrame(frame)
}
frame()
