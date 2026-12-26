// Hand gestures through the command layer: `bindHands(hands, commands)`, bindings in config, no hand-specific mechanism.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCommands } from '../src/commands.ts'
import type { Commands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import type { BindingsLayer } from '../src/bindings.ts'
import { bindHands, createHands, handMeasures, resolveHandsConfig } from '../src/hands/index.ts'
import type { HandEvent, HandFrame } from '../src/hands/index.ts'
import { FIST, OPEN, frame, hold, teardownHand } from './hands-fixtures.ts'
import type { Placed } from './hands-fixtures.ts'

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`)

function rig(layer: BindingsLayer | (() => BindingsLayer), hcfg = resolveHandsConfig()) {
  let now = 0
  let pending: ((t: number) => void)[] = []
  const ticker = (cb: (t: number) => void) => { pending.push(cb); return () => { pending = pending.filter((f) => f !== cb) } }
  const bindings = typeof layer === 'function' ? () => resolveBindings(layer()) : resolveBindings(layer)
  const os: Commands = createCommands({ bindings, mac: false, now: () => now, ticker })
  const hands = createHands({ config: hcfg })
  const feed = (fs: HandFrame[]) => fs.forEach((f) => hands.push(f))
  const tick = (ms = 16) => { now += ms; const fs = pending; pending = []; fs.forEach((f) => f(now)) }
  return { os, hands, feed, tick }
}
const raw = (t: number, ...hs: HandFrame['hands']): HandFrame => ({ t, aspect: 1, mirror: false, hands: hs })
const td = (x: number, y: number, pose: Parameters<typeof teardownHand>[2], side: 'left' | 'right' = 'right'): HandFrame['hands'][number] => ({ points: teardownHand(x, y, pose), handedness: side })
const right = (x: number, y: number, shape = OPEN, extra: Partial<Placed> = {}): Placed => ({ x, y, shape, side: 'right', ...extra })
const left = (x: number, y: number, shape = OPEN, extra: Partial<Placed> = {}): Placed => ({ x, y, shape, side: 'left', ...extra })

/** A pinch held, dragged right (n steps), then released. */
const pinchDrag = (steps = 12, t0 = 0): HandFrame[] => [
  ...Array.from({ length: 4 }, (_, i) => raw(t0 + 50 * i, td(0.4, 0.5, 'pinch'))),
  ...Array.from({ length: steps }, (_, i) => raw(t0 + 200 + 50 * i, td(0.4 + 0.02 * (i + 1), 0.5, 'pinch'))),
  ...Array.from({ length: 6 }, (_, i) => raw(t0 + 200 + 50 * steps + 50 * i, td(0.4 + 0.02 * steps, 0.5, 'open'))),
]

test('a discrete pose is a command: `"menu": ["hand:fist"]`', () => {
  const r = rig({ menu: ['hand:fist'] })
  const runs: { trigger: string; source: string }[] = []
  r.os.command('menu', (e) => { runs.push({ trigger: e.trigger, source: e.source }); return true })
  bindHands(r.hands, r.os)
  r.feed(hold(0, 8, [right(0.7, 0.5, FIST)]))
  assert.deepEqual(runs, [{ trigger: 'hand:fist', source: 'hand' }])
})

test('a pinch drag drives a value with absolute measures across start / move / end', () => {
  const r = rig({ 'panel.opacity': [{ trigger: 'hand:pinchDrag', map: 'x', gain: 1 }] })
  let v = 0.2
  const commits: [number, number][] = []
  r.os.value('panel.opacity', { range: [0, 1], get: () => v, set: (x) => { v = x }, commit: (a, b) => commits.push([a, b]) })
  bindHands(r.hands, r.os)
  r.hands.use('view')
  const seen: Record<string, number>[] = []
  const off = r.hands.on('hand:pinchDrag', (e) => { seen.push(handMeasures(e, { steps: 0 })); return false }, { priority: -1 })
  const fs = pinchDrag()
  r.feed(fs.slice(0, 10))
  assert.equal(r.os.holder('panel.opacity'), 'hand:pinchDrag', 'taken at start')
  r.tick(); r.tick()
  r.feed(fs.slice(10))
  for (let i = 0; i < 10; i++) r.tick()
  assert.equal(r.os.holder('panel.opacity'), null, 'released at the end')
  assert.ok(v > 0.2, `value moved to ${v}`)
  assert.equal(commits.length, 1)
  assert.equal(commits[0]![0], 0.2)
  assert.ok(seen.length === 0 || seen[0]!.x === 0, 'measures start at 0')
  off()
})

test('handMeasures: absolute and zero at the start; y is up', () => {
  const mk = (gesture: string, phase: 'start' | 'move', detail: HandEvent['detail'], extra: Partial<HandEvent> = {}): HandEvent =>
    ({ trigger: `hand:${gesture}`, role: 'hand', gesture, hand: 'right', hands: ['right'], t: 0, detail, data: {}, phase, ...extra })
  const s = { steps: 0 }
  assert.deepEqual(handMeasures(mk('pinchDrag', 'start', {}), s), { x: 0, y: 0, offset: 0, steps: 0, ratio: 1 })
  const mv = handMeasures(mk('pinchDrag', 'move', { dx: 0.1, dy: 0.05 }), s)
  close(mv.x!, 0.1); close(mv.y!, -0.05)
  assert.deepEqual(handMeasures(mk('spread', 'start', {}), s), { distance: 0 })
  assert.equal(handMeasures(mk('spread', 'move', { ds: 0.3 }), s).distance, 0.3)
  const g = handMeasures(mk('grab', 'move', { from: { x: 0, y: 0 }, to: { x: 0.2, y: -0.1 }, scale: 1.5, turn: 0.4 }), s)
  assert.deepEqual([g.x, g.y, g.scale, g.turn], [0.2, 0.1, 1.5, 0.4])
  const w = handMeasures(mk('fistDrag', 'move', { axis: 'x', offset: 0.5, steps: 2 }, { x: 0.3, y: 0.25 }), s)
  assert.deepEqual([w.x, w.y, w.offset, w.steps], [0.3, 0.75, 0.5, 2])
  assert.equal(handMeasures(mk('fistDrag', 'move', { steps: 1 }), s).steps, 3, 'steps are summed')
})

test('hands:spread drives `explode` with map distance', () => {
  const r = rig({ explode: [{ trigger: 'hands:spread', map: 'distance', gain: 1 }] })
  let v = 0
  r.os.value('explode', { range: [0, 1], get: () => v, set: (x) => { v = x } })
  bindHands(r.hands, r.os)
  r.hands.use('view')
  const two = (gap: number, t: number) => raw(t, { ...td(0.5 - gap, 0.5, 'open'), handedness: 'left' }, td(0.5 + gap, 0.5, 'open'))
  r.feed(Array.from({ length: 30 }, (_, i) => two(0.12, i * 50)))
  r.feed(Array.from({ length: 30 }, (_, i) => two(0.12 + 0.01 * (i + 1), 1500 + i * 50)))
  assert.equal(r.os.holder('explode'), 'hands:spread')
  for (let i = 0; i < 10; i++) r.tick()
  assert.ok(v > 0.05, `explode ${v}`)
})

test('a cancelled end reaches the command as cancelled', () => {
  const r = rig({ orbit: ['hand:pinchDrag'] })
  const log: string[] = []
  r.os.command('orbit', { start: () => true, move: () => { log.push('move') }, end: (e) => { log.push(e.cancelled ? 'cancelled' : 'end') } })
  bindHands(r.hands, r.os)
  r.hands.use('view')
  r.feed(pinchDrag().slice(0, 12))
  r.hands.cancel()
  assert.ok(log.includes('move'))
  assert.equal(log.at(-1), 'cancelled')
})

test('two hands run two continuous triggers at once, each with its own id', () => {
  const r = rig({ a: ['hand:pinchDrag'], b: ['offhand:pinchDrag'] })
  const ids: Record<string, unknown[]> = {}
  const cmd = (n: string) => r.os.command(n, { start: (e) => { (ids[n] ??= []).push(e.args); return true }, move: () => {}, end: () => {} })
  cmd('a'); cmd('b')
  const inputs: { trigger: string; id: unknown; phase: unknown }[] = []
  const spy = { trigger: (t: string, i: Parameters<Commands['trigger']>[1]) => { inputs.push({ trigger: t, id: i?.id, phase: i?.phase }); return r.os.trigger(t, i) } }
  bindHands(r.hands, spy)
  // synthesise two simultaneous streams through the bus
  const ev = (trigger: string, role: 'hand' | 'offhand', phase: 'start' | 'move' | 'end'): HandEvent =>
    ({ trigger, role, gesture: 'pinchDrag', hand: null, hands: [null], t: 0, phase, detail: phase === 'move' ? { dx: 0.1, dy: 0 } : {}, data: {} })
  assert.equal(r.hands.bus.emit(ev('hand:pinchDrag', 'hand', 'start')), true)
  assert.equal(r.hands.bus.emit(ev('offhand:pinchDrag', 'offhand', 'start')), true)
  assert.deepEqual(Object.keys(r.hands.bus.owners).sort(), ['hand:pinchDrag', 'offhand:pinchDrag'])
  assert.equal(r.os.holder('a'), null)
  r.hands.bus.emit(ev('hand:pinchDrag', 'hand', 'move'))
  r.hands.bus.emit(ev('offhand:pinchDrag', 'offhand', 'end'))
  r.hands.bus.emit(ev('hand:pinchDrag', 'hand', 'end'))
  assert.deepEqual(inputs.filter((i) => i.phase === 'start').map((i) => i.id), ['hand', 'offhand'])
  assert.equal(Object.keys(r.hands.bus.owners).length, 0)
  assert.ok(ids.a && ids.b)
})

test('an app handler at a higher priority wins; an unbound trigger falls through to lower ones', () => {
  const r = rig({ menu: ['hand:fist'] })
  let ran = 0
  r.os.command('menu', () => { ran++; return true })
  bindHands(r.hands, r.os)
  const lower: string[] = []
  r.hands.on('offhand:open', () => { lower.push('open'); return true }, { priority: -5 })
  r.feed(hold(0, 8, [right(0.7, 0.5, FIST), left(0.3, 0.5, OPEN)]))
  assert.equal(ran, 1)
  assert.deepEqual(lower, ['open'], 'offhand:open is bound to nothing, the lower handler gets it')
  const r2 = rig({ menu: ['hand:fist'] })
  let ran2 = 0
  r2.os.command('menu', () => { ran2++; return true })
  bindHands(r2.hands, r2.os)
  let app = 0
  r2.hands.on('hand:fist', () => { app++; return true }, { priority: 10 })
  r2.feed(hold(0, 8, [right(0.7, 0.5, FIST)]))
  assert.equal(app, 1)
  assert.equal(ran2, 0)
})

test('an unbound trigger returns false', () => {
  const r = rig({})
  bindHands(r.hands, r.os)
  assert.equal(r.hands.bus.emit({ trigger: 'hand:fist', role: 'hand', gesture: 'fist', hand: null, hands: [null], t: 0, detail: {}, data: {} }), false)
})

test('dispose stops forwarding', () => {
  const r = rig({ menu: ['hand:fist'] })
  let ran = 0
  r.os.command('menu', () => { ran++; return true })
  const off = bindHands(r.hands, r.os)
  off()
  r.feed(hold(0, 8, [right(0.7, 0.5, FIST)]))
  assert.equal(ran, 0)
})

test('live bindings (a function) are read at each dispatch', () => {
  let bound = ['hand:fist']
  const r = rig(() => ({ menu: bound }))
  let ran = 0
  r.os.command('menu', () => { ran++; return true })
  bindHands(r.hands, r.os)
  r.feed(hold(0, 8, [right(0.7, 0.5, FIST)]))
  assert.equal(ran, 1)
  r.feed(hold(2000, 8, []))
  bound = []
  r.feed(hold(4000, 8, [right(0.7, 0.5, FIST)]))
  assert.equal(ran, 1, 'unbound live')
})

test('roles follow the dominant hand: a left-handed user\'s left fist is `hand:fist`', () => {
  const run = (dominant: 'left' | 'right') => {
    const r = rig({ main: ['hand:fist'], other: ['offhand:fist'] }, resolveHandsConfig({ hands: { dominant } }))
    const got: string[] = []
    r.os.command('main', () => { got.push('main'); return true })
    r.os.command('other', () => { got.push('other'); return true })
    bindHands(r.hands, r.os)
    r.feed(hold(0, 8, [left(0.3, 0.5, FIST), right(0.7, 0.5, OPEN)]))
    return got
  }
  assert.deepEqual(run('left'), ['main'])
  assert.deepEqual(run('right'), ['other'])
})

test('catch-all on the bus: priority order with exact handlers, single taker, a continuous gesture keeps its owner', () => {
  const r = rig({})
  const log: string[] = []
  r.hands.on('*', (e) => { log.push(`any:${e.trigger}:${e.phase ?? ''}`); return false }, { priority: 5 })
  r.hands.on('hand:pinchDrag', (e) => { log.push(`exact:${e.phase}`); return true }, { priority: 1 })
  r.hands.on('*', (e) => { log.push(`low:${e.phase}`); return true }, { priority: 0 })
  const ev = (phase: 'start' | 'move' | 'end'): HandEvent => ({ trigger: 'hand:pinchDrag', role: 'hand', gesture: 'pinchDrag', hand: null, hands: [null], t: 0, phase, detail: {}, data: {} })
  r.hands.bus.emit(ev('start')); r.hands.bus.emit(ev('move')); r.hands.bus.emit(ev('end'))
  assert.deepEqual(log, ['any:hand:pinchDrag:start', 'exact:start', 'exact:move', 'exact:end'], 'the owner (exact) gets the rest, the others none')
})

test('handMeasures: a threeDrag carries only its ratio; x and y are 0 at every phase', () => {
  const mk = (phase: 'start' | 'move', detail: HandEvent['detail']): HandEvent =>
    ({ trigger: 'hand:threeDrag', role: 'hand', gesture: 'threeDrag', hand: 'right', hands: ['right'], t: 0, detail, data: {}, phase })
  const s = { steps: 0 }
  const start = handMeasures(mk('start', {}), s)
  assert.deepEqual([start.x, start.y, start.ratio], [0, 0, 1])
  assert.deepEqual(handMeasures(mk('move', { ratio: 1.4 }), s), { x: 0, y: 0, ratio: 1.4 })
})
