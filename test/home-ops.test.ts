import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  movedPage, movedTile, sameHome, sanitizeHome, tilesInView, withAutoLandscape, withOwnLandscape, withPage, withoutPage, withoutTile, withTile,
  type HomeDoc, type HomeKind, type HomePage, type HomeRules, type HomeTile,
} from '../src/home/index.ts'
import type { GridLimits } from '../src/grid/geometry.ts'
import { ids, rules, tile } from './home-fixtures.ts'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const page = (id: string, tiles: HomeTile[] = [], extra: Partial<HomePage> = {}): HomePage => ({ id, kind: 'grid', tiles, ...extra })
const doc = (...pages: HomePage[]): HomeDoc => ({ v: 1, pages })
/** Every operation must leave a document that cleaning does not change. */
const valid = (d: HomeDoc, r: HomeRules = rules()) => assert.deepEqual(sanitizeHome(d, r), d)
const base = () => doc(page('a', [tile('x', 0, 0, 2, 1), tile('y', 2, 0)]), page('b', [tile('z', 0, 0, 4, 1)]), { id: 'app1', kind: 'app', app: 'clock', tiles: [] })

test('operations do not touch their input and give the document back when nothing can be done', () => {
  const d = base()
  const before = clone(d)
  const out = [
    withTile(d, 'a', tile('n', 0, 3)), withoutTile(d, 'a', 'x'), withPage(d, page('c')), withoutPage(d, 'b'), movedPage(d, 'a', 2),
    movedTile(d, 'a', 'y', 'b'), withOwnLandscape(d, 'a'),
  ]
  assert.deepEqual(d, before)
  for (const o of out) { assert.notEqual(o, d); valid(o) }
  assert.equal(withTile(d, 'nope', tile('n', 0, 0)), d)
  assert.equal(withTile(d, 'app1', tile('n', 0, 0)), d)
  assert.equal(withoutTile(d, 'a', 'nope'), d)
  assert.equal(withoutTile(d, 'nope', 'x'), d)
  assert.equal(withoutPage(d, 'nope'), d)
  assert.equal(movedPage(d, 'nope', 0), d)
  assert.equal(movedPage(d, 'a', 0), d)
  assert.equal(withAutoLandscape(d, 'a'), d)
  assert.equal(withOwnLandscape(d, 'app1'), d)
  assert.equal(withPage(d, { id: 'bad id', kind: 'grid', tiles: [] }), d)
})

test('withTile replaces the tile of that id or adds it last', () => {
  const d = base()
  const added = withTile(d, 'a', tile('n', 0, 3))
  assert.deepEqual(ids(added.pages[0]!.tiles), ['x', 'y', 'n'])
  const replaced = withTile(added, 'a', tile('x', 0, 5, 1, 1, { type: 'app', ref: 'clock' }))
  assert.deepEqual(ids(replaced.pages[0]!.tiles), ['x', 'y', 'n'])
  assert.equal(replaced.pages[0]!.tiles[0]!.ref, 'clock')
  assert.equal(replaced.pages[1], d.pages[1])   // other pages are shared, not copied
  valid(replaced)
})

test('withoutTile removes it from the portrait layout only', () => {
  const d = withOwnLandscape(base(), 'a')
  const out = withoutTile(d, 'a', 'x')
  assert.deepEqual(ids(out.pages[0]!.tiles), ['y'])
  assert.deepEqual(ids(out.pages[0]!.landscape), ['x', 'y'])
  valid(out)
})

