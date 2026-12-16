import test from 'node:test'
import assert from 'node:assert/strict'
import { pressDown, pressMove, pressTick, pressUp } from '../src/press.ts'
import { createGestures } from '../src/gestures.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import type { GestureEvent, GestureType, PressConfig, PressOverrides } from '../src/types.ts'

const cfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const types = (outs: { type: string }[]) => outs.map((o) => o.type)
const sticky = (holdMs: number | null = 300) => ({ ...pressDown('mouse', 0, 0, 0, holdMs), sticky: true })

test('pure: a 200 px move before the hold neither disarms it nor starts a drag', () => {
  const [p, outs] = pressMove(sticky(), 200, 0, 100, cfg)
  assert.deepEqual(outs, [])
  assert.equal(p.phase, 'wait')
  assert.equal(p.holdMs, 300)
  const [h, o2] = pressTick(p, 300)
  assert.equal(h.phase, 'held')
  assert.deepEqual(types(o2), ['held'])
})

test('pure: a move that crosses the deadline holds first, then drags (holdDrag)', () => {
  const [p, outs] = pressMove(sticky(), 200, 0, 350, cfg)
  assert.deepEqual(types(outs), ['held', 'dragStart'])
  assert.equal(p.phase, 'holdDrag')
})

test('pure: after the hold the usual rules apply', () => {
  const [h] = pressTick(sticky(), 300)
  const [still, o1] = pressMove(h, 2, 0, 310, cfg)
  assert.equal(still.phase, 'held'); assert.deepEqual(o1, [])
  const [d, o2] = pressMove(h, 50, 0, 310, cfg)
  assert.equal(d.phase, 'holdDrag'); assert.deepEqual(types(o2), ['dragStart'])
  const [, o3] = pressUp(h, 400, cfg)
  assert.deepEqual(types(o3), ['hold'])
})

test('pure: after the hold, the tolerance of a sticky press counts from where the hold fired', () => {
  const [far] = pressMove(sticky(), 200, 0, 100, cfg)
  const [h] = pressTick(far, 300)
  assert.equal(h.phase, 'held'); assert.equal(h.hx, 200)
  // 2 px from where it held: still held, though 202 px from the origin.
  const [still, o1] = pressMove(h, 202, 0, 310, cfg)
  assert.equal(still.phase, 'held'); assert.deepEqual(o1, [])
  assert.deepEqual(types(pressUp(still, 400, cfg)[1]), ['hold'])
  // Past the tap tolerance from there: a holdDrag.
  const [d, o2] = pressMove(h, 210, 0, 310, cfg)
  assert.equal(d.phase, 'holdDrag'); assert.deepEqual(types(o2), ['dragStart'])
  // holdDragPx still wins when set.
  const [wide, o3] = pressMove(h, 230, 0, 310, { ...cfg, holdDragPx: 40 })
  assert.equal(wide.phase, 'held'); assert.deepEqual(o3, [])
})

test('pure: releasing after a wide move before the hold emits nothing (no tap, no hold)', () => {
  const [p] = pressMove(sticky(), 200, 0, 100, cfg)
  assert.deepEqual(pressUp(p, 200, cfg)[1], [])
})

test('pure: a small wobble still taps', () => {
  const [p] = pressMove(sticky(), 3, 0, 50, cfg)
  assert.deepEqual(types(pressUp(p, 100, cfg)[1]), ['tap'])
})

test('pure: sticky with holdMs null never holds and never drags', () => {
  const [p, outs] = pressMove(sticky(null), 200, 0, 100, cfg)
  assert.deepEqual(outs, [])
  assert.equal(p.phase, 'wait')
  const [later, o2] = pressMove(p, 400, 0, 60_000, cfg)
  assert.equal(later.phase, 'wait'); assert.deepEqual(o2, [])
  assert.deepEqual(pressUp(later, 60_100, cfg)[1], [])
  // A still one taps like any press.
  assert.deepEqual(types(pressUp(sticky(null), 100, cfg)[1]), ['tap'])
  // Without sticky, the same press drags.
  assert.deepEqual(types(pressMove(pressDown('mouse', 0, 0, 0, null), 200, 0, 100, cfg)[1]), ['dragStart'])
})

