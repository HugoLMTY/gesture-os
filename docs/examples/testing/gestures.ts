// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from 'gesture-os'
import { fakeClock } from './fake-clock.ts'

test('a quick press is a tap, a long one a hold', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const seen: string[] = []
  gestures.on('tap', () => { seen.push('tap'); return true })
  gestures.on('hold', () => { seen.push('hold'); return true })

  gestures.pointerDown({ x: 10, y: 10 })
  clock.advance(100)
  gestures.pointerUp({ x: 10, y: 10 })

  gestures.pointerDown({ x: 10, y: 10 })
  clock.advance(400)                                   // past holdMs (300): the hold timer fires
  gestures.pointerUp({ x: 10, y: 10 })

  assert.deepEqual(seen, ['tap', 'hold'])
})
