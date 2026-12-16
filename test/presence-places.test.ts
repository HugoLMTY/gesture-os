// Places: who shows which page, application or canvas, the follow that brings the place, and the place channels.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlaces } from '../src/presence/places.ts'
import type { PlaceApps, PlacePages, Places, PlacesOptions } from '../src/presence/places.ts'
import { rig, screen, raw, of } from './presence-fixtures.ts'
import type { Rig, Screen } from './presence-fixtures.ts'

/** Pages and applications by hand: the places read them structurally. */
function fakePages(first: string | null = null, known: string[] = ['p1', 'p2', 'p3']) {
  const subs = new Set<(e: unknown) => void>()
  const pg = {
    current: first as string | null,
    go(id: string, why = 'api') { if (!known.includes(id) || pg.current === id) return false; pg.current = id; for (const f of [...subs]) f({ current: id, why }); return true },
    on(_t: 'change', fn: (e: any) => void) { subs.add(fn); return () => { subs.delete(fn) } },
    subs,
  }
  return pg satisfies PlacePages & { subs: unknown }
}
function fakeApps(first: string | null = null, known: string[] = ['notes', 'maps']) {
  const subs = new Set<(e: unknown) => void>()
  const set = (front: string | null) => { for (const f of [...subs]) f({ front }) }
  const ap = {
    front: () => cur, opened: [] as string[],
    async open(id: string) { ap.opened.push(id); if (!known.includes(id)) return false; cur = id; set(id); return true },
    home() { if (cur === null) return false; cur = null; set(null); return true },
    on(_t: 'front', fn: (e: any) => void) { subs.add(fn); return () => { subs.delete(fn) } },
    subs,
  }
  let cur = first
  return ap satisfies PlaceApps & { subs: unknown }
}

interface Rigged { s: Screen; places: Places }
function mk(r: Rig, id: string, o: Partial<PlacesOptions> = {}, presence: Parameters<typeof screen>[2] = {}): Rigged {
  const s = screen(r, id, { cursorHz: 0, ...presence })
  const places = createPlaces({ presence: s.p, ...o })
  return { s, places }
}
/** Lets the end-of-turn sends go and the messages travel until quiet. */
const settle = (r: Rig) => { for (let i = 0; i < 4; i++) { r.clock.advance(0); r.flush() } }
/** The delta messages of a channel (not the asks nor the whole states). */
const deltas = (r: Rig, from: string) => r.log.filter((e) => e.type === 'x:ch:trial' && e.from === from && (e.body as { st?: unknown; full?: number }).st !== undefined && (e.body as { full?: number }).full === undefined)
const sent = (r: Rig, type: string, from?: string) => r.log.filter((e) => e.type === type && (from === undefined || e.from === from))
const ids = (list: readonly { id: string }[]) => list.map((p) => p.id)

test('two screens: a place reaches the other, a third gets both, a leaver is forgotten', () => {
  const r = rig()
  const a = mk(r, 'a', { pages: fakePages('p1') }), b = mk(r, 'b', { pages: fakePages('p2') })
  settle(r)
  assert.deepEqual(a.places.placeOf('b'), { page: 'p2', app: null, canvases: [], at: null })
  assert.deepEqual(b.places.placeOf('a'), { page: 'p1', app: null, canvases: [], at: null })
  assert.equal(a.places.placeOf('nobody'), null)
  const heard: string[] = []
  a.places.on('place', (e) => heard.push(`${e.id}:${e.place.page}`))
  const c = mk(r, 'c', { pages: fakePages('p3') })
  settle(r)
  assert.equal(c.places.placeOf('a')?.page, 'p1'); assert.equal(c.places.placeOf('b')?.page, 'p2')
  assert.equal(a.places.placeOf('c')?.page, 'p3'); assert.equal(b.places.placeOf('c')?.page, 'p3')
  assert.deepEqual(heard, ['c:p3'])
  c.s.p.destroy(); c.s.t.close?.()
  settle(r)
  assert.equal(a.places.placeOf('c'), null)
})

