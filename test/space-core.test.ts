import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPACE_PROFILES, createSpace, nearestAnchor, hasOwnLayout, layoutOf, resolveSpaceProfile, sanitizeSpace } from '../src/space/index.ts'
import type { Space, SpaceEvents, SpacePage } from '../src/space/index.ts'
import { control, ids, page, win, zone } from './space-fixtures.ts'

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
/** Applies the last commit, as a host does. */
const apply = (space: Space, w: ReturnType<typeof watch>) => { const c = w.of('commit').at(-1)!; space.setPage(c.page); return c }
const reasons = (w: ReturnType<typeof watch>) => w.of('refused').map((r) => `${r.what}:${r.id}:${r.reason}`)
const at = (x: number, y: number) => ({ to: 'page' as const, corner: 'top-left' as const, x, y })

// ---- creation, cleaning, controlled page

/** A value that is not a `SpacePage`, to show that it is cleaned at run time. */
const junk = (v: unknown) => v as SpacePage

test('creates a cleaned page, an empty one by default, and takes its profile from the rules', () => {
  const s = createSpace({ page: junk({ v: 1, elements: [{ id: 'a', kind: 'window', app: 'clock' }, 'bad', { id: 'a', kind: 'window', app: 'x' }] }) })
  assert.deepEqual(ids(s.page.elements), ['a'])
  assert.deepEqual(createSpace().page, { v: 1, elements: [] })
  assert.equal(createSpace().profile.id, 'desktop')
  assert.equal(createSpace({ rules: { profile: SPACE_PROFILES.phone } }).profile.id, 'phone')
  assert.equal(createSpace({ profile: 'tablet', rules: { profile: SPACE_PROFILES.phone } }).profile.id, 'tablet')
  assert.deepEqual(createSpace().view, { width: 0, height: 0 })
  assert.equal(createSpace({ page: junk(3) }).page.elements.length, 0)
})

test('the page is typed as SpacePage (checked by `npm run typecheck`)', () => {
  const stored: unknown = { v: 1, elements: [win('a')] }
  const never = () => {
    // @ts-expect-error a page of the wrong shape does not compile
    createSpace({ page: { v: 1, elements: [{ id: 'a' }] } })
    // @ts-expect-error nor does stored JSON as it is
    createSpace({ page: stored })
    // @ts-expect-error nor at `setPage`
    createSpace().setPage(stored)
  }
  assert.equal(typeof never, 'function')
  assert.deepEqual(ids(createSpace({ page: sanitizeSpace(stored) }).page.elements), ['a'])   // the typed way in
})

test('the page and the profile given are frozen copies, not the host\'s objects', () => {
  const raw: SpacePage = { v: 1, elements: [win('a')] }
  const s = createSpace({ page: raw })
  assert.notEqual(s.page, raw)
  assert.ok(Object.isFrozen(s.page) && Object.isFrozen(s.page.elements[0]))
  assert.ok(Object.isFrozen(s.resolved) && Object.isFrozen(s.resolved.elements[0]!.rect))
  assert.ok(Object.isFrozen(s.profile))
  assert.ok(Object.isFrozen(s.budget.animated))
})

test('setPage cleans, tells page once, and says nothing for the same page', () => {
  const { space, w } = make(page([win('a')]))
  space.setPage({ v: 1, elements: [win('a'), win('b')] })
  assert.deepEqual(ids(space.page.elements), ['a', 'b'])
  assert.equal(w.of('page').length, 1)
  assert.deepEqual(ids(w.of('page')[0].previous.elements), ['a'])
  space.setPage({ elements: [win('b'), win('a')].reverse(), v: 1 })
  assert.equal(w.of('page').length, 1)
  space.setPage(junk('junk'))
  assert.deepEqual(space.page, { v: 1, elements: [] })
  assert.equal(w.of('page').length, 2)
})

test('propose cleans and commits with the reason api, and changes nothing here', () => {
  const { space, w } = make(page([win('a')]))
  space.propose({ v: 1, elements: [win('a', { width: 99999 })] } as SpacePage)
  assert.equal(space.page.elements[0]!.kind === 'window' && space.page.elements[0]!.width, 300)
  const c = w.of('commit')[0]
  assert.equal(c.reason, 'api')
  assert.equal(c.id, null)
  assert.equal((c.page.elements[0] as any).width, 10000)
  assert.equal(w.of('page').length, 0)
})

test('propose is allowed with edit none', () => {
  const { space, w } = make(page([win('a')]), { profile: resolveSpaceProfile('desktop', { edit: 'none' }) })
  space.propose(page([]))
  assert.equal(w.of('commit').length, 1)
})

test('resolved is the same object until something changes', () => {
  const { space, w } = make(page([win('a'), win('b')]))
  const r = space.resolved
  const b = space.budget
  space.setPage({ v: 1, elements: [win('a'), win('b')] })
  assert.equal(space.resolved, r)
  assert.equal(space.budget, b)
  space.setView({ ...view })
  space.setActive(true)
  space.measure('zz', null)
  assert.equal(space.resolved, r)
  assert.equal(w.of('layout').length, 0)
  space.setView({ width: 200, height: 100 })
  assert.notEqual(space.resolved, r)
  assert.equal(w.of('layout').length, 1)
})

test('the rectangles follow the view, the profile, the measures and the page', () => {
  const { space, w } = make(page([win('a'), control('k')]))
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.deepEqual(space.rectOf('k'), { x: 8, y: 800 - 8, width: 0, height: 0 })
  assert.equal(space.resolved.elements[1]!.unsized, true)
  space.measure('k', { width: 100.4, height: 40 })
  assert.deepEqual(space.rectOf('k'), { x: 8, y: 800 - 8 - 40, width: 100, height: 40 })
  space.measure('k', null)
  assert.equal(space.rectOf('k')!.width, 0)
  space.setProfile('phone')
  assert.deepEqual(space.rectOf('a'), { x: 0, y: 0, width: 1000, height: 800 })
  assert.equal(space.rectOf('nope'), null)
  assert.ok(w.of('layout').length >= 3)
  space.measure('k', { width: NaN, height: 1 } as never)
  space.measure(5 as never, null)
})

test('a view that is not a box is ignored, a negative one is 0', () => {
  const { space } = make(page([win('a')]))
  space.setView(null as never)
  space.setView({ width: NaN, height: 1 } as never)
  assert.deepEqual(space.view, view)
  space.setView({ width: -5, height: -5 })
  assert.deepEqual(space.view, { width: 0, height: 0 })
  assert.deepEqual(space.rectOf('a'), { x: 0, y: 0, width: 0, height: 0 })
})

test('setProfile takes a name or a partial profile and cancels the grabs', () => {
  const { space, w } = make(page([win('a')]))
  assert.ok(space.grab('a', { at: { x: 20, y: 20 } }))
  space.setProfile(resolveSpaceProfile('tablet', { columns: 3 }))
  assert.equal(space.profile.columns, 3)
  assert.equal(space.grabs().length, 0)
  assert.equal(w.of('grab').at(-1).grabs.length, 0)
  space.setProfile('nope' as never)
  assert.equal(space.profile.id, 'desktop')
  space.setProfile({ id: 'mine', windows: 'free' } as never)
  assert.equal(space.profile.id, 'mine')
})

