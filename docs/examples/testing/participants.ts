// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPresence, createSimulation } from 'gesture-os/presence'
import { createMemoryHub } from 'gesture-os/transport'
import { fakeClock } from './fake-clock.ts'

test('a scripted participant joins, then leaves', () => {
  const clock = fakeClock()
  const hub = createMemoryHub()
  const me = createPresence({
    transport: hub.join({ name: 'Me' }), name: 'Me',
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
  })
  const others = createSimulation({
    hub, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    participants: [{ name: 'Ada', steps: [{ at: 100, cursor: { x: 0.5, y: 0.5 } }, { at: 500, leave: true }] }],
  })
  const names = () => me.participants().map((p) => p.name)

  others.start()
  clock.advance(200)
  assert.deepEqual(names(), ['Me', 'Ada'])
  clock.advance(400)
  assert.deepEqual(names(), ['Me'])
})
