// Virtual pointer: feeds a Gestures instance the same way `attach` does, for a cursor that is not a DOM
// pointer (a hand tracker, a gamepad, a game character). No DOM, no timers.
import type { Gestures } from './gestures.ts'
import type { Button, Mods, PointerKind } from './types.ts'

export interface VirtualPointerOptions {
  kind?: PointerKind                            // default 'mouse'
  pointerId?: number                            // default 9001 (unlikely to clash with real pointers)
  targetAt?: (x: number, y: number) => unknown  // becomes `e.target` at down
  now?: () => number                            // timestamps of the inputs; default: the Gestures clock
}
export interface VirtualPointer {
  /** Move the cursor. While up it only updates the position. */
  move(x: number, y: number): void
  /** Press at the current position (ignored while already down; opens a new press if GestureOS ended the last one). */
  down(opts?: { button?: Button; mods?: Partial<Mods> }): void
  /** Release at the current position. */
  up(): void
  /** Cancel the press (reason 'api'). */
  cancel(): void
  /** The cursor is gone (a hand that left). `createAirPointer` has it, `createVirtualPointer` does not. */
  leave?(): void
  readonly x: number
  readonly y: number
  readonly isDown: boolean
}

const NO_MODS: Mods = { shift: false, ctrl: false, alt: false, meta: false }

export function createVirtualPointer(g: Gestures, opts: VirtualPointerOptions = {}): VirtualPointer {
  const kind = opts.kind ?? 'mouse'
  const pointerId = opts.pointerId ?? 9001
  let x = 0, y = 0
  let held = false   // the virtual button; the press itself may have ended without us (see `down`)
  const live = (): boolean => held && g.pressed(pointerId)
  let mods: Mods = { ...NO_MODS }
  const stamp = (): { t?: number } => (opts.now ? { t: opts.now() } : {})

  return {
    move(nx, ny) {
      x = nx; y = ny
      if (live()) g.pointerMove({ pointerId, x, y, mods, ...stamp() })
    },
    down(o = {}) {
      if (live()) return
      held = true
      mods = { ...NO_MODS, ...o.mods }
      g.pointerDown({
        pointerId, kind, button: o.button ?? 'left', x, y, mods,
        target: opts.targetAt?.(x, y), ...stamp(),
      })
    },
    up() {
      const was = live()
      held = false
      if (!was) return   // the press already ended (leave, escape…): nothing to release
      g.pointerUp({ pointerId, x, y, mods, ...stamp() })
    },
    cancel() {
      const was = live()
      held = false
      if (!was) return
      g.pointerCancel(pointerId, 'api')
    },
    get x() { return x },
    get y() { return y },
    get isDown() { return live() },
  }
}