test('a change of mine goes out once for several changes in the same turn', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const v1 = a.places.canvas('v1'), v2 = a.places.canvas('v2')
  const before = sent(r, 'x:place', 'a').length
  v1.show(); v2.show(); v1.show(false); v2.show(false); v1.show()
  settle(r)
  assert.equal(sent(r, 'x:place', 'a').length - before, 1)
  assert.deepEqual(b.places.placeOf('a')?.canvases, ['v1'])
})

test('together, here, space: a page, an application, a canvas, nothing', async () => {
  const r = rig()
  const pa = fakePages('p1'), aa = fakeApps()
  const a = mk(r, 'a', { pages: pa, apps: aa }), b = mk(r, 'b', { pages: fakePages('p1'), apps: fakeApps() }), c = mk(r, 'c')
  settle(r)
  assert.equal(a.places.space(), 'page:p1')
  assert.equal(a.places.together('b'), true); assert.equal(a.places.together('c'), false); assert.equal(a.places.together('a'), false)
  const here = a.places.here()
  assert.deepEqual(ids(here), ['a', 'b'])
  assert.equal(a.places.here(), here)                              // the same array while nothing changes
  b.s.p.cursor({ x: 0.5, y: 0.5 })                                 // a cursor is not a change
  settle(r)
  assert.equal(a.places.here(), here)
  const seen: string[][] = []
  a.places.on('here', (l) => seen.push(ids(l)))
  await aa.open('notes'); settle(r)                                // an application in front hides the page behind it
  assert.equal(a.places.space(), 'app:notes')
  assert.equal(a.places.together('b'), false)
  assert.deepEqual(ids(a.places.here()), ['a'])
  assert.notEqual(a.places.here(), here)
  assert.deepEqual(a.places.place(), { page: 'p1', app: 'notes', canvases: [], at: null })
  assert.deepEqual(seen, [['a']])
  assert.equal(a.places.space({ page: 'x', app: null, canvases: [] }), 'page:x')
  assert.equal(a.places.space({ page: null, app: null, canvases: ['v', 'w'], at: 'v' }), 'canvas:v')
  assert.equal(a.places.space({ page: null, app: null, canvases: [] }), '')
  assert.equal(c.places.space(), '')                               // a screen that shows nothing
  const v = c.places.canvas('view3d', { shown: true }); settle(r)
  assert.equal(c.places.space(), 'canvas:view3d')
  assert.equal(v.space, 'canvas:view3d')
  assert.equal(b.places.together('c'), false)
})

test('page and application canvases follow what is current and in front', async () => {
  const r = rig()
  const pa = fakePages('p1'), aa = fakeApps()
  const a = mk(r, 'a', { pages: pa, apps: aa }), b = mk(r, 'b', { pages: fakePages('p1') })
  settle(r)
  const p1 = a.places.page('p1'), notes = a.places.app('notes')
  assert.equal(p1.space, 'page:p1'); assert.equal(notes.space, 'app:notes')
  assert.equal(p1.shown, true); assert.equal(notes.shown, false)
  assert.deepEqual(ids(p1.here()), ['a', 'b'])
  const shown: boolean[] = []
  p1.on('shown', (e) => shown.push(e.shown))
  p1.show(false); notes.show(true)                                 // no effect: pages and apps say
  assert.equal(p1.shown, true); assert.equal(notes.shown, false)
  await aa.open('notes'); settle(r)
  assert.equal(p1.shown, false); assert.equal(notes.shown, true)
  assert.deepEqual(ids(notes.here()), ['a'])
  assert.deepEqual(shown, [false])
  assert.equal(a.places.page('p1'), p1)                            // the same id gives the same object
})

