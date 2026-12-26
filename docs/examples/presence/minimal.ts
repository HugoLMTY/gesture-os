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

// 0..1 of the canvas, so that it lands at the same place on a screen of another size
canvas.onpointermove = (e) => presence.cursor({ x: e.offsetX / canvas.clientWidth, y: e.offsetY / canvas.clientHeight })
canvas.onpointerleave = () => presence.cursor(null)
