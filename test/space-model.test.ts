import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SPACE_PROFILES, checkSpaceProfile, emptySpace, hasOwnLayout, layoutOf, resolveSpaceProfile, sameSpace, sanitizeSpace, spaceProfileFor,
  type SpaceElement, type SpaceRules,
} from '../src/space/index.ts'
import { control, ids, page, win, zone } from './space-fixtures.ts'

const clean = (raw: unknown, rules?: SpaceRules) => sanitizeSpace(raw, rules)
const at = (x = 10, y = 10) => ({ to: 'page', corner: 'top-left', x, y })

test('the shipped profiles have the values of the table and are frozen', () => {
  const { desktop, tablet, phone, wall } = SPACE_PROFILES
  const row = (p: typeof desktop) => [p.windows, p.columns, p.edit, p.resize, p.animated, p.mounted, p.contexts, p.margin, p.gap, p.snap, p.pass]
  assert.deepEqual(row(desktop), ['free', 2, 'full', 'live', 8, 32, 8, 8, 8, 16, 48])
  assert.deepEqual(row(tablet), ['tiled', 2, 'full', 'frozen', 4, 16, 4, 8, 8, 16, 48])
  assert.deepEqual(row(phone), ['stack', 1, 'full', 'frozen', 1, 8, 2, 0, 0, 16, 48])
  assert.deepEqual(row(wall), ['free', 2, 'move', 'live', 8, 32, 8, 8, 8, 16, 48])
  for (const p of Object.values(SPACE_PROFILES)) {
    assert.deepEqual(p.sizes, { min: { width: 240, height: 160 }, initial: { width: 480, height: 360 } })
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.sizes) && Object.isFrozen(p.sizes.min))
  }
  assert.ok(!('kiosk' in SPACE_PROFILES))
})

test('resolveSpaceProfile gives a fresh object, desktop by default, invalid fields ignored', () => {
  const a = resolveSpaceProfile()
  a.sizes.min.width = 1
  assert.equal(SPACE_PROFILES.desktop.sizes.min.width, 240)
  assert.deepEqual(resolveSpaceProfile(), SPACE_PROFILES.desktop)
  assert.deepEqual(resolveSpaceProfile('phone'), SPACE_PROFILES.phone)
  assert.equal(resolveSpaceProfile('nope' as any).id, 'desktop')
  assert.equal(resolveSpaceProfile({ id: 'mine', windows: 'stack' }).windows, 'stack')
  const p = resolveSpaceProfile('tablet', { columns: 3, gap: 4 }, { columns: 9, gap: 'x', edit: 'zzz' }, null, 7, { sizes: { initial: { width: 600, height: 400 }, max: { width: 900, height: 700 } } })
  assert.deepEqual([p.columns, p.gap, p.edit, p.windows], [3, 4, 'full', 'tiled'])
  assert.deepEqual(p.sizes, { min: { width: 240, height: 160 }, initial: { width: 600, height: 400 }, max: { width: 900, height: 700 } })
  assert.equal(resolveSpaceProfile('tablet', { sizes: { max: null } }).sizes.max, undefined)
  assert.equal(resolveSpaceProfile('desktop', { sizes: { min: { width: 0, height: 5 } } }).sizes.min.width, 240)
})

test('profile bounds', () => {
  const bad = { columns: 0, animated: 65, mounted: 129, margin: 201, gap: -1, snap: 1.5, pass: 'x', sizes: { min: { width: 10001, height: 1 } } }
  assert.deepEqual(resolveSpaceProfile('desktop', bad), SPACE_PROFILES.desktop)
  const ok = resolveSpaceProfile('desktop', { columns: 6, animated: 0, mounted: 1, margin: 200, gap: 0, snap: 0, pass: 200 })
  assert.deepEqual([ok.columns, ok.animated, ok.mounted, ok.margin, ok.pass], [6, 0, 1, 200, 200])
})

test('animated may not exceed mounted, whichever of the two is given', () => {
  assert.equal(resolveSpaceProfile('desktop', { animated: 10, mounted: 5 }).mounted, 32)
  assert.equal(resolveSpaceProfile('desktop', { animated: 10, mounted: 5 }).animated, 8)
  assert.equal(resolveSpaceProfile('desktop', { mounted: 4 }).mounted, 32)
  assert.equal(resolveSpaceProfile('desktop', { animated: 40 }).animated, 8)
  const both = resolveSpaceProfile('desktop', { animated: 2, mounted: 3 })
  assert.deepEqual([both.animated, both.mounted], [2, 3])
})

