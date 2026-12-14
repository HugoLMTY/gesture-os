// New tests of the hands library: config section, classifier, roles and the dominant hand, the event bus.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkConfig } from '../src/config.ts'
import {
  DEFAULT_HANDS, checkHandsConfig, classifyPose, createHandBus, createRoles, defaultHandsConfig, resolveHandsConfig, summarizeHand,
} from '../src/hands/index.ts'
import type { HandEvent, HandSummary } from '../src/hands/index.ts'
import { FIST, L_POSE, OPEN, PINCH, POINT, VICTORY, frame, points } from './hands-fixtures.ts'
import type { Shape } from './hands-fixtures.ts'

// ---- config

test('config : the defaults, and every section is there', () => {
  const c = defaultHandsConfig()
  assert.equal(c.dominant, 'auto')
  assert.equal(c.mirror, true)
  assert.equal(c.graceMs, 800)
  assert.deepEqual(Object.keys(c).sort(), ['dominant', 'graceMs', 'holds', 'mirror', 'mediapipe', 'poses', 'view', 'wall'].sort())
  assert.equal(c.mediapipe.modelUrl, 'mediapipe/hand_landmarker.task') // served by the app, not Google
  assert.equal(c.mediapipe.recognizer, false)
  assert.equal(c.mediapipe.delegate, 'auto')
  assert.equal(c.wall.pinchMs, 150)
  assert.equal(c.view.aimTurnX, 0.7)
  assert.notEqual(defaultHandsConfig(), DEFAULT_HANDS, 'a copy: changing it does not change the defaults')
})

test('config : layers override one key at a time; a bad value keeps the default', () => {
  const c = resolveHandsConfig(
    { hands: { dominant: 'left', wall: { grabMs: 500 }, poses: { pinchOn: 0.2 } } },
    { hands: { wall: { thumbsMs: 'long', flickSpeed: -1 }, mediapipe: { delegate: 'TPU', recognizer: true } } },
    null,
    { hands: { graceMs: 1500 } },
  )
  assert.equal(c.dominant, 'left')
  assert.equal(c.wall.grabMs, 500)
  assert.equal(c.poses.pinchOn, 0.2)
  assert.equal(c.wall.thumbsMs, DEFAULT_HANDS.wall.thumbsMs)
  assert.equal(c.wall.flickSpeed, DEFAULT_HANDS.wall.flickSpeed)
  assert.equal(c.mediapipe.delegate, 'auto')
  assert.equal(c.mediapipe.recognizer, true)
  assert.equal(c.graceMs, 1500)
  assert.doesNotThrow(() => resolveHandsConfig(undefined, 42, { hands: 3 }, { hands: { wall: 7 } }))
})

test('config : checkHandsConfig says what is wrong, and clean config says nothing', () => {
  assert.deepEqual(checkHandsConfig(undefined), [])
  assert.deepEqual(checkHandsConfig({}), [])
  assert.deepEqual(checkHandsConfig({ hands: { dominant: 'right', wall: { grabMs: 300 }, mediapipe: { wasmUrl: '/wasm' } } }), [])
  const bad = checkHandsConfig({ hands: { dominant: 'both', wall: { nope: 1, grabMs: 'x' }, poses: { minScore: 3 }, mediapipe: { numHands: 4 }, ghost: {} } })
  assert.equal(bad.length, 6, bad.join('\n'))
  assert.ok(bad.some((m) => m.includes('hands.dominant')))
  assert.ok(bad.some((m) => m.includes('hands.wall.nope')))
  assert.ok(bad.some((m) => m.includes('hands.poses.minScore')))
  assert.ok(bad.some((m) => m.includes('hands.ghost')))
  assert.deepEqual(checkHandsConfig({ hands: 5 }), ['"hands" must be an object'])
})