test('without pages or apps: declared canvases, show, here, placeOf, bad ids, the limit of 16, the same object', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('view3d'), ab = a.places.canvas('bench')
  const bv = b.places.canvas('view3d'), bb = b.places.canvas('bench')
  assert.equal(a.places.canvas('view3d'), av)
  assert.equal(av.shown, false); assert.deepEqual(av.here(), [])
  const hears: string[][] = []
  av.on('here', (l) => hears.push(ids(l)))
  av.show(); bv.show(); bb.show(); settle(r)
  assert.equal(av.shown, true)
  assert.deepEqual(ids(av.here()), ['a', 'b']); assert.deepEqual(ids(bv.here()), ['b', 'a'])               // self first
  assert.deepEqual(ids(bb.here()), ['b']); assert.deepEqual(ids(ab.here()), ['b'])   // who shows it, me only when I do
  assert.deepEqual(a.places.placeOf('b')?.canvases, ['view3d', 'bench'])
  assert.equal(a.places.placeOf('b')?.at, 'bench')
  assert.deepEqual(hears, [['a'], ['a', 'b']])
  bv.show(false); settle(r)
  assert.deepEqual(ids(av.here()), ['a']); assert.deepEqual(a.places.placeOf('b')?.canvases, ['bench'])
  assert.equal(a.places.canvas('bench', { shown: true }), ab); assert.equal(ab.shown, true)
  for (const bad of ['', ' x', '-x', 'a b', 'x'.repeat(65), 'é']) assert.throws(() => a.places.canvas(bad), RangeError, bad)
  assert.throws(() => a.places.page('a b'), RangeError); assert.throws(() => a.places.app(''), RangeError)
  assert.throws(() => a.places.canvas(3 as never), RangeError)
  // a 17th canvas is not shown
  const many = Array.from({ length: 17 }, (_, i) => a.places.canvas(`c${i}`))
  for (const c of many) c.show()
  assert.equal(many.filter((c) => c.shown).length, 16 - 2)         // 'view3d' and 'bench' are already shown
  assert.equal(a.places.place().canvases.length, 16)
})

test('what arrives over the limits or malformed is ignored without throwing', () => {
  const r = rig()
  const a = mk(r, 'a'), b = screen(r, 'b'); settle(r)
  const ok = (n: number) => Array.from({ length: n }, (_, i) => `k${i}`)
  raw(b, 'x:place', { page: 'p', app: 3, canvases: [...ok(20), 'bad id', 7, 'k0'], at: 'k19' })
  settle(r)
  const got = a.places.placeOf('b')
  assert.deepEqual(got?.canvases, ok(16)); assert.equal(got?.page, 'p'); assert.equal(got?.app, null); assert.equal(got?.at, null)
  for (const junk of [null, 'x', 7, [], { canvases: 'no' }, { page: {}, canvases: {}, at: [] }]) raw(b, 'x:place', junk)
  settle(r)
  assert.ok(a.places.placeOf('b'))
})

test('a cursor carries the canvas space; a null of another canvas does not clear it; hiding the canvas clears it', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const v = a.places.canvas('view3d', { shown: true }), w = a.places.canvas('bench', { shown: true })
  settle(r)
  v.cursor({ x: 0.2, y: 0.3, z: 1 }); settle(r)
  assert.deepEqual(b.s.p.get('a')?.cursor, { x: 0.2, y: 0.3, z: 1, space: 'canvas:view3d' })
  assert.equal(a.places.placeOf('a')?.at, 'view3d')
  w.cursor(null); settle(r)                                        // the leave of another canvas, arriving late
  assert.notEqual(b.s.p.get('a')?.cursor, null)
  v.cursor(null); settle(r)
  assert.equal(b.s.p.get('a')?.cursor, null)
  w.cursor({ x: 0.1, y: 0.1 }); settle(r)
  assert.equal(b.s.p.get('a')?.cursor?.space, 'canvas:bench')
  assert.equal(a.places.placeOf('a')?.at, 'bench')
  w.show(false); settle(r)                                         // hidden: its pointer goes
  assert.equal(b.s.p.get('a')?.cursor, null)
  v.cursor({ x: 0, y: 0 }); w.cursor({ x: 0.5, y: 0.5 }); settle(r)   // a canvas that is not shown takes no cursor
  assert.equal(b.s.p.get('a')?.cursor?.space, 'canvas:view3d')
  a.places.cursor({ x: 0.7, y: 0.7 }); settle(r)
  assert.equal(b.s.p.get('a')?.cursor?.space, 'canvas:view3d')     // the main surface of a screen with only canvases
  a.places.cursor(null); settle(r)
  assert.equal(b.s.p.get('a')?.cursor, null)
})

