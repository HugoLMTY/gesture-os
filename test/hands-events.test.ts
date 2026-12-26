// The typed maps of `events.ts` against real events: every gesture the drawn hands can produce is emitted, and what it
// carries stays within what its type declares. The tables below cannot drift from the types (the compiler wants every
// gesture and every declared field).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHands, resolveHandsConfig } from '../src/hands/index.ts'
import type { BothHandsGestures, HandEvent, HandFrame, HandGestures, Hands } from '../src/hands/index.ts'
import type { Pt } from '../src/hands/view.ts'
import { DT, FIST, L_POSE, OPEN, PINCH, POINT, VICTORY, frame, hold, teardownHand } from './hands-fixtures.ts'
import type { Placed, Shape } from './hands-fixtures.ts'

type All = HandGestures & BothHandsGestures
type Keys<T> = T extends unknown ? keyof T : never
type Present<T, K extends PropertyKey> = T extends unknown ? (K extends keyof T ? ([T[K & keyof T]] extends [never] ? never : K) : never) : never
type Fields<T> = Record<Present<T, Keys<T>>, true>
type Declared<S> = S extends { phases: infer P } ? { [K in keyof P]: Fields<P[K]> } : S extends { detail: infer D } ? Fields<D> : never
type At<S> = S extends { at: infer A } ? ([A] extends [true] ? 'always' : [A] extends [false] ? 'never' : 'sometimes') : never

const none = {}
const drag = { start: none, move: { dx: true, dy: true, axis: true, offset: true, steps: true }, end: { committed: true } } as const
const DETAIL: { [G in keyof All]: Declared<All[G]> } = {
  fist: { score: true }, open: { score: true }, L: { score: true }, point: { score: true }, thumbup: { score: true }, victory: { score: true },
  fistHold: none, openHold: none, LHold: none, pointHold: none,
  pinch: none, pinchHold: none, grabTap: none, grabHold: none, thumbupHold: none, victoryHold: none,
  flick: { direction: true, page: true },
  pinchDrag: drag, fistDrag: drag,
  threeDrag: { start: none, move: { ratio: true }, end: none },
  dial: { start: none, move: { at: true }, end: none },
  grab: { start: none, move: { grip: true, from: true, to: true, scale: true, turn: true }, end: none },
  spread: { start: none, move: { ds: true }, end: none },
  still: none, count: { n: true }, fistsHold: none,
}
const AT: { [G in keyof All]: At<All[G]> } = {
  fist: 'always', open: 'always', L: 'always', point: 'always', thumbup: 'always', victory: 'always',
  fistHold: 'always', openHold: 'always', LHold: 'always', pointHold: 'always',
  pinch: 'always', pinchHold: 'always', grabTap: 'always', grabHold: 'always', thumbupHold: 'always', victoryHold: 'always', flick: 'always',
  pinchDrag: 'sometimes', fistDrag: 'sometimes', threeDrag: 'never', dial: 'never',
  grab: 'never', spread: 'never', still: 'never', count: 'never', fistsHold: 'always',
}

const events: HandEvent[] = []
function rig(use: (h: Hands) => void, config = resolveHandsConfig({ hands: { dominant: 'right' } })) {
  const hands = createHands({ config })
  use(hands)
  hands.on('*', (e) => { events.push(e); return true })
  return { hands, feed: (fs: HandFrame[]) => fs.forEach((f) => hands.push(f)) }
}
const right = (x: number, y: number, shape: Shape = OPEN): Placed => ({ x, y, shape, side: 'right' })
const left = (x: number, y: number, shape: Shape = OPEN): Placed => ({ x, y, shape, side: 'left' })
const THUMB: Shape = { fingers: ['in', 'in', 'in', 'in'], thumb: 'up' }

function poses(): void {
  for (const shape of [OPEN, FIST, L_POSE, POINT, VICTORY, THUMB]) rig(() => {}).feed(hold(0, 30, [right(0.5, 0.5, shape)]))
}

function wall(): void {
  const r = rig((h) => h.use('wall'))
  r.feed([...hold(0, 6, [right(0.5, 0.5)]), ...hold(400, 4, [right(0.5, 0.5, PINCH)]), ...hold(700, 6, [right(0.5, 0.5)])])
  r.feed([...hold(2000, 6, [right(0.5, 0.5)]), ...hold(2400, 20, [right(0.5, 0.5, PINCH)]), ...hold(4000, 6, [right(0.5, 0.5)])])
  r.feed([...hold(6000, 6, [right(0.5, 0.4)]), ...hold(6400, 3, [right(0.5, 0.4, FIST)]), ...hold(6600, 8, [right(0.5, 0.4)])])
  r.feed([...hold(8000, 6, [right(0.5, 0.4)]), ...hold(8400, 24, [right(0.5, 0.4, FIST)]), ...hold(10100, 8, [right(0.5, 0.4)])])
  r.feed([...hold(12000, 6, [right(0.7, 0.5), left(0.3, 0.5)]), ...hold(12400, 24, [right(0.7, 0.5, FIST), left(0.3, 0.5, FIST)]), ...hold(14100, 8, [right(0.7, 0.5), left(0.3, 0.5)])])
  // a fist that drags and flicks
  const go = Array.from({ length: 6 }, (_, i) => frame(20500 + i * DT, [right(0.7 - 0.12 * (i + 1), 0.5, FIST)]))
  r.feed([...hold(19600, 6, [right(0.7, 0.5)]), ...hold(20000, 7, [right(0.7, 0.5, FIST)]), ...go, ...hold(21100, 8, [right(0.1, 0.5)])])
  rig((h) => h.use('wall')).feed(hold(0, 40, [right(0.5, 0.5, VICTORY)]))
  rig((h) => h.use('wall')).feed(hold(0, 40, [right(0.5, 0.5, THUMB)]))
  // a page with no widgets: the pinch drags
  const p = rig((h) => h.use('wall', { context: { pinchDrags: true, fist: false } }))
  const slide = Array.from({ length: 12 }, (_, i) => frame(900 + i * DT, [right(0.5 - 0.02 * (i + 1), 0.5, PINCH)]))
  p.feed([...hold(0, 6, [right(0.5, 0.5)]), ...hold(400, 7, [right(0.5, 0.5, PINCH)]), ...slide, ...hold(1800, 8, [right(0.26, 0.5)])])
}

