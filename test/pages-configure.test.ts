// pages.configure(patch), the `config` event, and the idle return that waits while an application is in front.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages, DEFAULT_PAGES, type PagesApps, type PagesOptions } from '../src/pages/index.ts'
import { createHome } from '../src/home/index.ts'
import { createApps } from '../src/apps/index.ts'
import { rules, tile } from './home-fixtures.ts'

function rig(o: PagesOptions = {}) {
  let t = 1000
  const timers = new Map<number, { at: number; fn: () => void }>()
  let n = 0
  const pages = createPages({
    pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    now: () => t,
    setTimer: (fn, ms) => { timers.set(++n, { at: t + ms, fn }); return n },
    clearTimer: (h) => { timers.delete(h as number) },
    ...o,
  })
  const advance = (ms: number) => {
    t += ms
    for (const [h, tm] of [...timers]) if (tm.at <= t && timers.has(h)) { timers.delete(h); tm.fn() }
  }
  return { pages, advance, timers }
}
function fakeApps(first: string | null = null) {
  const subs = new Set<(e: unknown) => void>()
  let cur = first
  return {
    front: () => cur,
    on: (_t: 'front', fn: (e: unknown) => void) => { subs.add(fn); return () => { subs.delete(fn) } },
    subs,
    set(id: string | null) { cur = id; for (const f of [...subs]) f({ front: id }) },
  }
}

test('configure changes the configuration at once and says which keys changed', () => {
  const { pages } = rig()
  const seen: string[][] = []
  pages.on('config', (e) => seen.push([...e.changed]))
  const before = pages.config
  assert.equal(pages.configure({ loop: false, idleMs: 500 }), true)
  assert.equal(pages.config.loop, false); assert.equal(pages.config.idleMs, 500)
  assert.notEqual(pages.config, before); assert.ok(Object.isFrozen(pages.config))
  assert.equal(before.loop, true)                                  // the object seen earlier is not changed
  assert.deepEqual(seen, [['loop', 'idleMs']])
  const now = pages.config
  assert.equal(pages.configure({ loop: false }), false)            // nothing changed: nothing said, same object
  assert.equal(pages.config, now); assert.equal(seen.length, 1)
  assert.equal(DEFAULT_PAGES.loop, true)
})

test('configure ignores invalid values and unknown keys', () => {
  const { pages } = rig()
  assert.equal(pages.configure({ dragShare: 3, idleMs: -1, loop: 'yes', nope: 1 } as never), false)
  assert.equal(pages.config.dragShare, DEFAULT_PAGES.dragShare)
  assert.equal(pages.configure({ dragShare: 3, edgeResistance: 0.5 } as never), true)
  assert.equal(pages.config.edgeResistance, 0.5); assert.equal(pages.config.dragShare, DEFAULT_PAGES.dragShare)
  assert.equal(pages.configure(null as never), false)
})

test('configure takes effect: loop at once, the idle timer from the new idleMs, off with null', () => {
  const { pages, advance, timers } = rig()
  pages.go('c')
  assert.equal(pages.next(), true); assert.equal(pages.current, 'a')   // loops
  pages.configure({ loop: false })
  pages.go('c'); assert.equal(pages.next(), false)
  assert.equal(timers.size, 0)
  pages.configure({ idleMs: 1000, idlePage: 'b' })
  assert.equal(timers.size, 1)
  advance(1000)
  assert.equal(pages.current, 'b')
  pages.go('a')
  pages.configure({ idleMs: null })
  assert.equal(timers.size, 0)
  advance(5000); assert.equal(pages.current, 'a')
  pages.configure({ idleMs: 100 }); pages.configure({ idlePage: 'zzz' })   // an idle page not shown: the first
  pages.go('c'); advance(100); assert.equal(pages.current, 'a')
})

test('configure after destroy does nothing', () => {
  const { pages } = rig()
  pages.destroy()
  assert.equal(pages.configure({ loop: false }), false)
  assert.equal(pages.config.loop, true)
})

