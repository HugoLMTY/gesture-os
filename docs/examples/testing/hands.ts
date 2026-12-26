// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHands } from 'gesture-os/hands'
import { frameOf } from './drawn-hand.ts'

test('a fist held, then moved left, pulls to the next page', () => {
  const hands = createHands()
  hands.use('wall')
  const seen: string[] = []
  let committed = false
  hands.on('hand:fist', () => { seen.push('fist'); return true })
  hands.on('hand:fistDrag', (e) => { if (e.phase === 'end') committed = e.detail.committed === true; return true })
  hands.on('hand:flick', (e) => { seen.push(e.detail.page); return true })

  let t = 0
  for (; t <= 2400; t += 67) {                           // 15 frames a second
    const x = t < 800 ? 0.7 : Math.max(0.2, 0.7 - (t - 800) / 2000)    // held still, then to the left
    hands.push(frameOf(t, x, 0.6, 'fist'))
  }
  for (; t <= 3000; t += 67) hands.push(frameOf(t, 0.2, 0.6, 'open'))  // released

  assert.deepEqual(seen, ['fist', 'next'])
  assert.equal(committed, true)
})