test('checkSpaceProfile lists what is wrong and never throws', () => {
  assert.deepEqual(checkSpaceProfile({ columns: 2, windows: 'tiled' }), [])
  assert.deepEqual(checkSpaceProfile(null), [])
  const msgs = checkSpaceProfile({ columns: 9, nope: 1, windows: 'x', animated: 99, sizes: 3 })
  assert.equal(msgs.length, 5)
  assert.ok(msgs.some((m) => m.includes('unknown key "nope"')))
  assert.equal(checkSpaceProfile(42).length, 1)
  assert.deepEqual(checkSpaceProfile({ get columns(): number { throw new Error('x') } }).length, 1)
})

test('spaceProfileFor', () => {
  assert.deepEqual(spaceProfileFor('phone'), SPACE_PROFILES.phone)
  assert.notEqual(spaceProfileFor('phone'), SPACE_PROFILES.phone)
  assert.equal(spaceProfileFor('desktop')!.windows, 'free')
  assert.equal(spaceProfileFor('kiosk'), null)
  assert.equal(spaceProfileFor('toString'), null)
  assert.equal(spaceProfileFor(3 as any), null)
})

test('anything that is not a page of version 1 is an empty page, fresh each time', () => {
  for (const raw of [null, undefined, 3, 'x', [], {}, { v: 2, elements: [win('a')] }, { elements: [] }]) assert.deepEqual(clean(raw), { v: 1, elements: [] })
  assert.notEqual(clean(null), clean(null))
  assert.deepEqual(emptySpace(), { v: 1, elements: [] })
  assert.deepEqual(clean({ v: 1 }), { v: 1, elements: [] })
  assert.deepEqual(clean({ v: 1, elements: 'x' }), { v: 1, elements: [] })
})

test('a valid page comes back equal and as a new object', () => {
  const p = page([win('a'), zone('z', 'a'), control('c')])
  const out = clean(p)
  assert.deepEqual(out, p)
  assert.notEqual(out, p)
  assert.notEqual(out.elements[0], p.elements[0])
})

test('ids: pattern, uniqueness (the first wins)', () => {
  const out = clean(page([win('a'), win('a', { app: 'other' }), win('b c'), win(''), win('x'.repeat(33)), win('y'.repeat(32)), win('ok_-1')]))
  assert.deepEqual(ids(out.elements), ['a', 'y'.repeat(32), 'ok_-1'])
  assert.equal((out.elements[0] as any).app, 'clock')
  assert.deepEqual(clean({ v: 1, elements: [null, 3, 'x', [], { kind: 'window', app: 'a' }] }).elements, [])
})

test('names are 1 to 64 characters; a window with no app is removed', () => {
  const out = clean({ v: 1, elements: [
    win('a', { app: '' }), win('b', { app: 'x'.repeat(65) }), win('c', { app: 'x'.repeat(64) }), { ...win('d'), app: undefined }, { ...win('e'), app: 3 },
    win('w'), zone('z1', 'w', { zone: '' }), zone('z2', 'w', { zone: 'z'.repeat(65) }), zone('z3', 'w'),
    control('k1', { control: '' }), control('k2'), { ...control('k3'), control: 5 }, { ...zone('z4', 'w'), owner: undefined },
  ] })
  assert.deepEqual(ids(out.elements), ['c', 'w', 'z3', 'k2'])
})

test('kinds other than window, zone, control are removed', () => {
  assert.deepEqual(clean({ v: 1, elements: [{ ...win('a'), kind: 'panel' }, { ...win('b'), kind: undefined }, win('c')] }).elements.map((e) => e.id), ['c'])
})

test('numbers are rounded to the pixel and bounded', () => {
  const out = clean(page([win('a', { width: 300.6, height: 200.4, at: { to: 'page', corner: 'top-left', x: 10.5, y: 1e9 } as any })]))
  const w = out.elements[0] as any
  assert.deepEqual([w.width, w.height, w.at.x, w.at.y], [301, 200, 11, 100000])
  const neg = clean(page([win('a', { at: { to: 'view', corner: 'bottom-right', x: -1e9, y: -0.2 } as any })])).elements[0]!.at as any
  assert.deepEqual([neg.x, neg.y, Object.is(neg.y, 0)], [-100000, 0, true])
  const el = clean(page([win('a'), win('b', { at: { to: 'element', id: 'a', side: 'left', align: 'end', gap: 1e7, offset: -1e7 + 0.4 } })])).elements[1]!.at as any
  assert.deepEqual([el.gap, el.offset], [100000, -100000])
})

