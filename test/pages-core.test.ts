import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages, type PageDef, type Pages, type PagesOptions } from '../src/pages/core.ts'

const defs = (...ids: string[]): PageDef[] => ids.map((id) => ({ id }))

/** A fake clock: timers run only when the test advances it. */
function rig(o: PagesOptions = {}) {
  let t = 1000
  const timers = new Map<number, { at: number; fn: () => void }>()
  let n = 0
  const pages = createPages({
    pages: defs('a', 'b', 'c'),
    now: () => t,
    setTimer: (fn, ms) => { timers.set(++n, { at: t + ms, fn }); return n },
    clearTimer: (h) => { timers.delete(h as number) },
    ...o,
  })
  const advance = (ms: number) => {
    t += ms
    for (const [h, tm] of [...timers]) if (tm.at <= t && timers.has(h)) { timers.delete(h); tm.fn() }
  }
  const log: [string, any][] = []
  for (const type of ['change', 'list', 'drag', 'idle'] as const) pages.on(type, (e) => { log.push([type, e]) })
  const of = (type: string) => log.filter(([k]) => k === type).map(([, v]) => v)
  return { pages, advance, timers, log, of }
}
const ids = (p: Pages) => p.list.map((d) => d.id)

test('starts on the first shown page, or the given one', () => {
  assert.equal(rig().pages.current, 'a')
  assert.equal(rig().pages.index, 0)
  assert.equal(rig({ current: 'c' }).pages.current, 'c')
  assert.equal(rig({ current: 'zzz' }).pages.current, 'a')
  const hidden = rig({ pages: [{ id: 'a', on: false }, { id: 'b' }] })
  assert.equal(hidden.pages.current, 'b')
  assert.deepEqual(ids(hidden.pages), ['b'])
  assert.equal(hidden.pages.all.length, 2)
  const none = rig({ pages: [] })
  assert.equal(none.pages.current, null)
  assert.equal(none.pages.index, -1)
})

test('bad entries and duplicate ids are left out', () => {
  const p = createPages({ pages: [{ id: 'a' }, { id: 'a', name: 'dup' }, { id: '' }, null, 3, { name: 'x' }, { id: 'b' }] as never })
  assert.deepEqual(ids(p), ['a', 'b'])
  assert.equal(p.list[0]!.name, undefined)
})

test('go: change event, false and no event for the current or an unknown page', () => {
  const { pages, of } = rig()
  assert.equal(pages.go('b'), true)
  assert.deepEqual(of('change'), [{ current: 'b', previous: 'a', why: 'api' }])
  assert.equal(pages.index, 1)
  assert.equal(pages.go('b'), false)
  assert.equal(pages.go('nope'), false)
  assert.equal(of('change').length, 1)
  assert.equal(pages.go('c', 'restore'), true)
  assert.equal(of('change')[1].why, 'restore')
})

test('next and prev loop by default and stop at the ends without loop', () => {
  const l = rig()
  assert.equal(l.pages.prev(), true)
  assert.equal(l.pages.current, 'c')
  assert.equal(l.pages.next(), true)
  assert.equal(l.pages.current, 'a')
  const f = rig({ config: { loop: false } })
  assert.equal(f.pages.prev(), false)
  f.pages.go('c')
  assert.equal(f.pages.next(), false)
  assert.equal(f.pages.current, 'c')
  assert.equal(rig({ pages: defs('a') }).pages.next(), false)
  assert.equal(rig({ pages: [] }).pages.next(), false)
})

test('hidden pages are skipped by next and refused by go', () => {
  const { pages } = rig({ pages: [{ id: 'a' }, { id: 'b', on: false }, { id: 'c' }] })
  pages.next()
  assert.equal(pages.current, 'c')
  assert.equal(pages.go('b'), false)
})

test('setPages: stays on the current page when it is still shown', () => {
  const { pages, of } = rig({ current: 'b' })
  const before = pages.list
  pages.setPages(defs('x', 'a', 'b', 'c'))
  assert.equal(pages.current, 'b')
  assert.equal(pages.index, 2)
  assert.equal(of('change').length, 0)
  assert.equal(of('list').length, 1)
  assert.notEqual(pages.list, before)
  pages.setPages(defs('x', 'a', 'b', 'c'))
  assert.equal(of('list').length, 1, 'same pages: nothing emitted')
})

