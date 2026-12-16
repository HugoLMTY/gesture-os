import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GridLimits } from '../src/grid/geometry.ts'
import { landscapeLimits, landscapeOf, sanitizeHome, tilesInView } from '../src/home/index.ts'
import { ids, limits, rules, tile } from './home-fixtures.ts'

test('never throws, whatever it is given', () => {
  const weird: unknown[] = [undefined, null, 0, 'x', true, [], {}, { pages: 3 }, [null, 1, 'a', []], { v: 9, pages: [{ id: 5 }] }]
  for (const raw of weird) assert.deepEqual(sanitizeHome(raw, rules()), { v: 1, pages: [] })
  const cyc: any = { id: 'a', tiles: [] }
  cyc.tiles.push({ id: 't', col: 0, row: 0, width: 1, height: 1, options: cyc })
  assert.equal(sanitizeHome([cyc], rules()).pages[0]!.tiles[0]!.options, undefined)
  const throwing = rules({ knows: () => { throw new Error('boom') } })
  assert.deepEqual(sanitizeHome([{ id: 'a', tiles: [{ id: 't', col: 0, row: 0, width: 1, height: 1 }] }], throwing).pages[0]!.tiles, [])
})

test('accepts { v, pages } and a bare array; page ids are checked and unique, the first wins', () => {
  const pages = [{ id: 'a', name: 'First' }, { id: 'a', name: 'Dup' }, { id: 'b c' }, { id: '' }, { id: 'x'.repeat(33) }, { id: 'ok_1-2' }, 'nope']
  for (const raw of [pages, { v: 1, pages }]) {
    const doc = sanitizeHome(raw, rules())
    assert.deepEqual(doc.pages.map((p) => p.id), ['a', 'ok_1-2'])
    assert.equal(doc.pages[0]!.name, 'First')
    assert.equal(doc.pages[0]!.kind, 'grid')
    assert.deepEqual(doc.pages[0]!.tiles, [])
  }
})