test('a size that is not finite is the initial one', () => {
  const w = clean({ v: 1, elements: [{ ...win('a'), width: 'x', height: NaN }, { ...win('b'), width: Infinity }] }).elements as any[]
  assert.deepEqual(w.map((e) => [e.width, e.height]), [[480, 360], [480, 200]])
  const noSize = clean({ v: 1, elements: [{ id: 'a', kind: 'window', app: 'x', at: at() }] }).elements[0] as any
  assert.deepEqual([noSize.width, noSize.height], [480, 360])
})

test('window sizes are brought between the min and the max of the application', () => {
  const rules: SpaceRules = { sizeOf: (app) => (app === 'big' ? { min: { width: 400, height: 300 }, initial: { width: 800, height: 600 }, max: { width: 1000, height: 700 } } : undefined) }
  const out = clean(page([win('a', { app: 'big', width: 10, height: 99999 }), win('b', { app: 'big', width: 5000, height: 10 }), win('c', { app: 'small', width: 10, height: 5000 })]), rules).elements as any[]
  assert.deepEqual(out.map((w) => [w.width, w.height]), [[400, 700], [1000, 300], [240, 5000]])
  const init = clean({ v: 1, elements: [{ id: 'a', kind: 'window', app: 'big', at: at() }] }, rules).elements[0] as any
  assert.deepEqual([init.width, init.height], [800, 600])
})

test('a profile bounds sizes when the application declares none; a throwing or silly sizeOf is ignored', () => {
  const profile = resolveSpaceProfile('desktop', { sizes: { min: { width: 100, height: 100 }, initial: { width: 200, height: 150 }, max: { width: 500, height: 500 } } })
  const out = clean(page([win('a', { width: 5, height: 9000 })]), { profile }).elements[0] as any
  assert.deepEqual([out.width, out.height], [100, 500])
  const throwing = clean(page([win('a', { width: 5, height: 9000 })]), { sizeOf: () => { throw new Error('x') } }).elements[0] as any
  assert.deepEqual([throwing.width, throwing.height], [240, 9000])
  const silly = clean(page([win('a', { width: 5, height: 5 })]), { sizeOf: () => ({ min: { width: -3, height: NaN }, initial: 7 }) as any }).elements[0] as any
  assert.deepEqual([silly.width, silly.height], [240, 160])
  const swapped = clean(page([win('a', { width: 5000, height: 5 })]), { sizeOf: () => ({ min: { width: 300, height: 300 }, initial: { width: 1, height: 1 }, max: { width: 100, height: 100 } }) }).elements[0] as any
  assert.deepEqual([swapped.width, swapped.height], [300, 300])
})

test('zones and controls: a size is a number of at least 1 or null', () => {
  const out = clean(page([win('w'), zone('a', 'w', { width: 0.4, height: 'x' as any }), zone('b', 'w', { width: 12.6, height: 99999 }), control('c', { width: -1, height: 5 }), control('d', { width: null, height: null })])).elements as any[]
  assert.deepEqual(out.slice(1).map((e) => [e.width, e.height]), [[null, null], [13, 10000], [null, 5], [null, null]])
})

test('a bad or missing anchor is the page, top left, margin px in', () => {
  const margin = SPACE_PROFILES.desktop.margin
  const fallback = { to: 'page', corner: 'top-left', x: margin, y: margin }
  const bad: unknown[] = [undefined, null, 3, {}, { to: 'page' }, { to: 'page', corner: 'middle', x: 1, y: 1 }, { to: 'view', corner: 'top-left', x: 'a', y: 1 },
    { to: 'element', id: 'w', side: 'left', align: 'start', gap: 1 }, { to: 'element', id: 'w', side: 'up', align: 'start', gap: 1, offset: 0 }, { to: 'nowhere' }]
  for (const a of bad) assert.deepEqual(clean({ v: 1, elements: [win('w'), { ...win('x'), at: a }] }).elements[1]!.at, fallback, JSON.stringify(a))
  assert.deepEqual(clean({ v: 1, elements: [{ ...win('x'), at: undefined }] }, { profile: SPACE_PROFILES.phone }).elements[0]!.at, { to: 'page', corner: 'top-left', x: 0, y: 0 })
})

