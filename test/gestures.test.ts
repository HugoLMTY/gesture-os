import test from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import type { Gestures, PointerInput } from '../src/gestures.ts'
import type { GestureEvent, GestureType, Handler, HandlerOptions, Mods, PressConfig } from '../src/types.ts'

const baseCfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const NO: Mods = { shift: false, ctrl: false, alt: false, meta: false }

/** Gestures wired to a manual clock and fake timers. */
function rig(cfg: PressConfig = { ...baseCfg }) {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const g = createGestures({
    config: () => cfg,
    now: () => now,
    setTimer: (fn, ms) => { const h = ++nextId; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
  })
  /** Move the clock forward, firing due timers in order. */
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0])
      now = Math.max(now, due[1].at)
      due[1].fn()
    }
    now = end
  }
  const events: GestureEvent[] = []
  /** Record events of a type; `ret` is the handler result (value or function). */
  const watch = (type: GestureType, ret?: boolean | { holdMs?: number | null; clickMs?: number } | ((e: GestureEvent) => unknown), o?: HandlerOptions) =>
    g.on(type, (e) => {
      events.push(e)
      return (typeof ret === 'function' ? ret(e) : ret) as ReturnType<Handler>
    }, o)
  const of = (type: GestureType) => events.filter((e) => e.type === type)
  const names = () => events.map((e) => (e.phase ? `${e.type}:${e.phase}` : e.type))
  return { g, advance, timers, events, watch, of, names, cfg, clock: () => now }
}

type G = Gestures
const down = (g: G, x = 100, y = 100, o: Partial<PointerInput> = {}) =>
  g.pointerDown({ pointerId: 1, kind: 'mouse', button: 'left', x, y, mods: NO, ...o })
const move = (g: G, x: number, y: number, o: Partial<PointerInput> = {}) => g.pointerMove({ pointerId: 1, x, y, mods: NO, ...o })
const up = (g: G, x = 100, y = 100, o: Partial<PointerInput> = {}) => g.pointerUp({ pointerId: 1, x, y, mods: NO, ...o })
const touch = (id: number) => ({ pointerId: id, kind: 'touch' as const })

test('tap: quick press and release', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g, 10, 20)
  r.advance(100)
  up(r.g, 10, 20)
  assert.equal(r.of('tap').length, 1)
  const e = r.of('tap')[0]
  assert.deepEqual([e.x, e.y, e.x0, e.y0, e.dx, e.dy, e.t, e.t0, e.fingers], [10, 20, 10, 20, 0, 0, 100, 0, 1])
  assert.equal(e.kind, 'mouse')
  assert.equal(e.button, 'left')
  assert.equal(r.timers.size, 0)
})

test('tap within mouse tolerance moved slightly; up at a new position counts as a move first', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g)
  move(r.g, 103, 100)
  up(r.g, 104, 101)
  assert.equal(r.of('tap').length, 1)
})

test('a press longer than clickMs without hold emits nothing (holdMs null)', () => {
  const r = rig()
  r.watch('press', { holdMs: null })
  r.watch('tap'); r.watch('hold'); r.watch('held')
  down(r.g)
  r.advance(2000)
  up(r.g)
  assert.deepEqual(r.names(), ['press'])
})

test('a press released after clickMs but before a late hold emits nothing', () => {
  const r = rig()
  r.watch('press', { holdMs: 1000 })
  r.watch('tap'); r.watch('hold')
  down(r.g)
  r.advance(500)
  up(r.g)
  assert.deepEqual(r.names(), ['press'])
})

test("'press' is informational and never claimed", () => {
  const r = rig()
  r.watch('press', true)
  const seen: string[] = []
  r.g.on('press', () => { seen.push('second') })
  down(r.g)
  assert.deepEqual(seen, ['second'])
})

test('drag before the hold deadline: start/move/end, owner only', () => {
  const r = rig()
  const lowSeen: string[] = []
  r.watch('drag', false, { id: 'a', priority: 1 })   // declines
  r.watch('drag', (e) => (e.phase === 'start' ? true : undefined), { id: 'b', priority: 0 }) // claims
  r.g.on('drag', (e) => { lowSeen.push(e.phase!) }, { priority: -1 })
  down(r.g)
  r.advance(50)
  move(r.g, 110, 100)
  assert.equal(r.g.busy, true)
  assert.deepEqual(r.g.active, { type: 'drag', owner: 'b' })
  move(r.g, 120, 100)
  r.advance(10)
  up(r.g, 120, 100)
  // 'a' only saw the start (it declined); 'b' got everything; the low one never owned.
  assert.deepEqual(r.events.map((e) => `${e.phase}`), ['start', 'start', 'move', 'end'])
  assert.deepEqual(lowSeen, [])
  const [, start, mv, end] = r.events
  assert.deepEqual([start.dx, mv.dx, end.dx], [10, 20, 20])
  assert.equal(end.cancelled, undefined)
  assert.equal(r.g.busy, false)
  assert.deepEqual(r.g.active, { type: null })
  assert.equal(r.timers.size, 0)
})

test('unclaimed drag is not dispatched after start; busy stays false', () => {
  const r = rig()
  r.watch('drag', false)
  down(r.g)
  move(r.g, 120, 100)
  assert.equal(r.g.busy, false)
  move(r.g, 140, 100)
  up(r.g, 140, 100)
  assert.deepEqual(r.names(), ['drag:start'])
})

test('drag before the deadline never fires held or hold', () => {
  const r = rig()
  r.watch('drag', true); r.watch('held'); r.watch('hold')
  down(r.g)
  move(r.g, 120, 100)
  r.advance(1000)
  up(r.g, 120, 100)
  assert.deepEqual(r.names(), ['drag:start', 'drag:end'])
})