// ---- refusals, one per reason

test('refusal unknown: an element that is not on the page', () => {
  const { space, w } = make(page([win('a')]))
  assert.equal(space.grab('zz', { at: { x: 0, y: 0 } }), null)
  assert.equal(space.raise('zz'), false)
  assert.equal(space.max('zz'), false)
  assert.equal(space.pin('zz', 'view'), false)
  assert.equal(space.moveTo('zz', { x: 1, y: 1 }), false)
  assert.equal(space.resizeTo('zz', { width: 1, height: 1 }), false)
  assert.equal(space.close('zz'), false)
  assert.equal(space.detach('zz', 'dock', { x: 0, y: 0, width: 10, height: 10 }), null)
  assert.equal(space.attach('zz'), false)
  assert.ok(reasons(w).every((r) => r.endsWith(':unknown')) && reasons(w).length === 9)
  assert.equal(w.of('commit').length, 0)
})

test('refusal hidden: an element that is not shown', () => {
  const { space, w } = make(page([win('a'), win('b', { max: true })]))
  assert.equal(space.grab('a', { at: { x: 0, y: 0 } }), null)
  assert.equal(space.raise('a'), false)
  assert.equal(space.moveTo('a', { x: 5, y: 5 }), false)
  assert.deepEqual(reasons(w), ['grab:a:hidden', 'raise:a:hidden', 'moveTo:a:hidden'])
})

test('refusal edit: none refuses everything but propose, and raise on a stack', () => {
  const none = resolveSpaceProfile('desktop', { edit: 'none' })
  const { space, w } = make(page([win('a'), zone('z', 'a')]), { profile: none })
  assert.equal(space.grab('a', { at: { x: 0, y: 0 } }), null)
  assert.equal(space.raise('a'), false)
  assert.equal(space.max('a', true), false)
  assert.equal(space.pin('a', 'view'), false)
  assert.equal(space.moveTo('a', { x: 1, y: 1 }), false)
  assert.equal(space.resizeTo('a', { width: 400, height: 300 }), false)
  assert.equal(space.open('clock'), null)
  assert.equal(space.close('a'), false)
  assert.equal(space.detach('a', 'x', { x: 0, y: 0, width: 5, height: 5 }), null)
  assert.equal(space.attach('z'), false)
  assert.equal(space.ownLayout(), false)
  assert.equal(space.autoLayout(), false)
  assert.ok(reasons(w).every((r) => r.endsWith(':edit')) && reasons(w).length === 12)
  const stack = make(page([win('a'), win('b')]), { profile: resolveSpaceProfile('phone', { edit: 'none' }) })
  assert.equal(stack.space.raise('a'), true)
  assert.deepEqual(ids(stack.w.of('commit')[0].page.elements), ['b', 'a'])
})

test('refusal edit: a move profile may move, resize, raise, maximise and pin, but not add, remove or detach', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(500, 10) }), zone('z', 'a')]), { profile: SPACE_PROFILES.wall })
  assert.equal(space.raise('a'), true)
  assert.equal(space.max('a', true), true)
  assert.equal(space.pin('b', 'view'), true)
  assert.equal(space.moveTo('b', { x: 600, y: 300 }), true)
  assert.equal(space.resizeTo('b', { width: 400, height: 300 }), true)
  assert.ok(space.grab('b', { at: { x: 0, y: 0 } }))
  assert.equal(w.of('refused').length, 0)
  assert.equal(space.open('clock'), null)
  assert.equal(space.close('b'), false)
  assert.equal(space.detach('a', 'x', { x: 0, y: 0, width: 5, height: 5 }), null)
  assert.equal(space.attach('z'), false)
  assert.equal(space.ownLayout(), false)
  assert.equal(space.autoLayout(), false)
  assert.ok(reasons(w).every((r) => r.endsWith(':edit')) && reasons(w).length === 6)
})

test('refusal profile: tiled and stack layouts are automatic', () => {
  const tablet = make(page([win('a'), win('b'), control('k')]), { profile: 'tablet' })
  assert.equal(tablet.space.grab('k', { at: { x: 0, y: 0 } }), null)
  assert.equal(tablet.space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'e' }), null)
  assert.equal(tablet.space.moveTo('a', { x: 5, y: 5 }), false)
  assert.equal(tablet.space.pin('a', 'view'), false)
  assert.equal(tablet.space.raise('a'), false)
  assert.deepEqual(reasons(tablet.w), ['grab:k:profile', 'grab:a:profile', 'moveTo:a:profile', 'pin:a:profile', 'raise:a:profile'])
  const phone = make(page([win('a'), win('b')]), { profile: 'phone' })
  assert.equal(phone.space.grab('b', { at: { x: 0, y: 0 } }), null)
  assert.equal(phone.space.resizeTo('b', { width: 10, height: 10 }), false)
  assert.deepEqual(reasons(phone.w), ['grab:b:profile', 'resizeTo:b:profile'])
})

test('refusal max: a maximised window cannot be grabbed or moved', () => {
  const { space, w } = make(page([win('a', { max: true })]))
  assert.equal(space.grab('a', { at: { x: 0, y: 0 } }), null)
  assert.equal(space.moveTo('a', { x: 5, y: 5 }), false)
  assert.equal(space.resizeTo('a', { width: 400, height: 300 }), false)
  assert.deepEqual(reasons(w), ['grab:a:max', 'moveTo:a:max', 'resizeTo:a:max'])
})

test('refusal busy: an element held by another pointer', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(500, 10) })]))
  assert.ok(space.grab('a', { at: { x: 20, y: 20 }, pointer: 'p1' }))
  assert.equal(space.grab('a', { at: { x: 20, y: 20 }, pointer: 'p2' }), null)
  assert.equal(space.moveTo('a', { x: 5, y: 5 }), false)
  assert.equal(space.close('a'), false)
  assert.deepEqual(reasons(w), ['grab:a:busy', 'moveTo:a:busy', 'close:a:busy'])
  assert.ok(space.grab('a', { at: { x: 20, y: 20 }, pointer: 'p1' }))   // the same pointer takes it again
})

test('refusal full: maxElements reached', () => {
  const { space, w } = make(page([win('a'), win('b')]), { rules: { maxElements: 2 } })
  assert.equal(space.open('clock'), null)
  assert.equal(space.detach('a', 'dock', { x: 0, y: 0, width: 10, height: 10 }), null)
  assert.deepEqual(reasons(w), ['open:clock:full', 'detach:a:full'])
})

test('refusal invalid: bad arguments', () => {
  const { space, w } = make(page([win('a'), control('k', { width: null, height: null }), zone('z', 'a')]))
  assert.equal(space.grab('a', { at: { x: NaN, y: 0 } }), null)
  assert.equal(space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize' }), null)                       // no edge
  assert.equal(space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'up' as never }), null)
  assert.equal(space.grab('k', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'e' }), null)          // a size of its own, not given
  assert.equal(space.grab('a', { at: { x: 0, y: 0 }, kind: 'fly' as never }), null)
  assert.equal(space.grab('a', null as never), null)
  assert.equal(space.max('k'), false)
  assert.equal(space.pin('a', 'sky' as never), false)
  assert.equal(space.moveTo('a', { x: NaN, y: 0 }), false)
  assert.equal(space.resizeTo('a', null as never), false)
  assert.equal(space.open(5 as never), null)
  assert.equal(space.detach('a', '', { x: 0, y: 0, width: 5, height: 5 }), null)
  assert.equal(space.detach('a', 'dock', { x: 0, y: 0, width: NaN, height: 5 }), null)
  assert.equal(space.attach('a'), false)                                                            // not a zone
  assert.equal(reasons(w).length, 14)
  assert.ok(reasons(w).every((r) => r.endsWith(':invalid')))
})

