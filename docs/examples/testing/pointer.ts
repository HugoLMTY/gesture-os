// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures, createVirtualPointer } from 'gesture-os'
import { fakeClock } from './fake-clock.ts'

test('a virtual pointer drives a holdDrag', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const pointer = createVirtualPointer(gestures)       // uses the gestures' clock
  const phases: string[] = []
  gestures.on('holdDrag', (e) => { phases.push(e.phase!); return true })

  pointer.move(100, 100)
  pointer.down()
  clock.advance(350)                                   // past holdMs: the press is a hold
  pointer.move(130, 100)                               // the drag starts
  pointer.move(160, 100)
  pointer.up()

  assert.deepEqual(phases, ['start', 'move', 'end'])
})
