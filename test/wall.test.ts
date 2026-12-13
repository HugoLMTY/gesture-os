import test from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import { insideOf } from '../src/dom.ts'
import type { GestureEvent, GestureType, Mods, PressConfig } from '../src/types.ts'

const cfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const NO: Mods = { shift: false, ctrl: false, alt: false, meta: false }

/** Gestures with a manual clock, fake timers and a manual frame ticker. */
function rig(c: PressConfig = cfg) {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  let frame: ((t: number) => void) | null = null
  const stats = { requested: 0, cancelled: 0 }
  const g = createGestures({
    config: () => c, now: () => now,
    setTimer: (fn, ms) => { const h = ++nextId; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
    ticker: (cb) => {
      stats.requested++
      frame = cb
      return () => { stats.cancelled++; if (frame === cb) frame = null }
    },
  })
  const fire = () => { const f = frame; frame = null; f?.(now) }
  /** Advance by `ms`, one 50 ms frame at a time: timers due first, then a frame. */
  const advance = (ms: number, step = 50) => {
    for (let left = ms; left > 0;) {
      const d = Math.min(step, left)
      const end = now + d
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
      }
      now = end
      fire()
      left -= d
    }
  }
  const events: GestureEvent[] = []
  const watch = (type: GestureType, ret?: (e: GestureEvent) => unknown) =>
    g.on(type, (e) => { events.push(e); return ret?.(e) as never })
  const prog = () => events.filter((e) => e.type === 'holdProgress')
  return { g, advance, timers, events, watch, prog, stats, running: () => frame !== null, clock: () => now }
}
const down = (g: ReturnType<typeof rig>['g'], x = 100, y = 100) =>
  g.pointerDown({ pointerId: 1, kind: 'mouse', button: 'left', x, y, mods: NO })
const move = (g: ReturnType<typeof rig>['g'], x: number, y: number) => g.pointerMove({ pointerId: 1, x, y, mods: NO })
const up = (g: ReturnType<typeof rig>['g'], x = 100, y = 100) => g.pointerUp({ pointerId: 1, x, y, mods: NO })
const phases = (r: ReturnType<typeof rig>) => r.prog().map((e) => e.phase)
const end = (r: ReturnType<typeof rig>) => r.prog().filter((e) => e.phase === 'end')

test('holdProgress: start, moves, then end held; elapsed and progress follow the clock', () => {
  const r = rig()
  r.watch('holdProgress'); r.watch('held')
  down(r.g)
  r.advance(350)
  const p = r.prog()
  assert.equal(p[0].phase, 'start')
  assert.deepEqual([p[0].elapsed, p[0].progress], [50, 50 / 300])
  assert.ok(p.slice(1, -1).every((e) => e.phase === 'move'))
  assert.equal(p.at(-1)!.phase, 'end')
  assert.equal(p.at(-1)!.endReason, 'held')
  assert.equal(p.at(-1)!.progress, 1)
  assert.equal(end(r).length, 1)
  // held fired once at 300, no frame after the end
  assert.equal(r.events.filter((e) => e.type === 'held').length, 1)
  assert.deepEqual(r.prog().map((e) => e.elapsed), [50, 100, 150, 200, 250, 300])
  assert.equal(r.running(), false)
})

test('holdProgress: progress is clamped to 1 when a frame lands after the deadline', () => {
  const r = rig()
  r.watch('holdProgress')
  down(r.g)
  r.advance(290, 290)          // one big frame just before the deadline
  r.advance(100, 100)
  assert.ok(r.prog().every((e) => e.progress! <= 1))
})

test('holdProgress end reasons: tap', () => {
  const r = rig()
  r.watch('holdProgress'); r.watch('tap', () => true)
  down(r.g); r.advance(100); up(r.g)
  assert.deepEqual(phases(r), ['start', 'move', 'end'])
  assert.equal(end(r)[0].endReason, 'tap')
  assert.equal(r.running(), false)
})

test('holdProgress end reasons: release (too slow for a tap, hold not reached)', () => {
  const r = rig({ ...cfg, clickMs: 100 })
  r.watch('holdProgress')
  down(r.g); r.advance(200); up(r.g)
  assert.equal(end(r)[0].endReason, 'release')
})