test('refusal destroyed: everything is without effect and says so', () => {
  const { space, w } = make(page([win('a')]))
  space.destroy()
  space.destroy()
  assert.equal(space.grab('a', { at: { x: 0, y: 0 } }), null)
  assert.equal(space.raise('a'), false)
  assert.equal(space.open('clock'), null)
  space.setPage(page([]))
  space.setView({ width: 1, height: 1 })
  space.setProfile('phone')
  space.propose(page([]))
  assert.equal(space.page.elements.length, 1)
  assert.equal(space.hit({ x: 20, y: 20 }), null)
  assert.deepEqual(reasons(w), ['grab:a:destroyed', 'raise:a:destroyed', 'open:clock:destroyed'])
  assert.equal(w.of('commit').length, 0)
  assert.doesNotThrow(() => space.on('commit', () => undefined)())
})

test('a listener that throws never breaks the controller', () => {
  const { space } = make(page([win('a')]))
  space.on('commit', () => { throw new Error('x') })
  space.on('refused', () => { throw new Error('x') })
  assert.equal(space.raise('zz'), false)
  space.propose(page([]))
})

// ---- moving

test('a move follows the pointer, and the rectangle is live in resolved', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  assert.equal(g.id, 'a')
  assert.equal(g.kind, 'move')
  g.move({ x: 220, y: 120 }, { free: true })
  assert.deepEqual(space.rectOf('a'), { x: 210, y: 110, width: 300, height: 200 })
  assert.deepEqual(space.grabs()[0]!.rect, { x: 210, y: 110, width: 300, height: 200 })
  assert.equal(space.grabs()[0]!.mode, 'live')
  assert.ok(w.of('layout').length >= 1)
  assert.equal(w.of('grab').length, 2)
  assert.equal(w.of('commit').length, 0)
})

test('a move is kept reachable in the view', () => {
  const { space } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 5000, y: 5000 }, { free: true })
  assert.deepEqual(space.rectOf('a'), { x: 1000 - 8 - 300, y: 800 - 8 - 200, width: 300, height: 200 })
  g.move({ x: -5000, y: -5000 }, { free: true })
  assert.deepEqual(space.rectOf('a'), { x: 8, y: 8, width: 300, height: 200 })
})

test('dropping a move proposes the page with the new anchor, the element in front, and keeps the rectangle', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(600, 400) })]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 120, y: 70 }, { free: true })
  assert.equal(g.drop(), true)
  const c = w.of('commit')[0]
  assert.equal(c.reason, 'move')
  assert.equal(c.id, 'a')
  assert.deepEqual(ids(c.page.elements), ['b', 'a'])
  assert.deepEqual(c.page.elements[1].at, at(110, 60))
  assert.equal(space.grabs().length, 0)
  assert.deepEqual(space.rectOf('a'), { x: 110, y: 60, width: 300, height: 200 })     // kept, the page is not changed yet
  assert.deepEqual(space.page.elements[0]!.id, 'a')
  apply(space, w)
  assert.deepEqual(ids(space.page.elements), ['b', 'a'])
  assert.equal(g.drop(), false)                                                        // the grab is over
})

test('a drop with no movement proposes only to bring the element to the front, else nothing', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(600, 400) })]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  assert.equal(g.drop(), true)
  assert.equal(w.of('commit')[0].reason, 'raise')
  assert.deepEqual(ids(w.of('commit')[0].page.elements), ['b', 'a'])
  const front = space.grab('b', { at: { x: 620, y: 420 } })!
  front.move({ x: 622, y: 422 }, { free: true })
  front.move({ x: 620, y: 420 }, { free: true })
  assert.equal(front.drop(), false)
  assert.equal(w.of('commit').length, 1)
})

test('the magnet sticks a move to a neighbour, and free skips it', () => {
  const p = page([win('a'), win('b', { at: at(400, 10) })])
  const { space, w } = make(p)
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 20 + 82, y: 20 }, { })                                  // a's right edge would be 392 + 300 -> 8 px from b: stuck at the gap
  assert.deepEqual(space.rectOf('a'), { x: 400 - 8 - 300, y: 10, width: 300, height: 200 })
  assert.deepEqual(space.grabs()[0]!.to, ['b'])
  g.move({ x: 20 + 82, y: 20 }, { free: true })
  assert.deepEqual(space.rectOf('a'), { x: 92, y: 10, width: 300, height: 200 })
  assert.deepEqual(space.grabs()[0]!.to, [])
  g.move({ x: 20 + 82, y: 20 }, {})
  assert.equal(g.drop(), true)
  const a = w.of('commit')[0].page.elements.find((e: any) => e.id === 'a')
  assert.deepEqual(a.at, { to: 'element', id: 'b', side: 'left', align: 'start', gap: 8, offset: 0 })
})

test('the magnet sticks to the edges of the view', () => {
  const { space } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 20 + 4, y: 20 - 6 })
  assert.deepEqual(space.rectOf('a'), { x: 8, y: 8, width: 300, height: 200 })
  assert.deepEqual(space.grabs()[0]!.to, ['view'])
})

test('what is anchored to the element follows the grab, and is not a magnet target', () => {
  const p = page([win('a'), zone('z', 'a'), win('b', { at: at(600, 400) })])
  const { space, w } = make(p)
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 120, y: 120 }, { free: true })
  assert.deepEqual(space.rectOf('a'), { x: 110, y: 110, width: 300, height: 200 })
  assert.deepEqual(space.rectOf('z'), { x: 110, y: 110 + 200, width: 100, height: 40 })
  g.move({ x: 20 + 580, y: 20 + 190 })                   // near b: the zone below a must not be what the magnet takes
  assert.ok(!space.grabs()[0]!.to.includes('z'))
  g.cancel()
  assert.deepEqual(space.rectOf('z'), { x: 10, y: 210, width: 100, height: 40 })
  assert.equal(w.of('commit').length, 0)
})

test('an element another pointer holds is not a magnet target', () => {
  const p = page([win('a'), win('b', { at: at(400, 10) }), win('c', { at: at(10, 500) })])
  const { space } = make(p)
  const h = space.grab('b', { at: { x: 410, y: 20 }, pointer: 'other' })!
  h.move({ x: 410 + 10, y: 20 + 300 }, { free: true })
  const g = space.grab('a', { at: { x: 20, y: 20 }, pointer: 'mine' })!
  g.move({ x: 20 + 82, y: 20 + 90 })
  assert.deepEqual(space.grabs().find((s) => s.pointer === 'mine')!.to, [])
})

