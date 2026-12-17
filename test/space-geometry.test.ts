import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SPACE_PROFILES, adapt, anchorRect, detachAt, magnet, nearestAnchor, resolve, resolveSpaceProfile, separate,
  type SpaceAnchor, type SpaceElement,
} from '../src/space/index.ts'
import { control, ids, page, win, zone } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const none = () => undefined
const rectOfT = (id: string) => (id === 't' ? { x: 100, y: 100, width: 200, height: 100 } : undefined)
const to = (id: string, side: 'left' | 'right' | 'top' | 'bottom' = 'right', align: 'start' | 'center' | 'end' = 'start', gap = 8, offset = 0): SpaceAnchor => ({ to: 'element', id, side, align, gap, offset })
const size = { width: 100, height: 50 }

test('anchorRect: the four corners of the page and of the view, measured inwards', () => {
  const at = (corner: any, to: 'page' | 'view' = 'page') => anchorRect({ to, corner, x: 12, y: 8 }, size, view, none)
  assert.deepEqual(at('top-left'), { x: 12, y: 8, width: 100, height: 50 })
  assert.deepEqual(at('top-right'), { x: 888, y: 8, width: 100, height: 50 })
  assert.deepEqual(at('bottom-left'), { x: 12, y: 742, width: 100, height: 50 })
  assert.deepEqual(at('bottom-right', 'view'), { x: 888, y: 742, width: 100, height: 50 })
})

test('anchorRect: the four sides of another element, aligned and shifted', () => {
  const s = { width: 50, height: 40 }
  const at = (side: any, align: any, offset = 0) => anchorRect(to('t', side, align, 10, offset), s, view, rectOfT)!
  assert.deepEqual(at('right', 'start'), { x: 310, y: 100, width: 50, height: 40 })
  assert.equal(at('right', 'center').y, 130)
  assert.equal(at('right', 'end').y, 160)
  assert.equal(at('right', 'start', 5).y, 105)
  assert.equal(at('left', 'start').x, 40)
  assert.equal(at('left', 'end', -3).y, 157)
  assert.deepEqual([at('bottom', 'start').x, at('bottom', 'start').y], [100, 210])
  assert.equal(at('bottom', 'center').x, 175)
  assert.equal(at('bottom', 'end').x, 250)
  assert.equal(at('bottom', 'end', 2).x, 252)
  assert.deepEqual([at('top', 'start').x, at('top', 'start').y], [100, 50])
  assert.equal(at('top', 'center', 1).x, 176)
})

test('anchorRect: no rectangle for a target that has none', () => {
  assert.equal(anchorRect(to('ghost'), size, view, rectOfT), null)
})

test('nearestAnchor takes the nearest corner and keeps the distances when the view changes size', () => {
  const r = { x: 900, y: 700, width: 50, height: 50 }
  const at = nearestAnchor(r, view, 'view')
  assert.deepEqual(at, { to: 'view', corner: 'bottom-right', x: 50, y: 50 })
  assert.deepEqual(anchorRect(at, r, { width: 1200, height: 900 }, none), { x: 1100, y: 800, width: 50, height: 50 })
  assert.deepEqual(nearestAnchor({ x: 10, y: 20, width: 100, height: 100 }, view, 'page'), { to: 'page', corner: 'top-left', x: 10, y: 20 })
  assert.equal((nearestAnchor({ x: 900, y: 20, width: 50, height: 50 }, view, 'page') as any).corner, 'top-right')
  assert.equal((nearestAnchor({ x: 10, y: 700, width: 50, height: 50 }, view, 'page') as any).corner, 'bottom-left')
  assert.equal((nearestAnchor({ x: 450, y: 375, width: 100, height: 50 }, view, 'page') as any).corner, 'top-left')
})

const desktop = SPACE_PROFILES.desktop
const at = (p: ReturnType<typeof resolve>, id: string) => p.elements.find((e) => e.id === id)!

