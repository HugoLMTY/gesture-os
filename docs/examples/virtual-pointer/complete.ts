import type { HandSource } from 'gesture-os/hands'
type Seat = { id: string }
declare const scene: HTMLCanvasElement           // a map of your own
declare const camera: HandSource                 // one person at the screen, see the hands guide
declare const startButton: HTMLElement           // everybody in the room can fill it
declare const ring: HTMLElement
declare const socket: { onMessage(fn: (cursors: { id: string; x: number; y: number; down: boolean }[]) => void): void }
declare function seatAt(x: number, y: number): Seat | null
declare function claim(seat: Seat, actor: string): void
declare function inspect(target: unknown): void
declare function draw(cursors: readonly { actor: string; x: number; y: number; isDown: boolean }[]): void
declare function start(): void
// ---8<---
import { createAirPointer, createGauge, createGestures, createPointerField, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'

// 1. the person at the screen: a hand acts on the whole page, and on the map through its own gestures
const gestures = createGestures()
gestures.on('tap', (e) => { inspect(e.target); return true })
const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene,
  fallback: createVirtualPointer(gestures, { targetAt: seatAt }),
})
const hands = createHands({ pointer: air })
hands.use('finder')
hands.attach(camera)

// 2. the people in the room: one cursor each, sent by a server
const field = createPointerField<Seat>({ targetAt: seatAt, kind: 'touch' })
field.on('tap', (e) => (e.target ? (claim(e.target, e.actor), true) : false))
socket.onMessage((list) => field.sync(list.map((c) => ({ actor: c.id, x: c.x, y: c.y, down: c.down }))))

// 3. a button that several of them hold together
const gauge = createGauge({ fillMs: 1500, drainMs: 500 })
gauge.on('full', start)
const onButton = (x: number, y: number) => startButton.contains(document.elementFromPoint(x, y))

function frame() {
  const cursors = field.pointers()
  for (const p of cursors) (p.isDown && onButton(p.x, p.y) ? gauge.hold(p.actor) : gauge.release(p.actor))
  ring.style.setProperty('--p', String(gauge.read()))
  draw(cursors)
  requestAnimationFrame(frame)
}
frame()

export function destroy(): void {
  hands.destroy()
  air.destroy()
  field.destroy()
  gestures.destroy()
}
