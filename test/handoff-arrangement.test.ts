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

// ---- reach: 'direction' (screens that do not touch: windows of a desktop, a screen across the room)
const dir = (a: Arrangement, device = 'me', opts: { gap?: number; corner?: number } = {}) =>
  neighbours(a, device, { reach: 'direction', ...opts }).map((n) => [n.device, n.edge, Math.round(n.from * 1000) / 1000, Math.round(n.to * 1000) / 1000])

test('direction: screens that touch are found as with touch', () => {
  const a = plan({ me: R(300, 200), r: R(600, 200), l: R(0, 200), t: R(300, 0), b: R(300, 400) })
  assert.deepEqual(dir(a), [['l', 'left', 0, 1], ['r', 'right', 0, 1], ['t', 'top', 0, 1], ['b', 'bottom', 0, 1]])
  // from r: l is behind me (hidden); t and b stand beyond its corners and nothing faces its top and bottom edges
  assert.deepEqual(dir(a, 'r'), [['me', 'left', 0, 1], ['t', 'top', 0, 1], ['b', 'bottom', 0, 1]])
  assert.deepEqual(dir(a, 'r', { corner: 0 }), [['me', 'left', 0, 1]])
})

test('direction: a screen that does not touch is reached, however far, and from the whole edge', () => {
  const far = plan({ me: R(0, 0), r: R(1500, 0) })
  assert.deepEqual(neighbours(far, 'me'), [])                      // touch: 1200 mm away is nobody
  assert.deepEqual(dir(far), [['r', 'right', 0, 1]])
  assert.deepEqual(dir(far, 'r'), [['me', 'left', 0, 1]])
  // it faces only the lower half of my edge: the half that faces nothing leads to it too, positions are approximate
  const low = plan({ me: R(0, 0), r: R(400, 100, 300, 200) })
  assert.deepEqual(dir(low), [['r', 'right', 0, 1]])
  const [n] = neighbours(low, 'me', { reach: 'direction' })
  assert.equal(n.map(0.75), 0.25); assert.equal(n.map(1), 0.5)     // where it does face, the position is the facing one
  assert.equal(n.map(0), 0); assert.equal(n.map(0.25), 0)          // above it: its nearest end
  assert.equal(neighbourAt(low, 'me', 'right', 0.1, { reach: 'direction' })?.device, 'r')
  assert.equal(neighbourAt(low, 'me', 'right', 0.1), null)
  assert.equal(neighbourAt(low, 'me', 'left', 0.5, { reach: 'direction' }), null)
})

test('direction: several screens one way share the edge, the nearest first', () => {
  // two screens side by side on my right: each takes the part it faces, the dead strip between them is halved
  const halves = plan({ me: R(0, 0, 300, 300), tr: R(350, 0, 300, 140), br: R(350, 160, 300, 140) })
  assert.deepEqual(dir(halves), [['tr', 'right', 0, 0.5], ['br', 'right', 0.5, 1]])
  // a small near one in front of a tall far one: the far one keeps what shows either side
  const front = plan({ me: R(0, 0, 300, 300), near: R(320, 100, 200, 100), far: R(600, 0, 300, 300) })
  assert.deepEqual(dir(front), [['far', 'right', 0, 0.333], ['near', 'right', 0.333, 0.667], ['far', 'right', 0.667, 1]])
  assert.equal(neighbourAt(front, 'me', 'right', 0.5, { reach: 'direction' })?.device, 'near')
  assert.equal(neighbourAt(front, 'me', 'right', 0.9, { reach: 'direction' })?.device, 'far')
  // a sliver left of a far screen (under 5 % of the edge) is not kept
  const sliver = plan({ me: R(0, 0, 300, 300), near: R(320, 0, 200, 290), far: R(600, 0, 300, 300) })
  assert.deepEqual(dir(sliver), [['near', 'right', 0, 1]])
})