test('overlap false: a window dropped on another goes to the nearest free place', () => {
  const p = page([win('a'), win('b', { at: at(400, 10) })], { overlap: false })
  const { space, w } = make(p)
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 20 + 300, y: 20 + 10 }, { free: true })
  assert.equal(g.drop(), true)
  const a = w.of('commit')[0].page.elements.find((e: any) => e.id === 'a')
  const apply2 = createSpace({ page: w.of('commit')[0].page, view })
  const ra = apply2.rectOf('a')!
  const rb = apply2.rectOf('b')!
  const overlaps = ra.x < rb.x + rb.width && ra.x + ra.width > rb.x && ra.y < rb.y + rb.height && ra.y + ra.height > rb.y
  assert.equal(overlaps, false)
  assert.equal(a.at.to, 'page')
})

test('overlap true (default): windows may cover each other', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(400, 10) })]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 20 + 300, y: 20 + 10 }, { free: true })
  g.drop()
  assert.deepEqual(w.of('commit')[0].page.elements.find((e: any) => e.id === 'a').at, at(310, 20))
})

test('cancel puts the element back, in one pointer or all', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(500, 10) })]))
  const g = space.grab('a', { at: { x: 20, y: 20 }, pointer: 'p1' })!
  const h = space.grab('b', { at: { x: 520, y: 20 }, pointer: 'p2' })!
  g.move({ x: 220, y: 220 }, { free: true })
  h.move({ x: 720, y: 220 }, { free: true })
  space.cancel('p1')
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.equal(space.rectOf('b')!.y, 210)
  assert.equal(space.grabs().length, 1)
  g.move({ x: 1, y: 1 })                       // a cancelled grab does nothing
  assert.equal(g.drop(), false)
  space.cancel()
  assert.equal(space.rectOf('b')!.y, 10)
  assert.equal(space.grabs().length, 0)
  h.cancel()
  assert.equal(w.of('commit').length, 0)
})

test('a new grab of the same pointer cancels the previous one', () => {
  const { space } = make(page([win('a'), win('b', { at: at(500, 10) })]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 220 }, { free: true })
  const h = space.grab('b', { at: { x: 520, y: 20 } })!
  assert.equal(space.grabs().length, 1)
  assert.equal(space.grabs()[0]!.id, 'b')
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.equal(g.drop(), false)
  assert.ok(h)
})

test('a refused grab leaves the previous grab of the pointer alone', () => {
  const { space } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  assert.equal(space.grab('zz', { at: { x: 0, y: 0 } }), null)
  assert.equal(space.grabs().length, 1)
  g.cancel()
})

test('setPage ends the grabs whose element is gone or hidden and lets the others go on', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(500, 10) })]))
  const g = space.grab('a', { at: { x: 20, y: 20 }, pointer: 'p1' })!
  const h = space.grab('b', { at: { x: 520, y: 20 }, pointer: 'p2' })!
  g.move({ x: 120, y: 120 }, { free: true })
  h.move({ x: 620, y: 120 }, { free: true })
  space.setPage({ v: 1, elements: [win('b', { at: at(500, 10) })] })
  assert.deepEqual(space.grabs().map((s) => s.id), ['b'])
  assert.equal(g.drop(), false)
  assert.deepEqual(space.rectOf('b'), { x: 600, y: 110, width: 300, height: 200 })
  space.setPage({ v: 1, elements: [win('b', { at: at(500, 10) }), win('c', { max: true })] })
  assert.equal(space.grabs().length, 0)
  assert.equal(w.of('grab').at(-1).grabs.length, 0)
})

test('the rectangle kept after a drop goes at the next setPage, even with the same page; a refusal is setPage(space.page)', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 220 }, { free: true })
  g.drop()
  assert.deepEqual(space.rectOf('a'), { x: 210, y: 210, width: 300, height: 200 })
  w.clear()
  space.setPage(space.page)                                         // the host refused
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.equal(w.of('layout').length, 1)
  assert.equal(w.of('page').length, 0)
})

test('hit finds the front element, the view layer above the page layer, and the part', () => {
  const p = page([win('a'), win('b', { at: at(100, 100) }), control('k', { width: 200, height: 100, at: { to: 'view', corner: 'top-left', x: 0, y: 0 } })])
  const { space } = make(p, { profile: SPACE_PROFILES.desktop })
  assert.equal(space.hit({ x: 150, y: 150 })!.id, 'b')
  assert.equal(space.hit({ x: 50, y: 150 })!.id, 'a')
  assert.equal(space.hit({ x: 150, y: 50 })!.id, 'k')               // the control is above both
  assert.equal(space.hit({ x: 900, y: 700 }), null)
  assert.equal(space.hit({ x: 'x' } as never), null)
  assert.deepEqual(space.hit({ x: 250, y: 120 }), { id: 'b', part: 'bar' })
  assert.deepEqual(space.hit({ x: 250, y: 200 }), { id: 'b', part: 'body' })
  assert.deepEqual(space.hit({ x: 250, y: 250 }), { id: 'b', part: 'body' })
  assert.deepEqual(space.hit({ x: 101, y: 150 }), { id: 'b', part: 'w' })
  assert.deepEqual(space.hit({ x: 399, y: 150 }), { id: 'b', part: 'e' })
  assert.deepEqual(space.hit({ x: 250, y: 299 }), { id: 'b', part: 's' })
  assert.deepEqual(space.hit({ x: 250, y: 100 }), { id: 'b', part: 'n' })
  assert.deepEqual(space.hit({ x: 399, y: 101 }), { id: 'b', part: 'ne' })
  assert.deepEqual(space.hit({ x: 101, y: 299 }), { id: 'b', part: 'sw' })
  assert.deepEqual(space.hit({ x: 399, y: 299 }), { id: 'b', part: 'se' })
  assert.deepEqual(space.hit({ x: 250, y: 200 }, { edge: 200 }), { id: 'b', part: 'nw' })
  assert.deepEqual(space.hit({ x: 250, y: 130 }, { bar: 20, edge: 0 }), { id: 'b', part: 'body' })
})

test('hit gives no edge where the window cannot be resized, and skips what is not shown', () => {
  const none = make(page([win('a')]), { profile: resolveSpaceProfile('desktop', { edit: 'none' }) })
  assert.deepEqual(none.space.hit({ x: 11, y: 100 }), { id: 'a', part: 'body' })
  const tiled = make(page([win('a'), win('b')]), { profile: 'tablet' })
  assert.equal(tiled.space.hit({ x: 9, y: 100 })!.part, 'body')
  const hid = make(page([win('a'), win('b', { max: true })]))
  assert.equal(hid.space.hit({ x: 100, y: 100 })!.id, 'b')
  const maxed = make(page([win('a', { max: true })]))
  assert.equal(maxed.space.hit({ x: 1, y: 100 })!.part, 'body')
  const fixedControl = make(page([control('k', { width: null, height: null })]))
  fixedControl.space.measure('k', { width: 100, height: 50 })
  assert.equal(fixedControl.space.hit({ x: 9, y: 760 })!.part, 'bar')
})

// ---- tiled layouts