test('pure: without sticky the same inputs give the old results', () => {
  const [p, outs] = pressMove(pressDown('mouse', 0, 0, 0, 300), 200, 0, 100, cfg)
  assert.equal(p.phase, 'drag')
  assert.deepEqual(types(outs), ['dragStart'])
})

function rig(over?: PressOverrides) {
  let now = 0, nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const g = createGestures({
    now: () => now,
    setTimer: (fn, ms) => { const h = ++nextId; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
  })
  const pointer = createVirtualPointer(g, { now: () => now })
  const events: GestureEvent[] = []
  for (const t of ['tap', 'hold', 'cancel', 'drag', 'holdDrag', 'held'] as GestureType[]) {
    g.on(t, (e) => { events.push(e); return t === 'drag' || t === 'holdDrag' ? true : undefined })
  }
  if (over) g.on('press', () => over)
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  const names = () => events.map((e) => (e.phase ? `${e.type}:${e.phase}` : e.type))
  return { g, pointer, events, advance, names }
}

test('instance: a cursor that drifts 200 px still holds, with no drag before', () => {
  const r = rig({ sticky: true, holdMs: 300 })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(100); r.pointer.move(200, 0)
  assert.deepEqual(r.names(), [])
  r.advance(250)
  assert.deepEqual(r.names(), ['held'])
  r.pointer.up()
  assert.deepEqual(r.names(), ['held', 'hold'])
})

test('instance: after the hold, moving is a holdDrag', () => {
  const r = rig({ sticky: true, holdMs: 300 })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(350); r.pointer.move(60, 0)
  assert.ok(r.names().includes('holdDrag:start'))
  assert.ok(!r.names().some((n) => n.startsWith('drag')))
  r.pointer.up()
})

test('instance: sticky + inside: leaving the target cancels with leave', () => {
  const r = rig({ sticky: true, holdMs: 300, inside: (x) => x < 100 })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(100); r.pointer.move(150, 0)
  const c = r.events.filter((e) => e.type === 'cancel')
  assert.equal(c.length, 1); assert.equal(c[0]!.reason, 'leave')
  r.advance(500)
  assert.ok(!r.names().includes('held'))
})

test('instance: without sticky the same input drags (old behaviour)', () => {
  const r = rig({ holdMs: 300 })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(100); r.pointer.move(200, 0)
  assert.ok(r.names().includes('drag:start'))
  r.advance(500)
  assert.ok(!r.names().includes('held'))
})

test('instance: sticky false is the same as absent', () => {
  const r = rig({ sticky: false, holdMs: 300 })
  r.pointer.move(0, 0); r.pointer.down(); r.pointer.move(200, 0)
  assert.ok(r.names().includes('drag:start'))
})

test('instance: sticky with holdMs null waits until the release, and inside still cancels', () => {
  const r = rig({ sticky: true, holdMs: null, inside: (x) => x < 300 })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(100); r.pointer.move(200, 0)
  r.advance(5000); r.pointer.move(250, 10)
  assert.deepEqual(r.names(), [])
  assert.equal(r.pointer.isDown, true)
  r.pointer.move(350, 0)
  assert.deepEqual(r.names(), ['cancel'])
  assert.equal(r.events[0]!.reason, 'leave')
  assert.equal(r.pointer.isDown, false)
})

test('instance: a drifted sticky press that trembles a little after its hold is released as a hold', () => {
  const r = rig({ sticky: true, holdMs: 300 })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(100); r.pointer.move(200, 0)
  r.advance(250); r.pointer.move(202, 1)
  r.pointer.up()
  assert.deepEqual(r.names(), ['held', 'hold'])
})

test('instance: releasing the cursor from the held handler gives a hold, with no holdDrag', () => {
  const r = rig({ sticky: true, holdMs: 300 })
  r.g.on('held', () => { r.pointer.up() })
  r.pointer.move(0, 0); r.pointer.down()
  r.advance(100); r.pointer.move(200, 0)
  r.advance(250)
  assert.deepEqual(r.names(), ['held', 'hold'])
  assert.equal(r.pointer.isDown, false)
  r.pointer.move(260, 40)
  assert.deepEqual(r.names(), ['held', 'hold'])
})
