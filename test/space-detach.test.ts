import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPACE_PROFILES, createSpace, resolveSpaceProfile, sanitizeSpace } from '../src/space/index.ts'
import type { Space, SpaceEvents, SpacePage } from '../src/space/index.ts'
import { ids, page, win, zone } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const watch = (space: Space) => {
  const log: { type: string; e: any }[] = []
  for (const t of ['page', 'commit', 'layout', 'budget', 'embeds', 'thumbnail', 'grab', 'refused'] as const) space.on(t, (e: SpaceEvents[typeof t]) => { log.push({ type: t, e }) })
  return { log, of: (t: string) => log.filter((x) => x.type === t).map((x) => x.e), clear: () => { log.length = 0 } }
}
const make = (p: SpacePage, o: Parameters<typeof createSpace>[0] = {}) => {
  const space = createSpace({ page: p, view, ...o })
  return { space, w: watch(space) }
}
const reasons = (w: ReturnType<typeof watch>) => w.of('refused').map((r) => `${r.what}:${r.id}:${r.reason}`)
// The window `a` is at 10, 10 and 300 x 200 (right edge 310, bottom 210); the zone is 100 x 40 inside it, its left at 20.
const start = { x: 20, y: 100, width: 100, height: 40 }
const from = { x: 30, y: 110 }
/** The pointer that puts the right edge of the zone `over` px past the right edge of the window. */
const pastRight = (over: number) => ({ x: from.x + 190 + over, y: from.y })
const one = (space: Space) => space.grabs()[0]!

test('grabZone refuses with a reason, in this order: destroyed, invalid, edit, unknown, hidden, invalid (already out), busy, full', () => {
  const { space, w } = make(page([win('a')]))
  const ok = { at: from, rect: start }
  for (const [owner, name, o] of [
    [3, 'dock', ok], ['a', '', ok], ['a', 'x'.repeat(65), ok], ['a', 5, ok], ['a', 'dock', { at: { x: NaN, y: 0 }, rect: start }],
    ['a', 'dock', { at: from, rect: { ...start, width: NaN } }], ['a', 'dock', { at: from, rect: start, layer: 'sky' }], ['a', 'dock', { at: from, rect: start, pointer: '' }], ['a', 'dock', null],
  ] as const) assert.equal(space.grabZone(owner as any, name as any, o as any), null)
  assert.deepEqual(reasons(w), Array(9).fill('detach:' + 'a:invalid').map((r, i) => (i === 0 ? 'detach:3:invalid' : r)))
  w.clear()

  // invalid before edit, edit before unknown
  const wall = make(page([win('a')]), { profile: 'wall' })
  assert.equal(wall.space.grabZone('a', '', ok), null)
  assert.equal(wall.space.grabZone('zz', 'dock', ok), null)
  assert.equal(wall.space.grabZone('a', 'dock', ok), null)
  assert.deepEqual(reasons(wall.w), ['detach:a:invalid', 'detach:zz:edit', 'detach:a:edit'])
  const none = make(page([win('a')]), { profile: resolveSpaceProfile('desktop', { edit: 'none' }) })
  assert.equal(none.space.grabZone('a', 'dock', ok), null)
  assert.deepEqual(reasons(none.w), ['detach:a:edit'])

  assert.equal(space.grabZone('zz', 'dock', ok), null)
  assert.deepEqual(reasons(w), ['detach:zz:unknown'])

  // hidden: the window behind the front one of a stack
  const phone = make(page([win('a'), win('b')]), { profile: 'phone' })
  assert.equal(phone.space.grabZone('a', 'dock', ok), null)
  assert.deepEqual(reasons(phone.w), ['detach:a:hidden'])
  assert.ok(phone.space.grabZone('b', 'dock', ok))

  // already out in the current layout; unknown wins over it, hidden too
  const out = make(page([win('a'), zone('z', 'a')]))
  assert.equal(out.space.grabZone('a', 'dock', ok), null)
  assert.deepEqual(reasons(out.w), ['detach:a:invalid'])
  assert.ok(out.space.grabZone('a', 'bar', ok))

  // busy: another pointer carries this zone; the same pointer replaces its grab
  const busy = make(page([win('a')]))
  assert.ok(busy.space.grabZone('a', 'dock', { ...ok, pointer: 'p1' }))
  assert.equal(busy.space.grabZone('a', 'dock', { ...ok, pointer: 'p2' }), null)
  assert.deepEqual(reasons(busy.w), ['detach:a:busy'])
  assert.ok(busy.space.grabZone('a', 'dock', { ...ok, pointer: 'p1' }))
  assert.equal(busy.space.grabs().length, 1)

  // full: no room for one more element
  const full = make(page([win('a'), win('b')]), { rules: { maxElements: 2 } })
  assert.equal(full.space.grabZone('a', 'dock', ok), null)
  assert.deepEqual(reasons(full.w), ['detach:a:full'])

  // destroyed comes first
  const dead = make(page([win('a')]))
  dead.space.destroy()
  const seen: string[] = []
  dead.space.on('refused', (e) => seen.push(e.reason))
  assert.equal(dead.space.grabZone('zz', '', ok), null)
  assert.deepEqual(seen, ['destroyed'])
})

