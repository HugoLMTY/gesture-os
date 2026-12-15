import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import type { CommandsOptions, ValueDef, ValueEvent } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import type { BindingsLayer } from '../src/bindings.ts'

const NO = { shift: false, ctrl: false, alt: false, meta: false }
const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`)

/** Commands with a fake clock and a manual frame ticker; one `explode` value (range 0..1). */
function rig(layer: BindingsLayer, def: Partial<ValueDef> = {}, o: CommandsOptions = {}) {
  let now = 0
  let pending: ((t: number) => void)[] = []
  const ticker = (cb: (t: number) => void) => {
    pending.push(cb)
    return () => { pending = pending.filter((f) => f !== cb) }
  }
  const os = createCommands({ bindings: resolveBindings(layer), mac: false, now: () => now, ticker, ...o })
  const state = { v: 0, sets: [] as number[], commits: [] as [number, number][], events: [] as ValueEvent[] }
  os.value('explode', {
    range: [0, 1], get: () => state.v,
    set: (v, e) => { state.v = v; state.sets.push(v); state.events.push(e) },
    commit: (from, to) => { state.commits.push([from, to]) },
    ...def,
  })
  /** Advance the clock and run the frame callbacks that were scheduled. */
  const frame = (ms = 16) => { now += ms; const fs = pending; pending = []; fs.forEach((f) => f(now)); return fs.length }
  return { os, state, frame, frames: () => pending.length, setNow: (t: number) => { now = t } }
}
const SPREAD = { trigger: 'hands:spread', map: 'distance', gain: 2 }
const start = (r: ReturnType<typeof rig>, d: number, o: Record<string, unknown> = {}) =>
  r.os.trigger('hands:spread', { phase: 'start', measures: { distance: d }, ...o })
const mv = (r: ReturnType<typeof rig>, d: number, o: Record<string, unknown> = {}) =>
  r.os.trigger('hands:spread', { phase: 'move', measures: { distance: d }, ...o })
const end = (r: ReturnType<typeof rig>, o: Record<string, unknown> = {}) =>
  r.os.trigger('hands:spread', { phase: 'end', ...o })

test('continuous: change since start x gain, clamped to the range', () => {
  const r = rig({ explode: [SPREAD] })
  r.state.v = 0.2
  assert.equal(start(r, 1), true)
  mv(r, 1.1)
  r.frame()
  close(r.state.v, 0.4)
  mv(r, 5)                     // way past: clamped
  r.frame()
  assert.equal(r.state.v, 1)
  mv(r, -5)
  r.frame()
  assert.equal(r.state.v, 0)
  end(r)
})

test('continuous: map defaults to y, gain to 1; a missing measure is not taken', () => {
  const r = rig({ explode: ['hand:pinchDrag'] })
  assert.equal(r.os.trigger('hand:pinchDrag', { phase: 'start', measures: { x: 1 } }), false)
  assert.equal(r.os.holder('explode'), null)
  assert.equal(r.os.trigger('hand:pinchDrag', { phase: 'start', measures: { y: 0.5 } }), true)
  r.os.trigger('hand:pinchDrag', { phase: 'move', measures: { y: 0.75 } })
  r.frame()
  close(r.state.v, 0.25)
  // a move without the measure is ignored
  r.os.trigger('hand:pinchDrag', { phase: 'move', measures: { x: 9 } })
  assert.equal(r.frames(), 0)
})

test('at most one set per frame, and only when the value changed', () => {
  const r = rig({ explode: [SPREAD] })
  start(r, 0)
  for (const d of [0.05, 0.1, 0.15, 0.2]) mv(r, d)
  assert.deepEqual(r.state.sets, [])         // nothing before the frame
  assert.equal(r.frames(), 1)                // one frame scheduled however many moves
  r.frame()
  assert.equal(r.state.sets.length, 1)
  close(r.state.sets[0], 0.4)
  mv(r, 0.2)                                 // same target again: nothing to do
  assert.equal(r.frames(), 0)
  r.frame()
  assert.equal(r.state.sets.length, 1)
  mv(r, 0.25)
  r.frame()
  assert.equal(r.state.sets.length, 2)
  end(r)
})

test('smoothing converges to the target without overshoot and stops scheduling frames', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance', gain: 1, smooth: 100 }] })
  start(r, 0)
  mv(r, 0.8)
  let prev = 0
  let n = 0
  while (r.frames() > 0 && n < 500) {
    r.frame(16)
    n++
    assert.ok(r.state.v >= prev && r.state.v <= 0.8 + 1e-12)
    prev = r.state.v
  }
  assert.ok(n > 3 && n < 500, `frames: ${n}`)
  assert.equal(r.state.v, 0.8)               // lands exactly
  assert.equal(r.frames(), 0)
  // first step follows 1 - exp(-dt/smooth)
  const r2 = rig({ explode: [{ trigger: 'hands:spread', map: 'distance', smooth: 100 }] })
  start(r2, 0); mv(r2, 1); r2.frame(100)
  close(r2.state.v, 1 - Math.exp(-1))
  end(r2)
})

test('smoothing: the value default applies when the binding has none; the binding wins', () => {
  const a = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, { smooth: 100 })
  start(a, 0); mv(a, 1); a.frame(100)
  close(a.state.v, 1 - Math.exp(-1))
  const b = rig({ explode: [{ trigger: 'hands:spread', map: 'distance', smooth: 0 }] }, { smooth: 100 })
  start(b, 0); mv(b, 1); b.frame(100)
  assert.equal(b.state.v, 1)
})

test('end: snaps to the nearest point within snapWithin, one commit (v0, final)', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, { snap: [0, 0.5, 1] })
  r.state.v = 0.1
  start(r, 0)
  mv(r, 0.37); r.frame()
  close(r.state.v, 0.47)
  end(r)
  assert.equal(r.state.v, 0.5)
  assert.deepEqual(r.state.commits, [[0.1, 0.5]])
  assert.equal(r.os.holder('explode'), null)
  assert.equal(r.state.events.at(-1)?.phase, 'end')
})

test('end: no snap when out of reach; snapWithin overrides the 5 % default', () => {
  const a = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, { snap: [0, 1] })
  start(a, 0); mv(a, 0.3); a.frame(); end(a)
  close(a.state.v, 0.3)
  const b = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, { snap: [0, 1], snapWithin: 0.5 })
  start(b, 0); mv(b, 0.3); b.frame(); end(b)
  assert.equal(b.state.v, 0)
  const c = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, { snap: [0.5] })
  start(c, 0); mv(c, 0.52); c.frame(); end(c)
  assert.equal(c.state.v, 0.5)          // 0.02 is within 5 % of 1
})

test('end: a final value set even when no frame ran; commit once; none when unchanged', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] })
  start(r, 0); mv(r, 0.6); end(r)       // no frame between
  assert.equal(r.state.v, 0.6)
  assert.deepEqual(r.state.sets, [0.6])
  assert.deepEqual(r.state.commits, [[0, 0.6]])
  assert.equal(r.frames(), 0)
  const q = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] })
  start(q, 0); mv(q, 0.6); q.frame(); mv(q, 0); end(q)    // back to the start
  assert.equal(q.state.v, 0)
  assert.deepEqual(q.state.commits, [])
  const z = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] })
  start(z, 0); end(z)
  assert.deepEqual(z.state.sets, [])
  assert.deepEqual(z.state.commits, [])
})

test('cancelled end: v0 is put back, no commit, holder released', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, { snap: [0.5] })
  r.state.v = 0.2
  start(r, 0); mv(r, 0.3); r.frame()
  close(r.state.v, 0.5)
  end(r, { cancelled: true })
  assert.equal(r.state.v, 0.2)
  assert.deepEqual(r.state.commits, [])
  assert.equal(r.os.holder('explode'), null)
  assert.equal(r.frames(), 0)
  // cancelled before any set: nothing written
  const q = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] })
  start(q, 0); mv(q, 0.3); end(q, { cancelled: true })
  assert.deepEqual(q.state.sets, [])
})

test('single holder: while a stream holds the value, the others are refused', () => {
  const r = rig({ explode: [SPREAD, { trigger: 'key:E', step: 0.25 }, { trigger: 'hand:pinchDrag', map: 'y' }] })
  assert.equal(r.os.holder('explode'), null)
  assert.equal(start(r, 0, { id: 'L' }), true)
  assert.equal(r.os.holder('explode'), 'hands:spread')
  assert.equal(start(r, 0, { id: 'R' }), false)                                   // same trigger, other id
  assert.equal(r.os.trigger('hand:pinchDrag', { phase: 'start', measures: { y: 0 } }), false)
  assert.equal(r.os.grab('explode', 'slider'), null)
  assert.equal(r.os.run('explode', { to: 1 }), false)
  assert.equal(r.os.run('explode'), false)
  assert.equal(r.os.key({ key: 'e', mods: NO }), false)
  end(r, { id: 'L' })
  assert.equal(r.os.holder('explode'), null)
  assert.equal(r.os.key({ key: 'e', mods: NO }), true)
  assert.equal(r.os.run('explode', { to: 1 }), true)
})

test('a slider grab holds the value; stream and step are refused meanwhile', () => {
  const r = rig({ explode: [SPREAD, { trigger: 'key:E', step: 0.25 }] })
  const g = r.os.grab('explode', 'slider')!
  assert.ok(g)
  assert.equal(r.os.holder('explode'), 'slider')
  assert.equal(r.os.grab('explode', 'other'), null)
  assert.equal(start(r, 0), false)
  assert.equal(r.os.key({ key: 'e', mods: NO }), false)
  g.to(0.3); g.to(2)
  assert.deepEqual(r.state.sets, [0.3, 1])
  assert.equal(g.value, 1)
  g.to(1)                               // unchanged: no write
  assert.equal(r.state.sets.length, 2)
  g.end()
  assert.deepEqual(r.state.commits, [[0, 1]])
  assert.equal(r.os.holder('explode'), null)
  g.to(0.1); g.end(); g.cancel()        // no-ops after release
  assert.equal(r.state.sets.length, 2)
  assert.equal(r.state.commits.length, 1)
  assert.equal(r.os.grab('nothing', 'slider'), null)
})

test('grab: end commits once (no snap); cancel puts v0 back without commit; unchanged commits nothing', () => {
  const r = rig({}, { snap: [0.5] })
  r.state.v = 0.2
  const g = r.os.grab('explode', 'slider', { actor: 'me' })!
  g.to(0.48)
  g.end()
  assert.equal(r.state.v, 0.48)
  assert.deepEqual(r.state.commits, [[0.2, 0.48]])
  assert.equal(r.state.events[0].actor, 'me')
  assert.equal(r.state.events[0].source, 'slider')
  const h = r.os.grab('explode', 'slider')!
  h.to(0.9); h.cancel()
  assert.equal(r.state.v, 0.48)
  assert.equal(r.state.commits.length, 1)
  const k = r.os.grab('explode', 'slider')!
  k.end()
  assert.equal(r.state.commits.length, 1)
})

test('discrete step: add, clamp, set + watchers + one commit; unchanged does nothing', () => {
  const r = rig({ explode: [{ trigger: 'key:E', step: 0.25 }, { trigger: 'key:Shift+E', step: -0.25 }] })
  const told: number[] = []
  r.os.watch('explode', (v) => told.push(v))
  r.os.key({ key: 'E', mods: NO })
  r.os.key({ key: 'E', mods: NO })
  r.os.key({ key: 'E', mods: { ...NO, shift: true } })
  assert.deepEqual(r.state.sets, [0.25, 0.5, 0.25])
  assert.deepEqual(r.state.commits, [[0, 0.25], [0.25, 0.5], [0.5, 0.25]])
  assert.deepEqual(told, [0.25, 0.5, 0.25])
  for (let i = 0; i < 6; i++) r.os.key({ key: 'e', mods: NO })
  assert.equal(r.state.v, 1)
  const n = r.state.sets.length
  assert.equal(r.os.key({ key: 'e', mods: NO }), true)        // at the max: taken, nothing written
  assert.equal(r.state.sets.length, n)
})

test('discrete without step toggles around the midpoint', () => {
  const r = rig({ explode: ['key:X'] })
  r.os.key({ key: 'x', mods: NO })
  assert.equal(r.state.v, 1)
  r.os.key({ key: 'x', mods: NO })
  assert.equal(r.state.v, 0)
  r.state.v = 0.5                       // not below the midpoint: goes to the min
  r.os.key({ key: 'x', mods: NO })
  assert.equal(r.state.v, 0)
  assert.deepEqual(r.state.commits, [[0, 1], [1, 0], [0.5, 0]])
})

test('run: to (clamped), by, toggle; commit once; unknown and unreadable give false', () => {
  const r = rig({})
  assert.equal(r.os.run('explode', { to: 0.4, source: 'mcp', actor: 'a' }), true)
  assert.equal(r.state.v, 0.4)
  assert.equal(r.state.events[0].source, 'mcp')
  assert.equal(r.state.events[0].trigger, 'run')
  assert.equal(r.state.events[0].actor, 'a')
  r.os.run('explode', { by: 0.3 })
  close(r.state.v, 0.7)
  r.os.run('explode', { by: 5 })
  assert.equal(r.state.v, 1)
  r.os.run('explode', { to: -3 })
  assert.equal(r.state.v, 0)
  r.os.run('explode')
  assert.equal(r.state.v, 1)
  assert.equal(r.state.commits.length, 5)
  assert.equal(r.os.run('nothing', { to: 1 }), false)
})

test('value when: skipped by a false when, for triggers and run', () => {
  let on = false
  const r = rig({ explode: ['key:X'] }, { when: 'on' }, { state: () => ({ on }) })
  assert.equal(r.os.key({ key: 'x', mods: NO }), false)
  assert.equal(r.os.run('explode', { to: 1 }), false)
  on = true
  assert.equal(r.os.key({ key: 'x', mods: NO }), true)
})

test('watch: told after every set by GestureOS; unsubscribe; notify tells app-side changes only', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] })
  const log: [number, ValueEvent][] = []
  const off = r.os.watch('explode', (v, e) => log.push([v, e]))
  start(r, 0, { actor: 'p1' }); mv(r, 0.4); r.frame(); end(r)
  assert.deepEqual(log.map(([v]) => v), [0.4])
  assert.deepEqual(log[0][1], { value: 'explode', source: 'hand', trigger: 'hands:spread', phase: 'move', actor: 'p1' })
  r.os.notify('explode')                         // nothing changed since the last told value
  assert.equal(log.length, 1)
  r.state.v = 0.9                                // the app changed it itself (its own undo)
  r.os.notify('explode', 'undo')
  assert.equal(log.length, 2)
  assert.equal(log[1][0], 0.9)
  assert.equal(log[1][1].source, 'undo')
  r.os.notify('explode')
  assert.equal(log.length, 2)
  off()
  r.os.run('explode', { to: 0.1 })
  assert.equal(log.length, 2)
  assert.equal(r.os.get('explode'), 0.1)
  assert.equal(r.os.get('nothing'), undefined)
})

test('snapshot and restore: plain JSON, clamped, watchers told, no commit, held values untouched', () => {
  const r = rig({ explode: [SPREAD] })
  const other = { v: 5 }
  r.os.value('zoom', { range: [1, 10], get: () => other.v, set: (v) => { other.v = v } })
  r.os.command('cmd', () => {})
  assert.deepEqual(r.os.snapshot(), { values: { explode: 0, zoom: 5 }, toggles: {}, choices: {} })
  assert.deepEqual(JSON.parse(JSON.stringify(r.os.snapshot())), r.os.snapshot())
  const log: ValueEvent[] = []
  r.os.watch('zoom', (_v, e) => log.push(e))
  r.os.restore({ values: { explode: 0.6, zoom: 99, unknown: 3, cmd: 1 } })
  assert.equal(r.state.v, 0.6)
  assert.equal(other.v, 10)
  assert.equal(log[0].source, 'restore')
  assert.deepEqual(r.state.commits, [])
  start(r, 0)
  r.os.restore({ values: { explode: 0.1 } })
  assert.equal(r.state.v, 0.6)                  // held: left alone
  end(r, { cancelled: true })
  r.os.restore({})
  r.os.restore({ values: { explode: 'x' as never } })
  assert.equal(r.state.v, 0.6)
})

test('two concurrent streams, one per value, are independent (by id)', () => {
  const os2 = createCommands({
    bindings: resolveBindings({ a: ['hand:pinchDrag'], b: ['hand:pinchDrag'] }), mac: false,
    ticker: (cb) => { frames.push(cb); return () => {} },
  })
  const frames: ((t: number) => void)[] = []
  const vals = { a: 0, b: 0 }
  os2.value('a', { range: [0, 1], get: () => vals.a, set: (v) => { vals.a = v } })
  os2.value('b', { range: [0, 1], get: () => vals.b, set: (v) => { vals.b = v } })
  assert.equal(os2.trigger('hand:pinchDrag', { phase: 'start', id: 'L', measures: { y: 0 } }), true)
  assert.equal(os2.trigger('hand:pinchDrag', { phase: 'start', id: 'R', measures: { y: 0 } }), true)
  assert.equal(os2.holder('a'), 'hand:pinchDrag')
  assert.equal(os2.holder('b'), 'hand:pinchDrag')
  os2.trigger('hand:pinchDrag', { phase: 'move', id: 'R', measures: { y: 0.5 } })
  os2.trigger('hand:pinchDrag', { phase: 'move', id: 'L', measures: { y: 0.25 } })
  frames.splice(0).forEach((f) => f(0))
  assert.deepEqual(vals, { a: 0.25, b: 0.5 })
  os2.trigger('hand:pinchDrag', { phase: 'end', id: 'L' })
  assert.equal(os2.holder('a'), null)
  assert.equal(os2.holder('b'), 'hand:pinchDrag')
  os2.trigger('hand:pinchDrag', { phase: 'end', id: 'R', cancelled: true })
  assert.deepEqual(vals, { a: 0.25, b: 0 })
})

test('key repeat: a value step repeats unless repeat is false; a toggle does not', () => {
  const r = rig({ explode: [{ trigger: 'key:E', step: 0.1 }, { trigger: 'key:R', step: 0.1, repeat: false }, 'key:T'] })
  r.os.key({ key: 'e', mods: NO, repeat: true })
  r.os.key({ key: 'e', mods: NO, repeat: true })
  assert.equal(r.os.key({ key: 'r', mods: NO, repeat: true }), false)
  assert.equal(r.os.key({ key: 't', mods: NO, repeat: true }), false)
  close(r.state.v, 0.2)
})

test('a throwing set, commit, get or watcher is caught and the state stays consistent', () => {
  const real = console.error
  const errors: unknown[] = []
  console.error = (...a: unknown[]) => { errors.push(a) }
  try {
    let fail = true
    const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] }, {
      set: (v) => { if (fail) throw new Error('set'); r.state.v = v },
      commit: () => { throw new Error('commit') },
    })
    r.os.watch('explode', () => { throw new Error('watch') })
    start(r, 0); mv(r, 0.5); r.frame()             // set throws: caught
    assert.equal(r.state.v, 0)
    fail = false
    end(r)                                         // final set works; the commit throws, the watcher throws
    assert.equal(r.state.v, 0.5)
    assert.equal(r.os.holder('explode'), null)
    assert.ok(errors.length >= 3)
    const q = rig({}, { get: () => { throw new Error('get') } })
    assert.equal(q.os.grab('explode', 'slider'), null)
    assert.equal(q.os.get('explode'), undefined)
    assert.equal(q.os.run('explode', { to: 1 }), false)
  } finally { console.error = real }
})

test('unregistering a value mid-stream drops the stream without writing', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance' }] })
  const off = r.os.value('explode', { range: [0, 1], get: () => 0, set: () => { throw new Error('should not be called') } })
  start(r, 0); mv(r, 0.5)
  off()
  assert.equal(r.frame(), 0)
  assert.equal(r.os.holder('explode'), null)
  assert.equal(end(r), false)
})
