import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSpace, layoutOf } from '../src/space/index.ts'
import type { Space, SpaceAnchor, SpaceEvents, SpacePage } from '../src/space/index.ts'
import { control, page, win, zone } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const watch = (space: Space) => {
  const log: { type: string; e: any }[] = []
  for (const t of ['page', 'commit', 'layout', 'grab', 'hold', 'refused'] as const) space.on(t, (e: SpaceEvents[typeof t]) => { log.push({ type: t, e }) })
  return { of: (t: string) => log.filter((x) => x.type === t).map((x) => x.e), clear: () => { log.length = 0 }, reasons: () => log.filter((x) => x.type === 'refused').map((x) => `${x.e.what}:${x.e.id}:${x.e.reason}`) }
}
const make = (p: SpacePage, o: Parameters<typeof createSpace>[0] = {}) => {
  const space = createSpace({ page: p, view, ...o })
  return { space, w: watch(space) }
}
const tl = (x: number, y: number): SpaceAnchor => ({ to: 'page', corner: 'top-left', x, y })
const br = (x: number, y: number): SpaceAnchor => ({ to: 'page', corner: 'bottom-right', x, y })
const two = () => page([win('a'), win('b', { at: tl(500, 50) })])
/** The element of the proposal committed last, in the layout of the profile. */
const proposal = (space: Space, w: ReturnType<typeof watch>, id: string) => {
  const c = w.of('commit').at(-1)!
  return layoutOf(c.page, space.profile.id).find((e) => e.id === id)!
}
const ownSize = (e: any) => (e.width !== null && e.height !== null && e.width !== undefined ? { width: e.width, height: e.height } : null)

// ---- anchor and size of a grab

test('a move says at every step the anchor and the size its drop writes', () => {
  const { space, w } = make(two())
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  assert.equal(space.grabs()[0]!.anchor, null, 'not moved: a drop only raises')
  assert.equal(space.grabs()[0]!.size, null)
  const steps: [number, number, boolean?][] = [[120, 90, true], [300, 400, true], [490, 60], [900, 760, true], [30, 30, true]]
  for (const [x, y, free] of steps) {
    g.move({ x, y }, { free })
    const state = space.grabs()[0]!
    const says = { anchor: state.anchor, size: state.size }
    w.clear()
    // what the drop proposes for this step (on a copy of the same situation)
    const twin = make(two())
    const t = twin.space.grab('a', { at: { x: 20, y: 20 } })!
    for (const [sx, sy, sf] of steps) { t.move({ x: sx, y: sy }, { free: sf }); if (sx === x && sy === y) break }
    assert.ok(t.drop())
    const e = proposal(twin.space, twin.w, 'a')
    assert.deepEqual(says.anchor, e.at, `anchor at ${x},${y}`)
    assert.deepEqual(says.size, ownSize(e), `size at ${x},${y}`)
  }
  g.cancel()
})

test('the magnet gives the anchor of the element it holds on to', () => {
  const { space } = make(two())
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 20 + 190 + 4, y: 20 + 45 })       // a's right side 4 px from the left side of b (at x 500, y 50)
  const s = space.grabs()[0]!
  assert.deepEqual(s.to, ['b'])
  assert.equal(s.anchor!.to, 'element')
  assert.equal((s.anchor as { id: string }).id, 'b')
  assert.deepEqual(s.size, { width: 300, height: 200 })
})

test('a resize says the anchor and the size of each edge, and a smaller view too', () => {
  for (const v of [view, { width: 640, height: 480 }]) {
    for (const edge of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const) {
      const { space, w } = make(page([win('a', { at: tl(100, 100) })]), { view: v })
      const g = space.grab('a', { at: { x: 100, y: 100 }, kind: 'resize', edge })!
      g.move({ x: 100 + (edge.includes('e') ? 60 : edge.includes('w') ? -40 : 0), y: 100 + (edge.includes('s') ? 50 : edge.includes('n') ? -30 : 0) })
      const s = space.grabs()[0]!
      assert.ok(s.anchor && s.size, `${edge} says something`)
      assert.ok(g.drop())
      const e = proposal(space, w, 'a')
      assert.deepEqual(s.anchor, e.at, `${edge} anchor in ${v.width}`)
      assert.deepEqual(s.size, ownSize(e), `${edge} size in ${v.width}`)
      assert.notEqual(s.size!.width + s.size!.height, 500)
    }
  }
})