test('resolve: a free page reads the layout as it is', () => {
  const r = resolve(page([win('a'), control('c', { width: 80, height: 30 })]), view, desktop)
  assert.equal(r.auto, true)
  assert.deepEqual(at(r, 'a'), { id: 'a', element: win('a'), rect: { x: 10, y: 10, width: 300, height: 200 }, layer: 'page', order: 0, shown: true })
  assert.deepEqual(at(r, 'c').rect, { x: 8, y: 762, width: 80, height: 30 })
  assert.equal(at(r, 'c').layer, 'view')
  assert.equal(at(r, 'c').order, 1)
})

test('resolve: anchored to the page or the view is brought into the view with the margin', () => {
  const r = resolve(page([
    win('a', { at: { to: 'page', corner: 'top-left', x: -50, y: -50 } }),
    win('b', { at: { to: 'view', corner: 'top-right', x: 12, y: 8 } }),
    win('c', { at: { to: 'view', corner: 'bottom-right', x: -100, y: 2 } }),
  ]), view, desktop)
  assert.deepEqual(at(r, 'a').rect, { x: 8, y: 8, width: 300, height: 200 })
  assert.deepEqual(at(r, 'b').rect, { x: 688, y: 8, width: 300, height: 200 })
  assert.deepEqual([at(r, 'c').rect.x, at(r, 'c').rect.y], [692, 592])
})

test('resolve: a window larger than the view minus the margins is reduced, never under its min', () => {
  const big = page([win('a', { width: 2000, height: 3000 })])
  assert.deepEqual(at(resolve(big, view, desktop), 'a').rect, { x: 8, y: 8, width: 984, height: 784 })
  const rules = { sizeOf: () => ({ min: { width: 900, height: 700 }, initial: { width: 900, height: 700 } }) }
  assert.deepEqual(at(resolve(big, { width: 500, height: 400 }, desktop, { rules }), 'a').rect, { x: 8, y: 8, width: 900, height: 700 })
  assert.deepEqual(at(resolve(page([win('a', { width: 300, height: 200 })]), { width: 100, height: 100 }, desktop), 'a').rect, { x: 8, y: 8, width: 240, height: 160 })
})

test('resolve: what is anchored to another element follows it, on its layer, and is not clamped', () => {
  const list = [
    win('b', { width: 100, height: 50, at: to('a', 'right', 'start', 8) }),
    win('a', { at: { to: 'view', corner: 'top-left', x: 800, y: 10 } }),
    control('c', { width: 20, height: 20, at: to('b', 'bottom', 'end', 4, 1) }),
  ]
  const r = resolve(page(list), view, desktop)
  assert.deepEqual(at(r, 'a').rect, { x: 692, y: 10, width: 300, height: 200 })
  assert.deepEqual(at(r, 'b').rect, { x: 1000, y: 10, width: 100, height: 50 })
  assert.deepEqual(at(r, 'c').rect, { x: 1081, y: 64, width: 20, height: 20 })
  assert.deepEqual([at(r, 'a').layer, at(r, 'b').layer, at(r, 'c').layer], ['view', 'view', 'view'])
  assert.deepEqual(ids(r.elements), ['b', 'a', 'c'])
  assert.deepEqual(r.elements.map((e) => e.order), [0, 1, 2])
})

test('resolve: a window and its zone, the zone hanging under it', () => {
  const r = resolve(page([win('a'), zone('z', 'a')]), view, desktop)
  assert.deepEqual(at(r, 'z').rect, { x: 10, y: 210, width: 100, height: 40 })
  assert.equal(at(r, 'z').layer, 'page')
})

