// The whole pipeline: frames in `createHands`, events out. Roles, poses, holds, the wall recognizer (HomeSku), the view
// recognizer (Teardown) and the viewfinder that drives a virtual pointer.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGestures } from '../src/gestures.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import type { VirtualPointer } from '../src/virtual.ts'
import { createHands, resolveHandsConfig } from '../src/hands/index.ts'
import type { HandEvent, HandFrame } from '../src/hands/index.ts'
import { DT, FIST, L_POSE, OPEN, PINCH, VICTORY, aiming, frame, hold, teardownHand } from './hands-fixtures.ts'
import type { Placed } from './hands-fixtures.ts'

function rig(config = resolveHandsConfig()) {
  const hands = createHands({ config })
  const events: HandEvent[] = []
  const watch = (...triggers: string[]) => { for (const t of triggers) hands.on(t, (e) => { events.push(e); return true }) }
  const feed = (frames: HandFrame[]) => frames.forEach((f) => hands.push(f))
  return { hands, events, watch, feed }
}
const names = (events: HandEvent[]) => events.map((e) => (e.phase ? `${e.trigger}/${e.phase}` : e.trigger))
const right = (x: number, y: number, shape = OPEN, extra: Partial<Placed> = {}): Placed => ({ x, y, shape, side: 'right', ...extra })
const left = (x: number, y: number, shape = OPEN, extra: Partial<Placed> = {}): Placed => ({ x, y, shape, side: 'left', ...extra })

// ---- poses and roles

test('poses : the current pose of each role, the same classifier for every hand', () => {
  const r = rig()
  r.feed(hold(0, 6, [right(0.7, 0.5, FIST), left(0.3, 0.5, OPEN)]))
  const p = r.hands.poses()
  assert.equal(p.hand?.pose, 'fist', 'the hand that folded a fist is the main hand')
  assert.equal(p.hand?.handedness, 'right')
  assert.equal(p.offhand?.pose, 'open')
  assert.equal(p.offhand?.handedness, 'left')
  assert.ok(p.hand!.since > 0)
  r.feed(hold(1000, 8, []))
  assert.equal(r.hands.pose('hand'), null)
})

test('poses : entering a pose emits `<role>:<pose>` once, a held pose emits `<role>:<pose>Hold` once', () => {
  const r = rig()
  r.watch('hand:fist', 'hand:fistHold', 'offhand:open')
  r.feed(hold(0, 40, [right(0.7, 0.5, FIST), left(0.3, 0.5, OPEN)]))
  assert.deepEqual(names(r.events).filter((n) => n !== 'offhand:open'), ['hand:fist', 'hand:fistHold'])
  assert.equal(r.events.filter((e) => e.trigger === 'offhand:open').length, 1)
  const fist = r.events.find((e) => e.trigger === 'hand:fist')!
  assert.equal(fist.hand, 'right')
  assert.equal(fist.role, 'hand')
  assert.deepEqual(fist.hands, ['right'])
})

test('dominant right: events say `hand` for the right hand and `offhand` for the left, whatever fires first', () => {
  const r = rig(resolveHandsConfig({ hands: { dominant: 'right' } }))
  r.watch('hand:fist', 'offhand:fist')
  r.feed(hold(0, 8, [left(0.3, 0.5, FIST), right(0.7, 0.5, OPEN)]))
  assert.deepEqual(names(r.events), ['offhand:fist'])
  assert.equal(r.events[0]!.hand, 'left')
})

test('dominant left, and the runtime setter', () => {
  const r = rig(resolveHandsConfig({ hands: { dominant: 'left' } }))
  r.watch('hand:fist', 'offhand:fist')
  r.feed(hold(0, 8, [left(0.3, 0.5, FIST), right(0.7, 0.5, FIST)]))
  assert.deepEqual(names(r.events).sort(), ['hand:fist', 'offhand:fist'])
  assert.equal(r.events.find((e) => e.trigger === 'hand:fist')!.hand, 'left')
  assert.equal(r.hands.dominant, 'left')
  r.hands.dominant = 'right'
  assert.equal(r.hands.dominant, 'right')
  r.feed(hold(2000, 6, [left(0.3, 0.5, FIST), right(0.7, 0.5, FIST)]))
  assert.equal(r.hands.pose('hand')?.handedness, 'right')
  assert.equal(r.hands.pose('offhand')?.handedness, 'left')
})

