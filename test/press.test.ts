import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isDouble, nextDeadline, pressCancel, pressDown, pressMove, pressTick, pressUp, tolerance,
} from '../src/press.ts'
import type { PressConfig } from '../src/types.ts'

const cfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const types = (outs: { type: string }[]) => outs.map((o) => o.type)

test('tolerance: mouse vs touch and pen', () => {
  assert.equal(tolerance('mouse', cfg), 5)
  assert.equal(tolerance('touch', cfg), 12)
  assert.equal(tolerance('pen', cfg), 12)
})

test('pressDown starts in wait with the given hold delay', () => {
  const p = pressDown('mouse', 10, 20, 100, 300)
  assert.deepEqual(p, { phase: 'wait', kind: 'mouse', x0: 10, y0: 20, t0: 100, x: 10, y: 20, holdMs: 300 })
  assert.equal(nextDeadline(p), 400)
  assert.equal(nextDeadline(pressDown('mouse', 0, 0, 0, null)), null)
})

test('pressTick: wait -> held only at the deadline; never mutates', () => {
  const p = pressDown('mouse', 0, 0, 0, 300)
  const [same, none] = pressTick(p, 299)
  assert.equal(same, p)
  assert.deepEqual(none, [])
  const [h, outs] = pressTick(p, 300)
  assert.equal(h.phase, 'held')
  assert.equal(p.phase, 'wait')
  assert.deepEqual(outs, [{ type: 'held' }])
  assert.equal(nextDeadline(h), null)
  assert.deepEqual(pressTick(h, 999)[1], [])
})

test('holdMs null never holds', () => {
  const [p, outs] = pressTick(pressDown('mouse', 0, 0, 0, null), 100000)
  assert.equal(p.phase, 'wait')
  assert.deepEqual(outs, [])
})

test('move within tolerance stays; strictly beyond starts a drag', () => {
  const p = pressDown('mouse', 0, 0, 0, 300)
  const [a, o1] = pressMove(p, 5, 0, 10, cfg)       // exactly the tolerance: still inside
  assert.equal(a.phase, 'wait')
  assert.deepEqual(o1, [])
  assert.equal(a.x, 5)
  const [b, o2] = pressMove(a, 5.1, 0, 20, cfg)
  assert.equal(b.phase, 'drag')
  assert.deepEqual(o2, [{ type: 'dragStart', held: false }])
  const [c, o3] = pressMove(b, 50, 0, 30, cfg)
  assert.equal(c.phase, 'drag')
  assert.deepEqual(o3, [{ type: 'dragMove' }])
})

test('move uses the diagonal distance and the touch tolerance', () => {
  const t = pressDown('touch', 0, 0, 0, 300)
  assert.equal(pressMove(t, 8, 8, 1, cfg)[0].phase, 'wait')   // 11.3 <= 12
  assert.equal(pressMove(t, 9, 9, 1, cfg)[0].phase, 'drag')   // 12.7 > 12
  const m = pressDown('mouse', 0, 0, 0, 300)
  assert.equal(pressMove(m, 4, 4, 1, cfg)[0].phase, 'drag')   // 5.7 > 5
})

test('move after the deadline: held then holdDrag (tick applied first)', () => {
  const p = pressDown('mouse', 0, 0, 0, 300)
  const [q, outs] = pressMove(p, 20, 0, 400, cfg)
  assert.equal(q.phase, 'holdDrag')
  assert.deepEqual(types(outs), ['held', 'dragStart'])
  assert.deepEqual(outs[1], { type: 'dragStart', held: true })
})

test('move in held within tolerance stays held', () => {
  const [h] = pressTick(pressDown('mouse', 0, 0, 0, 300), 300)
  assert.equal(pressMove(h, 2, 2, 350, cfg)[0].phase, 'held')
})

test('up: tap within clickMs (inclusive), nothing after', () => {
  const p = pressDown('mouse', 0, 0, 0, null)
  assert.deepEqual(pressUp(p, 450, cfg)[1], [{ type: 'tap' }])
  const [off, none] = pressUp(p, 451, cfg)
  assert.deepEqual(none, [])
  assert.equal(off.phase, 'off')
})