test('setPages: a removed current page gives way to the one at its old rank, else the last', () => {
  const a = rig({ current: 'b' })
  a.pages.setPages(defs('a', 'z', 'c'))
  assert.equal(a.pages.current, 'z')
  assert.deepEqual(a.of('change'), [{ current: 'z', previous: 'b', why: 'list' }])
  const b = rig({ current: 'c' })
  b.pages.setPages(defs('a', 'b'))
  assert.equal(b.pages.current, 'b')
  const c = rig({ current: 'b' })
  c.pages.setPages([{ id: 'a' }, { id: 'b', on: false }, { id: 'c' }])   // hiding the current page counts as removing it
  assert.equal(c.pages.current, 'c')
  assert.equal(c.pages.all.length, 3)
})

test('setPages: empty then filled again', () => {
  const { pages, of } = rig()
  pages.setPages([])
  assert.equal(pages.current, null)
  assert.equal(pages.index, -1)
  assert.deepEqual(of('change').at(-1), { current: null, previous: 'a', why: 'list' })
  pages.setPages(defs('q', 'r'))
  assert.equal(pages.current, 'q')
  assert.equal(of('change').at(-1).why, 'list')
})

test('setPages: a drag in progress is cancelled', () => {
  const { pages } = rig()
  pages.beginDrag()
  pages.dragTo(0.4)
  pages.setPages(defs('a', 'b'))
  assert.deepEqual({ ...pages.drag }, { active: false, offset: 0 })
})

test('idle: after idleMs without touch, back to the idle page; touch and go restart the timer', () => {
  const { pages, advance, of } = rig({ config: { idleMs: 1000, idlePage: 'b' }, current: 'c' })
  advance(900)
  pages.touch()
  advance(900)
  assert.equal(pages.current, 'c')
  pages.go('a')
  advance(900)
  assert.equal(pages.current, 'a')
  advance(100)
  assert.equal(pages.current, 'b')
  assert.deepEqual(of('change').at(-1), { current: 'b', previous: 'a', why: 'idle' })
  assert.equal(of('idle').length, 1)
  assert.equal(of('idle')[0].page, 'b')
  advance(5000)
  assert.equal(of('change').length, 2, 'it stays there until something happens')
})

test('idle: the default page is the first one shown; null or 0 never; the page being there is a no-op', () => {
  const a = rig({ config: { idleMs: 500 }, current: 'c' })
  a.advance(500)
  assert.equal(a.pages.current, 'a')
  const never = rig({ config: { idleMs: 0 }, current: 'c' })
  assert.equal(never.timers.size, 0)
  assert.equal(rig({ current: 'c' }).timers.size, 0)
  const there = rig({ config: { idleMs: 500, idlePage: 'a' }, current: 'a' })
  there.advance(500)
  assert.equal(there.of('idle').length, 0)
  const gone = rig({ config: { idleMs: 500, idlePage: 'zz' }, current: 'c' })
  gone.advance(500)
  assert.equal(gone.pages.current, 'a', 'an idle page that is not shown falls back to the first')
})

test('idle: waits while a drag lasts and starts again after it', () => {
  const { pages, advance } = rig({ config: { idleMs: 500 }, current: 'c' })
  pages.beginDrag()
  advance(2000)
  assert.equal(pages.current, 'c')
  pages.endDrag({ cancel: true })
  advance(500)
  assert.equal(pages.current, 'a')
})

test('snapshot and restore', () => {
  const { pages, of } = rig({ current: 'b' })
  assert.deepEqual(pages.snapshot(), { v: 1, current: 'b' })
  pages.go('c')
  pages.restore({ v: 1, current: 'a' })
  assert.equal(pages.current, 'a')
  assert.equal(of('change').at(-1).why, 'restore')
  for (const bad of [null, 3, 'x', {}, { v: 2, current: 'b' }, { v: 1, current: 7 }, { v: 1, current: 'nope' }, []]) pages.restore(bad)
  assert.equal(pages.current, 'a')
  assert.deepEqual(pages.snapshot(), { v: 1, current: 'a' })
})

test('on returns its own off; destroy stops everything', () => {
  const { pages, advance, timers, log } = rig({ config: { idleMs: 100 }, current: 'b' })
  let n = 0
  const off = pages.on('change', () => { n++ })
  pages.go('c')
  off()
  pages.go('a')
  assert.equal(n, 1)
  pages.destroy()
  assert.equal(timers.size, 0)
  const seen = log.length
  assert.equal(pages.go('b'), false)
  assert.equal(pages.next(), false)
  pages.touch(); pages.setPages(defs('z')); pages.beginDrag(); pages.restore({ v: 1, current: 'b' })
  advance(1000)
  assert.equal(log.length, seen)
  pages.destroy()
})

test('config is one complete, frozen object', () => {
  const { pages } = rig({ config: { dragPx: 20 } })
  assert.equal(pages.config.dragPx, 20)
  assert.equal(pages.config.loop, true)
  assert.equal(pages.config, pages.config)
  assert.ok(Object.isFrozen(pages.config))
})