test('dominant auto: the first hand that acts is main, the other stays the offhand even when it acts too', () => {
  const r = rig()
  r.feed(hold(0, 6, [left(0.3, 0.5, OPEN), right(0.7, 0.5, OPEN)]))
  r.feed(hold(500, 6, [left(0.3, 0.5, FIST), right(0.7, 0.5, OPEN)]))
  assert.equal(r.hands.pose('hand')?.handedness, 'left')
  r.feed(hold(1000, 6, [left(0.3, 0.5, FIST), right(0.7, 0.5, FIST)]))
  assert.equal(r.hands.pose('hand')?.handedness, 'left', 'sticky')
  assert.equal(r.hands.pose('offhand')?.handedness, 'right')
})

test('dominant auto: a short loss keeps the role, a long one gives it up', () => {
  const r = rig()
  r.feed(hold(0, 6, [left(0.3, 0.5, FIST), right(0.7, 0.5, OPEN)]))
  r.feed(hold(500, 3, [right(0.7, 0.5, OPEN)])) // the left hand blinks out for 200 ms
  assert.equal(r.hands.pose('hand'), null)
  r.feed(hold(800, 4, [left(0.3, 0.5, OPEN), right(0.7, 0.5, OPEN)]))
  assert.equal(r.hands.pose('hand')?.handedness, 'left')
  r.feed(hold(3000, 8, [right(0.7, 0.5, PINCH)])) // gone for good
  assert.equal(r.hands.pose('hand')?.handedness, 'right')
})

test('a source with no handedness still gives one main hand and keeps working', () => {
  const r = rig()
  r.watch('hand:fist')
  r.feed(hold(0, 8, [{ x: 0.4, y: 0.5, shape: FIST }]))
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0]!.hand, null)
})

// ---- the wall recognizer (HomeSku)

const PINCH_MS = 150

test('wall : a quick pinch is `hand:pinch` with where it was taken; a long one is `hand:pinchHold` and no pinch', () => {
  const r = rig()
  r.hands.use('wall')
  r.watch('hand:pinch', 'hand:pinchHold')
  r.feed([...hold(0, 6, [right(0.5, 0.5, OPEN)]), ...hold(400, 4, [right(0.5, 0.5, PINCH)]), ...hold(700, 6, [right(0.5, 0.5, OPEN)])])
  assert.deepEqual(names(r.events), ['hand:pinch'])
  assert.ok(Math.abs(r.events[0]!.x! - 0.5) < 0.05)
  r.events.length = 0
  r.feed([...hold(2000, 6, [right(0.5, 0.5, OPEN)]), ...hold(2400, 20, [right(0.5, 0.5, PINCH)]), ...hold(4000, 6, [right(0.5, 0.5, OPEN)])])
  assert.deepEqual(names(r.events), ['hand:pinchHold'])
  assert.ok(PINCH_MS < 600)
})

test('wall : the same under `offhand:` when the other hand does it', () => {
  const r = rig(resolveHandsConfig({ hands: { dominant: 'right' } }))
  r.hands.use('wall')
  r.watch('hand:pinch', 'offhand:pinch')
  r.feed([...hold(0, 6, [right(0.7, 0.5, OPEN), left(0.3, 0.5, OPEN)]), ...hold(400, 4, [right(0.7, 0.5, OPEN), left(0.3, 0.5, PINCH)]), ...hold(700, 6, [right(0.7, 0.5, OPEN), left(0.3, 0.5, OPEN)])])
  assert.deepEqual(names(r.events), ['offhand:pinch'])
  assert.equal(r.events[0]!.hand, 'left')
})

test('wall : a fist held still grabs, drags, and a flick to the left changes page (`hand:flick`)', () => {
  const r = rig()
  r.hands.use('wall')
  r.watch('hand:fistDrag', 'hand:flick')
  const grab = hold(0, 7, [right(0.7, 0.5, FIST)])
  const go = Array.from({ length: 6 }, (_, i) => frame(500 + i * DT, [right(0.7 - 0.12 * (i + 1), 0.5, FIST)]))
  r.feed([...hold(-400, 6, [right(0.7, 0.5, OPEN)]), ...grab, ...go, ...hold(1100, 8, [right(0.1, 0.5, OPEN)])])
  const n = names(r.events)
  assert.ok(n.includes('hand:fistDrag/start'), n.join())
  assert.ok(n.includes('hand:flick'))
  assert.equal(n.at(-1) === 'hand:fistDrag/end' || n.includes('hand:fistDrag/end'), true)
  const flick = r.events.find((e) => e.trigger === 'hand:flick')!
  assert.deepEqual([flick.detail.direction, flick.detail.page], ['left', 'next'])
  assert.equal(flick.hand, 'right')
})