test('holdProgress end reasons: release after leaving the tap tolerance but inside the hold tolerance', () => {
  const r = rig({ ...cfg, holdPx: 20 })
  r.watch('holdProgress')
  down(r.g); r.advance(100); move(r.g, 110, 100); r.advance(50); up(r.g, 110, 100)
  assert.equal(end(r)[0].endReason, 'release')
})

test('holdProgress end reasons: drag (past both tolerances)', () => {
  const r = rig()
  r.watch('holdProgress'); r.watch('drag', () => true)
  down(r.g); r.advance(100); move(r.g, 120, 100)
  assert.equal(end(r)[0].endReason, 'drag')
  assert.equal(end(r).length, 1)
  r.advance(500); up(r.g, 120, 100)
  assert.equal(end(r).length, 1)
  assert.equal(r.running(), false)
})

test('holdProgress end reasons: disarmed (hold tolerance exceeded, still waiting)', () => {
  const r = rig({ ...cfg, holdPx: 8, tapPx: 5 })
  r.watch('holdProgress')
  down(r.g); r.advance(100)
  move(r.g, 104, 100)                       // inside both
  assert.equal(end(r).length, 0)
  r.advance(50)
  move(r.g, 109, 100)                       // past the hold tolerance 8 but no drag? tap 5 < 9 -> drag
  assert.equal(end(r)[0].endReason, 'drag')

  const r2 = rig({ ...cfg, holdPx: 2, tapPx: 8 })
  r2.watch('holdProgress')
  down(r2.g); r2.advance(100); move(r2.g, 104, 100)   // past hold 2, inside tap 8: disarmed, still waiting
  assert.equal(end(r2).length, 1)
  assert.equal(end(r2)[0].endReason, 'disarmed')
  assert.equal(r2.running(), false)
  r2.advance(500)
  assert.equal(end(r2).length, 1)
})

test('holdProgress end reasons: cancel (explicit, with the cancel reason)', () => {
  const r = rig()
  r.watch('holdProgress')
  down(r.g); r.advance(100); r.g.cancel('escape')
  assert.equal(end(r)[0].endReason, 'cancel')
  assert.equal(end(r)[0].reason, 'escape')
  assert.equal(r.running(), false)
})

test('holdProgress: a press released before the first frame emits nothing', () => {
  const r = rig()
  r.watch('holdProgress'); r.watch('tap', () => true)
  down(r.g); up(r.g)
  assert.deepEqual(r.prog(), [])
  assert.equal(r.running(), false)
})

test('holdProgress: not claimed, does not stop other handlers; all handlers get it', () => {
  const r = rig()
  let n = 0
  r.g.on('holdProgress', () => { n++; return true })
  r.g.on('holdProgress', () => { n++ })
  down(r.g); r.advance(50)
  assert.equal(n, 2)
  r.g.cancel()
})

test('no ticker without a holdProgress handler, nor without a hold armed', () => {
  const r = rig()
  r.watch('tap', () => true)
  down(r.g); r.advance(100); up(r.g)
  assert.equal(r.stats.requested, 0)

  const r2 = rig()
  r2.watch('holdProgress')
  r2.g.on('press', () => ({ holdMs: null }))
  down(r2.g); r2.advance(200); up(r2.g)
  assert.equal(r2.stats.requested, 0)
  assert.deepEqual(r2.prog(), [])
})

test('ticker: no frame requested once the wait ended (held), cancel counted', () => {
  const r = rig()
  r.watch('holdProgress')
  down(r.g)
  assert.equal(r.stats.requested, 1)
  r.advance(400)
  assert.equal(r.running(), false)
  const req = r.stats.requested
  r.advance(400)
  assert.equal(r.stats.requested, req)
  up(r.g)
})

test('holdProgress honours `when` and per-press holdMs', () => {
  const r = rig()
  r.g.on('holdProgress', (e) => { r.events.push(e) }, { when: { kind: 'touch' } })
  down(r.g); r.advance(100); up(r.g)
  assert.equal(r.stats.requested, 0)

  const r2 = rig()
  r2.watch('holdProgress')
  r2.g.on('press', () => ({ holdMs: 100 }))
  down(r2.g); r2.advance(150)
  assert.equal(end(r2)[0].endReason, 'held')
  assert.equal(r2.prog().at(-1)!.elapsed, 100)
})

test('destroy ends a running progress and stops the ticker', () => {
  const r = rig()
  r.watch('holdProgress')
  down(r.g); r.advance(100)
  r.g.destroy()
  assert.equal(r.running(), false)
  assert.equal(end(r)[0].endReason, 'cancel')
})