test('hold then release: held at the deadline, hold on up, no tap', () => {
  const r = rig()
  r.watch('held'); r.watch('hold', true); r.watch('tap')
  down(r.g)
  r.advance(299)
  assert.equal(r.of('held').length, 0)
  r.advance(1)
  assert.equal(r.of('held').length, 1)
  assert.equal(r.of('held')[0].t, 300)
  r.advance(500)
  up(r.g)
  assert.deepEqual(r.names(), ['held', 'hold'])
  assert.equal(r.of('hold')[0].t, 800)
})

test('hold then drag: holdDrag, with no fallback to drag', () => {
  const r = rig()
  r.watch('drag', true)
  r.watch('holdDrag', false)
  down(r.g)
  r.advance(400)
  move(r.g, 150, 100)
  move(r.g, 160, 100)
  up(r.g, 160, 100)
  assert.deepEqual(r.names(), ['holdDrag:start'])
})

test('hold then drag claimed: start/move/end of holdDrag', () => {
  const r = rig()
  r.watch('holdDrag', true, { id: 'h' })
  down(r.g)
  r.advance(400)
  move(r.g, 150, 100)
  assert.deepEqual(r.g.active, { type: 'holdDrag', owner: 'h' })
  move(r.g, 160, 100)
  up(r.g, 160, 100)
  assert.deepEqual(r.names(), ['holdDrag:start', 'holdDrag:move', 'holdDrag:end'])
})

test("holdMs override from 'press': number", () => {
  const r = rig()
  r.watch('press', { holdMs: 100 })
  r.watch('held'); r.watch('hold', true)
  down(r.g)
  r.advance(100)
  assert.equal(r.of('held').length, 1)
  up(r.g)
  assert.equal(r.of('hold').length, 1)
})

test("holdMs override: 0 is held right away (timer 0 and on move)", () => {
  const r = rig()
  r.watch('press', { holdMs: 0 })
  r.watch('held'); r.watch('holdDrag', true)
  down(r.g)
  r.advance(0)
  assert.equal(r.of('held').length, 1)
  move(r.g, 150, 100)
  up(r.g, 150, 100)
  assert.deepEqual(r.names().filter((n) => n !== 'press'), ['held', 'holdDrag:start', 'holdDrag:end'])
})

test("holdMs override: 0 with an immediate move and no timer advance", () => {
  const r = rig()
  r.watch('press', { holdMs: 0 })
  r.watch('holdDrag', true)
  r.watch('drag', true)
  down(r.g)
  move(r.g, 150, 100)
  assert.deepEqual(r.names().filter((n) => n !== 'press'), ['holdDrag:start'])
})

test("holdMs override: null never holds", () => {
  const r = rig()
  r.watch('press', { holdMs: null })
  r.watch('held')
  down(r.g)
  assert.equal(r.timers.size, 0)
  r.advance(5000)
  assert.equal(r.of('held').length, 0)
})

test("holdMs override: first handler that gives a holdMs key wins; void is skipped", () => {
  const r = rig()
  r.watch('press', undefined, { priority: 5 })
  r.watch('press', { holdMs: 50 }, { priority: 3 })
  r.watch('press', { holdMs: 999 }, { priority: 1 })
  r.watch('held')
  down(r.g)
  r.advance(50)
  assert.equal(r.of('held').length, 1)
})

test('double tap replaces the second tap; a third tap is a plain tap', () => {
  const r = rig()
  r.watch('tap', true); r.watch('doubleTap', true)
  down(r.g); r.advance(50); up(r.g)
  r.advance(100)
  down(r.g, 110, 100); r.advance(50); up(r.g, 110, 100)
  r.advance(100)
  down(r.g, 110, 100); r.advance(50); up(r.g, 110, 100)
  assert.deepEqual(r.names(), ['tap', 'doubleTap', 'tap'])
})

test('a different button, too far or too late does not double', () => {
  const r = rig()
  r.watch('tap', true); r.watch('doubleTap', true)
  down(r.g); up(r.g)
  r.advance(100)
  down(r.g, 100, 100, { button: 'right' }); up(r.g)      // other button
  r.advance(100)
  down(r.g, 100, 100, { button: 'right' }); up(r.g)      // right + right: double
  assert.deepEqual(r.names(), ['tap', 'tap', 'doubleTap'])
  r.events.length = 0
  r.advance(1000)
  down(r.g); up(r.g)
  r.advance(100)
  down(r.g, 200, 100); up(r.g, 200, 100)                 // too far
  r.advance(400)
  down(r.g, 200, 100); up(r.g, 200, 100)                 // too late
  assert.deepEqual(r.names(), ['tap', 'tap', 'tap'])
})

test('touch tolerance is larger than the mouse tolerance', () => {
  const m = rig(); m.watch('drag', true); m.watch('tap', true)
  down(m.g); move(m.g, 110, 100); up(m.g, 110, 100)
  assert.deepEqual(m.names(), ['drag:start', 'drag:end'])
  const t = rig(); t.watch('drag', true); t.watch('tap', true)
  down(t.g, 100, 100, { kind: 'touch' }); move(t.g, 110, 100); up(t.g, 110, 100)
  assert.deepEqual(t.names(), ['tap'])
  const p = rig(); p.watch('drag', true)
  down(p.g, 100, 100, { kind: 'pen' }); move(p.g, 113, 100)
  assert.deepEqual(p.names(), ['drag:start'])
})

test('config is read live', () => {
  const r = rig()
  r.watch('drag', true)
  down(r.g)
  r.cfg.tapPx = 50
  move(r.g, 130, 100)
  assert.equal(r.of('drag').length, 0)
  move(r.g, 160, 100)
  assert.equal(r.of('drag').length, 1)
})

test('priority order, ties by registration, claim stops propagation', () => {
  const r = rig()
  const order: string[] = []
  r.g.on('tap', () => { order.push('low') }, { priority: -1 })
  r.g.on('tap', () => { order.push('first0') })
  r.g.on('tap', () => { order.push('hi'); return false }, { priority: 10 })
  r.g.on('tap', () => { order.push('second0'); return true })
  r.g.on('tap', () => { order.push('third0') })
  down(r.g); up(r.g)
  assert.deepEqual(order, ['hi', 'first0', 'second0'])
})