test('wall : a V held still and a thumbs-up held still are `hand:victoryHold` and `hand:thumbupHold`', () => {
  const r = rig()
  r.hands.use('wall')
  r.watch('hand:victoryHold', 'hand:thumbupHold')
  r.feed(hold(0, 40, [right(0.5, 0.5, VICTORY)]))
  r.feed(hold(3000, 6, []))
  r.feed(hold(4000, 40, [right(0.5, 0.5, { fingers: ['in', 'in', 'in', 'in'], thumb: 'up' })]))
  assert.deepEqual(names(r.events), ['hand:victoryHold', 'hand:thumbupHold'])
})

test('wall : a fist closed and opened in place is `hand:grabTap`, held still it is `hand:grabHold`, two fists held are `hands:fistsHold`', () => {
  const r = rig(resolveHandsConfig({ hands: { dominant: 'right' } }))
  r.hands.use('wall')
  r.watch('hand:grabTap', 'hand:grabHold', 'offhand:grabTap', 'offhand:grabHold', 'hands:fistsHold')
  r.feed([...hold(0, 6, [right(0.5, 0.4, OPEN)]), ...hold(400, 3, [right(0.5, 0.4, FIST)]), ...hold(600, 8, [right(0.5, 0.4, OPEN)])])
  assert.deepEqual(names(r.events), ['hand:grabTap'])
  // where the fist closed, which is where the hand still is
  const at = r.hands.pose('hand')!
  assert.ok(Math.abs(r.events[0]!.x! - at.x) < 0.01 && Math.abs(r.events[0]!.y! - at.y) < 0.01)
  assert.equal(r.events[0]!.hand, 'right')
  r.events.length = 0
  // held still: the secondary click, once, and no click when the fist opens
  r.feed([...hold(2000, 6, [right(0.5, 0.4, OPEN)]), ...hold(2400, 24, [right(0.5, 0.4, FIST)]), ...hold(4100, 8, [right(0.5, 0.4, OPEN)])])
  assert.deepEqual(names(r.events), ['hand:grabHold'])
  r.events.length = 0
  // the other hand does it: the same under `offhand:`
  r.feed([...hold(6000, 6, [right(0.7, 0.5, OPEN), left(0.3, 0.5, OPEN)]), ...hold(6400, 3, [right(0.7, 0.5, OPEN), left(0.3, 0.5, FIST)]), ...hold(6600, 8, [right(0.7, 0.5, OPEN), left(0.3, 0.5, OPEN)])])
  assert.deepEqual(names(r.events), ['offhand:grabTap'])
  r.events.length = 0
  // both hands close and hold: one event for the two, at the middle
  r.feed([...hold(9000, 6, [right(0.7, 0.5, OPEN), left(0.3, 0.5, OPEN)]), ...hold(9400, 24, [right(0.7, 0.5, FIST), left(0.3, 0.5, FIST)]), ...hold(11100, 8, [right(0.7, 0.5, OPEN), left(0.3, 0.5, OPEN)])])
  assert.deepEqual(names(r.events), ['hands:fistsHold'])
  const both = r.events[0]!
  assert.deepEqual([both.role, both.gesture, [...both.hands].sort()], ['hands', 'fistsHold', ['left', 'right']])
  const a = r.hands.pose('hand')!, b = r.hands.pose('offhand')!
  assert.ok(Math.abs(both.x! - (a.x + b.x) / 2) < 0.01 && Math.abs(both.y! - (a.y + b.y) / 2) < 0.01)
})

test('wall : thresholds come from the config (a longer V hold is not reached in the same time)', () => {
  const r = rig(resolveHandsConfig({ hands: { wall: { victoryMs: 5000 } } }))
  r.hands.use('wall')
  r.watch('hand:victoryHold')
  r.feed(hold(0, 40, [right(0.5, 0.5, VICTORY)]))
  assert.equal(r.events.length, 0)
})

