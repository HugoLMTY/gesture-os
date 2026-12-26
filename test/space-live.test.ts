// connectSpaceLive: the grabs of a free page seen by the other screens that show it, through a channel of a canvas of `createPlaces`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPlaces, PLACE_LIMITS } from '../src/presence/places.ts'
import { createSpace, connectSpaceLive } from '../src/space/index.ts'
import type { Space, SpaceAnchor, SpacePage } from '../src/space/index.ts'
import { rig, screen, raw } from './presence-fixtures.ts'
import type { Rig } from './presence-fixtures.ts'
import { page, win } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const tl = (x: number, y: number): SpaceAnchor => ({ to: 'page', corner: 'top-left', x, y })
const two = (): SpacePage => page([win('a'), win('b', { at: tl(500, 50) })])
const settle = (r: Rig) => { for (let i = 0; i < 4; i++) { r.clock.advance(0); r.flush() } }
/** The channel sends at most ten states a second: lets the pending one go, then the messages travel. */
const pump = (r: Rig) => { r.clock.advance(150); settle(r) }

interface Side { s: ReturnType<typeof screen>; space: Space; canvas: ReturnType<ReturnType<typeof createPlaces>['canvas']>; off: () => void }
function side(r: Rig, id: string, o: { page?: SpacePage; view?: { width: number; height: number }; role?: 'observer' | 'full'; name?: string; connect?: boolean } = {}): Side {
  const s = screen(r, id, { cursorHz: 0, ...(o.role ? { role: o.role } : {}) })
  const places = createPlaces({ presence: s.p })
  const canvas = places.canvas('page', { shown: true })
  const space = createSpace({ page: o.page ?? two(), view: o.view ?? view })
  const off = o.connect === false ? () => {} : connectSpaceLive(space, canvas, { me: id, ...(o.name ? { name: o.name } : {}) })
  return { s, space, canvas, off }
}
/** Two screens on the same page, joined and settled. */
function pair(o: Parameters<typeof side>[2] = {}, ob: Parameters<typeof side>[2] = {}) {
  const r = rig()
  const a = side(r, 'a', o)
  const b = side(r, 'b', ob)
  settle(r)
  return { r, a, b }
}
const host = (from: Side, to: Side[]) => from.space.on('commit', (e) => { for (const t of [from, ...to]) t.space.setPage(e.page) })

test('a grab at A is a hold at B, at the same rectangle, and follows the moves', () => {
  const { r, a, b } = pair()
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  assert.deepEqual(a.space.rectOf('a'), { x: 210, y: 130, width: 300, height: 200 })
  assert.deepEqual(b.space.rectOf('a'), a.space.rectOf('a'))
  assert.deepEqual(b.space.holds(), [{ id: 'a', by: 'a', rect: a.space.rectOf('a')! }])
  g.move({ x: 320, y: 340 }, { free: true })
  pump(r)
  assert.deepEqual(b.space.rectOf('a'), a.space.rectOf('a'))
  // B cannot take it meanwhile, and A has no hold of B's
  assert.equal(b.space.grab('a', { at: { x: 330, y: 350 } }), null)
  assert.equal(b.space.can('move', 'a'), false)
  assert.equal(a.space.holds().length, 0)
  g.cancel()
})

test('a resize is followed in position and size', () => {
  const { r, a, b } = pair()
  const g = a.space.grab('a', { at: { x: 310, y: 210 }, kind: 'resize', edge: 'se' })!
  g.move({ x: 410, y: 290 })
  pump(r)
  assert.deepEqual(a.space.rectOf('a'), { x: 10, y: 10, width: 400, height: 280 })
  assert.deepEqual(b.space.rectOf('a'), { x: 10, y: 10, width: 400, height: 280 })
  const w = a.space.grab('b', { at: { x: 500, y: 100 }, kind: 'resize', edge: 'w', pointer: 'p2' })!
  w.move({ x: 460, y: 100 })
  pump(r)
  assert.deepEqual(b.space.rectOf('b'), a.space.rectOf('b'))
  g.cancel(); w.cancel()
})