test('the default ticker falls back on the injected timer and uses the gestures clock', () => {
  let now = 0
  const timers: { at: number; fn: () => void }[] = []
  const g = createGestures({
    config: () => cfg, now: () => now,
    setTimer: (fn, ms) => { timers.push({ at: now + ms, fn }); return timers.length },
    clearTimer: () => {},
  })
  const got: GestureEvent[] = []
  g.on('holdProgress', (e) => { got.push(e) })
  g.pointerDown({ pointerId: 1, kind: 'mouse', button: 'left', x: 0, y: 0, mods: NO })
  const frame = timers.find((t) => t.at === 16)!
  now = 16; frame.fn()
  assert.equal(got[0].elapsed, 16)
  g.cancel()
})

// ---- inside / leave ----

test('inside: moving out cancels the press with reason leave, once', () => {
  const r = rig()
  r.watch('cancel'); r.watch('holdProgress'); r.watch('tap'); r.watch('hold'); r.watch('held')
  r.g.on('press', () => ({ inside: (x) => x < 110 }))
  down(r.g); r.advance(100)
  move(r.g, 105, 100)
  assert.equal(r.events.filter((e) => e.type === 'cancel').length, 0)
  move(r.g, 112, 100)
  const c = r.events.filter((e) => e.type === 'cancel')
  assert.equal(c.length, 1)
  assert.equal(c[0].reason, 'leave')
  assert.equal(end(r)[0].endReason, 'cancel')
  assert.equal(end(r)[0].reason, 'leave')
  r.advance(500); up(r.g, 112, 100)
  assert.equal(r.events.filter((e) => ['tap', 'hold', 'held'].includes(e.type)).length, 0)
  assert.equal(r.timers.size, 0)
  assert.equal(r.g.busy, false)
})

test('inside: a hold in progress is cancelled too (no hold at release)', () => {
  const r = rig()
  r.watch('hold'); r.watch('cancel')
  r.g.on('press', () => ({ inside: (x) => x < 110 }))
  down(r.g); r.advance(400)
  move(r.g, 150, 100)
  up(r.g, 150, 100)
  assert.equal(r.events.filter((e) => e.type === 'hold').length, 0)
  assert.equal(r.events.find((e) => e.type === 'cancel')?.reason, 'leave')
})

test('inside: a drag in progress ends cancelled with reason leave', () => {
  const r = rig()
  r.g.on('press', () => ({ inside: (x) => x < 200 }))
  r.watch('drag', () => true)
  down(r.g); move(r.g, 150, 100); move(r.g, 170, 100)
  move(r.g, 230, 100)
  const ends = r.events.filter((e) => e.type === 'drag' && e.phase === 'end')
  assert.equal(ends.length, 1)
  assert.equal(ends[0].cancelled, true)
  assert.equal(ends[0].reason, 'leave')
  move(r.g, 150, 100)
  assert.equal(r.events.filter((e) => e.type === 'drag' && e.phase === 'end').length, 1)
})

test('inside: releasing outside cancels instead of tapping', () => {
  const r = rig()
  r.watch('tap', () => true); r.watch('cancel')
  r.g.on('press', () => ({ inside: (x) => x < 110 }))
  down(r.g); r.advance(50); up(r.g, 108.5 + 5, 100)
  assert.equal(r.events.filter((e) => e.type === 'tap').length, 0)
  assert.equal(r.events.find((e) => e.type === 'cancel')?.reason, 'leave')
})

test('inside: is merged like holdMs/clickMs (first handler returning it wins) and a throwing one counts as inside', () => {
  const r = rig()
  r.g.on('press', () => ({ holdMs: 50 }))
  r.g.on('press', () => ({ inside: () => false }))
  r.g.on('press', () => ({ inside: () => true }))
  r.watch('cancel')
  down(r.g); move(r.g, 101, 100)
  assert.equal(r.events.find((e) => e.type === 'cancel')?.reason, 'leave')

  const errs = console.error
  console.error = () => {}
  try {
    const r2 = rig()
    r2.g.on('press', () => ({ inside: () => { throw new Error('x') } }))
    r2.watch('cancel')
    down(r2.g); move(r2.g, 101, 100)
    assert.equal(r2.events.filter((e) => e.type === 'cancel').length, 0)
  } finally { console.error = errs }
})