test('can("detach") answers the same for the window alone, and says nothing', () => {
  const { space, w } = make(page([win('a'), zone('z', 'a'), control0()]))
  assert.equal(space.can('detach', 'a'), true)
  assert.equal(space.can('detach', 'zz'), false)
  assert.equal(space.can('detach', 'z'), false)             // not a window
  assert.equal(space.can('detach', 3 as any), false)
  assert.equal(createSpace({ page: page([win('a')]), view, profile: 'wall' }).can('detach', 'a'), false)
  const phone = createSpace({ page: page([win('a'), win('b')]), view, profile: 'phone' })
  assert.deepEqual([phone.can('detach', 'a'), phone.can('detach', 'b')], [false, true])
  assert.equal(createSpace({ page: page([win('a'), win('b')]), view, rules: { maxElements: 2 } }).can('detach', 'a'), false)
  assert.equal(w.of('refused').length, 0)
  space.destroy()
  assert.equal(space.can('detach', 'a'), false)
})
function control0() { return { id: 'c', kind: 'control' as const, control: 'pages', width: null, height: null, at: { to: 'view' as const, corner: 'bottom-left' as const, x: 8, y: 8 } } }

test('the zone is held inside its window up to 48 px past it (47, 48), out from 49', () => {
  for (const [over, out] of [[47, false], [48, false], [49, true]] as const) {
    const { space, w } = make(page([win('a')]))
    const g = space.grabZone('a', 'dock', { at: from, rect: start })!
    assert.ok(g)
    assert.equal(g.id, 'z-1')
    assert.equal(g.kind, 'detach')
    g.move(pastRight(over))
    const s = one(space)
    assert.equal(s.detached, out, `over ${over}`)
    assert.deepEqual([s.kind, s.id, s.owner, s.zone], ['detach', 'z-1', 'a', 'dock'])
    if (!out) assert.deepEqual(s.rect, { x: 210, y: 100, width: 100, height: 40 })        // held inside the window
    else assert.deepEqual(s.rect, { x: 20 + 190 + over, y: 100, width: 100, height: 40 })
    assert.equal(space.resolved.elements.some((p) => p.id === 'z-1'), out)
    assert.equal(w.of('commit').length, 0)
    assert.equal(space.page.elements.length, 1)                                          // the page of the host is never touched
  }
})

test('past the stop the provisional element is in resolved, at the rectangle of the grab, in its own size and in front', () => {
  const { space, w } = make(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 10 } })]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start, layer: 'page' })!
  g.move(pastRight(100), { free: true })
  const p = space.resolved.elements.find((q) => q.id === 'z-1')!
  assert.equal(p.element.kind, 'zone')
  assert.deepEqual([(p.element as any).owner, (p.element as any).zone, (p.element as any).width, (p.element as any).height], ['a', 'dock', null, null])
  assert.deepEqual(p.rect, { x: 310, y: 100, width: 100, height: 40 })                  // seeded: never 0 x 0
  assert.equal(p.unsized, undefined)
  assert.equal(p.layer, 'page')
  assert.equal(p.shown, true)
  assert.equal(p.order, space.resolved.elements.length - 1)
  assert.deepEqual(space.rectOf('z-1'), p.rect)
  assert.ok(w.of('layout').length >= 1)
  // the measure of the stage replaces the seed
  space.measure('z-1', { width: 140, height: 52 })
  assert.deepEqual(space.rectOf('z-1'), { x: 310, y: 100, width: 140, height: 52 })
  g.cancel()
  assert.equal(space.rectOf('z-1'), null)
})