test('an anchor to an absent element, to itself, or in a loop is the fallback', () => {
  const to = (id: string) => ({ to: 'element', id, side: 'right', align: 'start', gap: 4, offset: 0 }) as const
  const fb = { to: 'page', corner: 'top-left', x: 8, y: 8 }
  const out = clean(page([win('a', { at: to('ghost') }), win('b', { at: to('b') }), win('c', { at: to('d') }), win('d', { at: to('e') }), win('e', { at: to('c') }), win('f', { at: to('a') })])).elements
  assert.deepEqual(out.map((e) => e.at.to), ['page', 'page', 'element', 'element', 'page', 'element'])
  assert.deepEqual(out[0]!.at, fb)
  assert.deepEqual(out[4]!.at, fb)
  assert.equal((out[2]!.at as any).id, 'd')
  assert.equal((out[5]!.at as any).id, 'a')
})

test('a two-element loop keeps the first anchor and replaces the one that closes it', () => {
  const to = (id: string) => ({ to: 'element', id, side: 'right', align: 'center', gap: 0, offset: 3 }) as const
  const out = clean(page([win('a', { at: to('b') }), win('b', { at: to('a') })])).elements
  assert.equal(out[0]!.at.to, 'element')
  assert.equal(out[1]!.at.to, 'page')
})

test('anchors may point forwards and to zones and controls', () => {
  const to = (id: string) => ({ to: 'element', id, side: 'top', align: 'end', gap: 2, offset: -2 }) as const
  const out = clean(page([win('a', { at: to('c') }), win('w'), control('c', { at: to('w') })])).elements
  assert.deepEqual(out.map((e) => e.at.to), ['element', 'page', 'element'])
})

test('a zone needs a window of the list as its owner, and may hang from it', () => {
  const out = clean(page([win('a'), zone('z1', 'a'), zone('z2', 'ghost'), control('c'), zone('z3', 'c'), zone('z4', 'z1')]))
  assert.deepEqual(ids(out.elements), ['a', 'z1', 'c'])
  const own = clean(page([win('a'), zone('z', 'a')])).elements[1] as any
  assert.equal(own.at.id, 'a')
  assert.deepEqual(ids(clean(page([zone('z', 'a'), win('a')])).elements), ['z', 'a'])
})

test('an element anchored to a removed element takes the fallback', () => {
  const rules: SpaceRules = { knows: (e) => e.id !== 'gone' }
  const out = clean(page([win('gone'), win('b', { at: { to: 'element', id: 'gone', side: 'right', align: 'start', gap: 0, offset: 0 } }), zone('z', 'gone')]), rules)
  assert.deepEqual(ids(out.elements), ['b'])
  assert.equal(out.elements[0]!.at.to, 'page')
})

test('at most one max window: the front one', () => {
  const out = clean(page([win('a', { max: true }), win('b', { max: true }), win('c'), win('d', { max: false as any })])).elements as any[]
  assert.deepEqual(out.map((w) => w.max), [undefined, true, undefined, undefined])
  assert.ok(!('max' in out[0]) && !('max' in out[3]))
})

test('options are kept only as a plain JSON object', () => {
  class Odd { x = 1 }
  const big = { text: 'x'.repeat(5000) }
  const out = clean({ v: 1, elements: [
    win('a', { options: { n: 1, deep: { l: [1, 'b'] } } }), win('b', { options: [1] as any }), win('c', { options: 'x' as any }), win('d', { options: new Odd() as any }),
    win('e', { options: big }), win('f', { options: { f: () => 1, u: undefined, ok: true } as any }), win('g', { options: null as any }),
  ] }).elements as any[]
  assert.deepEqual(out.map((w) => w.options), [{ n: 1, deep: { l: [1, 'b'] } }, undefined, undefined, undefined, undefined, { ok: true }, undefined])
  assert.notEqual(out[0].options, undefined)
})

test('rules.knows removes elements, and a throwing knows too', () => {
  const out = clean(page([win('a', { app: 'gone' }), win('b'), control('c', { control: 'nope' })]), { knows: (e) => !(e.kind === 'window' && e.app === 'gone') && !(e.kind === 'control' && e.control === 'nope') })
  assert.deepEqual(ids(out.elements), ['b'])
  assert.deepEqual(clean(page([win('a')]), { knows: () => { throw new Error('x') } }).elements, [])
})

