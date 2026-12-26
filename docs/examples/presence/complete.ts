import type { Ping, Participant } from 'gesture-os/presence'
declare const board: HTMLElement
declare const say: HTMLInputElement
declare function drawPeople(people: readonly Participant[]): void
declare function drawCursor(id: string, x: number | null, y?: number): void
declare function drawBubble(id: string, text: string | null): void
declare function drawMark(ping: Ping): void
declare function removeMark(id: string): void
declare function drawNote(id: string, text: unknown): void
declare function warn(text: string): void
// ---8<---
import { attachCanvas, createCursorChat, createPings, createPlaces, createPresence, createShared, relayTransport } from 'gesture-os/presence'

const transport = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const presence = createPresence({ transport, session: 'project-42' })
const places = createPlaces({ presence })
const canvas = places.canvas('board')
const chat = createCursorChat({ presence })
const pings = createPings({ presence })
const notes = createShared({ presence, name: 'project-42:notes' })

transport.onStatus((s) => { if (s !== 'open') warn('reconnecting') })
presence.on('participants', drawPeople)
presence.on('cursor', ({ id, cursor }) => {
  if (cursor && canvas.owns(cursor.space ?? '')) drawCursor(id, cursor.x, cursor.y)
  else drawCursor(id, null)                                  // gone, or on another surface
})
chat.on('message', ({ id, message }) => drawBubble(id, message?.text ?? null))
pings.on('ping', ({ ping }) => drawMark(ping))
pings.on('gone', ({ ping }) => removeMark(ping.id))
notes.on('change', ({ changes }) => { for (const c of changes) drawNote(c.key, c.value) })
notes.on('refused', ({ reason }) => warn(`change refused: ${reason}`))

const detach = attachCanvas(board, canvas)                   // my pointer, 0..1 of the board
board.ondblclick = (e) => { if (!notes.set(`note/${crypto.randomUUID()}`, { x: e.offsetX, y: e.offsetY, text: '' })) warn('read only') }
addEventListener('keydown', (e) => { if (e.key === '!') pings.ping() })
say.onchange = () => { chat.send(say.value); say.value = '' }

const saved = localStorage.getItem('project-42:notes')
if (saved) notes.load(JSON.parse(saved))

addEventListener('pagehide', () => {
  localStorage.setItem('project-42:notes', JSON.stringify(notes.snapshot()))
  detach()
  presence.destroy()                                         // tells the others, ends chat, pings, places and notes
  transport.close()
})
