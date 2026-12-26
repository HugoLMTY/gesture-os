import type { Presence } from 'gesture-os/presence'
import type { Gestures } from 'gesture-os'
import type { Pages } from 'gesture-os/pages'
declare const presence: Presence
declare const gestures: Gestures
declare const pages: Pages
declare const boardEl: HTMLElement
declare function drawCursors(list: unknown): void
// ---8<---
import { attach } from 'gesture-os'
import { createPlaces } from 'gesture-os/presence'

// Who is where: the page, the application, and each canvas has its own cursors
const places = createPlaces({ presence, pages })
const board = places.canvas('board')
attach(boardEl, gestures, { canvas: board })            // cursors are sent by themselves, in the canvas's coordinates

board.on('here', (people) => drawCursors(people))       // the people on this canvas, not the others