test('when filters: button, kind, mods', () => {
  const ids: string[] = []
  const r2 = rig()
  for (const [id, when] of [
    ['right', { button: 'right' }], ['lm', { button: ['left', 'middle'] }], ['touch', { kind: 'touch' }],
    ['shift', { mods: { shift: true } }], ['noctrl', { mods: { ctrl: false } }],
  ] as [string, HandlerOptions['when']][]) r2.g.on('tap', () => { ids.push(id) }, { when })
  down(r2.g, 100, 100, { kind: 'touch', mods: { ...NO, shift: true } }); up(r2.g, 100, 100, { mods: { ...NO, shift: true } })
  assert.deepEqual(ids, ['lm', 'touch', 'shift', 'noctrl'])
})

test('when filter also applies to press and drag start (ownership)', () => {
  const r = rig()
  r.watch('drag', true, { id: 'right', when: { button: 'right' } })
  r.watch('drag', true, { id: 'left', when: { button: 'left' } })
  down(r.g, 100, 100, { button: 'right' })
  move(r.g, 150, 100)
  assert.equal(r.g.active.owner, 'right')
})

test('live mods: setMods mid-drag shows up in later events', () => {
  const r = rig()
  r.watch('drag', true)
  down(r.g)
  move(r.g, 120, 100)
  r.g.setMods({ ...NO, shift: true })
  move(r.g, 130, 100, { mods: { ...NO, shift: true } })
  move(r.g, 140, 100, { mods: NO })  // the move input carries its own mods
  const [s, m1, m2] = r.events
  assert.equal(s.mods.shift, false)
  assert.equal(m1.mods.shift, true)
  assert.equal(m2.mods.shift, false)
})

test('setMods alone changes the mods of the next event without a pointer input', () => {
  const r = rig()
  r.watch('held')
  down(r.g)
  r.g.setMods({ ...NO, alt: true })
  r.advance(300)
  assert.equal(r.of('held')[0].mods.alt, true)
})

test('data is one object per press', () => {
  const r = rig()
  r.watch('press', (e) => { e.data.seen = 1 })
  r.watch('drag', true)
  down(r.g); move(r.g, 120, 100); up(r.g, 120, 100)
  assert.equal(r.events[0].data.seen, 1)
  assert.ok(r.events.every((e) => e.data === r.events[0].data))
  down(r.g); up(r.g)
  assert.notEqual(r.events.at(-1)!.data, r.events[0].data)
})

test('target and native are passed through', () => {
  const r = rig()
  const target = {}; const native = {}
  r.watch('tap', true)
  down(r.g, 1, 1, { target, native }); up(r.g, 1, 1)
  assert.equal(r.events[0].target, target)
  assert.equal(r.events[0].native, native)
})

test('second mouse button down is ignored during a press', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g)
  down(r.g, 100, 100, { pointerId: 2, button: 'right' })
  g_up(r.g, 2)
  up(r.g)
  assert.deepEqual(r.names(), ['tap'])
  assert.equal(r.events[0].button, 'left')
})
function g_up(g: G, id: number) { g.pointerUp({ pointerId: id, x: 100, y: 100, mods: NO }) }

test('second finger cancels the press with reason multitouch; nothing else follows', () => {
  const r = rig()
  r.watch('cancel'); r.watch('tap', true); r.watch('hold', true); r.watch('multiTap')
  down(r.g, 100, 100, touch(1))
  down(r.g, 200, 100, touch(2))
  assert.equal(r.of('cancel').length, 1)
  assert.equal(r.of('cancel')[0].reason, 'multitouch')
  r.advance(1000)                      // the hold timer must be gone
  assert.equal(r.timers.size, 0)
  r.g.pointerUp({ pointerId: 1, x: 100, y: 100, mods: NO })
  r.g.pointerUp({ pointerId: 2, x: 200, y: 100, mods: NO })
  assert.deepEqual(r.names(), ['cancel'])   // slow: no multiTap, no tap
})

test('multiTap with 2 fingers: centroid, fingers and no tap', () => {
  const r = rig()
  r.watch('multiTap', true); r.watch('tap', true); r.watch('cancel')
  down(r.g, 100, 100, touch(1))
  r.advance(50)
  down(r.g, 200, 140, touch(2))
  r.advance(50)
  r.g.pointerUp({ pointerId: 2, x: 200, y: 140, mods: NO })
  assert.equal(r.of('multiTap').length, 0)
  r.advance(50)
  r.g.pointerUp({ pointerId: 1, x: 100, y: 100, mods: NO })
  const [mt] = r.of('multiTap')
  assert.equal(r.of('tap').length, 0)
  assert.equal(mt.fingers, 2)
  assert.deepEqual([mt.x, mt.y], [150, 120])
  assert.equal(mt.kind, 'touch')
  assert.equal(mt.t, 150)
  assert.equal(mt.t0, 0)
})

test('multiTap with 3 fingers', () => {
  const r = rig()
  r.watch('multiTap', true)
  down(r.g, 0, 0, touch(1))
  down(r.g, 30, 0, touch(2))
  down(r.g, 0, 30, touch(3))
  for (const id of [3, 1, 2]) r.g.pointerUp({ pointerId: id, x: 0, y: 0, mods: NO })
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0].fingers, 3)
  assert.deepEqual([r.events[0].x, r.events[0].y], [10, 10])
})

test('multiTap: fingers counted as the max even when lifted one by one before the last', () => {
  const r = rig()
  r.watch('multiTap', true)
  down(r.g, 0, 0, touch(1))
  down(r.g, 30, 0, touch(2))
  r.g.pointerUp({ pointerId: 2, x: 30, y: 0, mods: NO })
  down(r.g, 60, 0, touch(3))                           // a third one after the second left
  r.g.pointerUp({ pointerId: 3, x: 60, y: 0, mods: NO })
  r.g.pointerUp({ pointerId: 1, x: 0, y: 0, mods: NO })
  assert.equal(r.events[0].fingers, 2)                 // never 3 at once
})