test('a recognizer is off until the app enables it, and `use` returns the way to turn it off', () => {
  const r = rig()
  r.watch('hand:pinch')
  const feed = () => r.feed([...hold(0, 6, [right(0.5, 0.5, OPEN)]), ...hold(400, 4, [right(0.5, 0.5, PINCH)]), ...hold(700, 6, [right(0.5, 0.5, OPEN)])])
  feed()
  assert.equal(r.events.length, 0, 'off by default')
  const off = r.hands.use('wall')
  r.feed(hold(5000, 6, [right(0.5, 0.5, OPEN)]))
  r.feed(hold(5400, 4, [right(0.5, 0.5, PINCH)]))
  r.feed(hold(5700, 6, [right(0.5, 0.5, OPEN)]))
  assert.equal(r.events.length, 1)
  off()
  assert.equal(r.hands.wall('hand'), null)
})

test('events: priority and a single taker; `when.hand` picks a side', () => {
  const r = rig(resolveHandsConfig({ hands: { dominant: 'right' } }))
  const seen: string[] = []
  r.hands.on('hand:fist', () => { seen.push('low'); return true })
  r.hands.on('hand:fist', () => { seen.push('high'); return true }, { priority: 2 })
  r.hands.on('hand:fist', () => { seen.push('left-only'); return true }, { priority: 9, when: { hand: 'left' } })
  r.feed(hold(0, 8, [right(0.7, 0.5, FIST)]))
  assert.deepEqual(seen, ['high'])
})

// ---- the view recognizer (Teardown), as events

const td = (x: number, y: number, pose: Parameters<typeof teardownHand>[2]): HandFrame['hands'][number] => ({ points: teardownHand(x, y, pose), handedness: 'right' })
const raw = (t: number, ...hs: HandFrame['hands']): HandFrame => ({ t, aspect: 1, mirror: false, hands: hs })

test('view : a pinch dragged is `hand:pinchDrag` start / move / end with dx and dy', () => {
  const r = rig()
  r.hands.use('view')
  r.watch('hand:pinchDrag')
  const fs = [...Array.from({ length: 4 }, (_, i) => raw(50 * i, td(0.4, 0.5, 'pinch'))), ...Array.from({ length: 12 }, (_, i) => raw(200 + 50 * i, td(0.4 + 0.02 * (i + 1), 0.5, 'pinch'))), ...Array.from({ length: 6 }, (_, i) => raw(800 + 50 * i, td(0.64, 0.5, 'open')))]
  r.feed(fs)
  const n = names(r.events)
  assert.equal(n[0], 'hand:pinchDrag/start')
  assert.equal(n.at(-1), 'hand:pinchDrag/end')
  const moves = r.events.filter((e) => e.phase === 'move')
  assert.ok(moves.length > 3)
  assert.ok((moves.at(-1)!.detail.dx as number) !== undefined)
  assert.ok(moves.reduce((s, e) => s + (e.detail.dx as number), 0) > 0, 'to the right')
})

test('view : two open hands held still are `hands:still`; moving apart they are `hands:spread` (start, ds growing, end)', () => {
  const r = rig()
  r.hands.use('view')
  r.watch('hands:spread', 'hands:still')
  const two = (gap: number, t: number) => raw(t, { ...td(0.5 - gap, 0.5, 'open'), handedness: 'left' }, td(0.5 + gap, 0.5, 'open'))
  r.feed(Array.from({ length: 30 }, (_, i) => two(0.12, i * 50)))
  assert.deepEqual(names(r.events), ['hands:still'])
  assert.equal(r.events[0]!.role, 'hands')
  r.events.length = 0
  r.feed(Array.from({ length: 30 }, (_, i) => two(0.12 + 0.01 * (i + 1), 1500 + i * 50)))
  const spread = r.events.filter((e) => e.trigger === 'hands:spread')
  assert.equal(spread[0]!.phase, 'start')
  assert.deepEqual(spread[0]!.hands.slice().sort(), ['left', 'right'])
  const ds = spread.filter((e) => e.phase === 'move').map((e) => e.detail.ds as number)
  assert.ok(ds.length > 10 && ds.at(-1)! > ds[1]!, `ds ${ds.at(-1)}`)
})

test('view : two fists pulled apart are `hands:grab` with a scale', () => {
  const r = rig()
  r.hands.use('view')
  r.watch('hands:grab')
  const two = (gap: number, t: number) => raw(t, td(0.5 - gap, 0.5, 'fist'), td(0.5 + gap, 0.5, 'fist'))
  r.feed([...Array.from({ length: 12 }, (_, i) => two(0.12, i * 50)), ...Array.from({ length: 12 }, (_, i) => two(0.12 + 0.015 * (i + 1), 600 + i * 50))])
  const grabs = r.events.filter((e) => e.trigger === 'hands:grab')
  assert.ok(grabs.some((e) => e.phase === 'start'), names(r.events).join())
  assert.ok(grabs.some((e) => e.phase === 'move' && typeof e.detail.scale === 'number'))
})

