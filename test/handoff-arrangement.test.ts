import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyArrangement, isArrangement, place, unplace, neighbours, neighbourAt, snap, approxSizeMm, opposite, readArrangement,
  type Arrangement,
} from '../src/handoff/index.ts'

const R = (x: number, y: number, width = 300, height = 200) => ({ x, y, width, height })
const plan = (screens: Record<string, ReturnType<typeof R>>): Arrangement => ({ v: 1, t: 1, screens })

test('neighbours on each edge, with the span and the opposite edge of the other', () => {
  const a = plan({ me: R(300, 200), r: R(600, 200), l: R(0, 200), t: R(300, 0), b: R(300, 400) })
  const n = neighbours(a, 'me')
  assert.deepEqual(n.map((x) => [x.device, x.edge, x.from, x.to]), [['l', 'left', 0, 1], ['r', 'right', 0, 1], ['t', 'top', 0, 1], ['b', 'bottom', 0, 1]])
  assert.equal(neighbours(a, 'r')[0].edge, 'left')
  assert.equal(neighbours(a, 'r')[0].device, 'me')
  assert.equal(opposite('left'), 'right'); assert.equal(opposite('top'), 'bottom')
})

test('partial overlap gives a span and a mapped position', () => {
  const a = plan({ me: R(0, 0), r: R(300, 100, 300, 200) })         // me: y 0..200, r: y 100..300
  const [n] = neighbours(a, 'me')
  assert.equal(n.edge, 'right')
  assert.equal(n.from, 0.5); assert.equal(n.to, 1)
  assert.equal(n.map(0.5), 0); assert.equal(n.map(0.75), 0.25); assert.equal(n.map(1), 0.5)
  assert.equal(n.map(0), 0)                                          // clamped
  assert.equal(neighbourAt(a, 'me', 'right', 0.25), null)           // the part of the edge that touches nothing
  assert.equal(neighbourAt(a, 'me', 'right', 0.75)?.device, 'r')
  assert.equal(neighbourAt(a, 'me', 'left', 0.75), null)
  // from the other side: its top part faces me, a taller screen maps down
  const m = neighbours(a, 'r')[0]
  assert.equal(m.edge, 'left'); assert.equal(m.from, 0); assert.equal(m.to, 0.5)
  assert.equal(m.map(0), 0.5); assert.equal(m.map(0.5), 1)
})

test('different sizes map by position along the edge', () => {
  const a = plan({ phone: R(300, 50, 70, 150), desk: R(0, 0, 300, 250) })
  const [n] = neighbours(a, 'phone')
  assert.equal(n.edge, 'left'); assert.equal(n.from, 0); assert.equal(n.to, 1)
  assert.equal(n.map(0), 0.2); assert.equal(n.map(1), 0.8)
})

test('the gap tolerance applies to the facing edges, and spans must overlap', () => {
  const a = plan({ me: R(0, 0), r: R(325, 0), far: R(400, 0, 100, 100), diag: R(300, 300) })
  assert.deepEqual(neighbours(a, 'me').map((n) => n.device), ['r'])           // 25 <= 30; far is 100 away; diag does not overlap
  assert.deepEqual(neighbours(a, 'me', { gap: 10 }), [])
  assert.deepEqual(neighbours(a, 'me', { gap: 120 }).map((n) => n.device).sort(), ['far', 'r'])
  const slight = plan({ me: R(0, 0), r: R(290, 0) })                           // a slight overlap counts as touching
  assert.equal(neighbours(slight, 'me').length, 1)
})

test('a device that is not placed has no neighbour', () => {
  const a = plan({ r: R(300, 0), me: R(0, 0) })
  assert.deepEqual(neighbours(a, 'ghost'), [])
  assert.equal(neighbourAt(a, 'ghost', 'right', 0.5), null)
  assert.deepEqual(neighbours(emptyArrangement(), 'me'), [])
})