test('multiTap is rejected when too long or when a finger moved too far', () => {
  const slow = rig()
  slow.watch('multiTap', true)
  down(slow.g, 0, 0, touch(1)); down(slow.g, 30, 0, touch(2))
  slow.advance(451)
  slow.g.pointerUp({ pointerId: 1, x: 0, y: 0, mods: NO }); slow.g.pointerUp({ pointerId: 2, x: 30, y: 0, mods: NO })
  assert.equal(slow.events.length, 0)

  const moved = rig()
  moved.watch('multiTap', true)
  down(moved.g, 0, 0, touch(1)); down(moved.g, 30, 0, touch(2))
  moved.g.pointerMove({ pointerId: 2, x: 30, y: 15, mods: NO })   // 15 > 14
  moved.g.pointerUp({ pointerId: 1, x: 0, y: 0, mods: NO }); moved.g.pointerUp({ pointerId: 2, x: 30, y: 15, mods: NO })
  assert.equal(moved.events.length, 0)

  const small = rig()
  small.watch('multiTap', true)
  down(small.g, 0, 0, touch(1)); down(small.g, 30, 0, touch(2))
  small.g.pointerMove({ pointerId: 2, x: 30, y: 14, mods: NO })   // exactly 14 is fine
  small.g.pointerUp({ pointerId: 1, x: 0, y: 0, mods: NO }); small.g.pointerUp({ pointerId: 2, x: 30, y: 14, mods: NO })
  assert.equal(small.events.length, 1)
})

test('multiDrag: two fingers that travel together are a drag of their middle; a finger lifted ends it, and no tap follows', () => {
  const r = rig()
  r.watch('multiDrag', true); r.watch('multiTap', true); r.watch('tap', true); r.watch('cancel')
  down(r.g, 100, 300, touch(1))
  r.advance(30)
  down(r.g, 200, 300, touch(2))
  r.advance(20)
  r.g.pointerMove({ pointerId: 1, x: 100, y: 290, mods: NO })   // the middle went 5: under the tolerance
  assert.equal(r.of('multiDrag').length, 0)
  r.g.pointerMove({ pointerId: 2, x: 200, y: 280, mods: NO })   // the middle is at (150, 285): 15 > 14, both went up
  const [start] = r.of('multiDrag')
  assert.equal(start.phase, 'start')
  assert.deepEqual([start.fingers, start.x, start.y, start.x0, start.y0, start.dx, start.dy], [2, 150, 285, 150, 300, 0, -15])
  assert.deepEqual([start.kind, start.button, start.pointerId, start.t0], ['touch', 'left', 1, 0])
  r.g.pointerMove({ pointerId: 1, x: 100, y: 200, mods: NO })
  r.g.pointerMove({ pointerId: 2, x: 200, y: 200, mods: NO })
  r.advance(50)
  r.g.pointerUp({ pointerId: 2, x: 200, y: 180, mods: NO })     // an up at a new position counts as a move first
  r.g.pointerMove({ pointerId: 1, x: 100, y: 100, mods: NO })   // the finger left behind moves nothing
  r.g.pointerUp({ pointerId: 1, x: 100, y: 100, mods: NO })
  assert.deepEqual(r.names(), ['cancel', 'multiDrag:start', 'multiDrag:move', 'multiDrag:move', 'multiDrag:move', 'multiDrag:end'])
  const end = r.of('multiDrag').at(-1)!
  assert.deepEqual([end.x, end.y, end.dy, end.fingers, end.cancelled], [150, 190, -110, 2, undefined])
  assert.equal(end.data, start.data)
  assert.equal(r.g.busy, false)
})

test('multiDrag: fingers that move apart, or one that moves alone, are not a drag', () => {
  const pinch = rig()
  pinch.watch('multiDrag', true)
  down(pinch.g, 100, 300, touch(1)); down(pinch.g, 200, 300, touch(2))
  pinch.g.pointerMove({ pointerId: 1, x: 40, y: 300, mods: NO }); pinch.g.pointerMove({ pointerId: 2, x: 260, y: 300, mods: NO })
  pinch.g.pointerMove({ pointerId: 1, x: 10, y: 300, mods: NO }); pinch.g.pointerMove({ pointerId: 2, x: 290, y: 300, mods: NO })
  assert.equal(pinch.events.length, 0)

  const alone = rig()
  alone.watch('multiDrag', true)
  down(alone.g, 100, 300, touch(1)); down(alone.g, 200, 300, touch(2))
  for (let y = 290; y >= 100; y -= 10) alone.g.pointerMove({ pointerId: 2, x: 200, y, mods: NO })
  assert.equal(alone.events.length, 0)
  // the other finger follows at last: now they went the same way
  alone.g.pointerMove({ pointerId: 1, x: 100, y: 200, mods: NO })
  assert.deepEqual(alone.names(), ['multiDrag:start'])
})

test('multiDrag: offered once a touch; a drag nobody takes sends no moves', () => {
  const r = rig()
  r.watch('multiDrag')            // looks, takes nothing
  down(r.g, 100, 300, touch(1)); down(r.g, 200, 300, touch(2))
  for (const y of [280, 260, 240]) { r.g.pointerMove({ pointerId: 1, x: 100, y, mods: NO }); r.g.pointerMove({ pointerId: 2, x: 200, y, mods: NO }) }
  r.g.pointerUp({ pointerId: 1, x: 100, y: 240, mods: NO })
  r.g.pointerMove({ pointerId: 2, x: 200, y: 100, mods: NO })
  down(r.g, 100, 240, touch(1))                                  // a finger comes back: the same touch, already spent
  for (const y of [80, 40]) { r.g.pointerMove({ pointerId: 1, x: 100, y, mods: NO }); r.g.pointerMove({ pointerId: 2, x: 200, y, mods: NO }) }
  r.g.pointerUp({ pointerId: 1, x: 100, y: 40, mods: NO }); r.g.pointerUp({ pointerId: 2, x: 200, y: 40, mods: NO })
  assert.deepEqual(r.names(), ['multiDrag:start'])
  // every finger up: the next touch is a new one
  down(r.g, 100, 300, touch(1)); down(r.g, 200, 300, touch(2))
  r.g.pointerMove({ pointerId: 1, x: 130, y: 300, mods: NO }); r.g.pointerMove({ pointerId: 2, x: 230, y: 300, mods: NO })
  assert.deepEqual(r.names(), ['multiDrag:start', 'multiDrag:start'])
  assert.equal(r.events[1].dx, 30)
})