// ---- the view reader, on Teardown's drawn hands

type Pose = Parameters<typeof teardownHand>[2]
const raw = (t: number, ...points: Pt[][]): HandFrame => ({ t, aspect: 1, mirror: false, hands: points.map((p) => ({ points: p, handedness: null })) })
const td = teardownHand
const play = (n: number, f: (i: number) => Pt[][], tail: Pt[][] = [], t0 = 0): HandFrame[] => [
  ...Array.from({ length: n }, (_, i) => raw(t0 + 50 * i, ...f(i))),
  ...Array.from({ length: 30 }, (_, i) => raw(t0 + 50 * (n + i), ...tail)),
]
const moving = (pose: Pose) => (i: number): Pt[][] => [td(0.4 + 0.01 * Math.max(0, i - 8), 0.6 - 0.01 * Math.max(0, i - 8), pose)]
const apart = (pose: Pose) => (i: number): Pt[][] => { const gap = 0.12 + 0.01 * Math.max(0, i - 25); return [td(0.5 - gap, 0.5, pose), td(0.5 + gap, 0.5, pose)] }

/** A C hand (a photo's 21 points), turned around its thumb tip. */
const PHOTO: Pt[] = [
  [178, 672], [313, 670], [428, 652], [530, 646], [622, 635],
  [393, 425], [463, 340], [523, 290], [578, 250],
  [340, 388], [390, 270], [455, 205], [517, 167],
  [283, 385], [298, 265], [363, 210], [430, 187],
  [225, 408], [210, 323], [255, 298], [310, 303],
].map(([x, y]) => ({ x: x! / 930, y: y! / 930 }))
function swung(deg: number): Pt[] {
  const o = PHOTO[4]!
  const r = (deg * Math.PI) / 180
  return PHOTO.map((q) => ({ x: o.x + (q.x - o.x) * Math.cos(r) - (q.y - o.y) * Math.sin(r), y: o.y + (q.x - o.x) * Math.sin(r) + (q.y - o.y) * Math.cos(r) }))
}

function view(): void {
  const run = (fs: HandFrame[]) => rig((h) => h.use('view'), resolveHandsConfig()).feed(fs)
  run(play(25, moving('pinch'), [td(0.55, 0.45, 'open')]))
  run(play(25, moving('fist'), [td(0.55, 0.45, 'open')]))
  run(play(25, moving('three')))
  run(play(60, apart('fist')))
  run(play(60, apart('open')))
  run(play(40, () => [td(0.3, 0.5, 'open'), td(0.7, 0.5, 'n2')]))
  run(play(40, (i) => [swung(Math.min(60, 6 * Math.max(0, i - 8)))]))
}

test('events : what every gesture carries is within what its type declares', () => {
  events.length = 0
  poses()
  wall()
  view()
  const seen = new Set<string>()
  for (const e of events) {
    const gesture = e.gesture as keyof All
    const declared = DETAIL[gesture] as Record<string, unknown> | undefined
    assert.ok(declared, `${e.trigger} is not declared`)
    const fields = (e.phase ? declared[e.phase] : declared) as object
    for (const key of Object.keys(e.detail)) assert.ok(key in fields, `${e.trigger} ${e.phase ?? ''}: detail.${key} is not declared`)
    if (AT[gesture] === 'always') assert.ok(typeof e.x === 'number' && typeof e.y === 'number', `${e.trigger} has no place`)
    if (AT[gesture] === 'never') assert.ok(e.x === undefined && e.y === undefined, `${e.trigger} has a place`)
    seen.add(e.gesture)
  }
  assert.deepEqual(Object.keys(DETAIL).filter((g) => !seen.has(g)), [], 'gestures never produced')
  const moves = (gesture: string, key: string) => events.some((e) => e.gesture === gesture && e.phase === 'move' && key in e.detail)
  for (const g of ['pinchDrag', 'fistDrag']) assert.ok(moves(g, 'dx') && moves(g, 'offset'), `${g}: both recognizers`)
})
