import { test } from 'node:test'
import assert from 'node:assert/strict'
import { movedTile, sanitizeHome, type HomeDoc, type HomeRules, type HomeTile } from '../src/home/index.ts'
import { SPACE_PROFILES, resolveSpaceProfile, sanitizeSpace, spaceKind, type SpacePage, type SpaceRules } from '../src/space/index.ts'
import { control, ids, page, win, zone } from './space-fixtures.ts'
import { rules as homeRules, tile } from './home-fixtures.ts'

const kind = (o?: Parameters<typeof spaceKind>[0]) => spaceKind(o)
const appTile = (id: string, ref = id, width = 1, height = 1, extra: Partial<HomeTile> = {}): HomeTile => ({ ...tile(id, 0, 0, width, height), type: 'app', ref, ...extra })

test('sanitize is sanitizeSpace with the rules', () => {
  const rules: SpaceRules = { knows: (e) => e.id !== 'x' }
  const raw = { v: 1, elements: [win('x'), win('y', { width: 1, height: 1 })], junk: true }
  assert.deepEqual(kind({ rules }).sanitize!(raw), sanitizeSpace(raw, rules))
  assert.deepEqual(kind().sanitize!('nope'), { v: 1, elements: [] })
})

test('take gives the window as a tile of cells and removes it, with its zones, everywhere', () => {
  const data = page([win('a', { app: 'clock', width: 480, height: 320, options: { mode: 'big' } }), zone('z', 'a'), win('b')], {
    layouts: { phone: [win('a', { app: 'clock' }), win('b'), zone('zz', 'a')] },
  })
  const out = kind().take!(data, 'a')!
  assert.deepEqual(out.tile, { id: 'a', type: 'app', ref: 'clock', col: 0, row: 0, width: 3, height: 2, options: { mode: 'big' } })
  const next = out.data as SpacePage
  assert.deepEqual(ids(next.elements), ['b'])
  assert.deepEqual(ids(next.layouts!.phone!), ['b'])
  assert.deepEqual(ids(data.elements), ['a', 'z', 'b'])
})

test('take: the size in cells is at least 1, with the cell given', () => {
  const data = page([win('a', { width: 240, height: 160 })])
  const t = kind().take!(data, 'a')!.tile
  assert.deepEqual([t.width, t.height], [2, 1])
  const t2 = kind({ cell: { width: 1000, height: 1000 } }).take!(data, 'a')!.tile
  assert.deepEqual([t2.width, t2.height], [1, 1])
  assert.deepEqual('options' in t, false)
  const t3 = kind({ cell: { width: 100, height: 40 } }).take!(data, 'a')!.tile
  assert.deepEqual([t3.width, t3.height], [2, 4])
})

test('take refuses a zone, a control and an unknown id', () => {
  const data = page([win('a'), zone('z', 'a'), control('c')])
  for (const id of ['z', 'c', 'nope', '']) assert.equal(kind().take!(data, id), null)
  assert.equal(kind().take!('garbage', 'a'), null)
})

test('take only looks at the reference layout', () => {
  const data = page([win('a')], { layouts: { phone: [win('own')] } })
  assert.equal(kind().take!(data, 'own'), null)
})

test('put adds a window in front, cascaded from the top left', () => {
  const k = kind()
  let data: unknown = page([])
  for (let i = 0; i < 10; i++) data = k.put!(data, appTile(`t${i}`, 'clock', 3, 2))
  const list = (data as SpacePage).elements as any[]
  assert.deepEqual(list.map((w) => w.id).slice(-3), ['t7', 't8', 't9'])
  assert.equal(list.length, 10)
  assert.deepEqual(list.map((w) => w.at.x), [0, 1, 2, 3, 4, 5, 6, 7, 0, 1].map((n) => 8 + 24 * n))
  assert.deepEqual(list[0].at, { to: 'page', corner: 'top-left', x: 8, y: 8 })
  assert.deepEqual([list[0].kind, list[0].app, list[0].width, list[0].height], ['window', 'clock', 480, 320])
})

test('put: the id of the tile when valid and free, else w-<n>', () => {
  const k = kind()
  const base = page([win('a'), win('w-1')])
  assert.deepEqual(ids((k.put!(base, appTile('new')) as SpacePage).elements), ['a', 'w-1', 'new'])
  assert.deepEqual(ids((k.put!(base, appTile('a')) as SpacePage).elements), ['a', 'w-1', 'w-2'])
  assert.deepEqual(ids((k.put!(base, appTile('bad id!')) as SpacePage).elements), ['a', 'w-1', 'w-2'])
})

test('put: the size is the declared initial one, else the tile in cells bounded by the profile', () => {
  const sizeOf = (app: string) => (app === 'big' ? { min: { width: 300, height: 300 }, initial: { width: 700, height: 500 } } : undefined)
  const k = kind({ rules: { sizeOf } })
  const size = (t: HomeTile) => { const w = (k.put!(page([]), t) as SpacePage).elements[0] as any; return [w.width, w.height] }
  assert.deepEqual(size(appTile('a', 'big', 1, 1)), [700, 500])
  assert.deepEqual(size(appTile('a', 'other', 4, 3)), [640, 480])
  assert.deepEqual(size(appTile('a', 'other', 1, 1)), [240, 160])
  const profile = resolveSpaceProfile('desktop', { sizes: { min: { width: 100, height: 100 }, initial: { width: 200, height: 200 }, max: { width: 300, height: 300 } } })
  const small = kind({ rules: { profile } })
  const w = (small.put!(page([]), appTile('a', 'x', 4, 4)) as SpacePage).elements[0] as any
  assert.deepEqual([w.width, w.height], [300, 300])
})