test('maxElements: the last ones are removed (default 64, at most 256)', () => {
  const many = Array.from({ length: 300 }, (_, i) => win(`w${i}`))
  assert.equal(clean(page(many), { maxBytes: 1e9 }).elements.length, 64)
  assert.equal(clean(page(many), { maxElements: 1000, maxBytes: 1e9 }).elements.length, 256)
  assert.deepEqual(ids(clean(page(many), { maxElements: 3 }).elements), ['w0', 'w1', 'w2'])
  assert.deepEqual(clean(page(many), { maxElements: 0 }).elements, [])
  assert.equal(clean(page(many), { maxElements: -4, maxBytes: 1e9 }).elements.length, 64)
})

test('a zone whose owner is cut by maxElements goes with it', () => {
  const out = clean(page([win('a'), win('b'), zone('z', 'b')]), { maxElements: 2 })
  assert.deepEqual(ids(out.elements), ['a', 'b'])
})

test('layouts: keys, at most 8, each list cleaned, a bad list removed', () => {
  const l = (n: string) => [win(n)]
  const raw = { v: 1, elements: [win('a')], layouts: { phone: l('p'), 'Bad Key': l('x'), '-no': l('x'), wall: 'x', tablet: [win('t', { width: 1, height: 1 }), win('t')], '': l('y'), ['k'.repeat(33)]: l('y') } }
  const out = clean(raw)
  assert.deepEqual(Object.keys(out.layouts!).sort(), ['phone', 'tablet'])
  assert.deepEqual(out.layouts!.tablet!.map((e: any) => [e.id, e.width, e.height]), [['t', 240, 160]])
  const nine = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`p${i}`, l('a')]))
  assert.equal(Object.keys(clean({ v: 1, elements: [], layouts: nine }).layouts!).length, 8)
  assert.equal('layouts' in clean({ v: 1, elements: [], layouts: {} }), false)
  assert.equal('layouts' in clean({ v: 1, elements: [], layouts: { Bad: [] } }), false)
  assert.equal('layouts' in clean({ v: 1, elements: [], layouts: [] }), false)
  assert.deepEqual(clean({ v: 1, elements: [], layouts: { empty: [] } }).layouts, { empty: [] })
  assert.deepEqual(clean({ v: 1, elements: [], layouts: JSON.parse('{"__proto__": [], "ok": []}') }).layouts, { ok: [] })
})

test('layouts are independent lists: ids, owners and anchors are checked inside each', () => {
  const out = clean({ v: 1, elements: [win('a')], layouts: { phone: [zone('z', 'a'), win('b')] } })
  assert.deepEqual(ids(out.layouts!.phone!), ['b'])
})

test('overlap is kept only when it is false', () => {
  assert.equal(clean({ v: 1, elements: [], overlap: false }).overlap, false)
  for (const o of [true, 0, 'no', null]) assert.ok(!('overlap' in clean({ v: 1, elements: [], overlap: o })))
})

test('layoutOf and hasOwnLayout', () => {
  const p = page([win('a')], { layouts: { phone: [win('p')] } })
  assert.equal(hasOwnLayout(p, 'phone'), true)
  assert.equal(hasOwnLayout(p, 'wall'), false)
  assert.equal(hasOwnLayout(p, 'toString'), false)
  assert.equal(layoutOf(p, 'phone'), p.layouts!.phone)
  assert.equal(layoutOf(p, 'wall'), p.elements)
  assert.equal(layoutOf(page([]), 'phone').length, 0)
})

test('sameSpace is deep equality, whatever the order of the keys', () => {
  const a = page([win('a'), control('c')])
  assert.equal(sameSpace(a, JSON.parse(JSON.stringify(a))), true)
  assert.equal(sameSpace(a, { elements: a.elements, v: 1 }), true)
  assert.equal(sameSpace(a, page([win('a')])), false)
  assert.equal(sameSpace(a, page([win('a', { width: 301 }), control('c')])), false)
  assert.equal(sameSpace(a, { ...a, overlap: false }), false)
  assert.equal(sameSpace(page([win('a', { options: { a: 1, b: 2 } })]), page([win('a', { options: { b: 2, a: 1 } })])), true)
})