test('up: tap needs no hold; after holdMs it is a hold, with held emitted first', () => {
  const p = pressDown('mouse', 0, 0, 0, 300)
  assert.deepEqual(types(pressUp(p, 100, cfg)[1]), ['tap'])
  assert.deepEqual(types(pressUp(p, 300, cfg)[1]), ['held', 'hold'])
})

test('up: drag and holdDrag end without cancel', () => {
  const [d] = pressMove(pressDown('mouse', 0, 0, 0, 300), 20, 0, 10, cfg)
  assert.deepEqual(pressUp(d, 20, cfg)[1], [{ type: 'dragEnd', cancelled: false }])
  const [hd] = pressMove(pressDown('mouse', 0, 0, 0, 300), 20, 0, 400, cfg)
  assert.deepEqual(pressUp(hd, 500, cfg)[1], [{ type: 'dragEnd', cancelled: false }])
})

test('holdMs 0 is held at the first tick, move or up', () => {
  const p = pressDown('mouse', 0, 0, 0, 0)
  assert.equal(nextDeadline(p), 0)
  assert.equal(pressTick(p, 0)[0].phase, 'held')
  assert.deepEqual(types(pressMove(p, 30, 0, 0, cfg)[1]), ['held', 'dragStart'])
  assert.equal(pressMove(p, 30, 0, 0, cfg)[0].phase, 'holdDrag')
  assert.deepEqual(types(pressUp(p, 0, cfg)[1]), ['held', 'hold'])
})

test('cancel: wait/held -> cancel, drags -> cancelled dragEnd', () => {
  const w = pressDown('mouse', 0, 0, 0, 300)
  assert.deepEqual(pressCancel(w), [{ ...w, phase: 'off' }, [{ type: 'cancel' }]])
  const [h] = pressTick(w, 300)
  assert.deepEqual(pressCancel(h)[1], [{ type: 'cancel' }])
  const [d] = pressMove(w, 20, 0, 10, cfg)
  assert.deepEqual(pressCancel(d)[1], [{ type: 'dragEnd', cancelled: true }])
  const [hd] = pressMove(w, 20, 0, 400, cfg)
  assert.deepEqual(pressCancel(hd)[1], [{ type: 'dragEnd', cancelled: true }])
})

test("'off' absorbs everything", () => {
  const [off] = pressUp(pressDown('mouse', 0, 0, 0, 300), 10, cfg)
  for (const [p, outs] of [pressTick(off, 999), pressMove(off, 99, 99, 999, cfg), pressUp(off, 999, cfg), pressCancel(off)]) {
    assert.equal(p, off)
    assert.deepEqual(outs, [])
  }
  assert.equal(nextDeadline(off), null)
})

test('functions do not mutate their input', () => {
  const p = pressDown('mouse', 0, 0, 0, 300)
  const frozen = Object.freeze({ ...p })
  pressMove(frozen, 50, 50, 500, cfg)
  pressUp(frozen, 500, cfg)
  pressCancel(frozen)
  assert.deepEqual(frozen, p)
})

test('isDouble: time and distance limits, inclusive', () => {
  const prev = { x: 0, y: 0, t: 0 }
  assert.equal(isDouble(null, 0, 0, 10, cfg), false)
  assert.equal(isDouble(prev, 0, 0, 320, cfg), true)
  assert.equal(isDouble(prev, 0, 0, 321, cfg), false)
  assert.equal(isDouble(prev, 40, 0, 100, cfg), true)
  assert.equal(isDouble(prev, 30, 30, 100, cfg), false)  // 42.4 > 40
})

test('pressUp uses the per-press clickMs when set', () => {
  const p = { ...pressDown('mouse', 0, 0, 0, null), clickMs: 100 }
  assert.deepEqual(types(pressUp(p, 100, cfg)[1]), ['tap'])
  assert.deepEqual(types(pressUp(p, 101, cfg)[1]), [])
  const wide = { ...pressDown('mouse', 0, 0, 0, null), clickMs: 1000 }
  assert.deepEqual(types(pressUp(wide, 900, cfg)[1]), ['tap'])
})
