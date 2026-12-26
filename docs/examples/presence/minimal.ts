declare const board: HTMLElement
declare function drawPeople(names: string[]): void
declare function drawCursor(id: string, at: { left: number; top: number } | null): void
// ---8<---
import { broadcastTransport, createPresence } from 'gesture-os/presence'

const transport = broadcastTransport({ name: 'Desk' })     // the tabs of one browser; no server
const presence = createPresence({ transport, session: 'project-42', name: 'Ann' })

presence.on('participants', (people) => drawPeople(people.map((p) => p.name)))
presence.on('cursor', ({ id, cursor }) =>
  drawCursor(id, cursor && { left: cursor.x * board.clientWidth, top: cursor.y * board.clientHeight }))

// Published as 0..1 of the board, so it lands at the same place on a screen of another size
board.onpointermove = (e) => presence.cursor({ x: e.offsetX / board.clientWidth, y: e.offsetY / board.clientHeight })
board.onpointerleave = () => presence.cursor(null)