test('tiled: dragging a window over another reorders them', () => {
  const { space, w } = make(page([win('a'), win('b'), win('c')]), { profile: 'tablet' })
  const rect = (id: string) => space.rectOf(id)!
  const g = space.grab('a', { at: { x: rect('a').x + 10, y: rect('a').y + 10 } })!
  assert.equal(space.grabs()[0]!.index, 0)
  g.move({ x: rect('b').x + 50, y: rect('b').y + 50 })
  assert.equal(space.grabs()[0]!.index, 1)
  assert.equal(g.drop(), true)
  const c = w.of('commit')[0]
  assert.equal(c.reason, 'reorder')
  assert.deepEqual(ids(c.page.elements), ['b', 'a', 'c'])
})

test('tiled: a silent host leaves the window in its slot after the drop, an applying host puts it in the target slot', () => {
  const { space, w } = make(page([win('a'), win('b'), win('c')]), { profile: 'tablet' })
  const a0 = space.rectOf('a')!
  const b0 = space.rectOf('b')!
  const g = space.grab('a', { at: { x: a0.x + 10, y: a0.y + 10 } })!
  g.move({ x: b0.x + 50, y: b0.y + 50 })
  assert.equal(g.drop(), true)
  assert.deepEqual(space.rectOf('a'), a0)
  assert.deepEqual(space.rectOf('b'), b0)
  apply(space, w)
  assert.deepEqual(space.rectOf('a'), b0)
  assert.deepEqual(space.rectOf('b'), a0)
})

test('tiled: dropping on its own place proposes nothing', () => {
  const { space, w } = make(page([win('a'), win('b')]), { profile: 'tablet' })
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 30, y: 30 })
  assert.equal(g.drop(), false)
  assert.equal(w.of('commit').length, 0)
})

test('tiled: outside every slot, the window keeps its own place; a profile with its own layout is free', () => {
  const { space } = make(page([win('a'), win('b')]), { profile: 'tablet' })
  const g = space.grab('b', { at: { x: 500, y: 20 } })!
  g.move({ x: 5000, y: 5000 })
  assert.equal(space.grabs()[0]!.index, 1)
  g.cancel()
  const own = make({ v: 1, elements: [win('a')], layouts: { tablet: [win('a'), win('b', { at: at(500, 10) })] } }, { profile: 'tablet' })
  const f = own.space.grab('b', { at: { x: 520, y: 20 } })!
  f.move({ x: 620, y: 120 }, { free: true })
  f.drop()
  assert.equal(own.w.of('commit')[0].reason, 'move')
  assert.deepEqual(own.w.of('commit')[0].page.layouts.tablet[1].at, { to: 'page', corner: 'top-right', x: 100, y: 110 })
  assert.deepEqual(own.w.of('commit')[0].page.elements[0].at, at(10, 10))
})

// ---- stack

test('stack: raise changes the window in front, a grab is refused', () => {
  const { space, w } = make(page([win('a'), win('b')]), { profile: 'phone' })
  assert.deepEqual(space.resolved.elements.map((p) => p.shown), [false, true])
  assert.equal(space.raise('a'), true)
  assert.deepEqual(ids(w.of('commit')[0].page.elements), ['b', 'a'])
  assert.equal(w.of('commit')[0].reason, 'raise')
  assert.equal(space.raise('b'), false)       // already in front: nothing, no refusal
  space.setPage(w.of('commit')[0].page)
  assert.deepEqual(space.resolved.elements.map((p) => [p.id, p.shown]), [['b', false], ['a', true]])
})

// ---- resizing

test('resize by each edge: the opposite edge stays, the rectangle is the grab\'s', () => {
  const r0 = { x: 400, y: 300, width: 300, height: 200 }
  const run = (edge: any, dx: number, dy: number) => {
    const { space } = make(page([win('a', { at: at(400, 300) })]))
    const g = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge })!
    g.move({ x: dx, y: dy })
    return space.grabs()[0]!.rect
  }
  assert.deepEqual(run('e', 50, 99), { ...r0, width: 350 })
  assert.deepEqual(run('w', 50, 99), { x: 450, y: 300, width: 250, height: 200 })
  assert.deepEqual(run('s', 99, 50), { ...r0, height: 250 })
  assert.deepEqual(run('n', 99, 30), { x: 400, y: 330, width: 300, height: 170 })
  assert.deepEqual(run('se', 50, 60), { ...r0, width: 350, height: 260 })
  assert.deepEqual(run('nw', 50, 30), { x: 450, y: 330, width: 250, height: 170 })
  assert.deepEqual(run('ne', 50, 30), { x: 400, y: 330, width: 350, height: 170 })
  assert.deepEqual(run('sw', 50, 60), { x: 450, y: 300, width: 250, height: 260 })
})

test('resize is bounded by the sizes of the application, the view and 1 px', () => {
  const rules = { sizeOf: () => ({ min: { width: 200, height: 150 }, initial: { width: 300, height: 200 }, max: { width: 500, height: 400 } }) }
  const { space } = make(page([win('a', { at: at(400, 300) })]), { rules })
  const g = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'se' })!
  g.move({ x: 900, y: 900 })
  assert.deepEqual(space.grabs()[0]!.rect, { x: 400, y: 300, width: 500, height: 400 })
  g.move({ x: -900, y: -900 })
  assert.deepEqual(space.grabs()[0]!.rect, { x: 400, y: 300, width: 200, height: 150 })
  g.move({ x: -50, y: 0 })                     // up to the min width, the left edge of nw stays
  const w = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'nw' })!
  w.move({ x: -900, y: -900 })
  assert.deepEqual(space.grabs()[0]!.rect, { x: 400 + 300 - 500, y: 500 - 400, width: 500, height: 400 })
  // no declared sizes: bounded by the view, and the moved edge stays inside it
  const free = make(page([win('a', { at: at(400, 300) })]))
  const f = free.space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'se' })!
  f.move({ x: 5000, y: 5000 })
  assert.deepEqual(free.space.grabs()[0]!.rect, { x: 400, y: 300, width: 1000 - 8 - 400, height: 800 - 8 - 300 })
})

test('resize of a zone or a control that has a size goes down to 1 px', () => {
  const { space, w } = make(page([win('a'), zone('z', 'a'), control('k', { width: 80, height: 30 })]))
  const g = space.grab('z', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'se' })!
  g.move({ x: -5000, y: -5000 })
  assert.deepEqual(space.grabs()[0]!.rect, { x: 10, y: 210, width: 1, height: 1 })
  g.cancel()
  const k = space.grab('k', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'ne' })!
  k.move({ x: 40, y: -20 })
  assert.ok(k.drop())
  const c = w.of('commit')[0]
  const e = c.page.elements.find((x: any) => x.id === 'k')
  assert.deepEqual([e.width, e.height], [120, 50])
})

test('resize mode ghost keeps the element where it is, live and frozen move it', () => {
  for (const [mode, moves] of [['ghost', false], ['live', true], ['frozen', true]] as const) {
    const { space } = make(page([win('a')]), { profile: resolveSpaceProfile('desktop', { resize: mode }) })
    const g = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'se' })!
    g.move({ x: 100, y: 100 })
    assert.equal(space.grabs()[0]!.mode, mode)
    assert.deepEqual(space.grabs()[0]!.rect, { x: 10, y: 10, width: 400, height: 300 })
    assert.equal(space.rectOf('a')!.width, moves ? 400 : 300)
  }
})