test('resolve: unsanitized loops, strangers and duplicates do not throw', () => {
  const loop = [win('a', { at: to('b') }), win('b', { at: to('a') }), win('c', { at: to('c') }), win('d', { at: to('ghost') }), win('a')]
  const r = resolve(page(loop), view, desktop)
  assert.deepEqual(ids(r.elements), ['a', 'b', 'c', 'd'])
  for (const e of r.elements) assert.ok(Number.isFinite(e.rect.x + e.rect.y))
  assert.deepEqual(at(r, 'c').rect, { x: 8, y: 8, width: 300, height: 200 })
  assert.doesNotThrow(() => resolve({} as any, view, desktop))
  assert.doesNotThrow(() => resolve(page([null as any, { id: 3 } as any]), view, desktop))
  assert.deepEqual(resolve({} as any, view, desktop).elements, [])
})

test('resolve: a max window takes the whole view and hides the other windows and their zones', () => {
  const r = resolve(page([win('a'), win('b', { max: true }), win('c'), zone('za', 'a'), zone('zb', 'b'), control('k')]), view, desktop)
  assert.deepEqual(at(r, 'b').rect, { x: 0, y: 0, width: 1000, height: 800 })
  for (const id of ['a', 'c']) assert.deepEqual([at(r, id).shown, at(r, id).hidden], [false, 'max'])
  assert.deepEqual([at(r, 'za').shown, at(r, 'za').hidden], [false, 'owner'])
  assert.deepEqual([at(r, 'zb').shown, at(r, 'zb').hidden], [true, undefined])
  assert.equal(at(r, 'k').shown, true)
  assert.equal('hidden' in at(r, 'b'), false)
  assert.deepEqual(at(r, 'zb').rect, { x: 0, y: 800, width: 100, height: 40 })
})

test('resolve: a stack shows the front window only, as large as the view', () => {
  const p = page([win('a'), win('b'), win('c'), zone('zb', 'b'), zone('zc', 'c')])
  const r = resolve(p, view, SPACE_PROFILES.phone)
  assert.equal(r.auto, true)
  assert.deepEqual(r.elements.filter((e) => e.shown).map((e) => e.id), ['c', 'zc'])
  assert.deepEqual(at(r, 'c').rect, { x: 0, y: 0, width: 1000, height: 800 })
  assert.deepEqual([at(r, 'a').hidden, at(r, 'b').hidden, at(r, 'zb').hidden], ['stack', 'stack', 'owner'])
  assert.deepEqual(at(r, 'a').rect, { x: 0, y: 0, width: 1000, height: 800 })
  const withMax = resolve(page([win('a', { max: true }), win('b')]), view, SPACE_PROFILES.phone)
  assert.deepEqual([at(withMax, 'a').shown, at(withMax, 'b').hidden], [true, 'max'])
  assert.deepEqual(resolve(page([control('k')]), view, SPACE_PROFILES.phone).elements.map((e) => e.shown), [true])
})

test('resolve: a tiled profile computes the layout; an own layout replaces it', () => {
  const p = page([win('a'), win('b'), win('c')])
  const r = resolve(p, view, SPACE_PROFILES.tablet)
  assert.deepEqual([at(r, 'a').rect, at(r, 'b').rect, at(r, 'c').rect], [
    { x: 8, y: 8, width: 488, height: 388 }, { x: 504, y: 8, width: 488, height: 388 }, { x: 8, y: 404, width: 488, height: 388 },
  ])
  assert.equal(r.auto, true)
  const own = resolve({ ...p, layouts: { tablet: [win('x', { at: { to: 'page', corner: 'top-left', x: 50, y: 60 } })] } }, view, SPACE_PROFILES.tablet)
  assert.equal(own.auto, false)
  assert.deepEqual(own.elements.map((e) => [e.id, e.rect.x, e.rect.y]), [['x', 50, 60]])
  assert.equal(resolve({ ...p, layouts: { tablet: [] } }, view, SPACE_PROFILES.tablet).elements.length, 0)
  assert.equal(resolve({ ...p, layouts: { phone: [] } }, view, SPACE_PROFILES.tablet).elements.length, 3)
})