test('view : a mode the app does not take is not read (`modes`)', () => {
  const r = rig()
  r.hands.use('view', { modes: ['rotate'] })
  r.watch('hands:grab', 'hand:pinchDrag')
  const two = (gap: number, t: number) => raw(t, td(0.5 - gap, 0.5, 'fist'), td(0.5 + gap, 0.5, 'fist'))
  r.feed([...Array.from({ length: 12 }, (_, i) => two(0.12, i * 50)), ...Array.from({ length: 12 }, (_, i) => two(0.12 + 0.015 * (i + 1), 600 + i * 50))])
  assert.equal(r.events.filter((e) => e.trigger === 'hands:grab').length, 0)
})

test('view : the spread and the still are two modes: an app that takes one never gets the other', () => {
  const two = (gap: number, t: number) => raw(t, { ...td(0.5 - gap, 0.5, 'open'), handedness: 'left' }, td(0.5 + gap, 0.5, 'open'))
  const calm = Array.from({ length: 30 }, (_, i) => two(0.12, i * 50))
  const apart = Array.from({ length: 30 }, (_, i) => two(0.12 + 0.01 * (i + 1), 1500 + i * 50))
  // the spread alone: two open hands held still say nothing, and the spread still reads, in and out
  const a = rig()
  a.hands.use('view', { modes: ['explode'] })
  a.watch('hands:spread', 'hands:still')
  a.feed(calm)
  assert.deepEqual(names(a.events), [])
  a.feed(apart)
  const ds = a.events.filter((e) => e.trigger === 'hands:spread' && e.phase === 'move').map((e) => e.detail.ds as number)
  assert.ok(ds.length > 10 && ds.at(-1)! > ds[1]! && ds.at(-1)! > 0, `ds ${ds.at(-1)}`)
  assert.ok(a.events.every((e) => e.trigger === 'hands:spread'))
  a.events.length = 0
  a.feed(Array.from({ length: 30 }, (_, i) => two(0.42 - 0.01 * (i + 1), 3200 + i * 50)))
  const back = a.events.filter((e) => e.trigger === 'hands:spread' && e.phase === 'move').map((e) => e.detail.ds as number)
  assert.ok(back.length > 10 && back.at(-1)! < back[1]!, `ds ${back.at(-1)}`)
  // the still alone: hands moving apart say nothing
  const b = rig()
  b.hands.use('view', { modes: ['reset'] })
  b.watch('hands:spread', 'hands:still')
  b.feed(calm)
  assert.deepEqual(names(b.events), ['hands:still'])
  b.feed(apart)
  assert.ok(b.events.every((e) => e.trigger === 'hands:still'))
})

test('cancel ends a continuous gesture in progress as cancelled', () => {
  const r = rig()
  r.hands.use('view')
  r.watch('hand:pinchDrag')
  r.feed([...Array.from({ length: 4 }, (_, i) => raw(50 * i, td(0.4, 0.5, 'pinch'))), ...Array.from({ length: 8 }, (_, i) => raw(200 + 50 * i, td(0.4 + 0.02 * (i + 1), 0.5, 'pinch')))])
  r.hands.cancel()
  const end = r.events.at(-1)!
  assert.equal(end.phase, 'end')
  assert.equal(end.cancelled, true)
})

// ---- the viewfinder: a virtual pointer