test('dropping a resize proposes size and anchor in one commit, and keeps the rectangle', () => {
  const { space, w } = make(page([win('a', { at: at(400, 300) })]))
  const g = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'nw' })!
  g.move({ x: 50, y: 40 })
  assert.equal(g.drop(), true)
  const c = w.of('commit')[0]
  assert.equal(c.reason, 'resize')
  assert.equal(w.of('commit').length, 1)
  const a = c.page.elements[0]
  assert.deepEqual([a.width, a.height, a.at], [250, 160, { to: 'page', corner: 'bottom-right', x: 300, y: 300 }])
  assert.deepEqual(space.rectOf('a'), { x: 450, y: 340, width: 250, height: 160 })
  apply(space, w)
  assert.deepEqual(space.rectOf('a'), { x: 450, y: 340, width: 250, height: 160 })
})

test('a resize keeps the right edge of an element anchored at its right', () => {
  const p = page([win('a', { at: { to: 'view', corner: 'bottom-right', x: 100, y: 20 } })])
  const { space, w } = make(p)
  const before = space.rectOf('a')!
  const g = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'e' })!
  g.move({ x: 50, y: 0 })
  g.drop()
  space.setPage(w.of('commit')[0].page)
  const after = space.rectOf('a')!
  assert.equal(after.x, before.x)
  assert.equal(after.width, before.width + 50)
})

test('a resize with no change proposes nothing', () => {
  const { space, w } = make(page([win('a')]))
  const g = space.grab('a', { at: { x: 0, y: 0 }, kind: 'resize', edge: 'e' })!
  assert.equal(g.drop(), false)
  assert.equal(w.of('commit').length, 0)
})

// ---- intentions

test('raise, max, pin: one commit each, none when nothing changes', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(500, 10) })]))
  assert.equal(space.raise('a'), true)
  assert.deepEqual([w.of('commit')[0].reason, w.of('commit')[0].id], ['raise', 'a'])
  assert.equal(space.raise('b'), false)
  assert.equal(space.max('a'), true)
  assert.equal(w.of('commit')[1].page.elements[0].max, true)
  assert.equal(w.of('commit')[1].reason, 'max')
  assert.equal(space.max('a', false), false)
  assert.equal(space.pin('a', 'view'), true)
  assert.equal(w.of('commit')[2].reason, 'pin')
  assert.equal(w.of('commit')[2].page.elements[0].at.to, 'view')
  assert.equal(space.pin('a', 'page'), false)
  assert.equal(w.of('refused').length, 0)
  space.setPage(w.of('commit')[1].page)
  assert.equal(space.max('b', true), true)
  assert.equal(space.max('a'), true)                         // toggles off
  assert.equal(w.of('commit').at(-1).page.elements.find((e: any) => e.id === 'a').max, undefined)
})

test('moveTo and resizeTo follow the rules of a drop, keep the rectangle, no magnet', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(400, 10) })]))
  assert.equal(space.moveTo('a', { x: 92, y: 10 }), true)
  assert.deepEqual(w.of('commit')[0].page.elements.find((e: any) => e.id === 'a').at, at(92, 10))   // 8 px from b: no magnet
  assert.deepEqual(space.rectOf('a'), { x: 92, y: 10, width: 300, height: 200 })
  space.setPage(w.of('commit')[0].page)
  assert.equal(space.moveTo('a', { x: 92, y: 10 }), false)
  assert.equal(space.moveTo('a', { x: -50, y: 9999 }), true)
  assert.deepEqual(space.rectOf('a'), { x: 8, y: 800 - 8 - 200, width: 300, height: 200 })
  assert.equal(space.resizeTo('b', { width: 420.4, height: 100 }), true)
  assert.equal(w.of('commit').at(-1).reason, 'resize')
  const b = w.of('commit').at(-1).page.elements.find((e: any) => e.id === 'b')
  assert.deepEqual([b.width, b.height], [420, 160])
  space.setPage(w.of('commit').at(-1).page)
  assert.equal(space.resizeTo('b', { width: 420, height: 160 }), false)
})

test('moveTo with overlap false separates', () => {
  const { space } = make(page([win('a'), win('b', { at: at(400, 10) })], { overlap: false }))
  assert.equal(space.moveTo('a', { x: 390, y: 10 }), true)
  const r = space.rectOf('a')!
  const b = space.rectOf('b')!
  assert.equal(r.x < b.x + b.width && r.x + r.width > b.x && r.y < b.y + b.height && r.y + r.height > b.y, false)
})

test('open: a window with a free id, cascaded, in front, sized by the application', () => {
  const rules = { sizeOf: (app: string) => (app === 'clock' ? { min: { width: 100, height: 100 }, initial: { width: 320, height: 240 } } : undefined) }
  const { space, w } = make(page([win('w-1')]), { rules })
  const id = space.open('clock')
  assert.equal(id, 'w-2')
  const c = w.of('commit')[0]
  assert.deepEqual([c.reason, c.id], ['open', 'w-2'])
  assert.deepEqual(ids(c.page.elements), ['w-1', 'w-2'])
  assert.deepEqual([c.page.elements[1].width, c.page.elements[1].height], [320, 240])
  assert.deepEqual(c.page.elements[1].at, at(8 + 24, 8 + 24))
  assert.equal(space.page.elements.length, 1)
})

test('open: at, size, options and a given id', () => {
  const { space, w } = make(page([]))
  assert.equal(space.open('clock', { id: 'mine', at: { x: 300, y: 200 }, size: { width: 400, height: 250 }, options: { a: 1 } }), 'mine')
  const e = w.of('commit')[0].page.elements[0]
  assert.deepEqual([e.id, e.width, e.height, e.at, e.options], ['mine', 400, 250, at(300, 200), { a: 1 }])
  assert.equal(space.open('clock', { id: 'bad id' }), 'w-1')
})

test('open: with overlap false the new window is put where it covers nothing; in a stack it is the front window', () => {
  const { space, w } = make(page([win('w-1', { at: at(8, 8) })], { overlap: false }))
  space.open('clock', { at: { x: 20, y: 20 } })
  const c = w.of('commit')[0].page
  const after = createSpace({ page: c, view })
  const a = after.rectOf('w-1')!
  const b = after.rectOf('w-2')!
  assert.equal(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y, false)
  const phone = make(page([win('a')]), { profile: 'phone' })
  phone.space.open('clock')
  assert.equal(ids(phone.w.of('commit')[0].page.elements).at(-1), 'w-1')
})

test('open in a profile with its own layout adds the window to that list only', () => {
  const p = { v: 1, elements: [win('a')], layouts: { tablet: [win('a')] } }
  const { space, w } = make(p as SpacePage, { profile: 'tablet' })
  space.open('clock')
  const c = w.of('commit')[0].page
  assert.deepEqual(ids(c.layouts.tablet), ['a', 'w-1'])
  assert.deepEqual(ids(c.elements), ['a'])
})

