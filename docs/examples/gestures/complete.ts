declare const board: HTMLElement                 // touch-action: none
declare const ring: HTMLElement                  // position: fixed, pointer-events: none
type Shape = { id: string; x: number; y: number; width: number; height: number }
declare const shapes: Shape[]                    // in client pixels, to keep the example short
declare const selected: Set<string>
declare function shapeAt(x: number, y: number): Shape | null
declare function draw(box?: { x: number; y: number; width: number; height: number }): void
declare function openMenu(x: number, y: number): void
declare function rename(shape: Shape): void
declare function save(): void
// ---8<---
import {
  attach, createGestures, marquee, marqueeTakes, resolveConfig,
  type GestureEvent,
} from 'gesture-os'

const gestures = createGestures({
  // read at each use, so a settings page applies at once
  config: () => resolveConfig(JSON.parse(localStorage.getItem('gestures') ?? 'null')).press,
})
const detach = attach(board, gestures)

gestures.on('tap', (e) => {
  const shape = shapeAt(e.x, e.y)
  if (!e.mods.shift) selected.clear()
  if (shape) selected.add(shape.id)
  draw()
  return true
}, { id: 'select', label: 'Select (Shift adds)' })

gestures.on('doubleTap', (e) => {
  const shape = shapeAt(e.x, e.y)
  if (shape) rename(shape)
  return shape !== null
}, { id: 'rename', label: 'Double click: rename' })

const menu = (e: GestureEvent) => { openMenu(e.x, e.y); return true }
gestures.on('tap', menu, { priority: 10, id: 'menu', label: 'Right click: menu', when: { button: 'right' } })
gestures.on('hold', menu, { id: 'menu.hold', label: 'Long press: menu' })
gestures.on('multiTap', menu, { id: 'menu.fingers', label: 'Two-finger tap: menu' })

function move(e: GestureEvent): boolean {
  if (e.phase === 'start') {
    const shape = shapeAt(e.x0, e.y0)
    if (!shape) return false                    // pass it on to the rectangle
    e.data.shape = shape
    e.data.from = { x: shape.x, y: shape.y }
    return true
  }
  const shape = e.data.shape as Shape
  const from = e.data.from as { x: number; y: number }
  const back = e.phase === 'end' && e.cancelled === true
  shape.x = back ? from.x : from.x + e.dx
  shape.y = back ? from.y : from.y + e.dy
  draw()
  if (e.phase === 'end' && !back) save()
  return true
}

function rectangle(e: GestureEvent): boolean {
  const box = marquee(e)                        // leftward or Shift: takes what it touches
  if (e.phase !== 'end') { draw(box); return true }
  if (!e.cancelled && !box.empty) {
    selected.clear()
    for (const s of shapes) if (marqueeTakes(box, s)) selected.add(s.id)
  }
  draw()
  return true
}

// both drag types: a person who waits before moving gets `holdDrag`, not `drag`
for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, move, { priority: 10, id: `${type}.move`, label: 'Move a shape', when: { button: 'left' } })
  gestures.on(type, rectangle, { id: `${type}.select`, label: 'Select a rectangle', when: { button: 'left' } })
}

gestures.on('holdProgress', (e) => {
  ring.hidden = e.phase === 'end' || e.elapsed! < 150
  ring.style.translate = `${e.x0}px ${e.y0}px`
  ring.style.setProperty('--p', String(e.progress))
})

export function destroy(): void {
  gestures.cancel()
  detach()
  gestures.destroy()
}