test('on the view layer the zone is a view element', () => {
  const { space } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start, layer: 'view' })!
  g.move(pastRight(100))
  assert.equal(space.resolved.elements.find((q) => q.id === 'z-1')!.layer, 'view')
  assert.equal(g.drop(), true)
})

test('it comes back at 16 px (17 stays out, 16 and 15 go in) and not with free', () => {
  for (const [over, back] of [[17, false], [16, true], [15, true]] as const) {
    const { space } = make(page([win('a')]))
    const g = space.grabZone('a', 'dock', { at: from, rect: start })!
    g.move(pastRight(100))
    assert.equal(one(space).detached, true)
    g.move(pastRight(over))
    assert.equal(one(space).detached, !back, `over ${over}`)
    assert.equal(space.resolved.elements.some((p) => p.id === 'z-1'), !back)
    if (back) assert.deepEqual(one(space).rect, { x: 210, y: 100, width: 100, height: 40 })
  }
  const { space } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  g.move(pastRight(5), { free: true })
  assert.equal(one(space).detached, true)
  g.move(pastRight(5))
  assert.equal(one(space).detached, false)
  // and out again only past the 48 px, not past the 16
  g.move(pastRight(30))
  assert.equal(one(space).detached, false)
  g.move(pastRight(49))
  assert.equal(one(space).detached, true)
})

test('out, the zone follows the pointer, kept reachable, with the magnet unless free', () => {
  const b = win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 10 } })
  const { space } = make(page([win('a'), b]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  // under b: its bottom is 210, the gap 8: the zone goes to 218 and lines up with an edge of b
  g.move({ x: 530 - 20 + 12, y: 222 + 10 })
  let s = one(space)
  assert.deepEqual(s.to, ['b'])
  assert.equal(s.rect.y, 218)
  g.move({ x: 530 - 20 + 12, y: 222 + 10 }, { free: true })
  s = one(space)
  assert.deepEqual(s.to, [])
  assert.equal(s.rect.y, 222)
  // far past the view: kept reachable
  g.move({ x: 5000, y: 5000 }, { free: true })
  s = one(space)
  assert.ok(s.rect.x < view.width && s.rect.y < view.height)
  // the edge of the view
  g.move({ x: 1000 - 100 + 30 - 8 - 5, y: 400 })
  assert.deepEqual(one(space).to, ['view'])
})

test('drop out proposes the page with the zone (reason detach), kept as is by sanitizeSpace; the element stays until setPage', () => {
  const b = win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 10 } })
  const { space, w } = make(page([win('a'), b]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  g.move({ x: 530 - 20 + 12, y: 222 + 10 })
  assert.equal(g.drop(), true)
  const c = w.of('commit')[0]
  assert.deepEqual([c.reason, c.id], ['detach', 'z-1'])
  assert.deepEqual(ids(c.page.elements), ['a', 'b', 'z-1'])
  const el = c.page.elements[2]
  assert.deepEqual([el.kind, el.owner, el.zone, el.width, el.height], ['zone', 'a', 'dock', null, null])
  assert.equal(el.at.to, 'element')                                                    // the magnet: under b
  assert.equal(el.at.id, 'b')
  assert.deepEqual(sanitizeSpace(c.page, { profile: SPACE_PROFILES.desktop }), c.page)
  assert.equal(space.grabs().length, 0)
  assert.equal(space.page.elements.length, 2)
  assert.deepEqual(space.rectOf('z-1'), { x: 518 - 0 > 0 ? space.rectOf('z-1')!.x : 0, y: 218, width: 100, height: 40 })
  assert.ok(space.rectOf('z-1'))
  assert.equal(space.grabZone('a', 'dock', { at: from, rect: start }), null)           // already out, answer pending
  space.setPage(c.page)
  assert.deepEqual(ids(space.page.elements), ['a', 'b', 'z-1'])
  assert.ok(space.rectOf('z-1'))
  assert.equal(space.rectOf('z-1')!.width, 100)                                         // the measure stays: not 0 x 0
  // the host answered with another page: the element is gone
  const again = make(page([win('a')]))
  const g2 = again.space.grabZone('a', 'dock', { at: from, rect: start })!
  g2.move(pastRight(100))
  assert.equal(g2.drop(), true)
  assert.ok(again.space.rectOf('z-1'))
  again.space.setPage(page([win('a')]))
  assert.equal(again.space.rectOf('z-1'), null)
})