test('multiDrag: its owner gets a cancelled end when a finger is added, on pointercancel, on cancel() and on destroy', () => {
  const begin = () => {
    const r = rig()
    r.watch('multiDrag', true)
    down(r.g, 100, 300, touch(1)); down(r.g, 200, 300, touch(2))
    r.g.pointerMove({ pointerId: 1, x: 100, y: 270, mods: NO }); r.g.pointerMove({ pointerId: 2, x: 200, y: 270, mods: NO })
    assert.deepEqual(r.names(), ['multiDrag:start'])
    return r
  }
  const last = (r: ReturnType<typeof rig>) => { const e = r.events.at(-1)!; return [e.phase, e.cancelled, e.reason] }

  const more = begin()
  down(more.g, 300, 300, touch(3))
  assert.deepEqual(last(more), ['end', true, 'multitouch'])
  for (const id of [1, 2, 3]) more.g.pointerMove({ pointerId: id, x: id * 100, y: 100, mods: NO })   // three now: no new drag in this touch
  assert.equal(more.events.length, 2)

  const lost = begin()
  lost.g.pointerCancel(2)
  assert.deepEqual(last(lost), ['end', true, 'pointercancel'])
  lost.g.pointerMove({ pointerId: 1, x: 100, y: 100, mods: NO })
  lost.g.pointerUp({ pointerId: 1, x: 100, y: 100, mods: NO })
  assert.equal(lost.events.length, 2)

  const esc = begin()
  esc.g.cancel('escape')
  assert.deepEqual(last(esc), ['end', true, 'escape'])

  const gone = begin()
  gone.g.destroy()
  assert.deepEqual(last(gone), ['end', true, 'api'])
})

test('multiDrag: three fingers are a drag of three, measured from where the last finger landed', () => {
  const r = rig()
  r.watch('multiDrag', true)
  down(r.g, 100, 300, touch(1)); down(r.g, 200, 300, touch(2))
  r.g.pointerMove({ pointerId: 1, x: 100, y: 292, mods: NO }); r.g.pointerMove({ pointerId: 2, x: 200, y: 292, mods: NO })   // 8: not yet
  down(r.g, 300, 292, touch(3))
  for (const id of [1, 2, 3]) r.g.pointerMove({ pointerId: id, x: id * 100, y: 272, mods: NO })
  assert.equal(r.events.length, 1)
  const [start] = r.events
  assert.deepEqual([start.phase, start.fingers, start.x0, start.y0, start.x, start.y], ['start', 3, 200, 292, 200, 272])
})

test('multiDrag never starts while a handler owns the first finger, or the press keeps itself', () => {
  const owned = rig()
  owned.watch('drag', true); owned.watch('multiDrag', true)
  down(owned.g, 100, 300, touch(1))
  owned.g.pointerMove({ pointerId: 1, x: 100, y: 270, mods: NO })      // the first finger's own drag, taken
  down(owned.g, 200, 300, touch(2))
  owned.g.pointerMove({ pointerId: 1, x: 100, y: 200, mods: NO }); owned.g.pointerMove({ pointerId: 2, x: 200, y: 200, mods: NO })
  assert.equal(owned.of('multiDrag').length, 0)

  const kept = rig()
  kept.g.on('press', () => ({ keepOnMultitouch: () => true }))
  kept.watch('multiDrag', true)
  down(kept.g, 100, 300, touch(1)); down(kept.g, 200, 300, touch(2))
  kept.g.pointerMove({ pointerId: 1, x: 100, y: 200, mods: NO }); kept.g.pointerMove({ pointerId: 2, x: 200, y: 200, mods: NO })
  assert.equal(kept.of('multiDrag').length, 0)
})

test('multiTap is rejected when the primary finger had already moved too far', () => {
  const r = rig()
  r.watch('multiTap', true); r.watch('drag', false)
  down(r.g, 0, 0, touch(1))
  move(r.g, 13, 0)                       // beyond touch tolerance 12 (unowned drag), under multiTapPx
  down(r.g, 100, 0, touch(2))
  assert.equal(r.g.busy, false)
  r.g.pointerUp({ pointerId: 1, x: 13, y: 0, mods: NO }); r.g.pointerUp({ pointerId: 2, x: 100, y: 0, mods: NO })
  assert.equal(r.of('multiTap').length, 1)   // 13 <= 14: still a tap
  const r2 = rig()
  r2.watch('multiTap', true); r2.watch('drag', false)
  down(r2.g, 0, 0, touch(1))
  move(r2.g, 20, 0)
  down(r2.g, 100, 0, touch(2))
  r2.g.pointerUp({ pointerId: 1, x: 20, y: 0, mods: NO }); r2.g.pointerUp({ pointerId: 2, x: 100, y: 0, mods: NO })
  assert.equal(r2.of('multiTap').length, 0)
})