test('the cursor of a page or an application is in its space', async () => {
  const r = rig()
  const aa = fakeApps()
  const a = mk(r, 'a', { pages: fakePages('p1'), apps: aa }), b = mk(r, 'b'); settle(r)
  a.places.page('p1').cursor({ x: 1, y: 2 }); settle(r)
  assert.equal(b.s.p.get('a')?.cursor?.space, 'page:p1')
  await aa.open('notes'); settle(r)
  a.places.cursor({ x: 3, y: 4 }); settle(r)
  assert.equal(b.s.p.get('a')?.cursor?.space, 'app:notes')
})

test('following brings the page, then the application, and the canvas it is on', async () => {
  const r = rig()
  const pa = fakePages('p1'), aa = fakeApps()
  const a = mk(r, 'a', { pages: pa, apps: aa })
  const pb = fakePages('p2'), ab = fakeApps('notes')
  const b = mk(r, 'b', { pages: pb, apps: ab }); settle(r)
  a.s.p.follow('b'); await Promise.resolve(); settle(r)
  assert.equal(pa.current, 'p2'); assert.equal(aa.front(), 'notes')
  assert.equal(a.s.p.self.following, 'b')                          // the follow's own moves do not stop it
  pb.go('p3'); ab.home(); settle(r); await Promise.resolve(); settle(r)
  assert.equal(pa.current, 'p3'); assert.equal(aa.front(), null)
  assert.equal(a.s.p.self.following, 'b')
})

test('following: a canvas gets bring once per arrival, nothing when it is shown', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('view3d'), ab = a.places.canvas('bench'), bv = b.places.canvas('view3d'), bb = b.places.canvas('bench')
  const brought: string[] = []
  av.on('bring', (e) => brought.push(`view3d<-${e.from}`)); ab.on('bring', (e) => brought.push(`bench<-${e.from}`))
  bv.show(); settle(r)
  a.s.p.follow('b'); settle(r)
  assert.deepEqual(brought, ['view3d<-b'])                         // also at the start of the follow
  bv.cursor({ x: 0.5, y: 0.5 }); settle(r)
  assert.deepEqual(brought, ['view3d<-b'])                         // once per arrival
  bb.show(); settle(r)
  assert.deepEqual(brought, ['view3d<-b', 'bench<-b'])
  ab.show(); settle(r)                                             // showing what was asked does not stop the follow
  assert.equal(a.s.p.self.following, 'b')
  av.show(); settle(r)
  assert.equal(a.s.p.self.following, 'b')
  bb.show(false); settle(r)                                        // b is back on view3d, which a shows
  assert.equal(a.s.p.self.following, 'b')
  assert.deepEqual(brought, ['view3d<-b', 'bench<-b'])
})

test('following: showing the asked canvas in the same turn as hiding another keeps the follow', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('view3d', { shown: true }), ab = a.places.canvas('bench')
  const bb = b.places.canvas('bench', { shown: true }); settle(r)
  ab.on('bring', () => { av.show(false); ab.show() })              // the app swaps its views
  a.s.p.follow('b'); settle(r)
  assert.equal(ab.shown, true); assert.equal(av.shown, false)
  assert.equal(a.s.p.self.following, 'b')
  void bb
})

