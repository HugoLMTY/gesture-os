import type { Presence } from 'gesture-os/presence'
declare const presence: Presence
declare function redraw(): void
// ---8<---
import { createShared, createCursorChat, createPings } from 'gesture-os/presence'

// A shared key / value state: the last writer wins, the others receive 'change'
const board = createShared({ presence, name: 'board' })
board.on('change', redraw)
board.set('note-1', { x: 40, y: 80, text: 'To do' })

// Cursor chat (the / key, as in Figma)
const chat = createCursorChat({ presence })
chat.type('looking at this')
chat.send()

// A ping: "look here"
const pings = createPings({ presence })
pings.ping({ x: 300, y: 200 })