test('open: an application the registry does not know is refused; without a registry any name goes', () => {
  const { space, w } = make(page([]))
  assert.equal(space.open('anything'), 'w-1')
  assert.equal(w.of('refused').length, 0)
  assert.equal(space.open(''), null)
  assert.equal(space.open('x'.repeat(65)), null)
  assert.equal(reasons(w).length, 2)
  const knows = make(page([]), { rules: { knows: () => false } })
  assert.equal(knows.space.open('clock'), null)
  assert.deepEqual(reasons(knows.w), ['open:w-1:invalid'])
})

test('close removes the element in every list and re-anchors what hung from it', () => {
  const p = { v: 1, elements: [win('a'), zone('z', 'a'), win('b', { at: { to: 'element', id: 'a', side: 'right', align: 'start', gap: 8, offset: 0 } })], layouts: { phone: [win('a'), win('b')] } }
  const { space, w } = make(p as SpacePage)
  assert.equal(space.close('a'), true)
  const c = w.of('commit')[0]
  assert.deepEqual([c.reason, c.id], ['close', 'a'])
  assert.deepEqual(ids(c.page.elements), ['b'])
  assert.deepEqual(ids(c.page.layouts.phone), ['b'])
  assert.deepEqual(c.page.elements[0].at, at(318, 10))        // stays where it was
  assert.equal(space.close('a'), true)
  assert.equal(space.close('zz'), false)
})

test('detach: a zone becomes an element of the page at this rectangle; attach puts it back', () => {
  const { space, w } = make(page([win('a')]))
  const id = space.detach('a', 'dock', { x: 600.4, y: 100, width: 120, height: 48 })
  assert.equal(id, 'z-1')
  const c = w.of('commit')[0]
  assert.deepEqual([c.reason, c.id], ['detach', 'z-1'])
  assert.deepEqual(c.page.elements[1], { id: 'z-1', kind: 'zone', owner: 'a', zone: 'dock', width: 120, height: 48, at: { to: 'page', corner: 'top-right', x: 280, y: 100 } })
  space.setPage(c.page)
  assert.equal(space.detach('a', 'dock', { x: 0, y: 0, width: 10, height: 10 }), null)        // already out
  assert.equal(space.detach('a', 'bar', { x: 0, y: 0, width: 10, height: 10 }), 'z-2')
  assert.equal(space.attach('z-1'), true)
  assert.equal(w.of('commit').at(-1).reason, 'attach')
  assert.deepEqual(ids(w.of('commit').at(-1).page.elements), ['a'])
})

test('ownLayout makes what is on screen the layout of the profile, autoLayout gives it back', () => {
  const { space, w } = make(page([win('a'), win('b'), zone('z', 'b')]), { profile: 'tablet' })
  assert.equal(space.ownLayout(), true)
  const c = w.of('commit')[0]
  assert.deepEqual([c.reason, c.id], ['layout', null])
  const own = c.page.layouts.tablet
  assert.deepEqual(ids(own), ['a', 'b', 'z'])
  assert.equal(own[0].width, space.rectOf('a')!.width)
  assert.deepEqual(own[0].at, at(space.rectOf('a')!.x, space.rectOf('a')!.y))
  assert.deepEqual(own[2].at.to, 'element')              // the zone below b, same rectangle: its anchor is kept
  assert.deepEqual(c.page.elements[0].width, 300)        // the reference layout is untouched
  space.setPage(c.page)
  assert.equal(hasOwnLayout(space.page, 'tablet'), true)
  assert.equal(space.ownLayout(), false)                 // nothing to change
  assert.deepEqual(space.rectOf('a'), createSpace({ page: { ...c.page, layouts: undefined }, view, profile: 'tablet' }).rectOf('a'))
  assert.equal(space.autoLayout(), true)
  assert.equal(w.of('commit').at(-1).page.layouts, undefined)
  space.setPage(w.of('commit').at(-1).page)
  assert.equal(space.autoLayout(), false)
  assert.equal(w.of('refused').length, 0)
})

test('ownLayout refuses past eight layouts and keeps a maximised window as it is', () => {
  const layouts: Record<string, any> = {}
  for (let i = 0; i < 8; i++) layouts[`p${i}`] = []
  const full = make({ v: 1, elements: [win('a')], layouts } as SpacePage)
  assert.equal(full.space.ownLayout(), false)
  assert.deepEqual(reasons(full.w), ['ownLayout:desktop:full'])
  const m = make(page([win('a', { max: true })]))
  assert.equal(m.space.ownLayout(), true)
  const e = m.w.of('commit')[0].page.layouts.desktop[0]
  assert.deepEqual([e.width, e.height, e.max], [300, 200, true])
})

test('a commit is the cleaned page, even when the rules make something go', () => {
  const { space, w } = make(page([win('a')]), { rules: { knows: (e) => e.id !== 'w-1' } })
  assert.equal(space.open('clock'), null)
  assert.deepEqual(reasons(w), ['open:w-1:invalid'])
})

test('layoutOf of a commit follows the profile', () => {
  const { space, w } = make({ v: 1, elements: [win('a')], layouts: { desktop: [win('a'), win('b')] } } as SpacePage)
  space.raise('a')
  assert.deepEqual(ids(layoutOf(w.of('commit')[0].page, 'desktop')), ['b', 'a'])
  assert.equal(sanitizeSpace(w.of('commit')[0].page).layouts!.desktop!.length, 2)
})

// ---- can: the silent query

type Word = 'move' | 'resize' | 'raise' | 'max'
const WORDS: Word[] = ['move', 'resize', 'raise', 'max']
/** The real call a word stands for, on a space of its own, so one call never changes what the next one sees. */
const real = (s: Space, word: Word, id: string): boolean => {
  if (word === 'raise') return s.raise(id)
  if (word === 'max') return s.max(id)
  const g = s.grab(id, word === 'move' ? { at: { x: 20, y: 20 } } : { at: { x: 20, y: 20 }, kind: 'resize', edge: 'se' })
  g?.cancel()
  return g !== null
}

test('can: free, tiled (automatic and own layout), stack, maximised, held and unknown, and it agrees with the real calls', () => {
  const cases: { name: string; build: () => ReturnType<typeof make>; id: string; expect: Record<Word, boolean> }[] = [
    { name: 'free', build: () => make(page([win('a'), win('b', { at: at(500, 10) })])), id: 'a', expect: { move: true, resize: true, raise: true, max: true } },
    { name: 'free, in front', build: () => make(page([win('b', { at: at(500, 10) }), win('a')])), id: 'a', expect: { move: true, resize: true, raise: false, max: true } },
    { name: 'tiled automatic', build: () => make(page([win('a'), win('b')]), { profile: 'tablet' }), id: 'a', expect: { move: true, resize: false, raise: false, max: true } },
    { name: 'tiled own layout', build: () => { const m = make(page([win('a'), win('b', { at: at(500, 10) })]), { profile: 'tablet' }); m.space.setPage({ ...m.space.page, layouts: { tablet: [win('a'), win('b', { at: at(500, 10) })] } }); return m }, id: 'a', expect: { move: true, resize: true, raise: true, max: true } },
    { name: 'stack', build: () => make(page([win('a'), win('b')]), { profile: 'phone' }), id: 'a', expect: { move: false, resize: false, raise: true, max: true } },
    { name: 'maximised', build: () => make(page([win('a', { max: true })])), id: 'a', expect: { move: false, resize: false, raise: false, max: true } },
    { name: 'unknown', build: () => make(page([win('a')])), id: 'zz', expect: { move: false, resize: false, raise: false, max: false } },
    { name: 'held by another pointer', build: () => { const m = make(page([win('a'), win('b', { at: at(500, 10) })])); m.space.grab('a', { at: { x: 20, y: 20 }, pointer: 'p1' }); return m }, id: 'a', expect: { move: false, resize: false, raise: false, max: true } },
  ]
  for (const c of cases) {
    for (const word of WORDS) {
      const { space, w } = c.build()
      w.clear()
      assert.equal(space.can(word, c.id), c.expect[word], `${c.name}: can(${word})`)
      assert.equal(w.log.length, 0, `${c.name}: can(${word}) emits nothing`)
      if (c.id !== 'zz') {
        w.clear()
        const before = space.page
        space.can(word, c.id)
        assert.equal(space.page, before)
        assert.equal(w.log.length, 0)
      }
      // What `can` says is what the real call does: true is followed by a success, false by a refusal for move, resize and max.
      const ok = real(space, word, c.id)
      if (c.expect[word]) assert.ok(ok, `${c.name}: ${word} succeeds`)
      else if (word !== 'raise') {
        assert.ok(!ok, `${c.name}: ${word} fails`)
        assert.ok(reasons(w).length > 0, `${c.name}: ${word} says why`)
      } else assert.ok(!ok || c.name === 'held by another pointer', `${c.name}: raise changes nothing`)
    }
  }
})