test('resolve: sizes of what is not sized, and rects in whole px', () => {
  const p = page([win('w'), zone('z', 'w', { width: null, height: 40 }), control('c'), control('d', { width: 30, height: null })])
  const bare = resolve(p, view, desktop)
  assert.deepEqual([at(bare, 'z').unsized, at(bare, 'c').unsized, at(bare, 'd').unsized, at(bare, 'w').unsized], [true, true, true, undefined])
  assert.deepEqual(at(bare, 'c').rect, { x: 8, y: 792, width: 0, height: 0 })
  assert.deepEqual([at(bare, 'z').rect.width, at(bare, 'z').rect.height], [0, 40])
  const given = resolve(p, view, desktop, { sizes: { z: { width: 70, height: 99 }, c: { width: 400, height: 60 }, d: { width: 1, height: 25.5 } } })
  assert.deepEqual([at(given, 'z').rect.width, at(given, 'z').rect.height, at(given, 'z').unsized], [70, 40, undefined])
  assert.deepEqual(at(given, 'c').rect, { x: 8, y: 732, width: 400, height: 60 })
  assert.deepEqual([at(given, 'd').rect.width, at(given, 'd').rect.height], [30, 26])
  const frac = resolve(page([win('a', { at: { to: 'page', corner: 'top-right', x: 10, y: 10.4 } })]), { width: 999.5, height: 800.2 }, desktop)
  assert.deepEqual(at(frac, 'a').rect, { x: 690, y: 10, width: 300, height: 200 })
})

test('resolve: a view with no size puts everything at 0, 0', () => {
  for (const v of [{ width: 0, height: 0 }, { width: 500, height: 0 }, { width: NaN, height: -4 }]) {
    const r = resolve(page([win('a'), control('c')]), v, desktop)
    assert.deepEqual(r.elements.map((e) => e.rect), [{ x: 0, y: 0, width: 0, height: 0 }, { x: 0, y: 0, width: 0, height: 0 }])
  }
})

test('resolve does not write into the page', () => {
  const p = page([win('a'), win('b')])
  const before = JSON.stringify(p)
  resolve(p, view, SPACE_PROFILES.tablet)
  resolve(p, view, SPACE_PROFILES.phone)
  assert.equal(JSON.stringify(p), before)
})

test('adapt: free is a copy', () => {
  const list: SpaceElement[] = [win('a', { options: { n: 1 } }), control('c')]
  const out = adapt(list, view, desktop)
  assert.deepEqual(out, list)
  assert.notEqual(out[0], list[0])
  assert.notEqual((out[0] as any).options, (list[0] as any).options)
  assert.notEqual(out[0]!.at, list[0]!.at)
})

test('adapt: tiled with 0, 1, 2, 3 and 5 windows', () => {
  const tablet = SPACE_PROFILES.tablet
  const wins = (n: number) => Array.from({ length: n }, (_, i) => win(`w${i}`))
  const boxes = (n: number) => adapt(wins(n), view, tablet).map((e: any) => [e.at.x, e.at.y, e.width, e.height])
  assert.deepEqual(adapt([], view, tablet), [])
  assert.deepEqual(boxes(1), [[8, 8, 984, 784]])
  assert.deepEqual(boxes(2), [[8, 8, 488, 784], [504, 8, 488, 784]])
  assert.deepEqual(boxes(3), [[8, 8, 488, 388], [504, 8, 488, 388], [8, 404, 488, 388]])
  assert.deepEqual(boxes(5), [[8, 8, 488, 256], [504, 8, 488, 256], [8, 272, 488, 256], [504, 272, 488, 256], [8, 536, 488, 256]])
  for (const e of adapt(wins(5), view, tablet)) assert.deepEqual([e.at.to, (e.at as any).corner], ['page', 'top-left'])
  const one = resolveSpaceProfile('tablet', { columns: 1 })
  assert.deepEqual(adapt(wins(3), view, one).map((e: any) => [e.at.y, e.height]), [[8, 256], [272, 256], [536, 256]])
  const four = resolveSpaceProfile('tablet', { columns: 4, gap: 0, margin: 0 })
  assert.deepEqual(adapt(wins(3), view, four).map((e: any) => [e.at.x, e.width]), [[0, 333], [333, 333], [666, 333]])
})