test('config : the core checkConfig accepts the `hands` key (the section is checked by checkHandsConfig)', () => {
  assert.deepEqual(checkConfig({ hands: { dominant: 'auto' } }), [])
  assert.deepEqual(checkConfig({ hands: {}, panels: {} }), [])
  assert.deepEqual(checkConfig({ handz: {} }), ['unknown key "handz"'])
})

// ---- classifier

const poseOf = (shape: Shape, size = 0.1, aspect = 1) => classifyPose(points(0.5, 0.6, size, shape, aspect), aspect)

test('classifier : the shared poses, from the landmarks only', () => {
  for (const [shape, pose] of [[OPEN, 'open'], [FIST, 'fist'], [PINCH, 'pinch'], [L_POSE, 'L'], [POINT, 'point'], [VICTORY, 'victory'], [{ fingers: ['in', 'in', 'in', 'in'], thumb: 'up' }, 'thumbup']] as [Shape, string][]) {
    const r = poseOf(shape)
    assert.equal(r.pose, pose, pose)
    assert.ok(r.score >= 0.4 && r.score <= 1, `${pose} ${r.score}`)
  }
  assert.equal(poseOf({ fingers: ['out', 'in', 'out', 'in'], thumb: 'in' }).pose, 'other')
})

test('classifier : a pinch is not a fist (the thumb touches the index, which stays out), and not with the other fingers folded', () => {
  assert.equal(poseOf(PINCH).pose, 'pinch')
  // thumb on the index tip but the three other fingers folded: that is a point or an L, not an "OK"
  assert.notEqual(poseOf({ fingers: ['out', 'in', 'in', 'in'], thumb: 'in', pinched: true }).pose, 'pinch')
})

test('classifier : size, place and the picture ratio do not change the pose', () => {
  for (const size of [0.03, 0.1, 0.3]) for (const aspect of [0.75, 1, 16 / 9]) assert.equal(poseOf(VICTORY, size, aspect).pose, 'victory', `${size} ${aspect}`)
})

test('classifier : the thresholds are the config (a stricter pinch is not a pinch any more)', () => {
  const p = points(0.5, 0.6, 0.1, PINCH)
  p[4] = { x: p[8]!.x + 0.03, y: p[8]!.y } // 0.3 of the hand's size away
  assert.equal(classifyPose(p, 1, { ...DEFAULT_HANDS.poses, pinchOn: 0.4 }).pose, 'pinch')
  assert.notEqual(classifyPose(p, 1, { ...DEFAULT_HANDS.poses, pinchOn: 0.2 }).pose, 'pinch')
})

test('classifier : a GestureRecognizer label confirms a pose only when sure, never turns a pinch into something else', () => {
  const fist = points(0.5, 0.6, 0.1, FIST)
  const named = summarizeHand({ points: fist, handedness: null, category: { name: 'Open_Palm', score: 0.9 } }, 1, false)!
  assert.equal(named.pose, 'open', 'a sure label is believed')
  const unsure = summarizeHand({ points: fist, handedness: null, category: { name: 'Open_Palm', score: 0.2 } }, 1, false)!
  assert.equal(unsure.pose, 'fist', 'an unsure one is not')
  const pinch = summarizeHand({ points: points(0.5, 0.6, 0.1, PINCH), handedness: null, category: { name: 'Open_Palm', score: 0.99 } }, 1, false)!
  assert.equal(pinch.pose, 'pinch')
})

test('classifier : mirror flips x only: the same hand seen mirrored or not', () => {
  const h = { points: points(0.3, 0.6, 0.1, OPEN), handedness: null }
  assert.ok(Math.abs(summarizeHand(h, 1, false)!.x + summarizeHand(h, 1, true)!.x - 1) < 1e-9)
})

// ---- roles and the dominant hand

const sum = (x: number, pose: HandSummary['pose'], side: HandSummary['handedness'], y = 0.5): HandSummary => ({ x, y, size: 0.1, pose, score: 0.9, pinch: 1, indexOut: true, handedness: side, depth: null })
const rolesOf = (r: ReturnType<typeof createRoles>, t: number, ...s: (HandSummary | null)[]) => r.assign(s, t, 1)