test('can: a window raised already in front, a zone, wrong arguments and edit none', () => {
  const { space, w } = make(page([win('a'), zone('z', 'a')]))
  w.clear()
  assert.equal(space.can('raise', 'a'), false, 'already in front')
  assert.equal(space.can('max', 'z'), false, 'only a window is maximised')
  for (const bad of [undefined, null, 3, {}, []]) for (const word of WORDS) assert.equal(space.can(word, bad as never), false)
  assert.equal(space.can('nope' as never, 'a'), false)
  assert.equal(w.log.length, 0)
  const none = make(page([win('a'), win('b', { at: at(500, 10) })]), { profile: { ...SPACE_PROFILES.desktop, edit: 'none' } as never })
  for (const word of ['move', 'resize', 'max'] as const) assert.equal(none.space.can(word, 'a'), false)
  assert.equal(none.w.log.length, 0)
})

test('can: false after destroy, and silent', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(500, 10) })]))
  space.destroy()
  for (const word of WORDS) assert.equal(space.can(word, 'a'), false)
  assert.equal(w.of('refused').length, 0)
})

test('setActive emits budget once per real change and never for the same value', () => {
  const s = createSpace({ page: page([win('a')]), view: { width: 1000, height: 800 } })
  const seen: boolean[] = []
  s.on('budget', () => seen.push(s.active))
  s.setActive(true)
  assert.deepEqual(seen, [])
  s.setActive(false)
  s.setActive(false)
  assert.deepEqual(seen, [false])
  assert.equal(s.mountOf('a'), 'frozen')
  s.setActive(true)
  assert.deepEqual(seen, [false, true])
  assert.equal(s.mountOf('a'), 'animated')
  s.setActive('yes' as never)
  assert.equal(seen.length, 2)
  s.destroy()
  s.setActive(false)
  assert.equal(seen.length, 2)
})

test('a move grab that has not travelled is not magnetised: a press only raises', () => {
  const near = () => page([win('a'), win('b', { at: at(316, 10) })])      // b is 6 px from a's right edge: inside snap (16)
  const { space, w } = make(near())
  const g = space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 20, y: 20 })
  assert.deepEqual(space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.deepEqual(space.grabs()[0]!.to, [])
  assert.equal(space.grabs()[0]!.anchor, null)
  assert.equal(g.drop(), true)
  assert.equal(w.of('commit').length, 1)
  assert.equal(w.of('commit')[0].reason, 'raise')
  const a = w.of('commit')[0].page.elements.find((e: any) => e.id === 'a')
  assert.deepEqual(a.at, at(10, 10))
  assert.deepEqual(w.of('layout').filter((l: any) => l.elements?.some?.((p: any) => p.id === 'a' && p.rect.x !== 10)), [])

  // already in front: nothing at all
  const front = make(page([win('b', { at: at(316, 10) }), win('a')]))
  const f = front.space.grab('a', { at: { x: 20, y: 20 } })!
  f.move({ x: 20, y: 20 })
  assert.equal(f.drop(), false)
  assert.equal(front.w.of('commit').length, 0)

  // the same grab moved by one pixel is magnetised, as before
  const m = make(near())
  const h = m.space.grab('a', { at: { x: 20, y: 20 } })!
  h.move({ x: 21, y: 20 })
  assert.deepEqual(m.space.rectOf('a'), { x: 8, y: 10, width: 300, height: 200 })   // stuck to b at the gap
  assert.deepEqual(m.space.grabs()[0]!.to, ['b'])
  assert.equal(h.drop(), true)
  const ma = m.w.of('commit')[0].page.elements.find((e: any) => e.id === 'a')
  assert.equal(m.w.of('commit')[0].reason, 'move')
  assert.equal(ma.at.to, 'element')

  // once it has travelled, coming back to the start keeps the magnet
  const back = make(near())
  const k = back.space.grab('a', { at: { x: 20, y: 20 } })!
  k.move({ x: 21, y: 20 })
  k.move({ x: 20, y: 20 })
  assert.deepEqual(back.space.grabs()[0]!.to, ['b'])
  k.cancel()
})

test('a resize grab or a detach grab that has not moved proposes nothing', () => {
  const { space, w } = make(page([win('a'), win('b', { at: at(316, 10) })]))
  const r = space.grab('a', { at: { x: 310, y: 100 }, kind: 'resize', edge: 'e' })!
  r.move({ x: 310, y: 100 })
  assert.equal(r.drop(), false)
  assert.equal(w.of('commit').length, 0)
  const z = space.grabZone('a', 'dock', { at: { x: 30, y: 110 }, rect: { x: 20, y: 100, width: 100, height: 40 } })!
  z.move({ x: 30, y: 110 })
  assert.equal(z.drop(), false)
  assert.equal(w.of('commit').length, 0)
})

test('pin on a maximised window anchors its restored rectangle, not the maximised one, and it stays maximised', () => {
  for (const profile of ['desktop', 'phone'] as const) {
    const base = page([win('a', { at: at(120, 90) })])
    const { space, w } = make({ ...base, layouts: { [profile]: base.elements } }, { profile })
    const before = { ...space.resolved.elements[0]!.rect }
    assert.equal(space.max('a', true), true)
    apply(space, w)
    assert.equal(space.pin('a', 'view'), true, profile)
    const pinned = apply(space, w).page.layouts![profile]![0] as any
    assert.equal(pinned.max, true)
    assert.equal(pinned.at.to, 'view')
    assert.equal(space.max('a', false), true)
    apply(space, w)
    if (profile === 'desktop') assert.deepEqual({ ...space.resolved.elements[0]!.rect }, before)
    else assert.deepEqual(pinned.at, nearestAnchor({ x: 120, y: 90, width: pinned.width, height: pinned.height }, view, 'view'))
  }
})