test('adapt: tiled keeps the zones and controls and what hangs from a window follows it', () => {
  const list = [win('a'), win('b'), zone('z', 'b'), control('c')]
  const out = adapt(list, view, SPACE_PROFILES.tablet)
  assert.deepEqual(out.slice(2), list.slice(2))
  assert.deepEqual(at(resolve(page(list), view, SPACE_PROFILES.tablet), 'z').rect, { x: 504, y: 792, width: 100, height: 40 })
  assert.equal(list[0]!.at.to === 'page' && (list[0]!.at as any).x, 10)
})

test('adapt: a stack gives every window the whole view', () => {
  const out = adapt([win('a'), control('c'), win('b')], view, SPACE_PROFILES.phone) as any[]
  assert.deepEqual(out.filter((e) => e.kind === 'window').map((e) => [e.at.x, e.at.y, e.width, e.height]), [[0, 0, 1000, 800], [0, 0, 1000, 800]])
  assert.deepEqual(out.map((e) => e.id), ['a', 'c', 'b'])
  assert.equal(adapt([win('a')], { width: 0, height: 0 }, SPACE_PROFILES.phone)[0]!.kind, 'window')
})

test('separate: the nearest place where it covers nothing', () => {
  const other = { x: 40, y: 40, width: 200, height: 200 }
  const out = separate({ x: 50, y: 50, width: 100, height: 100 }, [other], view)
  assert.deepEqual(out, { x: 248, y: 50, width: 100, height: 100 })
  const rects = [other, { x: 248, y: 40, width: 100, height: 100 }]
  const again = separate({ x: 50, y: 50, width: 100, height: 100 }, rects, view, { gap: 0 })
  for (const o of rects) assert.ok(again.x >= o.x + o.width || again.x + 100 <= o.x || again.y >= o.y + o.height || again.y + 100 <= o.y)
})

test('separate: a free rectangle stays, brought into the view; unsized ones are not in the way', () => {
  assert.deepEqual(separate({ x: 300, y: 300, width: 100, height: 100 }, [{ x: 0, y: 0, width: 50, height: 50 }], view), { x: 300, y: 300, width: 100, height: 100 })
  assert.deepEqual(separate({ x: -20, y: -20, width: 100, height: 100 }, [], view), { x: 8, y: 8, width: 100, height: 100 })
  assert.deepEqual(separate({ x: 950, y: 790, width: 100, height: 100 }, [], view, { margin: 0 }), { x: 900, y: 700, width: 100, height: 100 })
  assert.deepEqual(separate({ x: 300, y: 300, width: 100, height: 100 }, [{ x: 320, y: 320, width: 0, height: 0 }], view), { x: 300, y: 300, width: 100, height: 100 })
})

test('separate: without a free place, the least bad one, still in the view', () => {
  const tiny = { width: 120, height: 120 }
  const full = { x: 0, y: 0, width: 120, height: 120 }
  const out = separate({ x: 20, y: 20, width: 100, height: 100 }, [full], tiny)
  assert.ok(out.x >= 8 - 1 && out.y >= 8 - 1)
  assert.deepEqual([out.width, out.height], [100, 100])
})

const home = { x: 100, y: 100, width: 400, height: 300 }
const rect = (x: number, y: number) => ({ x, y, width: 100, height: 50 })

test('detachAt: held inside the home up to `pass`, on each of the four sides', () => {
  assert.deepEqual(detachAt(rect(150, 150), home, 48), { detached: false, rect: rect(150, 150) })
  assert.deepEqual(detachAt(rect(70, 150), home, 48), { detached: false, rect: rect(100, 150) })
  assert.deepEqual(detachAt(rect(440, 150), home, 48), { detached: false, rect: rect(400, 150) })
  assert.deepEqual(detachAt(rect(150, 70), home, 48), { detached: false, rect: rect(150, 100) })
  assert.deepEqual(detachAt(rect(150, 390), home, 48), { detached: false, rect: rect(150, 350) })
})