test('put takes the options of the tile, and the margin of the profile', () => {
  const k = kind({ rules: { profile: SPACE_PROFILES.phone } })
  const w = (k.put!(page([]), appTile('a', 'x', 3, 2, { options: { mode: 1 } })) as SpacePage).elements[0] as any
  assert.deepEqual(w.options, { mode: 1 })
  assert.deepEqual(w.at, { to: 'page', corner: 'top-left', x: 0, y: 0 })
  assert.ok(!('options' in ((k.put!(page([]), appTile('a', 'x', 3, 2, { options: [1] as any })) as SpacePage).elements[0] as any)))
})

test('put: only an app tile, and the rules can refuse', () => {
  const k = kind({ rules: { knows: (e) => !(e.kind === 'window' && e.app === 'gone'), maxElements: 2 } })
  assert.equal(k.put!(page([]), { ...appTile('a'), type: 'widget' }), null)
  assert.equal(k.put!(page([]), appTile('a', 'gone')), null)
  assert.notEqual(k.put!(page([win('a')]), appTile('b')), null)
  assert.equal(k.put!(page([win('a'), control('c')]), appTile('b')), null)
  assert.equal(k.put!(page([]), null as any), null)
  assert.equal(kind().put!('garbage', appTile('a')) !== null, true)
})

test('put goes to the reference layout only, and an own layout stays', () => {
  const data = page([win('a')], { layouts: { phone: [win('p')] } })
  const out = kind().put!(data, appTile('n')) as SpacePage
  assert.deepEqual(ids(out.elements), ['a', 'n'])
  assert.deepEqual(ids(out.layouts!.phone!), ['p'])
})

const gridPage = (tiles: HomeTile[]) => ({ id: 'g', kind: 'grid', tiles })
const rules = (): HomeRules => homeRules({ kinds: { space: kind() } })
const doc = (data?: unknown): HomeDoc => ({ v: 1, pages: [gridPage([appTile('clock', 'clock', 3, 2), appTile('notes', 'notes', 1, 1)]), { id: 's', kind: 'space', tiles: [], data: data ?? page([win('w', { app: 'music', width: 480, height: 320 })]) }] })

test('home: a space page is read through the kind and cleaned', () => {
  const dirty = doc({ v: 1, elements: [win('w', { width: 1, height: 1 }), { id: 'bad' }] })
  const read = sanitizeHome(dirty, rules())
  assert.equal(read.pages.length, 2)
  assert.deepEqual((read.pages[1]!.data as SpacePage).elements.map((e: any) => [e.id, e.width, e.height]), [['w', 240, 160]])
  assert.equal(sanitizeHome(dirty, homeRules()).pages.length, 1)
})

test('home: a tile of the grid moves to the free page as a window, and back', () => {
  const r = rules()
  const there = movedTile(doc(), 'g', 'clock', 's', false, r)
  assert.notEqual(there, doc())
  assert.deepEqual(there.pages[0]!.tiles.map((t) => t.id), ['notes'])
  const data = there.pages[1]!.data as SpacePage
  assert.deepEqual(data.elements.map((e: any) => [e.id, e.kind, e.app, e.width, e.height]), [['w', 'window', 'music', 480, 320], ['clock', 'window', 'clock', 480, 320]])
  assert.deepEqual(sanitizeHome(there, r), there)
  const back = movedTile(there, 's', 'clock', 'g', false, r)
  assert.deepEqual(back.pages[0]!.tiles.map((t) => [t.id, t.type, t.ref, t.width, t.height]), [['notes', 'app', 'notes', 1, 1], ['clock', 'app', 'clock', 3, 2]])
  assert.deepEqual((back.pages[1]!.data as SpacePage).elements.map((e) => e.id), ['w'])
  assert.deepEqual(sanitizeHome(back, r), back)
})

test('home: what the kind refuses leaves the document as it is', () => {
  const r = rules()
  const d = doc(page([win('w', { app: 'music' }), control('c')]))
  assert.equal(movedTile(d, 's', 'c', 'g', false, r), d)
  assert.equal(movedTile(d, 's', 'nope', 'g', false, r), d)
  const widget = { ...d, pages: [{ ...d.pages[0]!, tiles: [tile('w1', 0, 0)] }, d.pages[1]!] } as HomeDoc
  assert.equal(movedTile(widget, 'g', 'w1', 's', false, r), widget)
  assert.equal(movedTile(d, 'g', 'clock', 's', false, homeRules({ kinds: { space: kind({ rules: { maxElements: 2 } }) } })), d)
  assert.equal(movedTile(d, 'g', 'clock', 's', false, homeRules()), d)
})