test('with rules that give a landscape grid: an own layout starts from what the automatic one shows, a moved tile is fitted to that grid', () => {
  const own: GridLimits = { columns: 6, rows: 4, sizeOf: (id) => (id.startsWith('tall') ? { min: { w: 1, h: 1 }, max: { w: 2, h: 1 } } : undefined) }
  const given = rules({ landscape: own })
  const d = doc(page('a', [tile('tall1', 0, 0, 1, 4), tile('o', 2, 0)]), page('b', []))
  valid(d, given)
  const made = withOwnLandscape(d, 'a', given)
  assert.deepEqual(made.pages[0]!.landscape, [tile('tall1', 0, 0, 2, 1), tile('o', 0, 2)])
  assert.deepEqual(made.pages[0]!.landscape, tilesInView(d.pages[0]!, true, given))
  assert.equal(made.pages[0]!.tiles, d.pages[0]!.tiles)
  valid(made, given)
  // without the rules it starts from the layout transposed, as before
  assert.deepEqual(withOwnLandscape(d, 'a').pages[0]!.landscape, [tile('tall1', 0, 0, 4, 1), tile('o', 0, 2)])
  // a tile that arrives on a landscape page takes a size that grid allows
  const moved = movedTile(withOwnLandscape(d, 'b', given), 'a', 'tall1', 'b', true, given)
  const arrived = moved.pages[1]!.landscape!.find((t) => t.id === 'tall1')!
  assert.equal(arrived.width, 2)
  assert.equal(arrived.height, 1)
})

test('landscape edits: own layout starts from the transposed one; Auto drops it; the portrait layout is not touched', () => {
  const d = base()
  assert.equal(d.pages[0]!.landscape, undefined)
  const own = withOwnLandscape(d, 'a')
  assert.deepEqual(own.pages[0]!.landscape, tilesInView(d.pages[0]!, true))
  assert.equal(own.pages[0]!.tiles, d.pages[0]!.tiles)
  assert.equal(withOwnLandscape(own, 'a'), own)
  valid(own)
  const edited = withTile(own, 'a', tile('n', 5, 3), true)
  assert.deepEqual(ids(edited.pages[0]!.landscape), ['x', 'y', 'n'])
  assert.deepEqual(ids(edited.pages[0]!.tiles), ['x', 'y'])
  valid(edited)
  // a landscape edit on a page with no own layout edits the portrait one, transposed back: the page stays automatic
  const viaTile = withTile(d, 'a', tile('n', 5, 3), true)
  assert.equal('landscape' in viaTile.pages[0]!, false)
  assert.deepEqual(ids(viaTile.pages[0]!.tiles), ['x', 'y', 'n'])
  assert.deepEqual(viaTile.pages[0]!.tiles[2], tile('n', 3, 5))
  assert.deepEqual(tilesInView(viaTile.pages[0]!, true)[2], tile('n', 5, 3))
  valid(viaTile)
  const viaGone = withoutTile(d, 'a', 'x', true)
  assert.equal('landscape' in viaGone.pages[0]!, false)
  assert.deepEqual(ids(viaGone.pages[0]!.tiles), ['y'])
  const gone = withoutTile(edited, 'a', 'x', true)
  assert.deepEqual(ids(gone.pages[0]!.landscape), ['y', 'n'])
  const auto = withAutoLandscape(edited, 'a')
  assert.equal('landscape' in auto.pages[0]!, false)
  assert.deepEqual(tilesInView(auto.pages[0]!, true), tilesInView(d.pages[0]!, true))
  valid(auto)
})

test('withPage replaces in place, inserts at an index, appends by default', () => {
  const d = base()
  const swapped = withPage(d, page('b', [], { name: 'B' }))
  assert.deepEqual(swapped.pages.map((p) => p.id), ['a', 'b', 'app1'])
  assert.equal(swapped.pages[1]!.name, 'B')
  assert.deepEqual(withPage(d, page('c')).pages.map((p) => p.id), ['a', 'b', 'app1', 'c'])
  assert.deepEqual(withPage(d, page('c'), 0).pages.map((p) => p.id), ['c', 'a', 'b', 'app1'])
  assert.deepEqual(withPage(d, page('c'), 99).pages.map((p) => p.id), ['a', 'b', 'app1', 'c'])
  assert.deepEqual(withPage(d, page('c'), -4).pages.map((p) => p.id), ['c', 'a', 'b', 'app1'])
  assert.deepEqual(withPage(d, page('app1', [], { kind: 'app', app: 'sun' }), 0).pages.map((p) => p.id), ['app1', 'a', 'b'])
  assert.deepEqual(withPage(d, page('a'), 2).pages.map((p) => p.id), ['b', 'app1', 'a'])
  valid(withPage(d, page('c'), 1))
})

