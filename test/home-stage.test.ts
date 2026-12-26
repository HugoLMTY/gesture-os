import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { createHome, createHomeStage, type HomeStageOptions } from '../src/home/index.ts'
import { probeApp, tick } from './apps-fixtures.ts'
import { rules, tile } from './home-fixtures.ts'
import { fakeDom, FakeEl, FakeObserver } from './stage-fixtures.ts'

const doc = () => ({
  v: 1,
  pages: [
    { id: 'main', kind: 'grid', backdrop: 'sky', tiles: [tile('clock', 0, 0, 1, 1, { type: 'app' }), tile('weather', 1, 0, 2, 2)] },
    { id: 'full', kind: 'app', app: 'clock', tiles: [] },
    { id: 'free', kind: 'space', tiles: [] },
    { id: 'off', kind: 'grid', on: false, tiles: [] },
  ],
})

// The pages are 344 x 520: with 4 columns, 6 rows and a gap of 8, cells of 80 x 80.
function build(options: HomeStageOptions = {}, size = { width: 344, height: 520 }) {
  const dom = fakeDom({ ...size })
  dom.host.clientWidth = size.width
  dom.host.clientHeight = size.height
  const apps = createApps()
  const clock = probeApp('clock')
  const sky = probeApp('sky')
  apps.register(clock.def); apps.register(sky.def)
  const home = createHome({ rules: rules({ kinds: { space: {} } }), apps, doc: doc() })
  const stage = createHomeStage(dom.host as never, home, { window: dom.win, orientation: false, ...options })
  const page = (id: string) => stage.pageEl(id) as unknown as FakeEl
  const at = (id: string, p = 'main') => stage.tileEl(p, id) as unknown as FakeEl
  return { ...dom, apps, clock, sky, home, stage, page, at }
}

test('a section per shown page, the current one visible, its tiles placed', () => {
  const r = build()
  assert.deepEqual(r.host.children.map((c) => c.getAttribute('data-gos-home-page')), ['main', 'full', 'free'])
  assert.equal(r.page('main').getAttribute('data-gos-kind'), 'grid')
  assert.equal(r.page('main').attrs.has('data-gos-current'), true)
  assert.equal(r.page('main').attrs.has('hidden'), false)
  assert.equal(r.page('full').attrs.has('hidden'), true)
  assert.equal(r.page('full').attrs.has('inert'), true)
  const w = r.at('weather')
  assert.equal(w.textContent, 'weather')
  assert.equal(w.getAttribute('data-gos-type'), 'widget')
  assert.equal(w.getAttribute('data-gos-ref'), 'weather')
  assert.equal(w.style.transform, 'translate(88px, 0px)')
  assert.equal(w.style.width, '168px')
  r.home.pages.go('full')
  assert.equal(r.page('main').attrs.has('hidden'), true)
  assert.equal(r.page('full').attrs.has('data-gos-current'), true)
})

test('the document changes: pages and tiles follow, what stays is not made again', () => {
  const gone: string[] = []
  const r = build({ tile: (_el, t, page) => () => gone.push(`${page}/${t.id}`) })
  const w = r.at('weather')
  r.home.setDoc({ v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [tile('weather', 0, 3, 2, 2)] }] })
  assert.equal(r.at('weather'), w)
  assert.equal(w.style.transform, 'translate(0px, 264px)')
  assert.equal(r.stage.tileEl('main', 'clock'), undefined)
  assert.equal(r.stage.pageEl('full'), undefined)
  assert.equal(r.host.children.length, 1)
  assert.deepEqual(gone, ['main/clock'])
  assert.deepEqual(r.page('main').children.map((c) => c.getAttribute('data-gos-home-tile')), ['weather'], 'the backdrop is gone')
})

test('a tile is placed again when the page is measured', () => {
  const r = build({}, { width: 0, height: 0 })
  assert.equal(r.at('weather').style.transform, undefined)
  r.page('main').clientWidth = 344
  r.page('main').clientHeight = 520
  FakeObserver.fire(r.page('main'))
  assert.equal(r.at('weather').style.transform, 'translate(88px, 0px)')
})

test('a click activates: an app tile opens, a widget emits tile, a control in a tile is left alone', async () => {
  const r = build()
  const seen: string[] = []
  r.home.on('tile', ({ tile: t }) => seen.push(t.id))
  r.at('weather').dispatch('click')
  const button = r.at('weather').appendChild(new FakeEl('button'))
  button.dispatch('click')
  assert.deepEqual(seen, ['weather'])
  r.at('clock').dispatch('click')
  await tick()
  assert.equal(r.apps.front(), 'clock')
})

test('the opened tile is marked', () => {
  const r = build()
  r.home.openTile('main', 'weather')
  assert.equal(r.at('weather').attrs.has('data-gos-opened'), true)
  r.home.closeTile()
  assert.equal(r.at('weather').attrs.has('data-gos-opened'), false)
})

