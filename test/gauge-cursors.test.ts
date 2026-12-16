// The pattern of docs/virtual-pointer.md, "Holding without a button": cursors that tremble hold one target's gauge
// through sticky presses, and the target activates when the gauge is full.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createGauge } from '../src/gauge.ts'
import { createGestures } from '../src/gestures.ts'
import { createVirtualPointer } from '../src/virtual.ts'

function rig() {
  let now = 0
  const gauge = createGauge({ fillMs: 800, drainMs: 400, now: () => now })
  const log: string[] = []
  gauge.on('full', () => log.push('activate'))
  gauge.on('empty', () => log.push('empty'))
  // The target is x < 100. One Gestures instance per cursor.
  const cursor = (id: string) => {
    const g = createGestures({ now: () => now, setTimer: () => 0, clearTimer: () => {} })
    g.on('press', () => ({ sticky: true, holdMs: null, inside: (x: number) => x < 100 }))
    for (const type of ['drag', 'holdDrag', 'held', 'tap', 'hold'] as const) g.on(type, () => { log.push(`${id}:${type}`) })
    const pointer = createVirtualPointer(g, { now: () => now })
    /** What the tracker does every frame. */
    const track = (x: number, y: number) => {
      pointer.move(x, y)
      if (x < 100 && !pointer.isDown) pointer.down()
      if (pointer.isDown) gauge.hold(id); else gauge.release(id)
    }
    return { pointer, track }
  }
  return { gauge, log, cursor, at: (ms: number) => { now = ms } }
}

test('a trembling cursor fills the gauge of the target it stays on, with no drag and no hold of its own', () => {
  const r = rig()
  const hand = r.cursor('hand')
  for (let t = 0; t <= 800; t += 50) { r.at(t); hand.track(40 + (t % 100 ? 30 : -30), 20 + (t % 150)) ; r.gauge.read() }
  assert.equal(r.gauge.value, 1)
  assert.deepEqual(r.log, ['activate'])
})

test('leaving the target lets go of the gauge, which drains, and coming back fills it from where it is', () => {
  const r = rig()
  const hand = r.cursor('hand')
  r.at(0); hand.track(50, 0)
  r.at(400); hand.track(60, 5)
  assert.equal(r.gauge.read(), 0.5)
  r.at(450); hand.track(150, 0)            // out: the press is cancelled (leave), isDown is false
  assert.equal(hand.pointer.isDown, false)
  assert.equal(r.gauge.holders, 0)
  r.at(550)
  assert.equal(r.gauge.read(), 0.5625 - 0.25)
  hand.track(50, 0)                         // back in: a new press holds it again
  assert.equal(hand.pointer.isDown, true)
  r.at(1100)
  assert.equal(r.gauge.read(), 1)
  assert.deepEqual(r.log, ['activate'])
})

test('two cursors hold the same gauge: it fills at the same speed, and one leaving does not drain it', () => {
  const r = rig()
  const a = r.cursor('a'), b = r.cursor('b')
  r.at(0); a.track(10, 0); b.track(90, 0)
  r.at(400); a.track(15, 3); b.track(200, 0)   // b leaves
  assert.equal(r.gauge.holders, 1)
  assert.equal(r.gauge.read(), 0.5)
  r.at(800); a.track(12, 1)
  assert.equal(r.gauge.read(), 1)
  assert.deepEqual(r.log, ['activate'])
})
