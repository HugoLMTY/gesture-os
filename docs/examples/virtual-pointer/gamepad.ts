declare function objectAt(x: number, y: number): unknown
declare function drawCursor(x: number, y: number): void
// ---8<---
import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, { targetAt: objectAt })
let x = innerWidth / 2, y = innerHeight / 2
let wasPressed = false
const dead = (v = 0) => (Math.abs(v) < 0.15 ? 0 : v)

function poll() {
  const pad = navigator.getGamepads()[0]
  if (pad) {
    x = Math.min(innerWidth, Math.max(0, x + dead(pad.axes[0]) * 14))
    y = Math.min(innerHeight, Math.max(0, y + dead(pad.axes[1]) * 14))
    pointer.move(x, y)
    drawCursor(x, y)

    const pressed = pad.buttons[0]!.pressed                    // A / Cross
    if (pressed && !wasPressed) pointer.down({ mods: { shift: pad.buttons[4]!.pressed } })   // LB is Shift
    if (!pressed && wasPressed) pointer.up()
    wasPressed = pressed
    if (pad.buttons[1]!.pressed) pointer.cancel()              // B / Circle
  }
  requestAnimationFrame(poll)
}
poll()