test('anchor and size are null for a tiled reorder and for a detach grab', () => {
  const t = make(page([win('a'), win('b')]), { profile: 'tablet' })
  const g = t.space.grab('a', { at: { x: 20, y: 20 } })
  assert.ok(g)
  g.move({ x: 900, y: 700 })
  assert.equal(t.space.grabs()[0]!.anchor, null)
  assert.equal(t.space.grabs()[0]!.size, null)
  const d = make(page([win('a')]))
  const z = d.space.grabZone('a', 'dock', { at: { x: 50, y: 50 }, rect: { x: 40, y: 40, width: 100, height: 40 } })!
  z.move({ x: 700, y: 600 })
  assert.equal(d.space.grabs()[0]!.detached, true)
  assert.equal(d.space.grabs()[0]!.anchor, null)
  assert.equal(d.space.grabs()[0]!.size, null)
})

test('a sized zone and an unsized control: the size follows the element', () => {
  const { space } = make(page([win('a'), zone('z', 'a', { at: tl(600, 300) }), control('c', { at: tl(700, 500) })]))
  const g = space.grab('z', { at: { x: 610, y: 310 } })!
  g.move({ x: 650, y: 340 }, { free: true })
  assert.deepEqual(space.grabs()[0]!.size, { width: 100, height: 40 })
  g.cancel()
  space.measure('c', { width: 50, height: 30 })
  const h = space.grab('c', { at: { x: 710, y: 510 } })!
  h.move({ x: 650, y: 440 }, { free: true })
  assert.ok(space.grabs()[0]!.anchor)
  assert.equal(space.grabs()[0]!.size, null, 'a control with a size of its own measured has none to write')
})

// ---- ended

test('ended: a drop that proposes, a drop that changes nothing, a cancel, cancel(), a new grab of the pointer', () => {
  const { space, w } = make(two())
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  assert.deepEqual(w.of('grab').at(-1).ended, [])
  g.move({ x: 200, y: 200 })
  assert.deepEqual(w.of('grab').at(-1).ended, [])
  w.clear()
  assert.equal(g.drop(), true)
  assert.deepEqual(w.of('grab').at(-1).ended, [{ id: 'a', pointer: 'mouse', kind: 'move', dropped: true, cancelled: false }])
  assert.deepEqual(w.of('grab').at(-1).grabs, [])
  // order: grab (with `ended`), then commit (`layout` first only when a rectangle changed: the kept one is the grab's)
  const order: string[] = []
  const probe = make(two())
  for (const t of ['grab', 'commit'] as const) probe.space.on(t, () => { order.push(t) })
  const p = probe.space.grab('a', { at: { x: 20, y: 20 } })!
  p.move({ x: 200, y: 200 })
  order.length = 0
  p.drop()
  assert.deepEqual(order, ['grab', 'commit'])
  // a drop with no movement on the front window changes nothing
  const front = make(page([win('b'), win('a', { at: tl(500, 50) })]))
  const f = front.space.grab('a', { at: { x: 510, y: 60 } })!
  f.move({ x: 510, y: 60 })
  assert.equal(f.drop(), false)
  assert.deepEqual(front.w.of('grab').at(-1).ended, [{ id: 'a', pointer: 'mouse', kind: 'move', dropped: false, cancelled: false }])
  // cancel
  const c = space.grab('b', { at: { x: 510, y: 60 }, pointer: 'p2' })!
  w.clear()
  c.cancel()
  assert.deepEqual(w.of('grab').at(-1).ended, [{ id: 'b', pointer: 'p2', kind: 'move', dropped: false, cancelled: true }])
  // cancel() of everything, and a new grab of the same pointer
  space.grab('a', { at: { x: 20, y: 20 }, pointer: 'x' })
  space.grab('b', { at: { x: 510, y: 60 }, pointer: 'y', kind: 'resize', edge: 'se' })
  w.clear()
  space.cancel()
  assert.deepEqual(w.of('grab').at(-1).ended.map((x: any) => `${x.id}:${x.kind}:${x.dropped}`).sort(), ['a:move:false', 'b:resize:false'])
  space.grab('a', { at: { x: 20, y: 20 }, pointer: 'x' })
  w.clear()
  space.grab('b', { at: { x: 510, y: 60 }, pointer: 'x' })
  assert.deepEqual(w.of('grab').at(-1).ended, [{ id: 'a', pointer: 'x', kind: 'move', dropped: false, cancelled: true }])
  // setPage that removes the element ends its grab
  w.clear()
  space.setPage(page([win('a')]))
  assert.deepEqual(w.of('grab').at(-1).ended, [{ id: 'b', pointer: 'x', kind: 'move', dropped: false, cancelled: true }])
})