test('following: the old view hidden first and the asked one shown turns later keeps the follow; another canvas shown stops it', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('view3d', { shown: true }), ab = a.places.canvas('bench'), ax = a.places.canvas('plan')
  const bv = b.places.canvas('view3d', { shown: true }), bb = b.places.canvas('bench'); settle(r)
  a.s.p.follow('b'); settle(r)
  bv.show(false); bb.show(); settle(r)                             // b goes to the bench: a is asked for it
  av.show(false); settle(r)                                        // the app hides its old view, a turn passes...
  assert.equal(a.s.p.self.following, 'b')
  settle(r); settle(r)
  ab.show(); settle(r)                                             // ...and the asked one comes later (an async view)
  assert.equal(ab.shown, true)
  assert.equal(a.s.p.self.following, 'b')
  ab.show(false); settle(r)                                        // honoured: hiding it now is my own doing
  assert.equal(a.s.p.self.following, null)
  a.s.p.follow('b'); settle(r)                                     // asked for the bench again
  assert.equal(a.s.p.self.following, 'b')
  ax.show(); settle(r)                                             // I show something else instead: I went elsewhere
  assert.equal(a.s.p.self.following, null)
})

test('changing place myself stops the follow: a page, an application, a canvas', async () => {
  const r = rig()
  const pa = fakePages('p1'), aa = fakeApps()
  const a = mk(r, 'a', { pages: pa, apps: aa }), b = mk(r, 'b', { pages: fakePages('p1'), apps: fakeApps() }); settle(r)
  const follow = () => { a.s.p.follow('b'); settle(r); assert.equal(a.s.p.self.following, 'b') }
  follow()
  pa.go('p2'); settle(r)
  assert.equal(a.s.p.self.following, null)
  follow()
  await aa.open('maps'); settle(r)
  assert.equal(a.s.p.self.following, null)
  follow()
  pa.go('p3', 'idle'); settle(r)                                   // the idle return is not the person's doing
  assert.equal(a.s.p.self.following, 'b')
  const r2 = rig()
  const c = mk(r2, 'a'), d = mk(r2, 'b'); settle(r2)
  const cv = c.places.canvas('view3d', { shown: true }), cw = c.places.canvas('bench')
  const dv = d.places.canvas('view3d', { shown: true }); settle(r2)
  c.s.p.follow('b'); settle(r2)
  assert.equal(c.s.p.self.following, 'b')
  cw.show(); settle(r2)                                            // a shows bench but no longer... it still shows view3d
  assert.equal(c.s.p.self.following, 'b')
  cv.show(false); settle(r2)                                       // now b's canvas is not shown here
  assert.equal(c.s.p.self.following, null)
  void dv
})

test('follow: false moves nothing and stops nothing', () => {
  const r = rig()
  const pa = fakePages('p1')
  const a = mk(r, 'a', { pages: pa, follow: false }), b = mk(r, 'b', { pages: fakePages('p2') }); settle(r)
  const av = a.places.canvas('view3d'), bv = b.places.canvas('view3d', { shown: true })
  let brought = 0
  av.on('bring', () => { brought++ })
  a.s.p.follow('b'); settle(r)
  assert.equal(pa.current, 'p1'); assert.equal(brought, 0)
  pa.go('p3'); av.show(); av.show(false); settle(r)
  assert.equal(a.s.p.self.following, 'b')
  void bv
})

