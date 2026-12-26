import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages } from '../src/pages/index.ts'
import { createCommands } from '../src/commands.ts'
import { createApps } from '../src/apps/index.ts'
import { createHome, homeCommands, type HomeEvents } from '../src/home/index.ts'
import type { GridLimits } from '../src/grid/geometry.ts'
import { ids, rules, tile } from './home-fixtures.ts'
import { openWith, probeApp, tick } from './apps-fixtures.ts'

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

// ---- the opened tile

const timers = () => {
  const list: { fn: () => void; ms: number; on: boolean }[] = []
  return {
    setTimer: (fn: () => void, ms: number) => { const t = { fn, ms, on: true }; list.push(t); return t },
    clearTimer: (h: unknown) => { (h as { on: boolean }).on = false },
    live: () => list.filter((t) => t.on),
    fire: () => { for (const t of list.filter((x) => x.on)) { t.on = false; t.fn() } },
  }
}
const opening = (home: ReturnType<typeof createHome>) => {
  const log: HomeEvents['opened'][] = []
  home.on('opened', (e) => { log.push(e) })
  return log
}

test('openTile: one widget tile of the current page at a time, closed on demand', () => {
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null })
  const log = opening(home)
  assert.equal(home.opened, null)
  assert.equal(home.closeTile(), false)
  assert.equal(home.openTile('b', 'k'), false)          // not the current page
  assert.equal(home.openTile('a', 'nope'), false)       // not a tile
  assert.equal(home.openTile('a', 'open'), false)       // an application icon
  assert.equal(home.openTile('a', 'w'), true)
  assert.deepEqual(home.opened, { page: 'a', tile: home.tiles('a')[0] })
  assert.equal(home.openTile('a', 'w'), false)          // already one
  assert.equal(home.closeTile(), true)
  assert.equal(home.opened, null)
  assert.deepEqual(log.map((e) => [e.opened?.tile.id ?? null, e.previous?.tile.id ?? null, e.why]), [['w', null, 'open'], [null, 'w', 'close']])
  home.destroy()
})

test('openTile: `opens` decides which tiles open', () => {
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null, opens: (t, p) => t.type === 'app' && p.id === 'a' })
  assert.equal(home.openTile('a', 'w'), false)
  assert.equal(home.openTile('a', 'open'), true)
  home.destroy()
  const bad = createHome({ doc: raw(), rules: rules(), opens: () => { throw new Error('no') } })
  assert.equal(bad.openTile('a', 'w'), false)
  bad.destroy()
})

test('the opened tile closes by itself after tileIdleMs, and touchTile waits again', () => {
  const t = timers()
  const home = createHome({ doc: raw(), rules: rules(), setTimer: t.setTimer, clearTimer: t.clearTimer })
  const log = opening(home)
  home.touchTile()
  assert.equal(t.live().length, 0)
  home.openTile('a', 'w')
  assert.deepEqual(t.live().map((x) => x.ms), [45_000])
  const first = t.live()[0]
  home.touchTile()
  assert.equal(first!.on, false)
  assert.equal(t.live().length, 1)
  t.fire()
  assert.equal(home.opened, null)
  assert.equal(log.at(-1)!.why, 'idle')
  assert.equal(t.live().length, 0)
  home.destroy()

  const own = timers()
  const quick = createHome({ doc: raw(), rules: rules(), tileIdleMs: 500, setTimer: own.setTimer, clearTimer: own.clearTimer })
  quick.openTile('a', 'w')
  assert.deepEqual(own.live().map((x) => x.ms), [500])
  quick.closeTile()
  assert.equal(own.live().length, 0)
  quick.destroy()

  const never = timers()
  const kept = createHome({ doc: raw(), rules: rules(), tileIdleMs: null, setTimer: never.setTimer, clearTimer: never.clearTimer })
  kept.openTile('a', 'w')
  assert.equal(never.live().length, 0)
  kept.destroy()
})