test('an extra finger is ignored during an owned drag', () => {
  const r = rig()
  r.watch('drag', true, { id: 'd' }); r.watch('cancel'); r.watch('multiTap', true)
  down(r.g, 0, 0, touch(1))
  move(r.g, 50, 0)
  down(r.g, 200, 0, touch(2))
  assert.equal(r.g.busy, true)
  r.g.pointerMove({ pointerId: 2, x: 300, y: 0, mods: NO })   // the extra finger moving changes nothing
  move(r.g, 60, 0)
  r.g.pointerUp({ pointerId: 2, x: 300, y: 0, mods: NO })
  move(r.g, 70, 0)
  up(r.g, 70, 0)
  assert.deepEqual(r.names(), ['drag:start', 'drag:move', 'drag:move', 'drag:end'])
  assert.equal(r.events.at(-1)!.cancelled, undefined)
  assert.equal(r.events.at(-1)!.fingers, 1)
})

test('an extra finger cancels an unowned drag; nothing is dispatched', () => {
  const r = rig()
  r.watch('drag', false)
  down(r.g, 0, 0, touch(1))
  move(r.g, 50, 0)
  down(r.g, 200, 0, touch(2))
  r.g.pointerUp({ pointerId: 1, x: 50, y: 0, mods: NO }); r.g.pointerUp({ pointerId: 2, x: 200, y: 0, mods: NO })
  assert.deepEqual(r.names(), ['drag:start'])
})

test('a new press works after a multitouch gesture, but not while fingers are still down', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g, 0, 0, touch(1)); down(r.g, 100, 0, touch(2))
  r.g.pointerUp({ pointerId: 1, x: 0, y: 0, mods: NO })
  down(r.g, 50, 50, touch(3))                // still in multi mode: swallowed
  r.g.pointerUp({ pointerId: 3, x: 50, y: 50, mods: NO })
  r.g.pointerUp({ pointerId: 2, x: 100, y: 0, mods: NO })
  assert.equal(r.events.length, 0)
  down(r.g, 5, 5, touch(4)); r.g.pointerUp({ pointerId: 4, x: 5, y: 5, mods: NO })
  assert.equal(r.of('tap').length, 1)
})

test('pointerCancel during a wait press emits cancel with the reason', () => {
  const r = rig()
  r.watch('cancel'); r.watch('tap', true)
  down(r.g)
  r.g.pointerCancel(1)
  assert.equal(r.of('cancel')[0].reason, 'pointercancel')
  assert.equal(r.timers.size, 0)
  up(r.g)
  assert.equal(r.of('tap').length, 0)
})

test('pointerCancel / cancel during an owned drag ends it with cancelled: true', () => {
  const a = rig()
  a.watch('drag', true)
  down(a.g); move(a.g, 120, 100)
  a.g.pointerCancel(1)
  const end = a.events.at(-1)!
  assert.deepEqual([end.phase, end.cancelled, end.reason], ['end', true, 'pointercancel'])
  assert.equal(a.g.busy, false)
  up(a.g, 120, 100)
  assert.equal(a.events.length, 2)

  const b = rig()
  b.watch('holdDrag', true)
  down(b.g); b.advance(400); move(b.g, 150, 100)
  b.g.cancel('escape')
  const end2 = b.events.at(-1)!
  assert.deepEqual([end2.type, end2.phase, end2.cancelled, end2.reason], ['holdDrag', 'end', true, 'escape'])

  const c = rig()
  c.watch('cancel'); c.watch('hold', true)
  down(c.g); c.advance(400)
  c.g.cancel()
  assert.equal(c.of('cancel')[0].reason, 'api')
  up(c.g)
  assert.equal(c.of('hold').length, 0)
  c.g.cancel()                      // nothing active: harmless
  assert.equal(c.of('cancel').length, 1)
})

test('pointerCancel of an unrelated pointer is ignored', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g)
  r.g.pointerCancel(99)
  up(r.g)
  assert.equal(r.of('tap').length, 1)
})

test('cancel() clears leftover fingers so a new press can start', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g, 0, 0, touch(1)); down(r.g, 50, 0, touch(2))
  r.g.cancel('blur')
  down(r.g, 5, 5, touch(7)); r.g.pointerUp({ pointerId: 7, x: 5, y: 5, mods: NO })
  assert.equal(r.of('tap').length, 1)
})

test('a throwing handler does not break dispatch or state', () => {
  const r = rig()
  const errors: unknown[] = []
  const orig = console.error
  console.error = (...a: unknown[]) => { errors.push(a) }
  try {
    r.g.on('press', () => { throw new Error('boom') })
    r.g.on('drag', () => { throw new Error('boom') }, { priority: 5 })
    r.watch('drag', true, { id: 'ok' })
    r.g.on('tap', () => { throw new Error('boom') }, { priority: 5 })
    r.watch('tap', true)
    down(r.g); move(r.g, 120, 100)
    assert.equal(r.g.active.owner, 'ok')            // thrower counted as "not claimed"
    up(r.g, 120, 100)
    down(r.g); up(r.g)
    assert.equal(r.of('tap').length, 1)
    assert.equal(r.g.busy, false)
    assert.equal(errors.length, 4)  // press x2, drag start, tap
  } finally {
    console.error = orig
  }
})

test('a throwing owner during move does not stop the end', () => {
  const r = rig()
  const orig = console.error
  console.error = () => {}
  try {
    r.g.on('drag', (e) => {
      r.events.push(e)
      if (e.phase === 'move') throw new Error('x')
      return true
    })
    down(r.g); move(r.g, 120, 100); move(r.g, 130, 100); up(r.g, 130, 100)
    assert.deepEqual(r.names(), ['drag:start', 'drag:move', 'drag:end'])
  } finally {
    console.error = orig
  }
})

test('describe(): only handlers with an id, sorted by type then priority desc', () => {
  const r = rig()
  r.g.on('tap', () => {})
  r.g.on('tap', () => {}, { id: 'b', label: 'B', priority: 1 })
  r.g.on('tap', () => {}, { id: 'a', priority: 5 })
  r.g.on('drag', () => {}, { id: 'part.move', label: 'Move part' })
  assert.deepEqual(r.g.describe(), [
    { type: 'drag', id: 'part.move', label: 'Move part', priority: 0 },
    { type: 'tap', id: 'a', label: undefined, priority: 5 },
    { type: 'tap', id: 'b', label: 'B', priority: 1 },
  ])
})