test('the drop keeps the rectangle at B until the host gives the page, then B can grab again', () => {
  const { r, a, b } = pair()
  const commits: unknown[] = []
  a.space.on('commit', (e) => { commits.push(e.page) })
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  assert.equal(g.drop(), true)
  pump(r)
  const dropped = a.space.rectOf('a')!
  assert.deepEqual(b.space.rectOf('a'), dropped, 'where it was dropped, not back where it was')
  assert.deepEqual(b.space.holds(), [])
  assert.equal(b.space.can('move', 'a'), true)
  assert.equal(b.space.page.elements[0]!.at.to === 'page' && (b.space.page.elements[0]!.at as { x: number }).x, 10, 'the page of B is not changed by the channel')
  a.space.setPage(commits[0] as SpacePage); b.space.setPage(commits[0] as SpacePage)
  assert.deepEqual(b.space.rectOf('a'), dropped)
  assert.deepEqual(a.space.rectOf('a'), dropped)
})

test('a cancel gives the element back at B', () => {
  const { r, a, b } = pair()
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  assert.notDeepEqual(b.space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  g.cancel()
  pump(r)
  assert.deepEqual(b.space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.deepEqual(b.space.holds(), [])
  // moved back to where it started: the hold ends, and starts again with the next move
  const h = a.space.grab('a', { at: { x: 20, y: 20 } })!
  h.move({ x: 120, y: 120 }, { free: true }); pump(r)
  assert.equal(b.space.holds().length, 1)
  h.move({ x: 20, y: 20 }, { free: true }); pump(r)
  assert.equal(b.space.holds().length, 0)
  h.move({ x: 60, y: 90 }, { free: true }); pump(r)
  assert.equal(b.space.holds().length, 1)
  h.cancel()
})

test('A leaving in the middle of a grab frees the element at B', () => {
  const { r, a, b } = pair()
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  assert.equal(b.space.holds().length, 1)
  a.s.p.destroy(); a.s.t.close?.()
  pump(r)
  assert.deepEqual(b.space.holds(), [])
  assert.deepEqual(b.space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
  assert.equal(b.space.can('move', 'a'), true)
})

test('a smaller view at B keeps the held window against its corner', () => {
  const r = rig()
  const p = page([win('a', { at: { to: 'page', corner: 'bottom-right', x: 20, y: 20 } })])
  const a = side(r, 'a', { page: p })
  const b = side(r, 'b', { page: p, view: { width: 700, height: 500 } })
  settle(r)
  const g = a.space.grab('a', { at: { x: 800, y: 600 } })!
  g.move({ x: 700, y: 560 }, { free: true })
  pump(r)
  const ra = a.space.rectOf('a')!
  const rb = b.space.rectOf('a')!
  assert.equal(view.width - (ra.x + ra.width), 700 - (rb.x + rb.width), 'same distance to the right edge')
  assert.equal(view.height - (ra.y + ra.height), 500 - (rb.y + rb.height), 'same distance to the bottom edge')
  assert.ok(rb.x >= 0 && rb.y >= 0)
  g.cancel()
})

test('two screens taking the same element: each keeps its grab, nobody is arbitrated', () => {
  const { r, a, b } = pair()
  const ga = a.space.grab('a', { at: { x: 20, y: 20 } })!
  const gb = b.space.grab('a', { at: { x: 30, y: 30 } })!
  assert.ok(ga && gb)
  ga.move({ x: 220, y: 140 }, { free: true })
  gb.move({ x: 400, y: 400 }, { free: true })
  pump(r)
  assert.equal(a.space.holds().length, 0)
  assert.equal(b.space.holds().length, 0)
  assert.deepEqual(a.space.rectOf('a'), { x: 210, y: 130, width: 300, height: 200 })
  assert.deepEqual(b.space.rectOf('a'), { x: 380, y: 380, width: 300, height: 200 })
  ga.cancel(); gb.cancel()
})

test('a state that arrives late after the end is ignored; the end keeps or not as it says', () => {
  const r = rig()
  const a = screen(r, 'a', { cursorHz: 0 })
  createPlaces({ presence: a.p }).canvas('page', { shown: true })
  const b = side(r, 'b')
  settle(r)
  const state = (n: number, x: number) => raw(a, 'x:ch:space', { sp: 'canvas:page', st: { 'h:a': { by: 'a', n, at: tl(x, 40) } } })
  state(1, 300); settle(r)
  assert.deepEqual(b.space.rectOf('a'), { x: 300, y: 40, width: 300, height: 200 })
  raw(a, 'x:ch:space', { sp: 'canvas:page', c: 'end', b: { id: 'a', n: 1, dropped: true } }); settle(r)
  assert.deepEqual(b.space.holds(), [])
  assert.deepEqual(b.space.rectOf('a'), { x: 300, y: 40, width: 300, height: 200 }, 'kept')
  state(1, 400); settle(r)
  assert.deepEqual(b.space.rectOf('a'), { x: 300, y: 40, width: 300, height: 200 }, 'the late state of the same grab is ignored')
  state(2, 500); settle(r)
  assert.equal(b.space.holds().length, 1, 'a new grab is another one')
  raw(a, 'x:ch:space', { sp: 'canvas:page', c: 'end', b: { id: 'a', n: 2, dropped: false } }); settle(r)
  assert.deepEqual(b.space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 }, 'cancelled: back')
  // the null that follows forgets the end, so a participant that starts again from 1 is heard
  raw(a, 'x:ch:space', { sp: 'canvas:page', st: { 'h:a': null } }); settle(r)
  state(2, 600); settle(r)
  assert.equal(b.space.rectOf('a')!.x, 600)
  // an end from someone else than the holder, or about another grab, ends nothing
  const c = screen(r, 'c', { cursorHz: 0 }); createPlaces({ presence: c.p }).canvas('page', { shown: true }); settle(r)
  raw(c, 'x:ch:space', { sp: 'canvas:page', c: 'end', b: { id: 'a', n: 2, dropped: false } }); settle(r)
  raw(a, 'x:ch:space', { sp: 'canvas:page', c: 'end', b: { id: 'a', n: 9, dropped: false } }); settle(r)
  assert.equal(b.space.holds().length, 1)
})

test('a role that cannot write announces nothing, and sends no end', () => {
  const r = rig()
  const a = side(r, 'a', { role: 'observer' })
  const b = side(r, 'b')
  settle(r)
  const before = r.log.filter((e) => e.type === 'x:ch:space').length
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  g.drop()
  pump(r)
  assert.equal(r.log.filter((e) => e.type === 'x:ch:space').length, before)
  assert.deepEqual(b.space.holds(), [])
})

test('what is not readable in the channel does nothing', () => {
  const r = rig()
  const a = screen(r, 'a', { cursorHz: 0 })
  createPlaces({ presence: a.p }).canvas('page', { shown: true })
  const b = side(r, 'b')
  settle(r)
  const bad: unknown[] = [
    null, 5, 'x', [], {}, { by: 'a' }, { by: 'a', n: 1 }, { by: 'a', n: 1, at: 5 }, { by: 'a', n: -1, at: tl(1, 1) }, { by: 'a', n: 1.5, at: tl(1, 1) },
    { by: '', n: 1, at: tl(1, 1) }, { by: 'x'.repeat(101), n: 1, at: tl(1, 1) }, { by: 5, n: 1, at: tl(1, 1) },
    { by: 'a', n: 1, at: { to: 'page', corner: 'nope', x: 1, y: 1 } }, { by: 'a', n: 1, at: tl(1, 1), w: 10 }, { by: 'a', n: 1, at: tl(1, 1), w: -1, h: 5 },
    { by: 'a', n: 1, at: tl(1, 1), w: 'x', h: 5 }, { by: 'nobody', n: 1, at: tl(1, 1) }, { by: 'b', n: 1, at: tl(1, 1) },
    { by: 'a', n: 1, at: { to: 'element', id: 'ghost', side: 'right', align: 'start', gap: 0, offset: 0 } },
  ]
  for (const v of bad) raw(a, 'x:ch:space', { sp: 'canvas:page', st: { 'h:a': v } })
  raw(a, 'x:ch:space', { sp: 'canvas:page', st: { 'h:nope': { by: 'a', n: 1, at: tl(1, 1) }, 'h:': { by: 'a', n: 1, at: tl(1, 1) }, junk: 1, 'h:a b': { by: 'a', n: 1, at: tl(1, 1) } } })
  raw(a, 'x:ch:space', { sp: 'canvas:page', c: 'end', b: 'x' })
  raw(a, 'x:ch:space', { sp: 'canvas:page', c: 'end', b: { id: 5, n: 1 } })
  raw(a, 'x:ch:space', { sp: 'canvas:page', c: 'other', b: { id: 'a', n: 1 } })
  settle(r)
  assert.deepEqual(b.space.holds(), [])
  assert.deepEqual(b.space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
})

test('off(): my keys are cleared, the holds I showed fall, nothing is heard any more', () => {
  const { r, a, b } = pair()
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  const h = b.space.grab('b', { at: { x: 510, y: 60 } })!
  h.move({ x: 610, y: 160 }, { free: true })
  pump(r)
  assert.equal(b.space.holds().length, 1)
  assert.equal(a.space.holds().length, 1)
  a.off()
  pump(r)
  assert.deepEqual(b.space.holds(), [], 'my key is null at B')
  assert.deepEqual(a.space.holds(), [], 'what I showed falls')
  a.off()                                                         // twice: nothing
  g.move({ x: 300, y: 300 }, { free: true })
  pump(r)
  assert.deepEqual(b.space.holds(), [])
  b.off()
  h.move({ x: 650, y: 200 }, { free: true })
  pump(r)
  assert.equal(a.space.holds().length, 0)
  g.cancel(); h.cancel()
})

test('a bad name, no id, a canvas that throws: nothing connected, nothing thrown', () => {
  const r = rig()
  const s = screen(r, 'a', { cursorHz: 0 })
  const canvas = createPlaces({ presence: s.p }).canvas('page', { shown: true })
  const space = createSpace({ page: two(), view })
  assert.doesNotThrow(() => connectSpaceLive(space, canvas, { me: 'a', name: 'Bad Name' })())
  assert.doesNotThrow(() => connectSpaceLive(space, canvas, { me: '' })())
  assert.doesNotThrow(() => connectSpaceLive(space, canvas, null as never)())
  assert.doesNotThrow(() => connectSpaceLive(space, null as never, { me: 'a' })())
  assert.doesNotThrow(() => connectSpaceLive(space, { channel() { throw new Error('x') }, here: () => [], on: () => () => {} } as never, { me: 'a' })())
})

test('a name of its own keeps two spaces on one canvas apart', () => {
  const r = rig()
  const mk = (id: string, name: string) => {
    const s = screen(r, id, { cursorHz: 0 })
    const canvas = createPlaces({ presence: s.p }).canvas('page', { shown: true })
    const space = createSpace({ page: two(), view })
    return { space, off: connectSpaceLive(space, canvas, { me: id, name }) }
  }
  const a1 = mk('a', 'one'), b1 = mk('b', 'one'), b2 = mk('c', 'two')
  settle(r)
  const g = a1.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  assert.equal(b1.space.holds().length, 1)
  assert.equal(b2.space.holds().length, 0)
  g.cancel()
})

test('the module imports the presence types only, and its key limit is the channel\'s', () => {
  const src = readFileSync(new URL('../src/space/live.ts', import.meta.url), 'utf8')
  for (const line of src.split('\n')) if (/^import\b/.test(line) && line.includes('presence')) assert.match(line, /^import type\b/, line)
  const limit = /const KEY_MAX = (\d+)/.exec(src)
  assert.equal(Number(limit?.[1]), PLACE_LIMITS.key)
})

test('the host shares the page: a drop at A reaches B as the page and the hold is gone', () => {
  const { r, a, b } = pair()
  host(a, [b])
  const g = a.space.grab('a', { at: { x: 20, y: 20 } })!
  g.move({ x: 220, y: 140 }, { free: true })
  pump(r)
  g.drop()
  pump(r)
  assert.deepEqual(b.space.rectOf('a'), a.space.rectOf('a'))
  assert.deepEqual(b.space.page, a.space.page)
  assert.deepEqual(b.space.holds(), [])
})