// ---- hold

test('hold gives the rectangle that at and size give, in an equal view and in a smaller one', () => {
  const equal = make(page([win('a', { at: br(20, 20) })]))
  assert.equal(equal.space.hold('a', { by: 'u1', at: br(100, 60), size: { width: 400, height: 300 } }), true)
  assert.deepEqual(equal.space.rectOf('a'), { x: 500, y: 440, width: 400, height: 300 })
  assert.deepEqual(equal.space.page, page([win('a', { at: br(20, 20) })]), 'the page does not change')
  const small = make(page([win('a', { at: br(20, 20) })]), { view: { width: 700, height: 500 } })
  small.space.hold('a', { by: 'u1', at: br(100, 60), size: { width: 400, height: 300 } })
  assert.deepEqual(small.space.rectOf('a'), { x: 200, y: 140, width: 400, height: 300 }, 'the corner anchor plays')
  assert.deepEqual(equal.space.holds(), [{ id: 'a', by: 'u1', rect: { x: 500, y: 440, width: 400, height: 300 } }])
})

test('hold: update, events, same hold says nothing, size absent keeps the size', () => {
  const { space, w } = make(two())
  assert.equal(space.hold('a', { by: 'u1', at: tl(100, 100) }), true)
  assert.deepEqual(space.rectOf('a'), { x: 100, y: 100, width: 300, height: 200 })
  assert.equal(w.of('hold').length, 1)
  assert.ok(w.of('layout').length >= 1)
  space.hold('a', { by: 'u1', at: tl(100, 100) })
  assert.equal(w.of('hold').length, 1, 'nothing changed, nothing said')
  space.hold('a', { by: 'u1', at: tl(150, 120) })
  assert.equal(w.of('hold').length, 2)
  assert.deepEqual(w.of('hold').at(-1).holds, [{ id: 'a', by: 'u1', rect: { x: 150, y: 120, width: 300, height: 200 } }])
  space.hold('a', { by: 'u2', at: tl(150, 120) })
  assert.equal(w.of('hold').length, 3, 'another holder')
  space.hold('a', null)
  assert.equal(w.of('hold').length, 4)
  assert.deepEqual(w.of('hold').at(-1).holds, [])
  assert.equal(w.of('refused').length, 0)
})

test('the end of a hold: gone at once, or kept until the next setPage', () => {
  const { space } = make(two())
  space.hold('a', { by: 'u1', at: tl(200, 300) })
  assert.equal(space.hold('a', null), true)
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.equal(space.hold('a', null), false, 'nothing to end')
  space.hold('a', { by: 'u1', at: tl(200, 300), size: { width: 350, height: 250 } })
  space.hold('a', null, { keep: true })
  assert.deepEqual(space.rectOf('a'), { x: 200, y: 300, width: 350, height: 250 })
  assert.deepEqual(space.holds(), [])
  assert.ok(space.can('move', 'a'), 'it can be grabbed again')
  space.setPage(space.page)
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  // keep: false is the same as absent
  space.hold('a', { by: 'u1', at: tl(200, 300) })
  space.hold('a', null, { keep: false })
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
})