test('place and unplace are immutable and stamp the time', () => {
  const e = emptyArrangement()
  const a = place(e, 'x', R(0, 0), 50)
  assert.deepEqual(e, { v: 1, t: 0, screens: {} })
  assert.equal(a.t, 50); assert.deepEqual(a.screens.x, R(0, 0))
  const b = unplace(a, 'x', 60)
  assert.deepEqual(b, { v: 1, t: 60, screens: {} }); assert.ok('x' in a.screens)
  assert.equal(unplace(b, 'x', 70), b)
  assert.equal(place(e, 'x', { x: NaN, y: 0, width: 1, height: 1 }, 1), e)
  assert.equal(place(e, 'x', R(0, 0, 0, 10), 1), e)
})

test('snap touches and aligns with nearby screens, never overlapping', () => {
  const a = plan({ a: R(0, 0), me: R(999, 999) })
  assert.deepEqual(snap(a, 'me', R(310, 8), { within: 25 }), R(300, 0))            // touches the right side, aligns the top
  assert.deepEqual(snap(a, 'me', R(20, 190)), R(0, 200))                            // below it, aligned left
  assert.deepEqual(snap(a, 'me', R(500, 500)), R(500, 500))                         // nothing near
  assert.deepEqual(snap(a, 'me', R(-310, 10)), R(-300, 0))
  const pushed = snap(a, 'me', R(10, 10))                                            // on top of it: pushed out by the shallowest side
  assert.ok(pushed.x >= 300 || pushed.x + 300 <= 0 || pushed.y >= 200 || pushed.y + 200 <= 0)
  assert.equal(pushed.width, 300)
  // it ignores itself
  assert.deepEqual(snap(a, 'a', R(5, 5)), R(5, 5))
  // two neighbours: stays clear of both
  const two = plan({ p: R(0, 0), q: R(300, 0) })
  const s = snap(two, 'me', R(150, 60))
  for (const o of [two.screens.p, two.screens.q]) assert.ok(s.x >= o.x + o.width || s.x + s.width <= o.x || s.y >= o.y + o.height || s.y + s.height <= o.y)
})

test('isArrangement reads garbage and bounds', () => {
  assert.ok(isArrangement(emptyArrangement()))
  assert.ok(isArrangement(plan({ a: R(0, 0) })))
  for (const bad of [null, undefined, 3, 'x', [], {}, { v: 2, t: 0, screens: {} }, { v: 1, t: 'a', screens: {} }, { v: 1, t: NaN, screens: {} }, { v: 1, t: -1, screens: {} },
    { v: 1, t: 0, screens: [] }, { v: 1, t: 0 }, { v: 1, t: 0, screens: { a: null } }, { v: 1, t: 0, screens: { a: { x: 0, y: 0, width: 0, height: 5 } } },
    { v: 1, t: 0, screens: { a: { x: 0, y: 0, width: Infinity, height: 5 } } }, { v: 1, t: 0, screens: { a: { x: 1e9, y: 0, width: 5, height: 5 } } },
    { v: 1, t: 0, screens: { a: { x: '0', y: 0, width: 5, height: 5 } } }, { v: 1, t: 0, screens: { '': R(0, 0) } },
    { v: 1, t: 0, screens: { ['x'.repeat(200)]: R(0, 0) } }]) assert.equal(isArrangement(bad), false, JSON.stringify(bad))
  const many: Record<string, ReturnType<typeof R>> = {}
  for (let i = 0; i < 65; i++) many[`d${i}`] = R(i, 0)
  assert.equal(isArrangement({ v: 1, t: 0, screens: many }), false)
  assert.equal(isArrangement(JSON.parse('{"v":1,"t":0,"screens":{"__proto__":{"x":0,"y":0,"width":1,"height":1}}}')), false)
  // a clean copy: extra fields are dropped
  const r = readArrangement({ v: 1, t: 3, junk: 1, screens: { a: { ...R(0, 0), extra: 1 } } })
  assert.deepEqual(r, { v: 1, t: 3, screens: { a: R(0, 0) } })
})

test('approxSizeMm converts CSS pixels at 96 per inch unless told', () => {
  assert.deepEqual(approxSizeMm(96, 192), { width: 25, height: 51 })
  assert.deepEqual(approxSizeMm(1920, 1080), { width: 508, height: 286 })
  assert.deepEqual(approxSizeMm(100, 100, { ppi: 254 }), { width: 10, height: 10 })
})
