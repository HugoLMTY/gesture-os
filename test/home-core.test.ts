import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages } from '../src/pages/index.ts'
import { createCommands } from '../src/commands.ts'
import { createApps } from '../src/apps/index.ts'
import { createHome, homeCommands, type HomeEvents } from '../src/home/index.ts'
import type { GridLimits } from '../src/grid/geometry.ts'
import { ids, rules, tile } from './home-fixtures.ts'
import { tick } from './apps-fixtures.ts'

const raw = () => ({
  v: 1,
  pages: [
    { id: 'a', name: 'A', tiles: [tile('w', 0, 0, 2, 1), tile('open', 2, 0, 1, 1, { type: 'app', ref: 'clock' })], landscape: [tile('w', 0, 0, 1, 1)] },
    { id: 'b', tiles: [tile('k', 0, 0)] },
    { id: 'p', kind: 'app', app: 'clock' },
    { id: 'hid', on: false, tiles: [] },
  ],
})
const watch = (home: ReturnType<typeof createHome>) => {
  const log: [string, any][] = []
  for (const t of ['doc', 'commit', 'tile', 'view', 'embeds'] as const) home.on(t, (e: HomeEvents[typeof t]) => { log.push([t, e]) })
  return { log, of: (t: string) => log.filter(([k]) => k === t).map(([, e]) => e) }
}

test('creates a cleaned document and a Pages controller that follows it', () => {
  const home = createHome({ doc: { pages: [{ id: 'a' }, { id: 'a' }, { id: 'hid', on: false }, { id: 'b' }, 'bad'] }, rules: rules() })
  assert.deepEqual(home.doc.pages.map((p) => p.id), ['a', 'hid', 'b'])
  assert.deepEqual(home.pages.list.map((p) => p.id), ['a', 'b'])
  assert.equal(home.pages.current, 'a')
  assert.equal(home.pages.list[0]!.kind, 'grid')
  assert.equal(createHome({ rules: rules() }).pages.current, null)
  home.destroy()
})

test('rules and limits: the rules given, and the grid of the current orientation', () => {
  const given = rules()
  const home = createHome({ doc: raw(), rules: given })
  assert.equal(home.rules, given)
  assert.equal(home.limits, given.limits)
  home.setLandscape(true)
  const sideways = home.limits
  assert.equal(sideways.columns, 6)
  assert.equal(sideways.rows, 4)
  assert.deepEqual(sideways.sizeOf!('wide'), { min: { w: 1, h: 2 }, max: { w: 2, h: 4 } })
  assert.equal(home.limits, sideways)            // the same object while the orientation stays
  home.setLandscape(false)
  assert.equal(home.limits, given.limits)
  home.setLandscape(true)
  assert.equal(home.limits, sideways)
  assert.equal(createHome({ rules: given, landscape: true }).limits.columns, 6)
  home.destroy()
  assert.equal(home.rules, given)
})

test('rules.landscape: the grid of a landscape screen is the one given, and the tiles shown are brought into it', () => {
  const own: GridLimits = { columns: 6, rows: 4, sizeOf: (id) => (id.startsWith('tall') ? { min: { w: 1, h: 1 }, max: { w: 2, h: 1 } } : undefined) }
  const given = rules({ landscape: own })
  const home = createHome({ doc: { pages: [{ id: 'a', tiles: [tile('tall1', 0, 0, 1, 4), tile('o', 2, 0)] }] }, rules: given })
  const seen: unknown[] = []
  home.on('tile', (e) => seen.push(e.tile))
  assert.equal(home.limits, given.limits)
  assert.deepEqual(home.tiles(), [tile('tall1', 0, 0, 1, 4), tile('o', 2, 0)])
  home.setLandscape(true)
  assert.equal(home.limits, own)
  assert.deepEqual(home.tiles(), [tile('tall1', 0, 0, 2, 1), tile('o', 0, 2)])
  assert.equal(home.tiles(), home.tiles())                                // the same array until the page changes
  assert.deepEqual(home.doc.pages[0]!.tiles[0], tile('tall1', 0, 0, 1, 4))  // the document keeps the tile as it is
  // a tile is activated as it is shown
  assert.equal(home.activate('a', 'tall1'), true)
  assert.deepEqual(seen, [tile('tall1', 0, 0, 2, 1)])
  home.setLandscape(false)
  assert.deepEqual(home.tiles()[0], tile('tall1', 0, 0, 1, 4))
  home.destroy()
})

test('the options of the pages controller reach it (current, idle config)', () => {
  const home = createHome({ doc: raw(), rules: rules(), pages: { current: 'p', config: { loop: false } } })
  assert.equal(home.pages.current, 'p')
  assert.equal(home.pages.config.loop, false)
  assert.equal(home.pages.next(), false)
})