test('a channel: merged by key, at most hz sends a second, the last value always goes', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('bench', { shown: true }), bv = b.places.canvas('bench', { shown: true }); settle(r)
  const ca = av.channel<{ x: number; y: number; z?: string }>('trial', { hz: 10 }), cb = bv.channel<{ x: number; y: number; z?: string }>('trial')
  const got: unknown[] = []
  cb.on('state', (e) => got.push({ ...e.state, from: e.from }))
  settle(r)                                                        // the asks of the two new channels are answered
  assert.equal(ca.set({ x: 1 }), true)
  assert.equal(ca.set({ y: 2 }), true); assert.equal(ca.set({ y: 3 }), true); assert.equal(ca.set({ y: 4, z: 'end' }), true)
  assert.equal(ca.set({ y: 4 }), false)                            // nothing changes: nothing goes
  r.flush()
  assert.equal(deltas(r, 'a').length, 1)               // the first goes at once
  assert.deepEqual(cb.state(), { x: 1 })
  r.clock.advance(99); r.flush()
  assert.equal(deltas(r, 'a').length, 1)
  r.clock.advance(1); r.flush()
  assert.equal(deltas(r, 'a').length, 2)               // the rest, merged, the last value of each key
  assert.deepEqual(cb.state(), { x: 1, y: 4, z: 'end' })
  assert.deepEqual(ca.state(), { x: 1, y: 4, z: 'end' })
  assert.equal(cb.state(), cb.state())                             // the same object until it changes
  assert.deepEqual(got.at(-1), { x: 1, y: 4, z: 'end', from: 'a' })
  for (let i = 0; i < 30; i++) { ca.set({ x: 100 + i }); r.clock.advance(10); r.flush() }
  const per = deltas(r, 'a').length - 2
  assert.ok(per <= 4, `${per} sends in 300 ms at 10 Hz`)
  r.clock.advance(200); r.flush()
  assert.equal(cb.state().x, 129)
  // the limit of keys and of size
  const big: Record<string, number> = {}
  for (let i = 0; i < 70; i++) big[`k${i}`] = i
  assert.equal(ca.set(big), false)
  assert.equal(ca.set({ blob: 'x'.repeat(70_000) } as never), false)
  assert.equal(ca.set({ __proto__: 1 } as never), false)
})

test('a channel: a newcomer gets the whole state from one screen only, the smallest id', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'), c = mk(r, 'c'); settle(r)
  const [av, bv, cv] = [a, b, c].map((s) => s.places.canvas('bench', { shown: true }))
  settle(r)
  const [ca, cb] = [av, bv].map((v) => v.channel('trial'))
  ca.set({ round: 3, name: 'x' }); r.clock.advance(200); settle(r)
  assert.deepEqual(cb.state(), { round: 3, name: 'x' })
  const cc = cv.channel('trial')                                   // c opens its channel after the state exists: it asks
  settle(r)
  assert.deepEqual(cc.state(), { round: 3, name: 'x' })
  const fullsTo = (id: string) => r.log.filter((e) => e.type === 'x:ch:trial' && (e.body as { full?: number }).full === 1 && (e.to as unknown) === id).map((e) => e.from)
  assert.deepEqual(fullsTo('c'), ['a'])
  // a screen that arrives on the canvas later
  const d = mk(r, 'd'); settle(r)
  const dv = d.places.canvas('bench'); const cd = dv.channel('trial')
  settle(r)
  assert.deepEqual(cd.state(), {})                                 // not shown yet: nothing for it
  dv.show(); settle(r)
  assert.deepEqual(cd.state(), { round: 3, name: 'x' })
  assert.deepEqual(fullsTo('d'), ['a'])
})

test('a canvas channel: ignored from a screen that does not show it, emptied when hidden, two canvases never mix', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('bench', { shown: true }), aw = a.places.canvas('view3d', { shown: true })
  const bv = b.places.canvas('bench', { shown: true }); settle(r)
  const ta = av.channel('trial'), tw = aw.channel('trial'), tb = bv.channel('trial')
  ta.set({ k: 'bench' }); tw.set({ k: 'view' }); r.clock.advance(200); settle(r)
  assert.deepEqual(tb.state(), { k: 'bench' })
  assert.deepEqual(tw.state(), { k: 'view' })
  assert.deepEqual(ta.state(), { k: 'bench' })
  // b hides its bench: its state goes, what a says no longer reaches it
  const states: unknown[] = []
  tb.on('state', (e) => states.push(e.state))
  bv.show(false); settle(r)
  assert.deepEqual(tb.state(), {}); assert.deepEqual(states, [{}])
  ta.set({ k: 'again' }); r.clock.advance(200); settle(r)
  assert.deepEqual(tb.state(), {})
  assert.equal(tb.set({ z: 1 }), false); assert.equal(tb.send('go'), false)   // inactive
  // and a message forced by a screen that does not show the surface is dropped
  const cmds: unknown[] = []
  ta.on('cmd', (e) => cmds.push(e))
  raw(b.s, 'x:ch:trial', { sp: 'canvas:bench', c: 'go', b: 1 })
  raw(b.s, 'x:ch:trial', { sp: 'canvas:bench', st: { evil: 1 } })
  settle(r)
  assert.deepEqual(cmds, []); assert.equal(ta.state().evil, undefined)
  bv.show(); settle(r)                                             // back: it gets the state again
  assert.deepEqual(tb.state(), { k: 'again' })
  assert.deepEqual(ids(a.places.canvas('bench').here()), ['a', 'b'])
  assert.throws(() => av.channel('Bad Name'), RangeError); assert.throws(() => a.places.channel('-x'), RangeError)
  assert.equal(av.channel('trial'), ta)                            // the same name on a canvas: the same channel
})

