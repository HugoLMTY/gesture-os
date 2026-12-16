import test from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import type { GestureEvent, GestureType } from '../src/types.ts'

/** Gestures and a virtual pointer on one manual clock, with fake timers. */
function rig() {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const g = createGestures({
    now: () => now,
    setTimer: (fn, ms) => { const h = ++nextId; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
  })
  const pointer = createVirtualPointer(g, { now: () => now })
  const events: GestureEvent[] = []
  for (const type of ['press', 'tap', 'hold', 'cancel', 'drag', 'holdDrag'] as GestureType[]) {
    g.on(type, (e) => { events.push(e); return undefined })
  }
  /** `press` handler that confines the press to x < 100 (cancels with 'leave' beyond). */
  const confine = () => g.on('press', () => ({ inside: (x: number) => x < 100 }))
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  const types = () => events.map((e) => e.type)
  return { g, pointer, events, types, confine, advance }
}

test('a move outside `inside` cancels with leave and isDown follows', () => {
  const r = rig(); r.confine()
  r.pointer.move(10, 10); r.pointer.down()
  assert.equal(r.pointer.isDown, true)
  r.pointer.move(200, 10)
  const c = r.events.filter((e) => e.type === 'cancel')
  assert.equal(c.length, 1)
  assert.equal(c[0]!.reason, 'leave')
  assert.equal(r.pointer.isDown, false)
})

test('down after a leave opens a new press without an up()', () => {
  const r = rig(); r.confine()
  r.pointer.move(10, 10); r.pointer.down()
  r.pointer.move(200, 10)
  r.pointer.move(20, 10)
  r.pointer.down()
  assert.equal(r.types().filter((t) => t === 'press').length, 2)
  assert.equal(r.pointer.isDown, true)
  assert.equal(r.g.pressed(), true)
})

test('up after a leave emits nothing', () => {
  const r = rig(); r.confine()
  r.pointer.move(10, 10); r.pointer.down()
  r.pointer.move(200, 10)
  const n = r.events.length
  r.pointer.up()
  assert.equal(r.events.length, n)
  assert.equal(r.pointer.isDown, false)
})

test('gestures.cancel("escape") during a press leaves isDown false', () => {
  const r = rig()
  r.pointer.move(10, 10); r.pointer.down()
  assert.equal(r.pointer.isDown, true)
  r.g.cancel('escape')
  assert.equal(r.pointer.isDown, false)
  assert.equal(r.events.at(-1)!.reason, 'escape')
})

test('normal paths are unchanged: tap, hold, api cancel', () => {
  let r = rig()
  r.pointer.move(10, 10); r.pointer.down(); r.pointer.up()
  assert.ok(r.types().includes('tap'))

  r = rig()
  r.pointer.move(10, 10); r.pointer.down(); r.advance(400); r.pointer.up()
  assert.ok(r.types().includes('hold'))

  r = rig()
  r.pointer.move(10, 10); r.pointer.down(); r.pointer.cancel()
  const c = r.events.filter((e) => e.type === 'cancel')
  assert.equal(c.length, 1)
  assert.equal(c[0]!.reason, 'api')
  assert.equal(r.pointer.isDown, false)
})

test('gestures.pressed(): false at rest, true during a press, false for another pointerId', () => {
  const r = rig()
  assert.equal(r.g.pressed(), false)
  assert.equal(r.g.pressed(9001), false)
  r.pointer.move(10, 10); r.pointer.down()
  assert.equal(r.g.pressed(), true)
  assert.equal(r.g.pressed(9001), true)
  assert.equal(r.g.pressed(5), false)
  r.pointer.up()
  assert.equal(r.g.pressed(), false)
})

test('a sticky virtual pointer that drifts still holds, and inside still cancels', () => {
  const r = rig()
  r.g.on('press', () => ({ sticky: true, holdMs: 300, inside: (x: number) => x < 300 }))
  r.pointer.move(10, 10); r.pointer.down()
  r.advance(100); r.pointer.move(210, 14)
  r.advance(250); r.pointer.up()
  assert.ok(r.types().includes('hold'))
  assert.ok(!r.types().includes('drag'))
  assert.equal(r.pointer.isDown, false)

  r.events.length = 0
  r.pointer.move(10, 10); r.pointer.down(); r.pointer.move(400, 10)
  const c = r.events.filter((e) => e.type === 'cancel')
  assert.equal(c.length, 1); assert.equal(c[0]!.reason, 'leave')
  assert.equal(r.pointer.isDown, false)
})