test('detachAt: past `pass` the zone leaves, as it is', () => {
  for (const r of [rect(30, 150), rect(470, 150), rect(150, 40), rect(150, 440)]) assert.deepEqual(detachAt(r, home, 48), { detached: true, rect: r })
  assert.equal(detachAt(rect(52, 150), home, 48).detached, false)
  assert.equal(detachAt(rect(51, 150), home, 48).detached, true)
  assert.equal(detachAt(rect(51, 150), home, 0).detached, true)
  assert.equal(detachAt(rect(100, 150), home, 0).detached, false)
  const out = detachAt(rect(30, 150), home, 48)
  assert.notEqual(out.rect, rect(30, 150))
})

const opts = { layer: 'page' as const, snap: 16, gap: 8, margin: 8 }
const target = { id: 't', rect: { x: 300, y: 100, width: 200, height: 100 } }

test('magnet: sticks to the side of a target, lines up, and says it as an element anchor', () => {
  const m = magnet({ x: 180, y: 105, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual(m.rect, { x: 192, y: 100, width: 100, height: 50 })
  assert.deepEqual(m.at, { to: 'element', id: 't', side: 'left', align: 'start', gap: 8, offset: 0 })
  assert.deepEqual(m.to, ['t'])
  const around = magnet({ x: 512, y: 150, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual([around.rect.x, around.rect.y, (around.at as any).side, (around.at as any).align], [508, 150, 'right', 'end'])
  const above = magnet({ x: 410, y: 38, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual([above.rect.x, above.rect.y, (above.at as any).side], [400, 42, 'top'])
  assert.deepEqual([(above.at as any).align, (above.at as any).offset], ['end', 0])
  const below = magnet({ x: 300, y: 215, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual([below.rect.x, below.rect.y, (below.at as any).side, (below.at as any).align], [300, 208, 'bottom', 'start'])
  const centre = magnet({ x: 355, y: 212, width: 90, height: 50 }, [target], view, opts)
  assert.deepEqual([(centre.at as any).align, (centre.at as any).offset, centre.rect.x], ['center', 0, 355])
})

test('magnet: the rest of the gap along the side becomes the offset', () => {
  const m = magnet({ x: 180, y: 170, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual(m.rect, { x: 192, y: 170, width: 100, height: 50 })
  assert.deepEqual(m.at, { to: 'element', id: 't', side: 'left', align: 'end', gap: 8, offset: 20 })
  const out = anchorRect(m.at, m.rect, view, (id) => (id === 't' ? target.rect : undefined))!
  assert.deepEqual([out.x, out.y], [m.rect.x, m.rect.y])
})

test('magnet: the nearest target wins; none when they do not overlap on the other axis', () => {
  const near = { id: 'n', rect: { x: 289, y: 100, width: 10, height: 100 } }
  assert.deepEqual(magnet({ x: 180, y: 100, width: 100, height: 50 }, [target, near], view, opts).to, ['n'])
  assert.deepEqual(magnet({ x: 180, y: 100, width: 100, height: 50 }, [near, target], view, opts).to, ['n'])
  const far = magnet({ x: 180, y: 600, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual(far.to, [])
  const tooFar = magnet({ x: 100, y: 105, width: 100, height: 50 }, [target], view, opts)
  assert.deepEqual(tooFar.to, [])
})

test('magnet: without a target, the edges of the view', () => {
  const left = magnet({ x: 15, y: 300, width: 100, height: 50 }, [], view, opts)
  assert.deepEqual(left.rect, { x: 8, y: 300, width: 100, height: 50 })
  assert.deepEqual(left.to, ['view'])
  assert.deepEqual(left.at, { to: 'page', corner: 'top-left', x: 8, y: 300 })
  const corner = magnet({ x: 895, y: 745, width: 100, height: 50 }, [], view, { ...opts, layer: 'view' })
  assert.deepEqual(corner.rect, { x: 892, y: 742, width: 100, height: 50 })
  assert.deepEqual(corner.at, { to: 'view', corner: 'bottom-right', x: 8, y: 8 })
  assert.deepEqual(magnet({ x: 300, y: 4, width: 100, height: 50 }, [], view, opts).rect.y, 8)
  assert.deepEqual(magnet({ x: 300, y: 5, width: 100, height: 50 }, [], view, { ...opts, snap: 2 }).to, [])
})

test('magnet: nothing near keeps the rectangle and gives the nearest anchor', () => {
  const m = magnet({ x: 400, y: 400, width: 100, height: 50 }, [target], view, { ...opts, layer: 'view' })
  assert.deepEqual(m, { rect: { x: 400, y: 400, width: 100, height: 50 }, at: { to: 'view', corner: 'bottom-left', x: 400, y: 350 }, to: [] })
})

test('resolve with rects: the rectangle is taken as it is and what is anchored to it follows', () => {
  const p = page([win('a'), win('b', { at: to('a') }), control('k', { width: 20, height: 20, at: to('b', 'bottom') })])
  const base = resolve(p, view, SPACE_PROFILES.desktop)
  const live = resolve(p, view, SPACE_PROFILES.desktop, { rects: { a: { x: -50.4, y: 700.6, width: 300, height: 200 } } })
  assert.deepEqual(live.elements[0]!.rect, { x: -50, y: 701, width: 300, height: 200 })   // not brought into the view
  assert.deepEqual(live.elements[1]!.rect, { x: -50 + 300 + 8, y: 701, width: 300, height: 200 })
  assert.deepEqual(live.elements[2]!.rect, { x: -50 + 308, y: 701 + 200 + 8, width: 20, height: 20 })
  assert.deepEqual(base.elements[1]!.rect.x, 10 + 300 + 8)
  assert.equal(live.elements[1]!.layer, 'page')
})

test('resolve with rects: a max or front window keeps the whole view, wrong rects are ignored', () => {
  const p = page([win('a'), win('b', { max: true })])
  const r = resolve(p, view, SPACE_PROFILES.desktop, { rects: { b: { x: 5, y: 5, width: 10, height: 10 }, a: { x: 1, y: 2, width: 30, height: 40 } } })
  assert.deepEqual(r.elements[1]!.rect, { x: 0, y: 0, width: 1000, height: 800 })
  assert.equal(r.elements[0]!.shown, false)
  const stack = resolve(page([win('a'), win('b')]), view, SPACE_PROFILES.phone, { rects: { b: { x: 5, y: 5, width: 10, height: 10 } } })
  assert.deepEqual(stack.elements[1]!.rect, { x: 0, y: 0, width: 1000, height: 800 })
  const bad = resolve(page([win('a')]), view, SPACE_PROFILES.desktop, { rects: { a: { x: NaN, y: 1, width: 1, height: 1 } as never, zz: 3 as never } })
  assert.deepEqual(bad.elements[0]!.rect, resolve(page([win('a')]), view, SPACE_PROFILES.desktop).elements[0]!.rect)
  assert.doesNotThrow(() => resolve(page([win('a')]), view, SPACE_PROFILES.desktop, { rects: 5 as never }))
  assert.doesNotThrow(() => resolve(page([win('a')]), view, SPACE_PROFILES.desktop, { rects: { __proto__: { a: 1 } } as never }))
})

test('resolve with rects on an empty view stays at 0', () => {
  const r = resolve(page([win('a')]), { width: 0, height: 0 }, SPACE_PROFILES.desktop, { rects: { a: { x: 5, y: 5, width: 10, height: 10 } } })
  assert.deepEqual(r.elements[0]!.rect, { x: 0, y: 0, width: 0, height: 0 })
})