test('commands are delivered, to those who show the surface, and never kept', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b'), c = mk(r, 'c'); settle(r)
  const [av, bv, cv] = [a, b, c].map((s) => s.places.canvas('bench'))
  av.show(); bv.show(); settle(r)
  const [ta, tb, tc] = [av, bv, cv].map((v) => v.channel('trial'))
  const got: unknown[] = [], other: unknown[] = []
  tb.on('cmd', (e) => got.push(e)); tc.on('cmd', (e) => other.push(e))
  assert.equal(ta.send('start', { n: 1 }), true)
  settle(r)
  assert.deepEqual(got, [{ from: 'a', type: 'start', body: { n: 1 }, role: 'full' }])
  assert.deepEqual(other, [])
  assert.deepEqual(tb.state(), {})
  cv.show(); settle(r)
  assert.deepEqual(other, [])                                      // a newcomer is not given past commands
  assert.equal(ta.send('', 1), false); assert.equal(ta.send('x'.repeat(200)), false)
  assert.equal(ta.send('big', 'x'.repeat(70_000)), false)
})

test('scopes: place is the channel of my main surface, session is everyone', () => {
  const r = rig()
  const pa = fakePages('p1'), pb = fakePages('p1'), pc = fakePages('p2')
  const a = mk(r, 'a', { pages: pa }), b = mk(r, 'b', { pages: pb }), c = mk(r, 'c', { pages: pc }); settle(r)
  const [ra, rb, rc] = [a, b, c].map((s) => s.places.channel('room'))
  const [sa, sb, sc] = [a, b, c].map((s) => s.places.channel('all', { scope: 'session' }))
  assert.equal(a.places.channel('room'), ra)
  ra.set({ n: 1 }); sa.set({ n: 2 }); r.clock.advance(200); settle(r)
  assert.deepEqual(rb.state(), { n: 1 }); assert.deepEqual(rc.state(), {})
  assert.deepEqual(sb.state(), { n: 2 }); assert.deepEqual(sc.state(), { n: 2 })
  pb.go('p3'); settle(r)                                           // b leaves the surface: its state is emptied
  assert.deepEqual(rb.state(), {}); assert.deepEqual(sb.state(), { n: 2 })
  pb.go('p1'); settle(r)
  assert.deepEqual(rb.state(), { n: 1 })                           // and back: a sends it again
  assert.equal(rc.set({ z: 1 }), true)
  pc.go('p1'); settle(r)                                           // c arrives on p1: it brings its own state, as the old one is dropped
  assert.deepEqual(rc.state(), { n: 1 })
})

