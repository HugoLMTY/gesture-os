import type { Transport } from 'gesture-os/transport'
declare const transport: Transport
declare const canvas: HTMLElement
declare function drawCursors(list: unknown): void
declare function drawPeople(list: unknown): void
// ---8<---
import { createPresence } from 'gesture-os/presence'

const presence = createPresence({ transport, session: 'project-42', name: 'Ann' })

presence.on('participants', (people) => drawPeople(people))
presence.on('cursor', (cursors) => drawCursors(cursors))

canvas.onpointermove = (e) => presence.cursor({ x: e.offsetX, y: e.offsetY })
canvas.onpointerleave = () => presence.cursor(null)