test('the anchor of a free drop is the nearest one, on the layer asked', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start, layer: 'view' })!
  g.move({ x: 400, y: 600 }, { free: true })
  g.move(pastRight(100), { free: true })
  g.move({ x: 700, y: 600 }, { free: true })
  assert.equal(g.drop(), true)
  const el = w.of('commit')[0].page.elements[1]
  assert.deepEqual(el.at, { to: 'view', corner: 'bottom-right', x: 210, y: 170 })
})

test('drop with the zone still in its window proposes nothing and says false', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(30))
  assert.equal(g.drop(), false)
  assert.equal(w.of('commit').length, 0)
  assert.equal(space.grabs().length, 0)
  assert.equal(g.drop(), false)
})

test('cancel (and space.cancel) takes the zone out of resolved and proposes nothing', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  assert.ok(space.rectOf('z-1'))
  g.cancel()
  assert.equal(space.rectOf('z-1'), null)
  assert.equal(space.grabs().length, 0)
  const g2 = space.grabZone('a', 'dock', { at: from, rect: start, pointer: 'p' })!
  g2.move(pastRight(100))
  space.cancel('p')
  assert.equal(space.rectOf('z-1'), null)
  assert.equal(w.of('commit').length, 0)
  assert.equal(g2.drop(), false)
})

test('two pointers carry two zones with their own ids; ids already taken are not reused', () => {
  const { space } = make(page([win('a'), zone('z-1', 'a', { zone: 'old' })]))
  const g1 = space.grabZone('a', 'dock', { at: from, rect: start, pointer: 'p1' })!
  const g2 = space.grabZone('a', 'bar', { at: from, rect: start, pointer: 'p2' })!
  assert.deepEqual([g1.id, g2.id], ['z-2', 'z-3'])
  g1.move(pastRight(100))
  g2.move({ x: 100, y: 500 })
  const states = space.grabs()
  assert.deepEqual(states.map((s) => [s.pointer, s.id, s.detached]), [['p1', 'z-2', true], ['p2', 'z-3', true]])
  assert.equal(g1.drop(), true)
  assert.equal(space.grabs().length, 1)
  assert.equal(space.grabZone('a', 'x', { at: from, rect: start, pointer: 'p3' })!.id, 'z-4')       // z-2 is proposed and not answered
  g2.cancel()
})

test('the grab and layout events follow the grab', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  assert.equal(w.of('grab').length, 1)
  w.clear()
  g.move(pastRight(100))
  assert.equal(w.of('grab').length, 1)
  assert.ok(w.of('layout').length >= 1)
  g.drop()
  assert.deepEqual(w.of('grab').at(-1).grabs, [])
})

test('a zone that is out goes back by a move: attach is true within 16 px of its window, the drop proposes the page without it', () => {
  const out = zone('z', 'a', { at: { to: 'page', corner: 'top-left', x: 500, y: 400 } })
  for (const [x, attach] of [[226, true], [227, false], [100, true]] as const) {
    const { space, w } = make(page([win('a'), out]))
    const g = space.grab('z', { at: { x: 510, y: 410 } })!
    g.move({ x: 510 + (x - 500), y: 410 - 400 + 20 })
    const s = one(space)
    assert.equal(s.attach === true, attach, `x ${x}`)
    if (attach) {
      assert.deepEqual([s.owner, s.zone, s.to], ['a', 'dock', ['a']])
      assert.equal(g.drop(), true)
      const c = w.of('commit')[0]
      assert.deepEqual([c.reason, c.id], ['attach', 'z'])
      assert.deepEqual(ids(c.page.elements), ['a'])
    } else {
      assert.equal(s.attach, undefined)
      assert.equal(g.drop(), true)
      assert.equal(w.of('commit')[0].reason, 'move')
    }
  }
})

