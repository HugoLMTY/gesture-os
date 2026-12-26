// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from 'gesture-os'

test('a short press is a tap', () => {
  let now = 0
  const gestures = createGestures({ now: () => now })   // the clock is injected: no DOM, no waiting
  const seen: string[] = []
  gestures.on('tap', () => { seen.push('tap'); return true })

  gestures.pointerDown({ x: 10, y: 10 })               // the rest defaults to a left mouse press
  now += 100
  gestures.pointerUp({ x: 10, y: 10 })

  assert.deepEqual(seen, ['tap'])
})
