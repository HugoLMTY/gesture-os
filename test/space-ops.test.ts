import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SPACE_PROFILES, resolve, resolveSpaceProfile, sanitizeSpace, spaceBudget,
  raised, resizedElement, withAutoLayout, withElement, withMax, withOwnLayout, withPin, withoutElement, movedElement,
  type SpaceAnchor, type SpacePage,
} from '../src/space/index.ts'
import { control, ids, page, win, zone } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const to = (id: string, side: 'left' | 'right' | 'top' | 'bottom' = 'right'): SpaceAnchor => ({ to: 'element', id, side, align: 'start', gap: 8, offset: 0 })
const valid = (p: SpacePage) => assert.deepEqual(sanitizeSpace(p), p)

test('operations do not touch their input and keep the page valid', () => {
  const p = page([win('a'), win('b'), zone('z', 'a'), control('c')], { layouts: { phone: [win('p')] } })
  const before = JSON.stringify(p)
  const out = [
    withElement(p, win('n')), withoutElement(p, 'a'), movedElement(p, 'a', { to: 'view', corner: 'top-right', x: 1, y: 2 }), resizedElement(p, 'a', { width: 400, height: 300 }),
    raised(p, 'a'), withMax(p, 'a', true), withPin(p, 'a', 'view', { x: 5, y: 5, width: 300, height: 200 }, view), withOwnLayout(p, 'wall', [win('w')]), withAutoLayout(p, 'phone'),
    withElement(p, win('a', { width: 500 }), { layout: 'phone' }),
  ]
  assert.equal(JSON.stringify(p), before)
  for (const o of out) { assert.notEqual(o, p); valid(o) }
})

test('the same reference when nothing changes or nothing can be done', () => {
  const p = page([win('a'), win('b', { max: true }), zone('z', 'a'), control('c')], { layouts: { phone: [win('p')] } })
  assert.equal(withElement(p, win('a')), p)
  assert.equal(withoutElement(p, 'nope'), p)
  assert.equal(movedElement(p, 'a', win('a').at), p)
  assert.equal(movedElement(p, 'nope', win('a').at), p)
  assert.equal(resizedElement(p, 'a', { width: 300, height: 200 }), p)
  assert.equal(resizedElement(p, 'nope', { width: 300, height: 200 }), p)
  assert.equal(raised(p, 'nope'), p)
  assert.equal(withMax(p, 'b', true), p)
  assert.equal(withMax(p, 'a', false), p)
  assert.equal(withMax(p, 'c', true), p)
  assert.equal(withMax(p, 'nope', true), p)
  assert.equal(withPin(p, 'nope', 'view', { x: 0, y: 0, width: 1, height: 1 }, view), p)
  assert.equal(withOwnLayout(p, 'phone', [win('p')]), p)
  assert.equal(withAutoLayout(p, 'wall'), p)
  assert.equal(withAutoLayout(p, 'toString'), p)
  for (const bad of [null, 3, {}]) assert.equal(withElement(bad as any, win('x')), bad)
})

test('withElement adds in front, replaces an id in place, and refuses what cannot hold', () => {
  const p = page([win('a'), win('b')])
  assert.deepEqual(ids(withElement(p, win('n')).elements), ['a', 'b', 'n'])
  const replaced = withElement(p, win('a', { width: 777 }))
  assert.deepEqual(ids(replaced.elements), ['a', 'b'])
  assert.equal((replaced.elements[0] as any).width, 777)
  assert.equal(withElement(p, win('n', { at: to('ghost') })), p)
  assert.equal(withElement(p, win('n', { at: to('n') })), p)
  assert.equal(withElement(p, win('a', { at: to('a') })), p)
  assert.equal(withElement(p, win('b', { at: to('b') })), p)
  assert.equal(withElement(withElement(p, win('c', { at: to('a') })), win('a', { at: to('c') })).elements[0]!.at.to, 'page')
  assert.equal(withElement(p, zone('z', 'ghost')), p)
  assert.equal(withElement(p, control('c', { control: '' })), p)
  assert.equal(withElement(p, win('bad id')), p)
  assert.equal(withElement(p, { ...win('n'), at: { to: 'page' } as any }), p)
  assert.deepEqual(ids(withElement(p, zone('z', 'a')).elements), ['a', 'b', 'z'])
  assert.equal((withElement(p, win('n', { width: 5, height: 5 })).elements[2] as any).width, 240)
  assert.equal((withElement(p, win('n', { width: 5 }), { rules: { sizeOf: () => ({ min: { width: 50, height: 50 }, initial: { width: 60, height: 60 } }) } }).elements[2] as any).width, 50)
})