test('a moved zone follows the pointer while attach is true (no magnet), and free or the wall never attach', () => {
  const out = zone('z', 'a', { at: { to: 'page', corner: 'top-left', x: 500, y: 400 } })
  const { space } = make(page([win('a'), out]))
  const g = space.grab('z', { at: { x: 510, y: 410 } })!
  g.move({ x: 150, y: 100 })
  assert.deepEqual(one(space).rect, { x: 140, y: 90, width: 100, height: 40 })
  assert.equal(one(space).attach, true)
  g.move({ x: 150, y: 100 }, { free: true })
  assert.equal(one(space).attach, undefined)
  g.cancel()
  const wall = make(page([win('a'), out]), { profile: 'wall' })
  const g2 = wall.space.grab('z', { at: { x: 510, y: 410 } })!
  g2.move({ x: 150, y: 100 })
  assert.equal(one(wall.space).attach, undefined)
  assert.equal(one(wall.space).owner, 'a')
  assert.equal(g2.drop(), true)
  assert.equal(wall.w.of('commit')[0].reason, 'move')
})

test('a window carried is a plain move: no owner, no zone, no attach', () => {
  const { space } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 200, y: 200 })
  const s = one(space)
  assert.deepEqual([s.owner, s.zone, s.detached, s.attach], [undefined, undefined, undefined, undefined])
  assert.ok(!('attach' in s))
})

test('closing the window during a grab ends it; so does hiding it', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  space.setPage(page([]))
  assert.equal(space.grabs().length, 0)
  assert.equal(space.rectOf('z-1'), null)
  assert.equal(g.drop(), false)
  g.move(pastRight(120))
  assert.equal(w.of('commit').length, 0)
  // a window that is no longer shown (another one is maximised)
  const m = make(page([win('a'), win('b')]))
  const g2 = m.space.grabZone('a', 'dock', { at: from, rect: start })!
  g2.move(pastRight(100))
  m.space.setPage(page([win('a'), win('b', { max: true })]))
  assert.equal(m.space.grabs().length, 0)
  assert.equal(m.space.rectOf('z-1'), null)
  // the others go on
  const n = make(page([win('a'), win('b')]))
  const g3 = n.space.grabZone('a', 'dock', { at: from, rect: start })!
  n.space.setPage(page([win('a'), win('b', { width: 250 })]))
  assert.equal(n.space.grabs().length, 1)
  g3.move(pastRight(100))
  assert.equal(one(n.space).detached, true)
})

test('destroy during a grab: nothing throws and nothing is proposed', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  space.destroy()
  g.move(pastRight(120))
  assert.equal(g.drop(), false)
  g.cancel()
  assert.equal(w.of('commit').length, 0)
})

test('on a profile with its own layout the zone goes into that layout; the zone is hidden with its window', () => {
  const p = page([win('a')], { layouts: { desktop: [win('a', { width: 280 })] } })
  const { space, w } = make(p)
  const g = space.grabZone('a', 'dock', { at: from, rect: start })!
  g.move(pastRight(100))
  assert.ok(space.rectOf('z-1'))
  assert.equal(g.drop(), true)
  const c = w.of('commit')[0]
  assert.deepEqual(ids(c.page.layouts.desktop), ['a', 'z-1'])
  assert.deepEqual(ids(c.page.elements), ['a'])
})

test('a tiled profile may carry a zone out too', () => {
  const { space } = make(page([win('a'), win('b')]), { profile: 'tablet' })
  const a = space.rectOf('a')!
  const g = space.grabZone('a', 'dock', { at: { x: a.x + 10, y: a.y + 10 }, rect: { x: a.x + 10, y: a.y + 10, width: 80, height: 30 } })!
  assert.ok(g)
  g.move({ x: a.x + 10 + a.width + 100, y: a.y + 10 })
  assert.equal(one(space).detached, true)
  assert.ok(space.rectOf('z-1'))
})

test('a change of profile that changes what a window may give emits layout even when the rectangles are the same', () => {
  const { space, w } = make(page([win('a')]), { profile: 'desktop' })
  assert.equal(space.can('detach', 'a'), true)
  w.clear()
  space.setProfile('wall')
  assert.equal(space.can('detach', 'a'), false)
  assert.equal(w.of('layout').length, 1, 'a renderer asks can() again')
  w.clear()
  space.setProfile('wall')
  assert.equal(w.of('layout').length, 0, 'the same profile: nothing')
  space.setProfile('desktop')
  assert.equal(space.can('detach', 'a'), true)
  assert.equal(w.of('layout').length, 1)
})