test('an app page and a backdrop get the element of their embed', async () => {
  const r = build()
  await tick()
  const backdrop = r.page('main').children[0]!
  assert.equal(backdrop.attrs.has('data-gos-home-backdrop'), true)
  assert.equal(backdrop.getAttribute('data-gos-app'), r.home.embedOf('main', 'backdrop')!.run)
  assert.equal(r.page('full').children.length, 1)
  assert.deepEqual(r.sky.probe.calls.slice(0, 1), ['mount'])
  assert.equal(r.clock.probe.calls.includes('mount'), true)
  r.home.setApps(null)
  assert.equal(r.page('full').children.length, 0)
  assert.equal(r.clock.probe.calls.includes('unmount'), true)
  r.home.setApps(r.apps)
  assert.equal(r.page('main').children[0]!.attrs.has('data-gos-home-backdrop'), true, 'first again, before the tiles')
})

test('a page of another kind is filled by the page option', () => {
  const gone: string[] = []
  const r = build({ page: (el, p) => { (el as unknown as FakeEl).textContent = p.kind; return () => gone.push(p.id) } })
  assert.equal(r.page('free').textContent, 'space')
  r.stage()
  assert.deepEqual(gone, ['free'])
})

test('the orientation is told to the home from the host', () => {
  const r = build({ orientation: true }, { width: 520, height: 344 })
  assert.equal(r.home.landscape, true)
  r.host.clientWidth = 344; r.host.clientHeight = 520
  FakeObserver.fire(r.host)
  assert.equal(r.home.landscape, false)
})

test('a callback that throws does not break it; the undo removes everything', async (t) => {
  t.mock.method(console, 'error', () => undefined)
  const r = build({ tile: () => { throw new Error('no') }, page: () => { throw new Error('no') } })
  await tick()
  assert.equal(r.at('weather').style.width, '168px')
  const w = r.at('weather')
  r.stage()
  r.stage()
  assert.equal(r.host.children.length, 0)
  assert.equal(w.count(), 0)
  assert.equal(r.stage.pageEl('main'), undefined)
  assert.equal(FakeObserver.all.every((o) => o.disconnected), true)
  assert.equal(r.clock.probe.calls.includes('unmount'), true)
  r.home.pages.go('full')
  assert.equal(r.host.children.length, 0)
})

test('a tile whose options changed is drawn again, the others are not', () => {
  const log: string[] = []
  const r = build({ tile: (el, t) => { (el as unknown as FakeEl).textContent = String(t.options?.city ?? ''); log.push(`make ${t.id}`); return () => log.push(`gone ${t.id}`) } })
  const clock = r.at('clock')
  const tiles = (city: string) => [tile('clock', 0, 0, 1, 1, { type: 'app' }), tile('weather', 1, 0, 2, 2, { options: { city, unit: 'c' } })]
  const set = (city: string) => r.home.setDoc({ v: 1, pages: [{ id: 'main', kind: 'grid', backdrop: 'sky', tiles: tiles(city) }] })
  set('Lyon')
  assert.equal(r.at('weather').textContent, 'Lyon')
  set('Nice')
  assert.equal(r.at('weather').textContent, 'Nice')
  assert.equal(r.at('clock'), clock)
  assert.deepEqual(log, ['make clock', 'make weather', 'gone weather', 'make weather', 'gone weather', 'make weather'])
})

test('a page whose data changed is filled again, in the same element', () => {
  const log: string[] = []
  const r = build({ page: (el, p) => {
    const line = (el.ownerDocument as { createElement(t: string): FakeEl }).createElement('p')
    line.textContent = String(p.data ?? '')
    el.appendChild(line as never)
    log.push(`make ${p.data ?? ''}`)
    return () => log.push(`gone ${p.data ?? ''}`)
  } })
  const free = r.page('free')
  const set = (data: string) => r.home.setDoc({ v: 1, pages: [{ id: 'free', kind: 'space', data, tiles: [] }] })
  set('one')
  set('one')
  set('two')
  assert.equal(r.page('free'), free)
  assert.deepEqual(free.children.map((c) => c.textContent), ['two'])
  assert.deepEqual(log, ['make ', 'gone ', 'make one', 'gone one', 'make two'])
})

test('the pages in the DOM follow the order of the document, without being made again', () => {
  const r = build()
  const ids = () => r.host.children.map((c) => c.getAttribute('data-gos-home-page'))
  const main = r.page('main'), full = r.page('full'), free = r.page('free')
  const [a, b, c] = doc().pages
  r.home.setDoc({ v: 1, pages: [c, a, b] })
  assert.deepEqual(ids(), ['free', 'main', 'full'])
  r.home.setDoc({ v: 1, pages: [b, c, a] })
  assert.deepEqual(ids(), ['full', 'free', 'main'])
  assert.deepEqual([r.page('main'), r.page('full'), r.page('free')], [main, full, free])
})