test('hold refuses what is not valid, silently', () => {
  const { space, w } = make(page([win('a'), control('c', { at: tl(700, 500) })]))
  const ok = { by: 'u1', at: tl(100, 100) }
  assert.equal(space.hold('nope', ok), false)
  assert.equal(space.hold('a', { ...ok, by: '' }), false)
  assert.equal(space.hold('a', { ...ok, by: 'x'.repeat(101) }), false)
  assert.equal(space.hold('a', { ...ok, by: 5 as never }), false)
  assert.equal(space.hold('a', { ...ok, at: { to: 'page', corner: 'middle', x: 1, y: 1 } as never }), false)
  assert.equal(space.hold('a', { ...ok, at: { to: 'element', id: 'ghost', side: 'right', align: 'start', gap: 0, offset: 0 } }), false)
  assert.equal(space.hold('a', { ...ok, at: { to: 'element', id: 'a', side: 'right', align: 'start', gap: 0, offset: 0 } }), false)
  assert.equal(space.hold('a', { ...ok, size: { width: NaN, height: 10 } }), false)
  assert.equal(space.hold('a', { ...ok, size: { width: 10 } as never }), false)
  assert.equal(space.hold('a', null as never), false)
  assert.equal(space.hold('a', 'x' as never), false)
  assert.equal(space.hold(5 as never, ok), false)
  assert.deepEqual(space.holds(), [])
  assert.equal(w.of('refused').length, 0)
  assert.equal(w.of('hold').length, 0)
  // a loop through another held element
  const loop = make(page([win('a'), win('b', { at: { to: 'element', id: 'a', side: 'right', align: 'start', gap: 8, offset: 0 } })]))
  assert.equal(loop.space.hold('a', { by: 'u', at: { to: 'element', id: 'b', side: 'right', align: 'start', gap: 0, offset: 0 } }), false)
  // the size is brought between the sizes of the application
  const sized = make(page([win('a')]), { rules: { sizeOf: () => ({ min: { width: 200, height: 100 }, initial: { width: 300, height: 200 }, max: { width: 500, height: 400 } }) } })
  sized.space.hold('a', { by: 'u', at: tl(0, 0), size: { width: 5000, height: 10 } })
  assert.equal(sized.space.rectOf('a')!.width, 500)
  assert.equal(sized.space.rectOf('a')!.height, 100)
  // a control with no size of its own ignores a size
  assert.equal(space.hold('c', { by: 'u', at: tl(100, 100), size: { width: 90, height: 90 } }), true)
})

test('an element held by a grab here cannot be held from elsewhere, and the reverse is busy', () => {
  const { space, w } = make(two())
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  assert.equal(space.hold('a', { by: 'u', at: tl(100, 100) }), false)
  g.cancel()
  assert.equal(space.hold('a', { by: 'u', at: tl(100, 100) }), true)
  w.clear()
  assert.equal(space.grab('a', { at: { x: 20, y: 20 } }), null)
  assert.deepEqual(w.reasons(), ['grab:a:busy'])
  for (const what of ['move', 'resize', 'max', 'detach'] as const) assert.equal(space.can(what, 'a'), false, what)
  w.clear()
  assert.equal(space.max('a'), false)
  assert.equal(space.close('a'), false)
  assert.equal(space.moveTo('a', { x: 5, y: 5 }), false)
  assert.equal(space.resizeTo('a', { width: 400, height: 300 }), false)
  assert.equal(space.pin('a', 'view'), false)
  assert.equal(space.detach('a', 'dock', { x: 0, y: 0, width: 50, height: 50 }), null)
  assert.equal(space.grabZone('a', 'dock', { at: { x: 0, y: 0 }, rect: { x: 0, y: 0, width: 50, height: 50 } }), null)
  assert.deepEqual(w.reasons(), ['max:a:busy', 'close:a:busy', 'moveTo:a:busy', 'resizeTo:a:busy', 'pin:a:busy', 'detach:a:busy', 'detach:a:busy'])
  // raise stays allowed (a is behind b)
  assert.equal(space.can('raise', 'a'), true)
  assert.equal(space.raise('a'), true)
  assert.equal(w.of('commit').at(-1).reason, 'raise')
})