test('withoutPage and movedPage', () => {
  const d = base()
  assert.deepEqual(withoutPage(d, 'a').pages.map((p) => p.id), ['b', 'app1'])
  assert.deepEqual(movedPage(d, 'a', 2).pages.map((p) => p.id), ['b', 'app1', 'a'])
  assert.deepEqual(movedPage(d, 'app1', 0).pages.map((p) => p.id), ['app1', 'a', 'b'])
  assert.deepEqual(movedPage(d, 'a', 99).pages.map((p) => p.id), ['b', 'app1', 'a'])
  assert.deepEqual(movedPage(d, 'b', -3).pages.map((p) => p.id), ['b', 'a', 'app1'])
  assert.equal(movedPage(d, 'a', NaN), d)
  valid(movedPage(d, 'a', 1))
  valid(withoutPage(d, 'b'))
})

test('movedTile between grid pages: the first free place, with and without rules', () => {
  const d = doc(page('a', [tile('x', 0, 0, 2, 1), tile('y', 2, 0)]), page('b', [tile('z', 0, 0, 4, 1)]))
  const withRules = movedTile(d, 'a', 'y', 'b', false, rules())
  assert.deepEqual(ids(withRules.pages[0]!.tiles), ['x'])
  assert.deepEqual(withRules.pages[1]!.tiles.find((t) => t.id === 'y'), tile('y', 0, 1))
  valid(withRules)
  const without = movedTile(d, 'a', 'y', 'b')
  assert.deepEqual(without.pages[1]!.tiles.find((t) => t.id === 'y'), tile('y', 0, 1))
  assert.equal(without.pages[0]!.tiles.length, 1)
  // no rules: the used width is the grid, a full row sends the tile under
  const full = doc(page('a', [tile('y', 0, 0, 1, 2)]), page('b', [tile('z', 0, 0, 3, 1), tile('w', 0, 1, 3, 1)]))
  const down = movedTile(full, 'a', 'y', 'b')
  assert.deepEqual(down.pages[1]!.tiles.find((t) => t.id === 'y'), tile('y', 0, 2, 1, 2))
  // with rules a tile that does not fit is refused
  const crowded = doc(page('a', [tile('y', 0, 0)]), page('b', [tile('p', 0, 0, 4, 3), tile('q', 0, 3, 4, 3)]))
  assert.equal(movedTile(crowded, 'a', 'y', 'b', false, rules()), crowded)
  // rules bring the size into the allowed one
  const tall = doc(page('a', [tile('tall1', 0, 0, 1, 4)]), page('b'))
  const small = movedTile(tall, 'a', 'tall1', 'b', false, rules({ limits: { columns: 4, rows: 3, sizeOf: rules().limits.sizeOf } }))
  assert.equal(small.pages[1]!.tiles[0]!.height, 3)
})

test('movedTile refuses what cannot be moved', () => {
  const d = base()
  assert.equal(movedTile(d, 'a', 'x', 'a'), d)
  assert.equal(movedTile(d, 'a', 'nope', 'b'), d)
  assert.equal(movedTile(d, 'nope', 'x', 'b'), d)
  assert.equal(movedTile(d, 'a', 'x', 'nope'), d)
  assert.equal(movedTile(d, 'a', 'x', 'app1'), d)
  assert.equal(movedTile(d, 'app1', 'x', 'a'), d)
  assert.equal(movedTile(d, 'app1', 'x', 'a', false, rules({ kinds: { app: { take: () => null } } })), d)
  // the same id or, with uniqueRef, the same ref on the destination
  const dup = doc(page('a', [tile('x', 0, 0)]), page('b', [tile('x', 0, 0)]))
  assert.equal(movedTile(dup, 'a', 'x', 'b'), dup)
  const ref = doc(page('a', [tile('x', 0, 0, 1, 1, { ref: 'clock' })]), page('b', [tile('y', 0, 0, 1, 1, { ref: 'clock' })]))
  assert.notEqual(movedTile(ref, 'a', 'x', 'b', false, rules()), ref)
  assert.equal(movedTile(ref, 'a', 'x', 'b', false, rules({ uniqueRef: true })), ref)
})