test('maxPages: 24 by default, or the rule', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}` }))
  assert.equal(sanitizeHome(many, rules()).pages.length, 24)
  assert.equal(sanitizeHome(many, rules({ maxPages: 3 })).pages.length, 3)
  assert.equal(sanitizeHome(many, rules({ maxPages: 0 })).pages.length, 0)
})

test('tiles: type and ref defaults, bad entries, duplicates, outside the grid, overlaps', () => {
  const doc = sanitizeHome([{
    id: 'a',
    tiles: [
      { id: 'one', col: 0, row: 0, width: 1, height: 1 },
      { id: 'two', col: 1, row: 0, width: 1, height: 1, type: 'app', ref: 'clock' },
      { id: 'one', col: 3, row: 3, width: 1, height: 1 },                  // repeated id: dropped
      { id: 'nan', col: NaN, row: 0, width: 1, height: 1 },                // not a tile
      { id: 'far', col: 9, row: 9, width: 2, height: 2 },                  // brought into the grid
      { id: 'cover', col: 0, row: 0, width: 1, height: 1 },                // overlaps: pushed down
      { id: 'odd', col: 2, row: 0, width: 1, height: 1, type: 'banana', ref: '' },
      7, null,
    ],
  }], rules())
  const tiles = doc.pages[0]!.tiles
  assert.deepEqual(ids(tiles), ['one', 'two', 'far', 'cover', 'odd'])
  assert.deepEqual(tiles[0], { id: 'one', col: 0, row: 0, width: 1, height: 1, type: 'widget', ref: 'one' })
  assert.equal(tiles[1]!.type, 'app')
  assert.equal(tiles[1]!.ref, 'clock')
  assert.equal(tiles[4]!.type, 'widget')
  assert.equal(tiles[4]!.ref, 'odd')
  const far = tiles[2]!
  assert.ok(far.col + far.width <= 4 && far.row + far.height <= 6)
  assert.equal(tiles[3]!.row, 1)   // pushed under 'one'
})

test('tile sizes follow sizeOf: a tall tile is clamped to its range', () => {
  const doc = sanitizeHome([{ id: 'a', tiles: [{ id: 'tall1', col: 0, row: 0, width: 3, height: 9 }] }], rules())
  const t = doc.pages[0]!.tiles[0]!
  assert.equal(t.width, 1)
  assert.equal(t.height, 4)
})

test('options: kept as a copy when a plain object of 4 KB at most, else dropped', () => {
  const small = { a: 1, deep: { b: [1, 2] } }
  const raw = (options: unknown) => [{ id: 'a', tiles: [{ id: 't', col: 0, row: 0, width: 1, height: 1, options }] }]
  const kept = sanitizeHome(raw(small), rules()).pages[0]!.tiles[0]!.options
  assert.deepEqual(kept, small)
  assert.notEqual(kept, small)
  for (const bad of [[1], 'text', 4, null, { big: 'x'.repeat(5000) }, new Date(), new Map()]) {
    assert.equal(sanitizeHome(raw(bad), rules()).pages[0]!.tiles[0]!.options, undefined)
  }
  assert.deepEqual(sanitizeHome(raw({ s: 'x'.repeat(4000) }), rules()).pages[0]!.tiles[0]!.options, { s: 'x'.repeat(4000) })
})

test('knows removes the tiles it refuses, and sees the cleaned tile', () => {
  const seen: string[] = []
  const r = rules({ knows: (t) => { seen.push(`${t.type}:${t.ref}`); return t.ref !== 'gone' } })
  const doc = sanitizeHome([{ id: 'a', tiles: [{ id: 'x', col: 0, row: 0, width: 1, height: 1, ref: 'gone' }, { id: 'y', col: 1, row: 0, width: 1, height: 1, type: 'app', ref: 'clock' }] }], r)
  assert.deepEqual(ids(doc.pages[0]!.tiles), ['y'])
  assert.deepEqual(seen, ['widget:gone', 'app:clock'])
})

test('uniqueRef keeps the first tile of a ref, per page and per layout', () => {
  const t = (id: string, col: number, ref: string) => ({ id, col, row: 0, width: 1, height: 1, ref })
  const raw = [{ id: 'a', tiles: [t('1', 0, 'clock'), t('2', 1, 'clock'), t('3', 2, 'sun')], landscape: [t('4', 0, 'clock'), t('5', 1, 'clock')] }, { id: 'b', tiles: [t('6', 0, 'clock')] }]
  const off = sanitizeHome(raw, rules())
  assert.deepEqual(ids(off.pages[0]!.tiles), ['1', '2', '3'])
  const on = sanitizeHome(raw, rules({ uniqueRef: true }))
  assert.deepEqual(ids(on.pages[0]!.tiles), ['1', '3'])
  assert.deepEqual(ids(on.pages[0]!.landscape), ['4'])
  assert.deepEqual(ids(on.pages[1]!.tiles), ['6'])
})

test('landscape: its own layout is cleaned with the limits turned sideways, [] is an own layout, absent stays absent', () => {
  assert.deepEqual(landscapeLimits(limits).columns, 6)
  assert.deepEqual(landscapeLimits(limits).rows, 4)
  assert.deepEqual(landscapeLimits(limits).sizeOf!('tall1'), { min: { w: 1, h: 1 }, max: { w: 4, h: 1 } })
  assert.deepEqual(landscapeLimits(limits).sizeOf!('wide1'), { min: { w: 1, h: 2 }, max: { w: 2, h: 4 } })
  assert.equal(landscapeLimits(limits).sizeOf!('other'), undefined)
  assert.equal(landscapeLimits({ columns: 2, rows: 3 }).sizeOf, undefined)
  const doc = sanitizeHome([
    { id: 'a', tiles: [], landscape: [{ id: 'tall1', col: 0, row: 0, width: 9, height: 9 }, { id: 'w', col: 5, row: 3, width: 3, height: 3 }] },
    { id: 'b', tiles: [], landscape: [] },
    { id: 'c', tiles: [], landscape: 'x' },
    { id: 'd' },
  ], rules())
  const a = doc.pages[0]!.landscape!
  assert.equal(a[0]!.id, 'tall1')
  assert.equal(a[0]!.height, 1)            // the transposed range: at most 1 row high, up to 4 columns wide
  assert.equal(a[0]!.width, 4)
  assert.ok(a.every((t) => t.col + t.width <= 6 && t.row + t.height <= 4))
  assert.deepEqual(doc.pages[1]!.landscape, [])
  assert.equal(doc.pages[2]!.landscape, undefined)
  assert.equal('landscape' in doc.pages[3]!, false)
})

test('tilesInView: portrait, own landscape, or the portrait layout transposed (same array until the page changes)', () => {
  const doc = sanitizeHome([{ id: 'a', tiles: [{ id: 'x', col: 0, row: 2, width: 1, height: 3 }] }, { id: 'b', tiles: [{ id: 'x', col: 0, row: 0, width: 1, height: 1 }], landscape: [{ id: 'y', col: 3, row: 3, width: 1, height: 1 }] }], rules())
  const [a, b] = doc.pages as [any, any]
  assert.equal(tilesInView(a, false), a.tiles)
  const auto = tilesInView(a, true)
  assert.deepEqual(auto, [{ id: 'x', col: 2, row: 0, width: 3, height: 1, type: 'widget', ref: 'x' }])
  assert.equal(tilesInView(a, true), auto)
  assert.equal(tilesInView(b, true), b.landscape)
  assert.equal(tilesInView(b, false), b.tiles)
})

test('rules.landscape: the landscape grid is the one given; an automatic page is shown brought into it, and kept as it is', () => {
  // on a landscape screen `tall` may be 2 x 1 at most, where the portrait range seen sideways allows 4 x 1
  const own: GridLimits = { columns: 6, rows: 4, sizeOf: (id) => (id.startsWith('tall') ? { min: { w: 1, h: 1 }, max: { w: 2, h: 1 } } : undefined) }
  const given = rules({ landscape: own })
  const plain = rules()
  assert.equal(landscapeOf(given), own)
  assert.equal(landscapeOf(plain).columns, 6)
  assert.deepEqual(landscapeOf(plain).sizeOf!('tall1'), { min: { w: 1, h: 1 }, max: { w: 4, h: 1 } })
  assert.equal(landscapeOf(plain), landscapeOf(plain))                   // the same object for the same rules
  const raw = [
    { id: 'a', tiles: [{ id: 'tall1', col: 0, row: 0, width: 1, height: 4 }, { id: 'o', col: 2, row: 0, width: 1, height: 1 }] },
    { id: 'b', tiles: [], landscape: [{ id: 'tall1', col: 0, row: 0, width: 4, height: 1 }] },
  ]
  const doc = sanitizeHome(raw, given)
  // a layout of its own is cleaned with the grid given, the portrait one with the portrait grid
  assert.deepEqual(doc.pages[1]!.landscape, [tile('tall1', 0, 0, 2, 1)])
  assert.deepEqual(sanitizeHome(raw, plain).pages[1]!.landscape, [tile('tall1', 0, 0, 4, 1)])
  const a = doc.pages[0]!
  assert.deepEqual(a.tiles[0], tile('tall1', 0, 0, 1, 4))
  // without the rules, or with rules that give no landscape grid: transposed, nothing else
  const sideways = tilesInView(a, true)
  assert.deepEqual(sideways, [tile('tall1', 0, 0, 4, 1), tile('o', 0, 2)])
  assert.equal(tilesInView(a, true, plain), sideways)
  // with them: each tile brought into that grid; one that fits is the same object, and the array is kept until the page changes
  const shown = tilesInView(a, true, given)
  assert.deepEqual(shown, [tile('tall1', 0, 0, 2, 1), tile('o', 0, 2)])
  assert.equal(shown[1], sideways[1])
  assert.equal(tilesInView(a, true, given), shown)
  assert.deepEqual(a.tiles[0], tile('tall1', 0, 0, 1, 4))                // the document is not touched
  assert.equal(tilesInView(a, false, given), a.tiles)
  assert.equal(tilesInView(doc.pages[1]!, true, given), doc.pages[1]!.landscape)
  // the other fields of a tile stay
  const rich = sanitizeHome([{ id: 'a', tiles: [{ id: 'tall1', type: 'app', ref: 'clock', col: 0, row: 0, width: 1, height: 4, options: { n: 1 } }] }], given)
  assert.deepEqual(tilesInView(rich.pages[0]!, true, given)[0], tile('tall1', 0, 0, 2, 1, { type: 'app', ref: 'clock', options: { n: 1 } }))
})

test('page type app: needs a valid app, has no tiles', () => {
  const doc = sanitizeHome([
    { id: 'a', kind: 'app', app: 'clock', tiles: [{ id: 't', col: 0, row: 0, width: 1, height: 1 }], backdrop: 'sun' },
    { id: 'b', kind: 'app' },
    { id: 'c', kind: 'app', app: 'Not An Id' },
    { id: 'd', kind: 'app', app: 7 },
  ], rules())
  assert.deepEqual(doc.pages, [{ id: 'a', kind: 'app', app: 'clock', tiles: [] }])
  assert.deepEqual(tilesInView(doc.pages[0]!, true), [])
})

test('backdrop: a grid page keeps a valid application id, other pages do not', () => {
  const doc = sanitizeHome([{ id: 'a', backdrop: 'sun' }, { id: 'b', backdrop: 'No Good' }, { id: 'c', backdrop: 4 }, { id: 'd', kind: 'app', app: 'clock', backdrop: 'sun' }], rules())
  assert.equal(doc.pages[0]!.backdrop, 'sun')
  assert.equal(doc.pages[1]!.backdrop, undefined)
  assert.equal(doc.pages[2]!.backdrop, undefined)
  assert.equal(doc.pages[3]!.backdrop, undefined)
})

test('name, icon and on: strings kept, on only when false', () => {
  const doc = sanitizeHome([{ id: 'a', name: 'Home', icon: 'house', on: false }, { id: 'b', name: 4, icon: '', on: true }], rules())
  assert.deepEqual(doc.pages[0], { id: 'a', kind: 'grid', tiles: [], name: 'Home', icon: 'house', on: false })
  assert.deepEqual(doc.pages[1], { id: 'b', kind: 'grid', tiles: [] })
})

test('open page types: kept only when rules.kinds declares them; data goes through sanitize, else 16 KB of JSON', () => {
  const kinds = { notes: { sanitize: (d: unknown) => (Array.isArray(d) ? d.filter((x) => typeof x === 'string') : []) }, plain: {}, broken: { sanitize: () => { throw new Error('x') } } }
  const raw = [
    { id: 'n', kind: 'notes', data: ['a', 1, 'b'], tiles: [{ id: 't', col: 0, row: 0, width: 1, height: 1 }] },
    { id: 'p', kind: 'plain', data: { ok: true } },
    { id: 'q', kind: 'plain', data: { big: 'x'.repeat(20000) } },
    { id: 'r', kind: 'plain' },
    { id: 'u', kind: 'unknown', data: 1 },
    { id: 'b', kind: 'broken', data: 1 },
    { id: 'h', kind: 'hasOwnProperty' },
    { id: 'c', kind: 'constructor' },
    { id: 'z', kind: '__proto__' },
  ]
  const doc = sanitizeHome(raw, rules({ kinds }))
  assert.deepEqual(doc.pages.map((p) => p.id), ['n', 'p', 'q', 'r', 'b'])
  assert.deepEqual(doc.pages[0]!.data, ['a', 'b'])
  assert.deepEqual(ids(doc.pages[0]!.tiles), ['t'])
  assert.deepEqual(doc.pages[1]!.data, { ok: true })
  assert.equal(doc.pages[2]!.data, undefined)
  assert.equal('data' in doc.pages[3]!, false)
  assert.equal(doc.pages[4]!.data, undefined)
  // without the declaration the same document loses those pages
  assert.deepEqual(sanitizeHome(raw, rules()).pages, [])
  // data on a grid page is not kept
  assert.equal(sanitizeHome([{ id: 'g', data: 1 }], rules()).pages[0]!.data, undefined)
})

test('the result is stable: cleaning a clean document changes nothing', () => {
  const doc = sanitizeHome([
    { id: 'a', name: 'A', tiles: [tile('wide1', 0, 0, 3, 1), tile('x', 0, 1)], landscape: [tile('x', 5, 3)], backdrop: 'sun' },
    { id: 'b', kind: 'app', app: 'clock' },
  ], rules())
  assert.deepEqual(sanitizeHome(doc, rules()), doc)
  assert.deepEqual(sanitizeHome(JSON.parse(JSON.stringify(doc)), rules()), doc)
})