test('direction: a screen wholly behind a nearer one has no span, it is listed behind the one in front', () => {
  const behind = (a: Arrangement, device = 'me') => neighbours(a, device, { reach: 'direction' }).map((n) => [n.device, n.edge, (n.behind ?? []).map((b) => b.device)])
  const row = plan({ me: R(0, 0), b: R(300, 0), c: R(600, 0), d: R(900, 0) })
  assert.deepEqual(dir(row), [['b', 'right', 0, 1]])
  assert.deepEqual(dir(row, 'b'), [['me', 'left', 0, 1], ['c', 'right', 0, 1]])
  assert.deepEqual(dir(row, 'd'), [['c', 'left', 0, 1]])
  assert.deepEqual(behind(row), [['b', 'right', ['c', 'd']]])                       // nearest first
  assert.deepEqual(behind(row, 'c'), [['b', 'left', ['me']], ['d', 'right', []]])
  assert.equal('behind' in neighbours(row, 'c', { reach: 'direction' })[1], false)   // no key when nothing is behind
  assert.equal('behind' in neighbours(row, 'me')[0], false)                           // touch never has it
  // a screen behind is entered at the facing position, like a neighbour
  const low = plan({ me: R(0, 0, 300, 200), b: R(300, 0, 300, 200), c: R(600, 100, 300, 200) })
  const [n] = neighbours(low, 'me', { reach: 'direction' })
  assert.deepEqual(n.behind?.map((b) => [b.device, b.map(0.75), b.map(0)]), [['c', 0.25, 0]])
  // the diagonal of a grid of four is behind both screens of its corner
  const grid = plan({ me: R(0, 0), b: R(300, 0), c: R(0, 200), d: R(300, 200) })
  assert.deepEqual(behind(grid), [['b', 'right', ['d']], ['c', 'bottom', ['d']]])
  assert.deepEqual(behind(grid, 'me').length, 2)
  assert.deepEqual(neighbours(grid, 'me', { reach: 'direction', corner: 0 }).map((n) => n.behind), [undefined, undefined])
  // a screen that an edge already leads to is behind nothing: it shows either side of the nearer one, or through another edge
  const front = plan({ me: R(0, 0, 300, 300), near: R(320, 100, 200, 100), far: R(600, 0, 300, 300) })
  assert.deepEqual(behind(front), [['far', 'right', []], ['near', 'right', []], ['far', 'right', []]])
  const plus = plan({ me: R(300, 200), r: R(600, 200), l: R(0, 200), t: R(300, 0), b: R(300, 400) })
  assert.deepEqual(behind(plus, 'r'), [['me', 'left', ['l']], ['t', 'top', []], ['b', 'bottom', []]])
  // only the span in front of it lists it
  const sliver = plan({ me: R(0, 0, 300, 300), near: R(320, 0, 200, 290), far: R(600, 0, 300, 300) })
  assert.deepEqual(behind(sliver), [['near', 'right', ['far']]])
  const half = plan({ me: R(0, 0, 300, 300), up: R(320, 0, 200, 140), down: R(320, 160, 200, 140), far: R(600, 0, 300, 140) })
  assert.deepEqual(behind(half), [['up', 'right', ['far']], ['down', 'right', []]])
})

test('direction: windows on top of each other count for the direction their centre mostly lies in', () => {
  const right = plan({ me: R(0, 0, 400, 300), o: R(250, 40, 400, 300) })
  assert.deepEqual(neighbours(right, 'me'), [])                    // touch: an overlap is nobody
  assert.deepEqual(dir(right), [['o', 'right', 0, 1]])
  assert.deepEqual(dir(right, 'o'), [['me', 'left', 0, 1]])
  const below = plan({ me: R(0, 0, 400, 300), o: R(30, 200, 400, 300) })
  assert.deepEqual(dir(below), [['o', 'bottom', 0, 1]])
  assert.deepEqual(dir(below, 'o'), [['me', 'top', 0, 1]])
  // exactly one over the other (two tabs of one window): no direction at all
  assert.deepEqual(dir(plan({ me: R(0, 0), twin: R(0, 0) })), [])
  // an overlapping window does not take the edge from the screen that really stands beyond it... unless it is the nearer
  const both = plan({ me: R(0, 0, 400, 300), o: R(250, 0, 400, 140), r: R(400, 160, 300, 140) })
  assert.deepEqual(dir(both), [['o', 'right', 0, 0.5], ['r', 'right', 0.5, 1]])
})

test('direction: a screen beyond a corner gets the free end of both edges of that corner', () => {
  const corner = plan({ me: R(0, 0, 300, 300), d: R(400, 400) })
  assert.deepEqual(neighbours(corner, 'me'), [])
  assert.deepEqual(dir(corner), [['d', 'right', 0, 1], ['d', 'bottom', 0, 1]])        // alone: the whole of each edge leads to it
  const [n] = neighbours(corner, 'me', { reach: 'direction' })
  assert.equal(n.map(1), 0); assert.equal(n.map(0), 0)             // it is entered by the end nearest to me
  assert.deepEqual(dir(corner, 'd'), [['me', 'left', 0, 1], ['me', 'top', 0, 1]])
  // with a screen that really faces the edge, the corner one only gets its end where it is free
  const withR = plan({ me: R(0, 0, 300, 300), r: R(320, 0, 300, 150), d: R(400, 400) })
  assert.deepEqual(dir(withR), [['r', 'right', 0, 0.75], ['d', 'right', 0.75, 1], ['d', 'bottom', 0, 1]])
  const full = plan({ me: R(0, 0, 300, 300), r: R(320, 0, 300, 300), d: R(400, 400) })
  assert.deepEqual(dir(full), [['r', 'right', 0, 1], ['d', 'bottom', 0, 1]])
  // corner: 0 leaves corner screens out; another share is used as given
  assert.deepEqual(dir(corner, 'me', { corner: 0 }), [])
  assert.deepEqual(dir(withR, 'me', { corner: 0.4 }), [['r', 'right', 0, 0.6], ['d', 'right', 0.6, 1], ['d', 'bottom', 0, 1]])
})

test('direction: the order does not depend on the order of the plan, and a device that is not placed has none', () => {
  const a = plan({ z: R(350, 0, 300, 300), me: R(0, 0, 300, 300), y: R(350, 0, 300, 300) })   // two screens at the very same place
  const b = plan({ y: R(350, 0, 300, 300), z: R(350, 0, 300, 300), me: R(0, 0, 300, 300) })
  assert.deepEqual(dir(a), dir(b))
  assert.deepEqual(dir(a), [['y', 'right', 0, 1]])
  assert.deepEqual(neighbours(a, 'ghost', { reach: 'direction' }), [])
  assert.deepEqual(neighbours(emptyArrangement(), 'me', { reach: 'direction' }), [])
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