test('withElement with a max window turns the others off', () => {
  const p = page([win('a', { max: true }), win('b')])
  const out = withElement(p, win('c', { max: true }))
  assert.deepEqual(out.elements.map((e: any) => e.max), [undefined, undefined, true])
})

test('withoutElement removes a window with its zones, and re-anchors what hung from it', () => {
  const p = page([win('a'), zone('z', 'a'), win('b', { at: to('a') }), control('c', { at: to('z') }), win('d')])
  const plain = withoutElement(p, 'a')
  assert.deepEqual(ids(plain.elements), ['b', 'c', 'd'])
  assert.deepEqual(plain.elements[0]!.at, { to: 'page', corner: 'top-left', x: 8, y: 8 })
  assert.deepEqual(plain.elements[1]!.at, { to: 'page', corner: 'top-left', x: 8, y: 8 })
  const rects = { b: { x: 700, y: 600, width: 100, height: 50 }, c: { x: 10, y: 20, width: 5, height: 5 } }
  const kept = withoutElement(p, 'a', { rects, view })
  assert.deepEqual(kept.elements[0]!.at, { to: 'page', corner: 'bottom-right', x: 200, y: 150 })
  assert.deepEqual(kept.elements[1]!.at, { to: 'page', corner: 'top-left', x: 10, y: 20 })
  assert.deepEqual(ids(withoutElement(p, 'd').elements), ['a', 'z', 'b', 'c'])
  assert.deepEqual(ids(withoutElement(p, 'z').elements), ['a', 'b', 'c', 'd'])
  valid(kept)
})

test('withoutElement keeps the layer of what hung from the removed element', () => {
  const p = page([win('a', { at: { to: 'view', corner: 'top-left', x: 5, y: 5 } }), win('b', { at: to('a') }), win('c', { at: to('b') })])
  const out = withoutElement(p, 'a', { rects: { b: { x: 50, y: 60, width: 100, height: 50 } }, view })
  assert.deepEqual(out.elements[0]!.at, { to: 'view', corner: 'top-left', x: 50, y: 60 })
  assert.equal((out.elements[1]!.at as any).id, 'b')
  const noRect = withoutElement(p, 'a', { rects: {}, view })
  assert.equal(noRect.elements[0]!.at.to, 'page')
})

test('movedElement: a new anchor, refused towards itself, an absent element, a loop or an invalid anchor', () => {
  const p = page([win('a'), win('b', { at: to('a') }), win('c')])
  const moved = movedElement(p, 'c', to('b', 'bottom'))
  assert.deepEqual(moved.elements[2]!.at, to('b', 'bottom'))
  assert.equal(movedElement(p, 'a', to('a')), p)
  assert.equal(movedElement(p, 'a', to('ghost')), p)
  assert.equal(movedElement(p, 'a', to('b')), p)
  assert.equal(movedElement(moved, 'a', to('c')), moved)
  assert.equal(movedElement(p, 'a', { to: 'nope' } as any), p)
  const rounded = movedElement(p, 'a', { to: 'page', corner: 'top-left', x: 3.6, y: -1.2 })
  assert.deepEqual(rounded.elements[0]!.at, { to: 'page', corner: 'top-left', x: 4, y: -1 })
})