test('movedTile in landscape: pages with a layout of their own change there only', () => {
  const d = withOwnLandscape(withOwnLandscape(doc(page('a', [tile('x', 0, 0, 1, 2)]), page('b', [tile('z', 0, 0)])), 'a'), 'b')
  const out = movedTile(d, 'a', 'x', 'b', true, rules())
  assert.deepEqual(ids(out.pages[0]!.landscape), [])
  assert.deepEqual(ids(out.pages[0]!.tiles), ['x'])           // portrait untouched
  assert.deepEqual(ids(out.pages[1]!.tiles), ['z'])
  const arrived = out.pages[1]!.landscape!.find((t) => t.id === 'x')!
  assert.deepEqual([arrived.width, arrived.height], [2, 1])   // the transposed tile, in a 6 x 4 grid
  assert.ok(arrived.col + arrived.width <= 6 && arrived.row + arrived.height <= 4)
  assert.deepEqual(ids(out.pages[1]!.landscape), ['z', 'x'])
  valid(out)
})

test('movedTile in landscape: automatic pages change in their portrait layout and stay automatic', () => {
  const d = doc(page('a', [tile('x', 0, 0, 1, 2)]), page('b', [tile('z', 0, 0)]))
  const out = movedTile(d, 'a', 'x', 'b', true, rules())
  assert.equal('landscape' in out.pages[0]!, false)
  assert.equal('landscape' in out.pages[1]!, false)
  assert.deepEqual(ids(out.pages[0]!.tiles), [])
  assert.deepEqual(ids(out.pages[1]!.tiles), ['z', 'x'])
  const shown = tilesInView(out.pages[1]!, true).find((t) => t.id === 'x')!
  assert.deepEqual([shown.width, shown.height], [2, 1])       // placed in the 6 x 4 landscape grid
  assert.ok(shown.col + shown.width <= 6 && shown.row + shown.height <= 4)
  const kept = out.pages[1]!.tiles.find((t) => t.id === 'x')!
  assert.deepEqual([kept.col, kept.row, kept.width, kept.height], [shown.row, shown.col, 1, 2])
  valid(out)
  // one page of each: the own layout changes alone, the automatic page changes in portrait
  const mixed = movedTile(withOwnLandscape(d, 'a'), 'a', 'x', 'b', true, rules())
  assert.deepEqual(ids(mixed.pages[0]!.landscape), [])
  assert.deepEqual(ids(mixed.pages[0]!.tiles), ['x'])
  assert.equal('landscape' in mixed.pages[1]!, false)
  assert.deepEqual(ids(mixed.pages[1]!.tiles), ['z', 'x'])
  valid(mixed)
})

// A fake page type: a list of names in `data`. It can give a name away as a tile and take a tile in.
const names: HomeKind = {
  sanitize: (d) => (Array.isArray(d) ? d.filter((x) => typeof x === 'string') : []),
  take: (data, id) => {
    const list = data as string[]
    if (!list.includes(id)) return null
    return { data: list.filter((n) => n !== id), tile: tile(`n-${id}`, 0, 0, 1, 1, { ref: id }) }
  },
  put: (data, t) => (t.ref === 'refused' ? null : [...(data as string[]), t.ref]),
}
const typed = (extra: Partial<HomeRules> = {}) => rules({ kinds: { names, takeOnly: { take: names.take }, putOnly: { put: names.put }, boom: { take: () => { throw new Error('x') }, put: () => { throw new Error('x') } } }, ...extra })
const mixed = () => doc(
  page('g', [tile('t', 0, 0, 1, 1, { ref: 'moon' }), tile('r', 1, 0, 1, 1, { ref: 'refused' })]),
  page('n', [], { kind: 'names', data: ['sun', 'star'] }),
  page('m', [], { kind: 'names', data: ['x'] }),
  page('to', [], { kind: 'takeOnly', data: ['q'] }),
  page('po', [], { kind: 'putOnly', data: [] }),
  { id: 'app1', kind: 'app', app: 'clock', tiles: [] },
)

