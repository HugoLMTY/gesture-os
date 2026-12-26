// ---8<---
import assert from 'node:assert/strict'
import { createGestures, createVirtualPointer } from 'gesture-os'

let now = 0
let timers: { at: number; fn: () => void }[] = []
const advance = (ms: number) => {
  now += ms
  const due = timers.filter((t) => t.at <= now)
  timers = timers.filter((t) => t.at > now)
  due.forEach((t) => t.fn())
}
const gestures = createGestures({
  now: () => now,
  setTimer: (fn, ms) => timers.push({ at: now + ms, fn }),
  clearTimer: () => {},
})
const pointer = createVirtualPointer(gestures, { now: () => now })

const seen: string[] = []
gestures.on('hold', () => { seen.push('hold'); return true })

pointer.move(10, 10)
pointer.down()
advance(400)                     // past holdMs (300)
pointer.up()
assert.deepEqual(seen, ['hold'])