test('roles : dominant right: the right hand is `hand`, whatever the other does', () => {
  const r = createRoles({ dominant: 'right' })
  assert.deepEqual(rolesOf(r, 0, sum(0.3, 'fist', 'left'), sum(0.7, 'open', 'right')), ['offhand', 'hand'])
  assert.deepEqual(rolesOf(r, 70, sum(0.7, 'open', 'right'), sum(0.3, 'fist', 'left')), ['hand', 'offhand'])
  assert.deepEqual(rolesOf(r, 140, sum(0.3, 'fist', 'left')), ['offhand'], 'alone, a left hand stays the other hand')
})

test('roles : dominant left is the mirror of it', () => {
  const r = createRoles({ dominant: 'left' })
  assert.deepEqual(rolesOf(r, 0, sum(0.3, 'open', 'left'), sum(0.7, 'open', 'right')), ['hand', 'offhand'])
})

test('roles : auto: the first hand that pinches, folds a fist or makes an L becomes `hand`, and stays', () => {
  const r = createRoles({ dominant: 'auto', graceMs: 800 })
  // two open hands: nobody acted yet, the pair is stable all the same
  const first = rolesOf(r, 0, sum(0.3, 'open', 'left'), sum(0.7, 'open', 'right'))
  assert.equal(first.length, 2)
  assert.notEqual(first[0], first[1])
  // the left hand makes a fist: it is the main hand now
  assert.deepEqual(rolesOf(r, 70, sum(0.3, 'fist', 'left'), sum(0.7, 'open', 'right')), ['hand', 'offhand'])
  // the right hand pinches too: the left stays main
  assert.deepEqual(rolesOf(r, 140, sum(0.3, 'fist', 'left'), sum(0.7, 'pinch', 'right')), ['hand', 'offhand'])
  assert.deepEqual(rolesOf(r, 210, sum(0.7, 'pinch', 'right'), sum(0.3, 'open', 'left')), ['offhand', 'hand'], 'the order of the detector does not matter')
})

test('roles : auto: an L elects too, and a right hand that acts first becomes main', () => {
  const r = createRoles({ dominant: 'auto' })
  assert.deepEqual(rolesOf(r, 0, sum(0.7, 'L', 'right'), sum(0.3, 'open', 'left')), ['hand', 'offhand'])
})

test('roles : auto: the main hand is kept through a short loss (grace), and released after it', () => {
  const r = createRoles({ dominant: 'auto', graceMs: 800 })
  rolesOf(r, 0, sum(0.3, 'fist', 'left'), sum(0.7, 'open', 'right'))
  assert.deepEqual(rolesOf(r, 300, sum(0.7, 'open', 'right')), ['offhand'], 'the left hand is lost for a moment: the right one does not become main')
  assert.deepEqual(rolesOf(r, 500, sum(0.3, 'open', 'left'), sum(0.7, 'open', 'right')), ['hand', 'offhand'], 'the left is back: main again')
  // lost for longer than the grace: the right hand, alone and acting, is elected
  assert.deepEqual(rolesOf(r, 600, sum(0.7, 'pinch', 'right')), ['offhand'], 'still within the grace')
  assert.deepEqual(rolesOf(r, 1500, sum(0.7, 'pinch', 'right')), ['hand'], 'after the grace the right hand takes over')
})

test('roles : the setter changes the rule at runtime, and `reset` forgets the election', () => {
  const r = createRoles({ dominant: 'auto' })
  rolesOf(r, 0, sum(0.3, 'fist', 'left'), sum(0.7, 'open', 'right'))
  r.dominant = 'right'
  assert.deepEqual(rolesOf(r, 70, sum(0.3, 'fist', 'left'), sum(0.7, 'open', 'right')), ['offhand', 'hand'])
  r.dominant = 'auto'
  r.reset()
  assert.deepEqual(rolesOf(r, 140, sum(0.3, 'open', 'left'), sum(0.7, 'pinch', 'right')), ['offhand', 'hand'])
})