test('resizedElement bounds a window by its declared sizes; a zone or control takes it as it is', () => {
  const p = page([win('a'), win('big', { app: 'big' }), zone('z', 'a'), control('c')])
  const rules = { sizeOf: (app: string) => (app === 'big' ? { min: { width: 400, height: 300 }, initial: { width: 500, height: 400 }, max: { width: 600, height: 500 } } : undefined) }
  assert.deepEqual((resizedElement(p, 'big', { width: 50, height: 9999 }, { rules }).elements[1] as any), { ...win('big', { app: 'big' }), width: 400, height: 500 })
  assert.equal((resizedElement(p, 'a', { width: 10, height: 10 }).elements[0] as any).width, 240)
  assert.equal((resizedElement(p, 'a', { width: 333.4, height: 222.6 }).elements[0] as any).height, 223)
  const z = resizedElement(p, 'z', { width: 0.2, height: 99999 }).elements[2] as any
  assert.deepEqual([z.width, z.height], [1, 10000])
  const c = resizedElement(p, 'c', { width: 70, height: 30 }).elements[3] as any
  assert.deepEqual([c.width, c.height], [70, 30])
  assert.equal(resizedElement(p, 'a', { width: NaN, height: 5 }), p)
})

test('raised: to the front, a window brings its zones in their order', () => {
  const p = page([win('a'), zone('z1', 'a'), win('b'), zone('z2', 'a'), control('c')])
  assert.deepEqual(ids(raised(p, 'a').elements), ['b', 'c', 'a', 'z1', 'z2'])
  assert.deepEqual(ids(raised(p, 'b').elements), ['a', 'z1', 'z2', 'c', 'b'])
  assert.deepEqual(ids(raised(p, 'z1').elements), ['a', 'b', 'z2', 'c', 'z1'])
  assert.deepEqual(ids(raised(p, 'c').elements), ['a', 'z1', 'b', 'z2', 'c'])
  assert.equal(raised(p, 'c'), p)
  assert.equal(raised(page([win('a'), win('b')]), 'b').elements.length, 2)
  const done = raised(p, 'a')
  assert.equal(raised(done, 'a'), done)
})

test('withMax: one window at a time, windows only', () => {
  const p = page([win('a'), win('b'), zone('z', 'a')])
  const a = withMax(p, 'a', true)
  assert.deepEqual(a.elements.map((e: any) => e.max), [true, undefined, undefined])
  const b = withMax(a, 'b', true)
  assert.deepEqual(b.elements.map((e: any) => e.max), [undefined, true, undefined])
  assert.deepEqual(withMax(b, 'b', false), p)
  assert.equal(withMax(p, 'z', true), p)
})

test('withPin moves an element to the other layer without moving it on screen', () => {
  const p = page([win('a')])
  const rect = { x: 680, y: 20, width: 300, height: 200 }
  const pinned = withPin(p, 'a', 'view', rect, view)
  assert.deepEqual(pinned.elements[0]!.at, { to: 'view', corner: 'top-right', x: 20, y: 20 })
  assert.deepEqual(resolve(pinned, view, SPACE_PROFILES.desktop).elements[0]!.rect, rect)
  const back = withPin(pinned, 'a', 'page', rect, view)
  assert.equal(back.elements[0]!.at.to, 'page')
  assert.equal(withPin(pinned, 'a', 'view', rect, view), pinned)
  assert.equal(withPin(p, 'a', 'nope' as any, rect, view), p)
  assert.equal(withPin(p, 'a', 'view', { ...rect, x: NaN }, view), p)
})