test('the byte budget removes the options, then the layouts, then the last elements', () => {
  const opt = (n: number) => ({ text: 'x'.repeat(n) })
  const fat = page([win('a', { options: opt(900) }), win('b', { options: opt(900) })], { layouts: { phone: [win('p', { options: opt(900) })] } })
  const size = (p: unknown) => JSON.stringify(p).length
  assert.ok(size(fat) > 2500)
  const all = clean(fat, { maxBytes: 1e9 })
  assert.ok(all.layouts && (all.elements[0] as any).options)
  const noOptions = clean(fat, { maxBytes: 1500 })
  assert.ok(noOptions.layouts && !(noOptions.elements[0] as any).options && !(noOptions.layouts!.phone![0] as any).options)
  const noLayouts = clean(fat, { maxBytes: size(noOptions) - 5 })
  assert.ok(!noLayouts.layouts && noLayouts.elements.length === 2)
  const fewer = clean(fat, { maxBytes: size(noLayouts) - 5 })
  assert.deepEqual(ids(fewer.elements), ['a'])
  assert.deepEqual(clean(fat, { maxBytes: 5 }), { v: 1, elements: [] })
})

test('the default budget is 16 KB, and the cut elements take their zones along', () => {
  const many = Array.from({ length: 30 }, (_, i) => win(`w${i}`, { options: { text: 'x'.repeat(2000) } }))
  const out = clean(page(many), { maxElements: 256 })
  assert.ok(JSON.stringify(out).length <= 16384)
  assert.equal(out.elements.length, 30)
  const withZones = Array.from({ length: 60 }, (_, i) => (i % 2 ? zone(`z${i}`, `w${i - 1}`) : win(`w${i}`, { options: { text: 'y'.repeat(300) } })))
  const cut = clean(page(withZones), { maxBytes: 3000 })
  assert.deepEqual(clean(cut, { maxBytes: 3000 }), cut)
  for (const e of cut.elements) if (e.kind === 'zone') assert.ok(cut.elements.some((w) => w.id === e.owner))
})

test('cleaning is idempotent', () => {
  const rules: SpaceRules = { maxElements: 20, sizeOf: (a) => (a === 'big' ? { min: { width: 300, height: 300 }, initial: { width: 700, height: 500 } } : undefined) }
  const to = (id: string) => ({ to: 'element', id, side: 'right', align: 'center', gap: 2.6, offset: 1.4 }) as const
  const messy: unknown = { v: 1, junk: 1, overlap: false, elements: [
    win('a', { app: 'big', width: 5, height: 1e9, max: true, options: { a: 1 } }), win('b', { at: to('c') }), win('c', { at: to('b') }), zone('z', 'a'), zone('q', 'zz'),
    control('k', { width: 3.3 }), win('a'), { id: 'x' }, win('d', { at: { to: 'view', corner: 'bottom-right', x: 1.5, y: -2.5 } as any }),
  ], layouts: { phone: [win('p', { max: true }), win('p2', { max: true })], Bad: [], wall: [zone('z', 'none')] } }
  for (const r of [{}, rules, { maxBytes: 600 }, { maxBytes: 300 }]) {
    const once = clean(messy, r)
    assert.deepEqual(clean(once, r), once)
    assert.deepEqual(clean(JSON.parse(JSON.stringify(once)), r), once)
  }
})

test('nothing throws on hostile input', () => {
  const loop: any = { v: 1, elements: [] }
  loop.elements.push(loop)
  const hostile = [loop, { v: 1, get elements(): never { throw new Error('x') } }, new Proxy({}, { get() { throw new Error('boom') } }), Object.create(null), { v: 1, elements: [{ get id(): never { throw new Error('y') } }] }]
  for (const h of hostile) assert.deepEqual(clean(h), { v: 1, elements: [] })
  assert.deepEqual(clean(page([win('a')]), 7 as any), page([win('a')]))
  const el: SpaceElement[] = clean({ v: 1, elements: [win('a')] }, { profile: null as any }).elements
  assert.equal(el.length, 1)
})

test('contexts: a whole number from 0 to 64, checked and resolved', () => {
  assert.equal(resolveSpaceProfile('phone').contexts, 2)
  assert.equal(resolveSpaceProfile('desktop', { contexts: 0 }).contexts, 0)
  assert.equal(resolveSpaceProfile('desktop', { contexts: 64 }).contexts, 64)
  assert.equal(resolveSpaceProfile('tablet', { contexts: 65 }).contexts, 4)
  assert.equal(resolveSpaceProfile('tablet', { contexts: 1.5 }).contexts, 4)
  assert.deepEqual(checkSpaceProfile({ contexts: -1 }), ['contexts must be a whole number from 0 to 64'])
  assert.deepEqual(checkSpaceProfile({ contexts: 3 }), [])
})