test('roles: an observer can neither set nor send, a forced message is ignored by the receivers', () => {
  const r = rig()
  const a = mk(r, 'a'), b = mk(r, 'b', {}, { role: 'observer' }), c = mk(r, 'c', {}, { role: 'comment' }); settle(r)
  const [av, bv, cv] = [a, b, c].map((s) => s.places.canvas('bench', { shown: true })); settle(r)
  const [ta, tb, tc] = [av, bv, cv].map((v) => v.channel('trial'))
  const cmds: { type: string; role: string }[] = []
  ta.on('cmd', (e) => cmds.push({ type: e.type, role: e.role }))
  assert.equal(tb.set({ a: 1 }), false); assert.equal(tb.send('go'), false); assert.equal(tb.send('comment:hi'), false)
  assert.equal(tc.set({ a: 1 }), false); assert.equal(tc.send('go'), false); assert.equal(tc.send('comment:hi', 1), true)
  settle(r)
  assert.deepEqual(cmds, [{ type: 'comment:hi', role: 'comment' }])
  assert.deepEqual(tb.state(), {})
  raw(b.s, 'x:ch:trial', { sp: 'canvas:bench', st: { evil: 1 } })
  raw(b.s, 'x:ch:trial', { sp: 'canvas:bench', c: 'go', b: null })
  raw(c.s, 'x:ch:trial', { sp: 'canvas:bench', st: { evil: 1 } })
  settle(r)
  assert.deepEqual(ta.state(), {}); assert.deepEqual(cmds.length, 1)
  assert.equal(of(a.s, 'refused').length, 0)
  // a view-only screen may still take a place and show it
  assert.deepEqual(ids(av.here()), ['a', 'b', 'c'])
})

test('a hostile body never throws', () => {
  const r = rig()
  const a = mk(r, 'a'), b = screen(r, 'b'); settle(r)
  const av = a.places.canvas('bench', { shown: true }), t = av.channel('trial')
  raw(b, 'x:place', { canvases: ['bench'] }); settle(r)
  const log = console.error; console.error = () => {}
  try {
    for (const body of [null, 1, 'x', [], {}, { sp: 5 }, { sp: 'canvas:bench' }, { sp: 'canvas:bench', st: 'x' }, { sp: 'canvas:bench', st: { __proto__: 1, '': 1 } },
      { sp: 'canvas:bench', c: 5 }, { sp: 'canvas:bench', ask: 1 }]) raw(b, 'x:ch:trial', body)
    settle(r)
  } finally { console.error = log }
  assert.deepEqual(t.state(), {})
})

test('destroy removes the listeners and the extensions; a canvas destroyed is shown no more', () => {
  const r = rig()
  const pa = fakePages('p1'), aa = fakeApps()
  const a = mk(r, 'a', { pages: pa, apps: aa }), b = mk(r, 'b'); settle(r)
  const av = a.places.canvas('bench', { shown: true }), bv = b.places.canvas('bench', { shown: true }), ch = av.channel('trial')
  settle(r)
  assert.deepEqual(ids(bv.here()), ['b', 'a'])
  av.destroy(); settle(r)
  assert.deepEqual(ids(bv.here()), ['b']); assert.equal(av.shown, false); assert.deepEqual(av.here(), [])
  assert.equal(ch.set({ a: 1 }), false)
  assert.notEqual(a.places.canvas('bench'), av)                    // a new one under the same id
  a.places.canvas('bench', { shown: true }); settle(r)
  const heard: unknown[] = []
  a.places.on('place', (e) => heard.push(e)); a.places.on('here', (l) => heard.push(l))
  a.places.channel('room')
  a.places.destroy(); settle(r)
  assert.equal(pa.subs.size, 0); assert.equal(aa.subs.size, 0)
  assert.deepEqual(b.places.placeOf('a'), { page: null, app: null, canvases: [], at: null })
  const n = r.log.length
  pa.go('p2'); settle(r)
  assert.equal(r.log.length, n)                                    // nothing goes out any more
  assert.deepEqual(heard, [])
  // the extensions are gone: a message of the types reaches nobody on this screen
  raw(b.s, 'x:place', { page: 'zz', canvases: [] }); b.places.destroy(); settle(r)
  assert.equal(a.places.placeOf('b')?.page ?? null, null)
  a.places.destroy()                                               // twice: harmless
  assert.throws(() => a.places.canvas('!'), RangeError)
})

test('destroying the presence ends the places with it', () => {
  const r = rig()
  const pa = fakePages('p1')
  const a = mk(r, 'a', { pages: pa }), b = mk(r, 'b'); settle(r)
  const ch = a.places.canvas('bench', { shown: true }).channel('trial')
  a.s.p.destroy()
  assert.equal(pa.subs.size, 0)
  assert.equal(ch.set({ x: 1 }), false)
  void b
})