test('insideOf: rectangle test with padding, read live', () => {
  let rect = { left: 10, top: 20, right: 110, bottom: 70 }
  const el = { getBoundingClientRect: () => rect } as unknown as Element
  const inside = insideOf(el)
  assert.equal(inside(10, 20), true)
  assert.equal(inside(110, 70), true)
  assert.equal(inside(9.9, 30), false)
  assert.equal(inside(50, 70.1), false)
  const padded = insideOf(el, 8)
  assert.equal(padded(3, 15), true)
  assert.equal(padded(1, 30), false)
  rect = { left: 200, top: 200, right: 300, bottom: 300 }
  assert.equal(inside(50, 30), false)
  assert.equal(inside(250, 250), true)
})

// ---- virtual pointer ----

test('virtual pointer: tap, with targetAt and the same events as a real pointer', () => {
  const r = rig()
  r.watch('tap', () => true)
  const targets: unknown[] = []
  const vp = createVirtualPointer(r.g, { targetAt: (x, y) => { targets.push([x, y]); return 'btn' } })
  assert.equal(vp.isDown, false)
  vp.move(40, 50)
  assert.deepEqual([vp.x, vp.y], [40, 50])
  assert.equal(r.events.length, 0)
  vp.down(); assert.equal(vp.isDown, true)
  r.advance(100)
  vp.up(); assert.equal(vp.isDown, false)
  const t = r.events.find((e) => e.type === 'tap')!
  assert.equal(t.target, 'btn')
  assert.deepEqual(targets, [[40, 50]])
  assert.deepEqual([t.kind, t.button, t.pointerId, t.x, t.y], ['mouse', 'left', 9001, 40, 50])
})

test('virtual pointer: hold, with progress', () => {
  const r = rig()
  r.watch('hold', () => true); r.watch('holdProgress')
  const vp = createVirtualPointer(r.g)
  vp.move(10, 10); vp.down(); r.advance(400); vp.up()
  assert.equal(r.events.filter((e) => e.type === 'hold').length, 1)
  assert.equal(end(r)[0].endReason, 'held')
})

test('virtual pointer: drag, mods, button, kind, pointerId; down twice is ignored', () => {
  const r = rig()
  r.watch('drag', () => true)
  const vp = createVirtualPointer(r.g, { kind: 'pen', pointerId: 7 })
  vp.move(0, 0)
  vp.down({ button: 'right', mods: { shift: true } })
  vp.down()
  vp.move(30, 0); vp.move(60, 5)
  vp.up()
  const d = r.events.filter((e) => e.type === 'drag')
  assert.deepEqual(d.map((e) => e.phase), ['start', 'move', 'end'])
  assert.equal(d[0].kind, 'pen'); assert.equal(d[0].button, 'right'); assert.equal(d[0].pointerId, 7)
  assert.equal(d[0].mods.shift, true)
  assert.equal(d[2].cancelled, undefined)
})

test('virtual pointer: cancel cancels the press, up afterwards does nothing; leave works through it', () => {
  const r = rig()
  r.watch('drag', () => true); r.watch('tap', () => true); r.watch('cancel')
  const vp = createVirtualPointer(r.g)
  vp.down(); vp.move(40, 0)
  vp.cancel()
  const end1 = r.events.filter((e) => e.type === 'drag' && e.phase === 'end')
  assert.equal(end1[0].cancelled, true)
  assert.equal(end1[0].reason, 'api')
  assert.equal(vp.isDown, false)
  vp.up(); vp.cancel()
  assert.equal(r.events.filter((e) => e.type === 'tap').length, 0)

  // leave: the gestures cancel, the pointer is still "down" until up(), which is harmless
  r.g.on('press', () => ({ inside: (x) => x < 100 }))
  vp.move(10, 10); vp.down(); vp.move(150, 10)
  assert.equal(r.events.filter((e) => e.type === 'cancel').at(-1)?.reason, 'leave')
  vp.up()
  assert.equal(r.g.busy, false)
  vp.down(); vp.up()
  assert.equal(r.events.filter((e) => e.type === 'tap').length, 1)
})

test('virtual pointer: now() stamps the inputs', () => {
  const r = rig()
  r.watch('tap', () => true)
  let t = 1000
  const vp = createVirtualPointer(r.g, { now: () => t })
  vp.down(); t = 1100; vp.up()
  const e = r.events.find((x) => x.type === 'tap')!
  assert.deepEqual([e.t0, e.t], [1000, 1100])
})
