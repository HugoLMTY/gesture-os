// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands, createGestures } from 'gesture-os'
import { bindHands, createHands } from 'gesture-os/hands'
import { fakeClock } from './fake-clock.ts'
import { frameOf } from './drawn-hand.ts'

test('a long press, a key and a closed fist open the same menu', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const os = createCommands({ gestures, bindings: { menu: ['touch:hold', 'key:Shift+F10', 'hand:fist'] } })
  const opened: string[] = []
  os.command('menu', (e) => { opened.push(e.source); return true })

  gestures.pointerDown({ x: 10, y: 10, kind: 'touch' })
  clock.advance(400)
  gestures.pointerUp({ x: 10, y: 10, kind: 'touch' })

  os.trigger('key:Shift+F10')

  const hands = createHands()
  bindHands(hands, os)
  for (let t = 0; t <= 400; t += 67) hands.push(frameOf(t, 0.5, 0.6, 'fist'))

  assert.deepEqual(opened, ['touch', 'key', 'hand'])
})
