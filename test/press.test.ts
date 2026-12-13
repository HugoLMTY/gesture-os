import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isDouble, nextDeadline, pressCancel, pressDown, pressMove, pressTick, pressUp, tolerance, holdTolerance,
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

const mv = (c: PressConfig, kind: 'mouse' | 'touch', dist: number, wait = 0) => {
  const p0 = pressDown(kind, 0, 0, 0, 300)
  return pressMove(p0, dist, 0, wait, c)
}

test('holdTolerance: defaults to the tap tolerance, layered keys', () => {
  assert.equal(holdTolerance('mouse', cfg), 5)
  assert.equal(holdTolerance('touch', cfg), 12)
  assert.equal(holdTolerance('mouse', { ...cfg, holdPx: 3 }), 3)
  assert.equal(holdTolerance('touch', { ...cfg, holdPx: 3 }), 3 * 2.4)
  assert.equal(holdTolerance('touch', { ...cfg, holdPx: 3, holdTouchPx: 10 }), 10)
  assert.equal(holdTolerance('mouse', { ...cfg, holdTouchPx: 10 }), 5)
  assert.equal(holdTolerance('pen', { ...cfg, holdTouchPx: 10 }), 10)
  assert.equal(holdTolerance('mouse', { ...cfg, holdPx: null, holdTouchPx: null }), 5)
})

test('holdPx 3 < tapPx 6 (mouse): 4 px keeps the tap but disarms the hold; 7 px drags', () => {
  const c = { ...cfg, tapPx: 6, holdPx: 3 }
  const [p, outs] = mv(c, 'mouse', 4)
  assert.deepEqual(outs, [])
  assert.equal(p.phase, 'wait'); assert.equal(p.holdMs, null); assert.equal(p.noTap, undefined)
  assert.equal(nextDeadline(p), null)
  assert.deepEqual(types(pressUp(p, 100, c)[1]), ['tap'])
  // 2 px: nothing changes
  assert.equal(mv(c, 'mouse', 2)[0].holdMs, 300)
  const [d, o] = mv(c, 'mouse', 7)
  assert.equal(d.phase, 'drag'); assert.deepEqual(o, [{ type: 'dragStart', held: false }])
  // once disarmed, the drag starts past the tap tolerance
  assert.equal(pressMove(p, 6, 0, 120, c)[0].phase, 'wait')
  assert.equal(pressMove(p, 6.5, 0, 120, c)[0].phase, 'drag')
})

test('holdTouchPx 10 > tapPx 6 (touch): 8 px forbids the tap, keeps the hold; 11 px drags', () => {
  const c = { ...cfg, tapPx: 6, touchFactor: 1, holdTouchPx: 10 }
  const [p, outs] = mv(c, 'touch', 8)
  assert.deepEqual(outs, [])
  assert.equal(p.phase, 'wait'); assert.equal(p.noTap, true); assert.equal(p.holdMs, 300)
  assert.equal(nextDeadline(p), 300)
  // released early in wait: nothing
  assert.deepEqual(pressUp(p, 100, c)[1], [])
  // deadline passes: held, then hold on release
  const [h, ho] = pressTick(p, 300)
  assert.deepEqual(types(ho), ['held'])
  assert.deepEqual(types(pressUp(h, 400, c)[1]), ['hold'])
  assert.equal(mv(c, 'touch', 11)[0].phase, 'drag')
  assert.equal(mv(c, 'touch', 10)[0].phase, 'wait')
})

test('moving then returning does not re-arm: noTap and disarm stick', () => {
  const c = { ...cfg, tapPx: 6, holdPx: 3 }
  let p = mv(c, 'mouse', 4)[0]
  p = pressMove(p, 0, 0, 50, c)[0]
  assert.equal(p.holdMs, null)
  const c2 = { ...cfg, tapPx: 6, touchFactor: 1, holdTouchPx: 10 }
  let q = mv(c2, 'touch', 8)[0]
  q = pressMove(q, 0, 0, 50, c2)[0]
  assert.deepEqual(pressUp(q, 60, c2)[1], [])
})

test('tick before the rules: a move past the deadline is held first (no disarm)', () => {
  const c = { ...cfg, tapPx: 6, holdPx: 3 }
  const [p, outs] = mv(c, 'mouse', 4, 400)
  assert.deepEqual(types(outs), ['held'])
  assert.equal(p.phase, 'held')
})

test('holdDragPx: 0 starts holdDrag at the first moved pixel from where held fired', () => {
  const c = { ...cfg, holdDragPx: 0 }
  const [h] = pressTick(pressDown('mouse', 10, 10, 0, 300), 300)
  assert.equal(h.hx, 10); assert.equal(h.hy, 10)
  assert.equal(pressMove(h, 10, 10, 310, c)[0].phase, 'held')
  const [d, o] = pressMove(h, 11, 10, 310, c)
  assert.equal(d.phase, 'holdDrag'); assert.deepEqual(o, [{ type: 'dragStart', held: true }])
  // hx/hy follow the position at held time, not x0
  let p = pressDown('mouse', 0, 0, 0, 300)
  p = pressMove(p, 3, 0, 100, c)[0]
  const [hh] = pressTick(p, 300)
  assert.equal(hh.hx, 3)
  assert.equal(pressMove(hh, 3, 0, 310, c)[0].phase, 'held')
  assert.equal(pressMove(hh, 3, 1, 310, c)[0].phase, 'holdDrag')
  // 2 px threshold
  const c2 = { ...cfg, holdDragPx: 2 }
  assert.equal(pressMove(hh, 5, 0, 310, c2)[0].phase, 'held')
  assert.equal(pressMove(hh, 5.5, 0, 310, c2)[0].phase, 'holdDrag')
})

test('holdDragPx null / unset: held then leaving the tap tolerance from the origin', () => {
  for (const c of [cfg, { ...cfg, holdDragPx: null }]) {
    const [h] = pressTick(pressDown('mouse', 0, 0, 0, 300), 300)
    assert.equal(pressMove(h, 5, 0, 310, c)[0].phase, 'held')
    assert.equal(pressMove(h, 6, 0, 310, c)[0].phase, 'holdDrag')
  }
})