test('unsubscribe removes the handler (also from describe)', () => {
  const r = rig()
  const off = r.watch('tap', true, { id: 'x' })
  assert.equal(r.g.describe().length, 1)
  off()
  off()
  assert.equal(r.g.describe().length, 0)
  down(r.g); up(r.g)
  assert.equal(r.events.length, 0)
})

test('a handler may unsubscribe itself while being called', () => {
  const r = rig()
  let off = () => {}
  let n = 0
  off = r.g.on('tap', () => { n++; off(); return false })
  r.watch('tap', true)
  down(r.g); up(r.g)
  down(r.g, 500, 500); up(r.g, 500, 500)
  assert.equal(n, 1)
  assert.equal(r.of('tap').length, 2)
})

test('destroy: stops timers, drops handlers, ignores later input', () => {
  const r = rig()
  r.watch('held'); r.watch('tap', true)
  down(r.g)
  assert.equal(r.timers.size, 1)
  r.g.destroy()
  assert.equal(r.timers.size, 0)
  r.advance(1000)
  up(r.g)
  down(r.g); up(r.g)
  assert.equal(r.events.length, 0)
  assert.equal(r.g.busy, false)
  assert.deepEqual(r.g.describe(), [])
})

test('destroy: the owner of a drag or a holdDrag gets a cancelled end with reason api, once', () => {
  for (const type of ['drag', 'holdDrag'] as const) {
    const r = rig()
    r.watch(type, true); r.watch('cancel')
    down(r.g)
    if (type === 'holdDrag') r.advance(baseCfg.holdMs!)
    move(r.g, 150, 100)
    r.g.destroy()
    assert.deepEqual(r.names(), [`${type}:start`, `${type}:end`])
    const end = r.events[1]
    assert.deepEqual([end.cancelled, end.reason, end.x], [true, 'api', 150])
    r.g.destroy()
    up(r.g, 150, 100)
    assert.equal(r.events.length, 2)
  }
})

test('busy and active reflect an owned drag only', () => {
  const r = rig()
  const seen: boolean[] = []
  r.g.on('drag', (e) => { seen.push(r.g.busy); return e.phase === 'start' }, { id: 'mover' })
  assert.equal(r.g.busy, false)
  down(r.g)
  assert.equal(r.g.busy, false)
  move(r.g, 150, 100)
  assert.equal(r.g.busy, true)
  assert.deepEqual(r.g.active, { type: 'drag', owner: 'mover' })
  up(r.g, 150, 100)
  assert.equal(r.g.busy, false)
  assert.deepEqual(seen, [false, true])    // during 'start' (not yet owned), then during 'end'
})

test('owner without an id has no owner field', () => {
  const r = rig()
  r.watch('drag', true)
  down(r.g); move(r.g, 150, 100)
  assert.deepEqual(r.g.active, { type: 'drag' })
})

test('the explicit input time t overrides the clock', () => {
  const r = rig()
  r.watch('tap', true)
  down(r.g, 0, 0, { t: 1000 }); up(r.g, 0, 0, { t: 1100 })
  assert.deepEqual([r.events[0].t0, r.events[0].t], [1000, 1100])
})

test('default config comes from config.ts when none is given', () => {
  const g = createGestures({ setTimer: () => 1, clearTimer: () => {}, now: () => 0 })
  const events: string[] = []
  g.on('drag', (e) => { events.push(e.phase!); return true })
  down(g); move(g, 106, 100)
  assert.deepEqual(events, ['start'])   // tapPx default is 5
})

test('per-press clickMs overrides cfg.clickMs for that press only', () => {
  const r = rig()
  let next: { holdMs?: number | null; clickMs?: number } | undefined = { holdMs: null, clickMs: 100 }
  r.watch('press', () => next)
  r.watch('tap')
  down(r.g); r.advance(150); up(r.g)
  assert.equal(r.of('tap').length, 0)          // 150 > 100
  down(r.g); r.advance(80); up(r.g)
  assert.equal(r.of('tap').length, 1)          // 80 <= 100
  next = { holdMs: null }                      // next press: cfg.clickMs (450) again
  r.advance(1000)                              // out of double-tap range
  down(r.g); r.advance(300); up(r.g)
  assert.equal(r.of('tap').length, 2)
})

test('per-press clickMs can widen the window beyond cfg.clickMs', () => {
  const r = rig()
  r.watch('press', { holdMs: null, clickMs: 2000 })
  r.watch('tap')
  down(r.g); r.advance(1500); up(r.g)
  assert.equal(r.of('tap').length, 1)
})

test('clickMs and holdMs are picked independently, first handler having each key wins', () => {
  const r = rig()
  r.watch('press', { holdMs: null }, { priority: 3 })
  r.watch('press', { clickMs: 50, holdMs: 10 }, { priority: 2 })
  r.watch('press', { clickMs: 9999 }, { priority: 1 })
  r.watch('tap'); r.watch('held')
  down(r.g); r.advance(100)
  assert.equal(r.of('held').length, 0)         // holdMs null from the first handler
  up(r.g)
  assert.equal(r.of('tap').length, 0)          // clickMs 50 from the second handler
})

test('invalid clickMs is ignored (falls back to cfg.clickMs); 0 is valid', () => {
  for (const bad of [-1, NaN, Infinity, '5' as unknown as number]) {
    const r = rig()
    r.watch('press', { holdMs: null, clickMs: bad })
    r.watch('tap')
    down(r.g); r.advance(300); up(r.g)
    assert.equal(r.of('tap').length, 1, String(bad))
  }
  const r = rig()
  r.watch('press', { holdMs: null, clickMs: 0 })
  r.watch('tap')
  down(r.g); r.advance(1); up(r.g)
  assert.equal(r.of('tap').length, 0)
  down(r.g); up(r.g)                            // same instant: 0 <= 0
  assert.equal(r.of('tap').length, 1)
})