test('movedTile from a declared page type: take gives the tile, a grid page places it at the first free spot', () => {
  const d = mixed()
  const out = movedTile(d, 'n', 'sun', 'g', false, typed())
  assert.deepEqual(out.pages[1]!.data, ['star'])
  assert.deepEqual(out.pages[0]!.tiles.find((t) => t.id === 'n-sun'), tile('n-sun', 2, 0, 1, 1, { ref: 'sun' }))
  valid(out, typed())
  assert.deepEqual(d.pages[1]!.data, ['sun', 'star'])   // the input is untouched
  assert.equal(movedTile(d, 'n', 'nope', 'g', false, typed()), d)        // take refuses
  assert.equal(movedTile(d, 'n', 'sun', 'g'), d)                          // no rules, no hook
  assert.equal(movedTile(d, 'n', 'sun', 'g', false, rules()), d)          // type not declared
  assert.equal(movedTile(d, 'to', 'q', 'g', false, typed()).pages[0]!.tiles.length, 3)
  assert.equal(movedTile(d, 'po', 'q', 'g', false, typed()), d)           // no take
})

test('movedTile to a declared page type: put gets the tile instead of a free place', () => {
  const d = mixed()
  const out = movedTile(d, 'g', 't', 'n', false, typed())
  assert.deepEqual(out.pages[1]!.data, ['sun', 'star', 'moon'])
  assert.deepEqual(ids(out.pages[0]!.tiles), ['r'])
  valid(out, typed())
  assert.equal(movedTile(d, 'g', 'r', 'n', false, typed()), d)            // put answers null
  assert.equal(movedTile(d, 'g', 't', 'n'), d)                            // no rules
  assert.equal(movedTile(d, 'g', 't', 'to', false, typed()), d)           // that type has no put
  assert.equal(movedTile(d, 'g', 't', 'app1', false, typed()), d)         // an app page never has a hook
})

test('movedTile between two declared types: take then put; a throwing hook is a refusal', () => {
  const d = mixed()
  const out = movedTile(d, 'n', 'star', 'm', false, typed())
  assert.deepEqual(out.pages[1]!.data, ['sun'])
  assert.deepEqual(out.pages[2]!.data, ['x', 'star'])
  assert.equal(movedTile(d, 'n', 'star', 'to', false, typed()), d)
  const handed = movedTile(d, 'to', 'q', 'po', false, typed())
  assert.deepEqual(handed.pages[3]!.data, [])
  assert.deepEqual(handed.pages[4]!.data, ['q'])
  const boom = doc(page('g', [tile('t', 0, 0)]), page('b', [], { kind: 'boom', data: [] }))
  assert.equal(movedTile(boom, 'g', 't', 'b', false, typed()), boom)
  assert.equal(movedTile(boom, 'b', 't', 'g', false, typed()), boom)
  // a grid destination that has no room refuses without having changed the source
  const crowded = doc(page('g', [tile('p', 0, 0, 4, 3), tile('q', 0, 3, 4, 3)]), page('n', [], { kind: 'names', data: ['sun'] }))
  assert.equal(movedTile(crowded, 'n', 'sun', 'g', false, typed()), crowded)
})

test('sameHome compares content, not key order or identity', () => {
  const a = base()
  assert.ok(sameHome(a, a))
  assert.ok(sameHome(a, clone(a)))
  const reordered = JSON.parse(JSON.stringify(a, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)))
  assert.ok(sameHome(a, reordered))
  assert.ok(!sameHome(a, movedPage(a, 'a', 1)))
  assert.ok(!sameHome(a, withTile(a, 'a', tile('n', 0, 3))))
  assert.ok(!sameHome(a, withOwnLandscape(a, 'a')))
  assert.ok(!sameHome(a, doc()))
  assert.ok(sameHome(doc(), { v: 1, pages: [] }))
  const odd: any = { v: 1, pages: [] }; odd.self = odd
  assert.ok(!sameHome(a, odd))
})