test('own layouts: a whole independent list, edited by `layout`', () => {
  const p = page([win('a')])
  const own = withOwnLayout(p, 'phone', [win('x', { width: 5 }), zone('z', 'ghost')])
  assert.deepEqual(own.layouts!.phone!.map((e: any) => [e.id, e.width]), [['x', 240]])
  assert.deepEqual(ids(own.elements), ['a'])
  const edited = withElement(own, win('y'), { layout: 'phone' })
  assert.deepEqual(ids(edited.layouts!.phone!), ['x', 'y'])
  assert.deepEqual(ids(edited.elements), ['a'])
  const refElement = withElement(own, win('y'), { layout: 'wall' })
  assert.deepEqual(ids(refElement.elements), ['a', 'y'])
  assert.deepEqual(ids(refElement.layouts!.phone!), ['x'])
  assert.deepEqual(ids(raised(withElement(edited, win('k'), { layout: 'phone' }), 'x', { layout: 'phone' }).layouts!.phone!), ['y', 'k', 'x'])
  assert.deepEqual(ids(withoutElement(edited, 'x', { layout: 'phone' }).layouts!.phone!), ['y'])
  assert.deepEqual(withMax(edited, 'x', true, { layout: 'phone' }).layouts!.phone![0], { ...win('x', { width: 240, height: 200 }), max: true })
  assert.equal((resizedElement(edited, 'x', { width: 300, height: 300 }, { layout: 'phone' }).layouts!.phone![0] as any).width, 300)
  assert.deepEqual(movedElement(edited, 'x', { to: 'view', corner: 'top-left', x: 1, y: 1 }, { layout: 'phone' }).layouts!.phone![0]!.at.to, 'view')
  assert.equal(withPin(edited, 'x', 'view', { x: 0, y: 0, width: 1, height: 1 }, view, { layout: 'phone' }).layouts!.phone![0]!.at.to, 'view')
  assert.deepEqual(withAutoLayout(own, 'phone'), p)
  assert.deepEqual(Object.keys(withAutoLayout(withOwnLayout(own, 'wall', []), 'phone').layouts!), ['wall'])
  assert.ok(!('layouts' in withAutoLayout(own, 'phone')))
})

test('own layouts: valid ids only, at most eight, nothing for a bad list', () => {
  const p = page([])
  assert.equal(withOwnLayout(p, 'Bad Id', []), p)
  assert.equal(withOwnLayout(p, '', []), p)
  assert.equal(withOwnLayout(p, 'phone', 'x' as any), p)
  let full = p
  for (let i = 0; i < 8; i++) full = withOwnLayout(full, `p${i}`, [])
  assert.equal(Object.keys(full.layouts!).length, 8)
  assert.equal(withOwnLayout(full, 'p9', []), full)
  assert.deepEqual(ids(withOwnLayout(full, 'p3', [win('n')]).layouts!.p3!), ['n'])
})

const placedOf = (p: SpacePage, profile = SPACE_PROFILES.desktop) => resolve(p, view, profile)

test('spaceBudget: animated, frozen and unmounted, from the front window to the back', () => {
  const p = page(Array.from({ length: 6 }, (_, i) => win(`w${i}`)).concat([control('k') as any, zone('z', 'w0') as any]))
  const profile = resolveSpaceProfile('desktop', { animated: 2, mounted: 4 })
  assert.deepEqual(spaceBudget(placedOf(p), profile), { animated: ['w5', 'w4'], frozen: ['w3', 'w2'], unmounted: ['w1', 'w0'] })
  assert.deepEqual(spaceBudget(placedOf(p), SPACE_PROFILES.desktop), { animated: ['w5', 'w4', 'w3', 'w2', 'w1', 'w0'], frozen: [], unmounted: [] })
  assert.deepEqual(spaceBudget(placedOf(p), resolveSpaceProfile('desktop', { animated: 0, mounted: 1 })), { animated: [], frozen: ['w5'], unmounted: ['w4', 'w3', 'w2', 'w1', 'w0'] })
  assert.deepEqual(spaceBudget(placedOf(page([])), SPACE_PROFILES.desktop), { animated: [], frozen: [], unmounted: [] })
})

test('spaceBudget: a hidden window is never animated, and comes after the shown ones', () => {
  const p = page([win('a'), win('b'), win('c', { max: true })])
  const profile = resolveSpaceProfile('desktop', { animated: 2, mounted: 3 })
  assert.deepEqual(spaceBudget(placedOf(p), profile), { animated: ['c'], frozen: ['b', 'a'], unmounted: [] })
  const stack = page([win('a'), win('b'), win('c')])
  assert.deepEqual(spaceBudget(placedOf(stack, SPACE_PROFILES.phone), SPACE_PROFILES.phone), { animated: ['c'], frozen: ['b', 'a'], unmounted: [] })
  const tight = resolveSpaceProfile('phone', { animated: 1, mounted: 2 })
  assert.deepEqual(spaceBudget(placedOf(stack, tight), tight), { animated: ['c'], frozen: ['b'], unmounted: ['a'] })
  assert.deepEqual(spaceBudget({ elements: [], auto: true }, SPACE_PROFILES.phone), { animated: [], frozen: [], unmounted: [] })
})