test('the opened tile closes when the page changes, when the tile leaves the view, and at destroy', () => {
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null })
  const log = opening(home)
  home.openTile('a', 'w')
  home.pages.go('b')
  assert.equal(home.opened, null)
  assert.equal(log.at(-1)!.why, 'page')

  home.pages.go('a')
  home.openTile('a', 'w')
  const moved = raw()
  moved.pages[0]!.tiles![0] = tile('w', 1, 2, 2, 1)
  home.setDoc(moved)                                    // still there: followed, no event
  assert.equal(home.opened!.tile.col, 1)
  assert.equal(log.at(-1)!.why, 'open')
  const gone = raw()
  gone.pages[0]!.tiles = [tile('other', 0, 0)]
  home.setDoc(gone)
  assert.equal(home.opened, null)
  assert.equal(log.at(-1)!.why, 'tile')

  home.setDoc(raw())
  home.openTile('a', 'w')
  home.setLandscape(true)                               // the landscape layout of `a` still has `w`
  assert.equal(home.opened!.tile.width, 1)
  home.setDoc({ v: 1, pages: [{ id: 'a', tiles: [tile('w', 0, 0)], landscape: [tile('z', 0, 0)] }] })
  assert.equal(home.opened, null)

  home.setLandscape(false)
  home.openTile('a', 'w')
  home.destroy()
  assert.equal(home.opened, null)
  assert.equal(log.at(-1)!.why, 'destroy')
  assert.equal(home.openTile('a', 'w'), false)
})

test('the opened tile and the applications: closed when one comes in front, refused while one is', async () => {
  const apps = createApps()
  apps.register(probeApp('clock').def)
  const home = createHome({ doc: raw(), rules: rules(), apps, tileIdleMs: null })
  const log = opening(home)
  home.openTile('a', 'w')
  await openWith(apps, 'clock')
  await tick()
  assert.equal(home.opened, null)
  assert.equal(log.at(-1)!.why, 'app')
  assert.equal(home.openTile('a', 'w'), false)
  apps.home()
  await tick()
  assert.equal(home.openTile('a', 'w'), true)
  home.destroy()
  apps.destroy()
})

test('homeCommands: home.tile.close closes the opened tile, and is not taken without one', async () => {
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null })
  const commands = createCommands()
  const off = homeCommands(home, commands)
  assert.equal(await commands.run('home.tile.close'), false)
  home.openTile('a', 'w')
  assert.equal(await commands.run('home.tile.close'), true)
  assert.equal(home.opened, null)
  off()
  home.destroy()
})

// ---- change

/** Every event a renderer cares about, `change` included, in the order sent. */
const trace = (home: ReturnType<typeof createHome>) => {
  const log: string[] = []
  for (const t of ['doc', 'view', 'embeds', 'opened'] as const) home.on(t, () => { log.push(t) })
  home.on('change', (e) => { log.push(`change:${e.why}`) })
  return { take: () => log.splice(0) }
}

test('change: once after each doc, view and opened, right after it', () => {
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null })
  const t = trace(home)
  home.openTile('a', 'w')
  assert.deepEqual(t.take(), ['opened', 'change:opened'])
  home.closeTile()
  assert.deepEqual(t.take(), ['opened', 'change:opened'])
  home.setLandscape(true)
  assert.deepEqual(t.take(), ['view', 'change:view'])
  home.pages.go('b')
  assert.deepEqual(t.take(), ['view', 'change:view'])
  home.setDoc({ v: 1, pages: [{ id: 'b', tiles: [tile('k', 1, 1)] }] })
  assert.deepEqual(t.take(), ['doc', 'change:doc'])
  home.setDoc(home.doc)
  home.setLandscape(true)
  home.propose(home.doc)
  home.activate('b', 'k')
  assert.deepEqual(t.take(), [])                       // nothing happened to what is drawn
  home.destroy()
})

test('change: once after each embeds, and for each of several causes of one call', () => {
  const apps = createApps()
  apps.register(probeApp('clock').def)
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null })
  const t = trace(home)
  home.setApps(apps)
  assert.deepEqual(t.take(), ['embeds', 'change:embeds'])
  home.openTile('a', 'w')
  t.take()
  home.setDoc({ v: 1, pages: [{ id: 'b', tiles: [] }] })   // the page of the opened tile and the app page both go
  const log = t.take()
  const causes = log.filter((x) => !x.startsWith('change:'))
  assert.deepEqual([...causes].sort(), ['doc', 'embeds', 'opened', 'view'])
  assert.deepEqual(log, causes.flatMap((c) => [c, `change:${c}`]))
  home.destroy()
})

test('change: a throwing listener does not stop it, and nothing comes after destroy', () => {
  const home = createHome({ doc: raw(), rules: rules(), tileIdleMs: null })
  const t = trace(home)
  home.on('view', () => { throw new Error('boom') })
  home.pages.go('b')
  assert.deepEqual(t.take(), ['view', 'change:view'])
  home.pages.go('a')
  home.openTile('a', 'w')
  t.take()
  home.destroy()
  assert.deepEqual(t.take(), ['opened', 'change:opened'])   // the opened tile closing is part of `destroy()`
  home.setDoc({ v: 1, pages: [] })
  home.setLandscape(true)
  home.openTile('a', 'w')
  home.on('change', () => { throw new Error('never') })()
  assert.deepEqual(t.take(), [])
})