test('a Pages you give is reused, brought in line with the document and not destroyed', () => {
  const pages = createPages({ pages: [{ id: 'old' }] })
  const home = createHome({ doc: raw(), rules: rules(), pages })
  assert.equal(home.pages, pages)
  assert.deepEqual(pages.list.map((p) => p.id), ['a', 'b', 'p'])
  assert.equal(pages.current, 'a')
  home.setDoc({ pages: [{ id: 'z' }] })
  assert.deepEqual(pages.list.map((p) => p.id), ['z'])
  home.destroy()
  assert.equal(pages.go('z'), false)          // already current
  pages.setPages([{ id: 'q' }, { id: 'r' }])   // still alive: setPages would do nothing on a destroyed controller
  assert.deepEqual(pages.list.map((p) => p.id), ['q', 'r'])
  // a controller made by the home is destroyed with it
  const own = createHome({ doc: raw(), rules: rules() })
  own.destroy()
  own.pages.setPages([{ id: 'q' }])
  assert.deepEqual(own.pages.list.map((p) => p.id), ['a', 'b', 'p'])
})

test('controlled: setDoc replaces the document, cleaned, and keeps pages in step; the same document says nothing', () => {
  const home = createHome({ doc: raw(), rules: rules() })
  const w = watch(home)
  const before = home.doc
  home.setDoc(JSON.parse(JSON.stringify(before)))
  assert.equal(home.doc, before)
  assert.deepEqual(w.log, [])
  home.setDoc({ pages: [{ id: 'b' }, { id: 'c', tiles: [{ id: 'x', col: 99, row: 99, width: 1, height: 1 }] }] })
  assert.deepEqual(home.doc.pages.map((p) => p.id), ['b', 'c'])
  assert.deepEqual(home.pages.list.map((p) => p.id), ['b', 'c'])
  assert.equal(home.pages.current, 'b')               // 'a' was current and is gone: the page at its old rank
  assert.equal(w.of('doc').length, 1)
  assert.equal(w.of('doc')[0].previous, before)
  assert.equal(w.of('doc')[0].doc, home.doc)
  assert.deepEqual(w.of('view'), [{ current: 'b', landscape: false }])
  assert.equal(home.doc.pages[1]!.tiles[0]!.col, 3)   // cleaned
  home.setDoc('garbage')
  assert.deepEqual(home.doc, { v: 1, pages: [] })
  assert.equal(home.pages.current, null)
})

test('propose cleans and emits commit without changing anything', () => {
  const home = createHome({ doc: raw(), rules: rules() })
  const w = watch(home)
  const before = home.doc
  home.propose({ v: 1, pages: [{ id: 'q', kind: 'grid', tiles: [tile('x', 7, 7, 1, 1)] }, { id: 'bad id', kind: 'grid', tiles: [] }] })
  assert.equal(home.doc, before)
  assert.equal(w.log.length, 1)
  const doc = w.of('commit')[0].doc
  assert.deepEqual(doc.pages.map((p: any) => p.id), ['q'])
  assert.equal(doc.pages[0].tiles[0].col, 3)
  // the application applies it, or not
  home.setDoc(doc)
  assert.deepEqual(home.doc.pages.map((p) => p.id), ['q'])
  home.propose(null as any)
  assert.deepEqual(w.of('commit')[1].doc, { v: 1, pages: [] })
})

test('a listener that throws does not break the home', () => {
  const home = createHome({ doc: raw(), rules: rules() })
  home.on('doc', () => { throw new Error('boom') })
  const w = watch(home)
  home.setDoc({ pages: [{ id: 'z' }] })
  assert.equal(w.of('doc').length, 1)
})

test('view: the current page and the orientation; tiles follow the orientation', () => {
  const home = createHome({ doc: raw(), rules: rules() })
  const w = watch(home)
  assert.deepEqual(ids(home.tiles()), ['w', 'open'])
  assert.deepEqual(ids(home.tiles('b')), ['k'])
  assert.deepEqual(home.tiles('p'), [])
  assert.deepEqual(home.tiles('nope'), [])
  home.pages.next()
  assert.deepEqual(w.of('view'), [{ current: 'b', landscape: false }])
  assert.deepEqual(ids(home.tiles()), ['k'])
  home.setLandscape(true)
  home.setLandscape(true)
  home.setLandscape('yes' as any)
  assert.equal(home.landscape, true)
  assert.deepEqual(w.of('view'), [{ current: 'b', landscape: false }, { current: 'b', landscape: true }])
  assert.deepEqual(home.tiles('a'), [tile('w', 0, 0, 1, 1)])                  // its own landscape layout
  assert.deepEqual(home.tiles('b'), [tile('k', 0, 0)])                        // transposed: a tile at 0, 0 stays there
  home.setLandscape(false)
  assert.equal(createHome({ landscape: true, rules: rules() }).landscape, true)
  // a change of the document that moves the current page is a view change
  home.setDoc({ pages: [{ id: 'z' }] })
  assert.deepEqual(w.of('view').at(-1), { current: 'z', landscape: false })
})