test('the idle return waits while an application is in front, and starts again when it leaves', () => {
  const apps = fakeApps('notes')
  const { pages, advance, timers } = rig({ apps, config: { idleMs: 1000 }, current: 'b' })
  assert.equal(timers.size, 0)                                     // an application is in front: no timer
  advance(5000); assert.equal(pages.current, 'b')
  apps.set(null)                                                   // it leaves: the wait starts now
  assert.equal(timers.size, 1)
  advance(999); assert.equal(pages.current, 'b')
  advance(1); assert.equal(pages.current, 'a')
  apps.set('notes'); assert.equal(timers.size, 0)
  pages.go('c'); assert.equal(timers.size, 0)                      // a change of page does not start it
})

test('an application that arrives cancels the timer in progress; a timer that fires meanwhile does nothing', () => {
  const apps = fakeApps()
  const { pages, advance, timers } = rig({ apps, config: { idleMs: 1000 }, current: 'b' })
  assert.equal(timers.size, 1)
  apps.set('notes'); assert.equal(timers.size, 0)
  advance(2000); assert.equal(pages.current, 'b')
})

test('idleInApp: true goes back anyway; configure can switch it live', () => {
  const apps = fakeApps('notes')
  const { pages, advance, timers } = rig({ apps, config: { idleMs: 1000, idleInApp: true }, current: 'b' })
  assert.equal(timers.size, 1)
  advance(1000); assert.equal(pages.current, 'a')
  pages.go('c'); assert.equal(timers.size, 1)
  pages.configure({ idleInApp: false }); assert.equal(timers.size, 0)
  pages.configure({ idleInApp: true }); assert.equal(timers.size, 1)
})

test('setApps plugs in and out; without apps nothing changes; destroy lets go of the listener', () => {
  const plain = rig({ config: { idleMs: 1000 }, current: 'b' })
  plain.advance(1000); assert.equal(plain.pages.current, 'a')
  const apps = fakeApps('notes')
  const { pages, advance, timers } = rig({ config: { idleMs: 1000 }, current: 'b' })
  assert.equal(timers.size, 1)
  pages.setApps(apps); assert.equal(timers.size, 0); assert.equal(apps.subs.size, 1)
  pages.setApps(null); assert.equal(timers.size, 1); assert.equal(apps.subs.size, 0)
  advance(1000); assert.equal(pages.current, 'a')
  pages.setApps(apps); pages.destroy(); assert.equal(apps.subs.size, 0)
})

test('a home that makes its pages wires them to its applications; a Pages you give is left alone', () => {
  const apps = createApps()
  apps.register({ id: 'notes', name: 'Notes' })
  const doc = { v: 1 as const, pages: [{ id: 'p1', name: 'P1', kind: 'grid' as const, tiles: [tile('t', 0, 0)] }, { id: 'p2', name: 'P2', kind: 'grid' as const, tiles: [] }] }
  const make = () => {
    const timers: object[] = []
    return { timers, setTimer: (_fn: () => void, _ms: number) => { const t = {}; timers.push(t); return t }, clearTimer: (h: unknown) => { timers.splice(timers.indexOf(h as object), 1) } }
  }
  const own = make()
  const home = createHome({ doc, rules: rules(), apps, pages: { config: { idleMs: 1000 }, setTimer: own.setTimer, clearTimer: own.clearTimer } })
  assert.equal(own.timers.length, 1)                               // nothing in front: the idle timer runs
  void apps.open('notes')
  assert.equal(own.timers.length, 0)                               // an application is in front: it waits
  apps.home()
  assert.equal(own.timers.length, 1)
  home.destroy()

  const given = make()
  const mine = createPages({ pages: [{ id: 'p1' }, { id: 'p2' }], config: { idleMs: 1000 }, setTimer: given.setTimer, clearTimer: given.clearTimer })
  const home2 = createHome({ doc, rules: rules(), apps, pages: mine })
  void apps.open('notes')
  assert.equal(given.timers.length, 1)                             // not wired by the home: still running
  home2.destroy(); mine.destroy()
})