test('holdPx 3 / tapPx 6 (mouse): 4 px move keeps the tap, no hold; 7 px drags', () => {
  const c = { ...baseCfg, tapPx: 6, holdPx: 3 }
  const a = rig(c)
  a.watch('tap', true); a.watch('held'); a.watch('hold', true)
  down(a.g); move(a.g, 104, 100)
  assert.equal(a.timers.size, 0)
  a.advance(100); up(a.g, 104, 100)
  assert.deepEqual(a.names(), ['tap'])
  const b = rig(c)
  b.watch('drag', true); b.watch('held')
  down(b.g); move(b.g, 107, 100); b.advance(400)
  assert.deepEqual(b.names(), ['drag:start'])
})

test('holdTouchPx 10 / tapPx 6 (touch): 8 px then wait is held, release is hold, no tap; 11 px drags', () => {
  const c = { ...baseCfg, tapPx: 6, touchFactor: 1, holdTouchPx: 10 }
  const a = rig(c)
  a.watch('tap', true); a.watch('held'); a.watch('hold', true)
  down(a.g, 100, 100, { kind: 'touch' }); move(a.g, 108, 100)
  a.advance(350); up(a.g, 108, 100)
  assert.deepEqual(a.names(), ['held', 'hold'])
  const early = rig(c)
  early.watch('tap', true); early.watch('hold', true)
  down(early.g, 100, 100, { kind: 'touch' }); move(early.g, 108, 100); early.advance(100); up(early.g, 108, 100)
  assert.deepEqual(early.names(), [])
  const b = rig(c)
  b.watch('drag', true)
  down(b.g, 100, 100, { kind: 'touch' }); move(b.g, 111, 100)
  assert.deepEqual(b.names(), ['drag:start'])
})

test('holdDragPx 0: first moved pixel after held starts the holdDrag; null keeps the tolerance', () => {
  const a = rig({ ...baseCfg, holdDragPx: 0 })
  a.watch('holdDrag', true)
  down(a.g); a.advance(350); move(a.g, 101, 100)
  assert.deepEqual(a.names(), ['holdDrag:start'])
  const b = rig({ ...baseCfg, holdDragPx: null })
  b.watch('holdDrag', true)
  down(b.g); b.advance(350); move(b.g, 101, 100)
  assert.deepEqual(b.names(), [])
  move(b.g, 106, 100)
  assert.deepEqual(b.names(), ['holdDrag:start'])
})

test('keepOnMultitouch: asked when a second finger arrives; true keeps the press, false or a throw cancels', () => {
  for (const [keep, kept] of [[() => true, true], [() => false, false], [() => { throw new Error('boom') }, false]] as const) {
    const quiet = console.error
    console.error = () => {}
    try {
      const r = rig()
      r.g.on('press', () => ({ keepOnMultitouch: keep }))
      r.watch('cancel')
      const finger = (pointerId: number) => ({ pointerId, kind: 'touch' as const, button: 'left' as const, x: 0, y: 0, mods: NO })
      r.g.pointerDown(finger(1))
      r.g.pointerDown(finger(2))
      assert.equal(r.g.pressed(1), kept)
      assert.equal(r.events.length, kept ? 0 : 1)
    } finally { console.error = quiet }
  }
})

// ---- defaults of the inputs ----

test('input: x and y are enough, the handler gets every field', () => {
  const r = rig()
  r.watch('press'); r.watch('tap', true)
  r.g.pointerDown({ x: 10, y: 20 })
  assert.equal(r.g.pressed(1), true)
  r.g.pointerUp({ x: 10, y: 20 })
  const [tap] = r.of('tap')
  assert.equal(tap.pointerId, 1)
  assert.equal(tap.kind, 'mouse')
  assert.equal(tap.button, 'left')
  assert.deepEqual(tap.mods, NO)
  assert.deepEqual(r.of('press')[0].mods, NO)
})

test('input: partial mods are completed, and `when` matches them', () => {
  const r = rig()
  r.watch('tap', true, { when: { mods: { shift: true, ctrl: false } } })
  r.g.pointerDown({ x: 10, y: 10, mods: { shift: true } })
  r.g.pointerUp({ x: 10, y: 10, mods: { shift: true } })
  assert.deepEqual(r.of('tap')[0].mods, { ...NO, shift: true })
})

test('input: mods left out are up, at each input', () => {
  const r = rig()
  r.watch('press'); r.watch('tap', true)
  r.g.pointerDown({ x: 10, y: 10, mods: { alt: true } })
  r.g.pointerUp({ x: 10, y: 10 })
  assert.equal(r.of('press')[0].mods.alt, true)
  assert.deepEqual(r.of('tap')[0].mods, NO)
})

test('input: a short drag, and a touch given only its kind', () => {
  const r = rig()
  r.watch('drag', true)
  r.g.pointerDown({ x: 10, y: 10, kind: 'touch' })
  r.g.pointerMove({ x: 80, y: 10 })
  r.g.pointerMove({ x: 90, y: 10 })
  r.g.pointerUp({ x: 90, y: 10 })
  assert.deepEqual(r.names(), ['drag:start', 'drag:move', 'drag:end'])
  assert.equal(r.of('drag')[0].kind, 'touch')
  assert.equal(r.of('drag')[0].pointerId, 1)
})

test('input: the full form keeps its values', () => {
  const r = rig()
  r.watch('tap', true)
  const mods: Mods = { shift: false, ctrl: true, alt: false, meta: true }
  r.g.pointerDown({ pointerId: 7, kind: 'pen', button: 'right', x: 1, y: 2, mods })
  r.g.pointerUp({ pointerId: 7, x: 1, y: 2, mods })
  const [tap] = r.of('tap')
  assert.deepEqual([tap.pointerId, tap.kind, tap.button], [7, 'pen', 'right'])
  assert.deepEqual(tap.mods, mods)
})