test('activate: a widget tile emits tile, an app tile opens the application', async () => {
  const apps = createApps()
  const opened: string[] = []
  apps.register({ id: 'clock', name: 'Clock', mount: () => { opened.push('mount'); return { unmount() {} } } })
  const home = createHome({ doc: raw(), rules: rules(), apps })
  const w = watch(home)
  assert.equal(home.activate('a', 'w'), true)
  assert.deepEqual(w.of('tile'), [{ page: 'a', tile: tile('w', 0, 0, 2, 1) }])
  assert.equal(home.activate('a', 'open'), true)
  assert.equal(apps.front(), 'clock')
  await tick()
  assert.equal(w.of('tile').length, 1)
  assert.equal(home.activate('a', 'nope'), false)
  assert.equal(home.activate('nope', 'w'), false)
  assert.equal(home.activate('p', 'w'), false)
  // the tile of the current orientation
  home.setLandscape(true)
  assert.equal(home.activate('a', 'open'), false)   // the landscape layout of 'a' has only 'w'
  assert.equal(home.activate('a', 'w'), true)
  assert.deepEqual(w.of('tile')[1].tile, tile('w', 0, 0, 1, 1))
  // an application it does not know, or no registry at all: nothing is done
  const bare = createHome({ doc: raw(), rules: rules() })
  assert.equal(bare.activate('a', 'open'), false)
  assert.equal(bare.activate('a', 'w'), true)
  const empty = createHome({ doc: raw(), rules: rules(), apps: createApps() })
  assert.equal(empty.activate('a', 'open'), false)
})

test('snapshot and restore: the document and the current page', () => {
  const home = createHome({ doc: raw(), rules: rules() })
  home.pages.go('b')
  const snap = JSON.parse(JSON.stringify(home.snapshot()))
  assert.equal(snap.v, 1)
  assert.equal(snap.current, 'b')
  const other = createHome({ rules: rules() })
  const w = watch(other)
  other.restore(snap)
  assert.deepEqual(other.doc, home.doc)
  assert.equal(other.pages.current, 'b')
  assert.equal(w.of('doc').length, 1)
  for (const bad of [null, 3, 'x', { v: 2, doc: {}, current: 'a' }, { v: 1 }, { v: 1, doc: 4, current: 9 }]) other.restore(bad)
  assert.equal(other.pages.current, 'b')
  other.restore({ v: 1, current: 'a' })
  assert.equal(other.pages.current, 'a')
  other.restore({ v: 1, current: 'nope' })
  assert.equal(other.pages.current, 'a')
})

test('destroy: nothing works any more and listeners are gone', () => {
  const home = createHome({ doc: raw(), rules: rules() })
  const w = watch(home)
  home.destroy()
  home.destroy()
  home.setDoc({ pages: [{ id: 'z' }] })
  home.propose(home.doc)
  home.setLandscape(true)
  assert.equal(home.activate('a', 'w'), false)
  assert.deepEqual(w.log, [])
  assert.equal(home.on('doc', () => undefined)(), undefined)
})

test('homeCommands: next, prev, go, the choice, and show', async () => {
  const apps = createApps()
  apps.register({ id: 'clock', name: 'Clock', mount: () => ({ unmount() {} }) })
  const home = createHome({ doc: raw(), rules: rules(), apps })
  const os = createCommands()
  const off = homeCommands(home, os, { choice: true })
  assert.ok(os.run('home.next'))
  assert.equal(home.pages.current, 'b')
  assert.ok(os.run('home.prev'))
  assert.equal(home.pages.current, 'a')
  assert.ok(os.run('home.go', { id: 'p' }))
  assert.equal(home.pages.current, 'p')
  assert.ok(!os.run('home.go', { id: 'nope' }))
  assert.ok(!os.run('home.show'))                  // nothing in front
  void apps.open('clock')
  assert.equal(apps.front(), 'clock')
  assert.ok(os.run('home.show'))
  assert.equal(apps.front(), null)
  await tick()
  assert.ok(os.describe().some((c) => c.name === 'home.page' && c.kind === 'choice'))
  off()
  assert.ok(!os.run('home.next'))
  // the prefix, and a home with no registry
  const bare = createHome({ doc: raw(), rules: rules() })
  const off2 = homeCommands(bare, os, { prefix: 'screen' })
  assert.ok(os.run('screen.next'))
  assert.ok(!os.run('screen.show'))
  off2()
})