test('roles : a source that does not know the side (null) still gets one main hand', () => {
  const r = createRoles({ dominant: 'right' })
  const roles = rolesOf(r, 0, sum(0.3, 'open', null), sum(0.7, 'open', null))
  assert.equal(roles.filter((x) => x === 'hand').length, 1)
})

// ---- the bus

const ev = (trigger: string, extra: Partial<HandEvent> = {}): HandEvent => {
  const [origin, gesture] = trigger.split(':') as [string, string]
  return { trigger, role: origin as HandEvent['role'], gesture, hand: 'right', hands: ['right'], t: 0, detail: {}, data: {}, ...extra }
}

test('bus : the first handler (by priority) that returns true takes a discrete event', () => {
  const bus = createHandBus()
  const seen: string[] = []
  bus.on('hand:pinch', () => { seen.push('low') ; return true })
  bus.on('hand:pinch', () => { seen.push('high'); return false }, { priority: 5 })
  bus.on('hand:pinch', () => { seen.push('top'); return true }, { priority: 9 })
  assert.equal(bus.emit(ev('hand:pinch')), true)
  assert.deepEqual(seen, ['top'])
  assert.equal(bus.emit(ev('hand:fist')), false, 'nobody listens')
})

test('bus : `when.hand` filters by side', () => {
  const bus = createHandBus()
  const seen: string[] = []
  bus.on('hand:pinch', () => { seen.push('left'); return true }, { when: { hand: 'left' } })
  bus.on('hand:pinch', () => { seen.push('any'); return true })
  bus.emit(ev('hand:pinch', { hand: 'right', hands: ['right'] }))
  bus.emit(ev('hand:pinch', { hand: 'left', hands: ['left'] }))
  assert.deepEqual(seen, ['any', 'left'])
})

test('bus : a continuous gesture belongs to its first taker from start to end; `cancelAll` ends it cancelled', () => {
  const bus = createHandBus()
  const a: string[] = []
  const b: string[] = []
  bus.on('hand:pinchDrag', (e) => { a.push(`${e.phase}${e.cancelled ? '!' : ''}`); return true }, { id: 'a' })
  bus.on('hand:pinchDrag', (e) => { b.push(e.phase!); return true }, { id: 'b' })
  bus.emit(ev('hand:pinchDrag', { phase: 'start' }))
  assert.equal(bus.owners['hand:pinchDrag'], 'a')
  bus.emit(ev('hand:pinchDrag', { phase: 'move' }))
  bus.cancelAll(5)
  assert.deepEqual(a, ['start', 'move', 'end!'])
  assert.deepEqual(b, [])
  assert.equal(bus.owners['hand:pinchDrag'], undefined)
  bus.emit(ev('hand:pinchDrag', { phase: 'start' }))
  bus.emit(ev('hand:pinchDrag', { phase: 'end' }))
  assert.deepEqual(a.slice(3), ['start', 'end'])
})

test('bus : unsubscribe, describe, and a handler that throws does not stop the others', () => {
  const bus = createHandBus()
  const real = console.error
  console.error = () => {}
  try {
    const off = bus.on('hands:spread', () => { throw new Error('boom') }, { id: 'x', label: 'broken', priority: 3 })
    let got = 0
    bus.on('hands:spread', () => { got++; return true })
    assert.equal(bus.emit(ev('hands:spread', { role: 'hands' })), true)
    assert.equal(got, 1)
    assert.deepEqual(bus.describe().map((d) => d.id), ['x'], 'only handlers with an id or a label are described')
    off()
    assert.equal(bus.describe().length, 0)
  } finally { console.error = real }
})

test('frame helper : frames are mirrored for the user (a right-hand x of 0.8 is x 0.2 in the picture)', () => {
  const f = frame(0, [{ x: 0.8, y: 0.5, shape: OPEN, side: 'right' }])
  assert.ok(f.hands[0]!.points[0]!.x < 0.3)
})