test('in an automatic layout the rectangle does not change, only the hold is known', () => {
  const { space, w } = make(page([win('a'), win('b')]), { profile: 'tablet' })
  const before = space.rectOf('a')
  assert.equal(space.hold('a', { by: 'u', at: tl(300, 300) }), true)
  assert.deepEqual(space.rectOf('a'), before)
  assert.deepEqual(space.holds(), [{ id: 'a', by: 'u', rect: before }])
  assert.equal(w.of('hold').length, 1)
  assert.equal(space.can('move', 'a'), false)
  space.hold('a', null, { keep: true })
  assert.deepEqual(space.rectOf('a'), before)
})

test('what is anchored to a held element follows it', () => {
  const { space } = make(page([win('a'), zone('z', 'a'), control('c', { at: { to: 'element', id: 'z', side: 'right', align: 'start', gap: 4, offset: 0 } })]))
  const z0 = space.rectOf('z')!
  space.hold('a', { by: 'u', at: tl(300, 200) })
  const z1 = space.rectOf('z')!
  assert.deepEqual({ x: z1.x - 290, y: z1.y - 190 }, { x: z0.x, y: z0.y })
  assert.equal(space.rectOf('c')!.x, z1.x + z1.width + 4)
})

test('setPage: a hold on an element that left falls, the others stay and are computed again; setView too', () => {
  const { space, w } = make(page([win('a', { at: br(20, 20) }), win('b', { at: tl(500, 50) })]))
  space.hold('a', { by: 'u', at: br(100, 60) })
  space.hold('b', { by: 'v', at: tl(300, 300) })
  w.clear()
  space.setPage(page([win('b', { at: tl(500, 50) }), win('c')]))
  assert.deepEqual(space.holds().map((h) => h.id), ['b'])
  assert.deepEqual(space.rectOf('b'), { x: 300, y: 300, width: 300, height: 200 })
  assert.deepEqual(w.of('hold').at(-1).holds.map((h: any) => h.id), ['b'])
  space.setView({ width: 700, height: 500 })
  assert.equal(space.rectOf('b')!.x, 300)
  space.hold('b', { by: 'v', at: br(10, 10) })
  const r0 = space.rectOf('b')!
  space.setView({ width: 900, height: 600 })
  const r1 = space.rectOf('b')!
  assert.equal(r1.x - r0.x, 200)
  assert.deepEqual(space.holds()[0]!.rect, r1)
  space.setProfile('tablet')
  assert.deepEqual(space.holds().map((h) => h.id), ['b'])
})

test('destroy drops every hold, and nothing is said', () => {
  const { space, w } = make(two())
  space.hold('a', { by: 'u', at: tl(100, 100) })
  w.clear()
  space.destroy()
  assert.deepEqual(space.holds(), [])
  assert.equal(space.hold('a', { by: 'u', at: tl(1, 1) }), false)
  assert.equal(w.of('hold').length, 0)
  assert.deepEqual(space.snapshot(), { v: 1, states: {} })
})

test('a hold does not appear in snapshot, and an own layout holds the element too', () => {
  const p = page([win('a')], { layouts: { desktop: [win('a', { at: tl(50, 60) })] } })
  const { space } = make(p)
  space.hold('a', { by: 'u', at: tl(400, 300) })
  assert.deepEqual(space.rectOf('a'), { x: 400, y: 300, width: 300, height: 200 })
  assert.deepEqual(space.snapshot().states, {})
  space.hold('a', null)
  assert.deepEqual(space.rectOf('a'), { x: 50, y: 60, width: 300, height: 200 })
})