test('viewfinder : the L hand moves the virtual pointer; the lowered index is a real `tap`', () => {
  let now = 0
  const g = createGestures({ now: () => now })
  const taps: { x: number; y: number }[] = []
  g.on('tap', (e) => { taps.push({ x: e.x, y: e.y }); return true })
  const pointer = createVirtualPointer(g, { now: () => now })
  const hands = createHands({ pointer, screen: () => ({ width: 1000, height: 800 }) })
  hands.use('finder')
  const play = (hs: HandFrame['hands'], n: number) => { for (let i = 0; i < n; i++) { now += 50; hands.push(raw(now, ...hs)) } }
  const L = { points: aiming(teardownHand(0.5, 0.5, 'L')), handedness: 'right' as const }
  play([L], 10)
  assert.equal(hands.finder.active, true)
  assert.ok(Math.abs(pointer.x - 500) < 40 && Math.abs(pointer.y - 400) < 40, `${pointer.x},${pointer.y}`)
  // turn the hand: the pointer follows
  play([{ points: aiming(teardownHand(0.5, 0.5, 'L'), 10, 0), handedness: 'right' }], 20)
  assert.ok(pointer.x > 520, `x ${pointer.x}`)
  assert.equal(taps.length, 0, 'moving is not tapping')
  // lower the index: one tap, where it aimed
  const aimedAt = { x: pointer.x, y: pointer.y }
  play([{ points: aiming(teardownHand(0.5, 0.5, 'Ldown'), 10, 0), handedness: 'right' }], 6)
  assert.equal(taps.length, 1)
  assert.ok(Math.abs(taps[0]!.x - aimedAt.x) < 15 && Math.abs(taps[0]!.y - aimedAt.y) < 15, JSON.stringify([taps[0], aimedAt]))
  assert.equal(pointer.isDown, false)
  // the index back up, then down again: a second tap
  play([{ points: aiming(teardownHand(0.5, 0.5, 'L'), 10, 0), handedness: 'right' }], 8)
  play([{ points: aiming(teardownHand(0.5, 0.5, 'Ldown'), 10, 0), handedness: 'right' }], 6)
  assert.equal(taps.length, 2)
  // the hand leaves: the viewfinder ends
  play([], 40)
  assert.equal(hands.finder.active, false)
  g.destroy()
})

test('viewfinder : two fingers click with Shift held (deselect)', () => {
  let now = 0
  const g = createGestures({ now: () => now })
  const mods: boolean[] = []
  g.on('tap', (e) => { mods.push(e.mods.shift); return true })
  const hands = createHands({ pointer: createVirtualPointer(g, { now: () => now }), screen: () => ({ width: 1000, height: 1000 }) })
  hands.use('finder')
  const play = (pose: Parameters<typeof teardownHand>[2], n: number) => { for (let i = 0; i < n; i++) { now += 50; hands.push(raw(now, { points: aiming(teardownHand(0.5, 0.5, pose)), handedness: 'right' })) } }
  play('L2', 8)
  play('Ldown', 4)
  assert.deepEqual(mods, [true])
})

test('viewfinder : with no pointer given, nothing breaks and the state still tells where it aims', () => {
  const hands = createHands()
  hands.use('finder')
  for (let i = 0; i < 10; i++) hands.push(raw(i * 50, { points: aiming(teardownHand(0.5, 0.5, 'L')), handedness: 'right' }))
  assert.equal(hands.finder.active, true)
})

test('viewfinder : whatever stops it makes the pointer leave', () => {
  const calls: string[] = []
  const pointer: VirtualPointer = {
    move: () => {}, down: () => {}, up: () => {}, cancel: () => calls.push('cancel'), leave: () => calls.push('leave'),
    x: 0, y: 0, isDown: false,
  }
  const L = { points: aiming(teardownHand(0.5, 0.5, 'L')), handedness: 'right' as const }
  let t = 0
  const rig = () => {
    const hands = createHands({ pointer, screen: () => ({ width: 1000, height: 800 }) })
    const off = hands.use('finder')
    const aim = () => { for (let i = 0; i < 10; i++) hands.push(raw((t += 50), L)) }
    aim()
    calls.length = 0
    return { hands, off, aim }
  }
  const lost = rig()
  for (let i = 0; i < 40; i++) lost.hands.push(raw((t += 50)))
  assert.deepEqual(calls, ['leave'])
  rig().hands.cancel()
  assert.deepEqual(calls, ['leave'])
  rig().hands.destroy()
  assert.deepEqual(calls, ['leave'])
  rig().off()
  assert.deepEqual(calls, ['leave'])
  const replaced = rig()
  replaced.hands.use('finder')
  assert.deepEqual(calls, ['leave'])
  const source = rig()
  let status: (s: string) => void = () => {}
  source.hands.attach({ onFrame: () => () => {}, onStatus: (fn: (s: string) => void) => { status = fn; return () => {} } } as never)
  status('error')
  assert.deepEqual(calls, ['leave'])
  const view = createHands({ pointer })
  view.use('view', { modes: ['aim'] })
  for (let i = 0; i < 10; i++) view.push(raw((t += 50), L))
  calls.length = 0
  view.use('view', { modes: ['aim'] })
  assert.deepEqual(calls, ['leave'])
})

test('destroy : a destroyed hands object ignores frames', () => {
  const r = rig()
  r.watch('hand:fist')
  r.hands.destroy()
  r.feed(hold(0, 10, [right(0.5, 0.5, FIST)]))
  assert.equal(r.events.length, 0)
})
