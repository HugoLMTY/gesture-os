declare const fakeClock: typeof import('../testing/fake-clock.ts').fakeClock
declare function setup(clock: ReturnType<typeof fakeClock>): { onGaze(x: number, y: number): void; log: string[] }
// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
// import { fakeClock } from './fake-clock.ts'   // the one of the testing guide
// import { setup } from './dwell.ts'            // the "dwell to activate" recipe, taking the clock and returning onGaze and a log

test('a glance does nothing, a dwell opens once', () => {
  const clock = fakeClock()
  const { onGaze, log } = setup(clock)

  // 200 ms over the first tile, trembling by ±14 px, then away
  for (let t = 0; t <= 200; t += 16) { clock.advance(16); onGaze(50 + (t % 32 ? 14 : -14), 10) }
  clock.advance(16); onGaze(150, 10)
  assert.deepEqual(log, [])

  // 1.5 s over the second one
  for (let t = 0; t <= 1500; t += 16) { clock.advance(16); onGaze(250 + (t % 32 ? 14 : -14), 10) }
  assert.deepEqual(log, ['open lights'])
})
