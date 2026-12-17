import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SPACE_PROFILES, adapt, anchorRect, detachAt, magnet, nearestAnchor, resolve, sameSpace, sanitizeSpace, separate, spaceBudget,
} from '../src/space/index.ts'

// A fixed-seed generator (mulberry32): every run sees the same pages.
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rng = seeded(20261217)
const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!
const chance = (p: number) => rng() < p

const HOSTILE: readonly (() => unknown)[] = [
  () => null, () => undefined, () => NaN, () => Infinity, () => -Infinity, () => 0, () => -0, () => -1, () => 1e308, () => -1e308,
  () => 12.5, () => Math.floor(rng() * 2000) - 500, () => '', () => 'x', () => 'top-left', () => '__proto__', () => 'a'.repeat(100),
  () => true, () => false, () => ({}), () => [], () => [1, 2], () => ({ to: 'page' }), () => ({ to: 'element', id: 7 }),
  () => ({ to: 'page', corner: 0, x: 8, y: 8 }), () => ({ to: 'view', corner: {}, x: NaN, y: 1 }), () => () => 1,
]
const hostile = () => pick(HOSTILE)()

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const SIDES = ['left', 'right', 'top', 'bottom']
const ALIGNS = ['start', 'center', 'end']
const IDS = ['a', 'b', 'c', 'd', 'e', 'f']

// A field is hostile one time in `rate`.
const field = (value: unknown, rate = 0.12) => (chance(rate) ? hostile() : value)
const num = (max = 900) => Math.floor(rng() * max)

function anchor(): unknown {
  const r = rng()
  if (r < 0.35) return field({ to: 'page', corner: field(pick(CORNERS)), x: field(num()), y: field(num()) })
  if (r < 0.55) return field({ to: 'view', corner: field(pick(CORNERS)), x: field(num()), y: field(num()) })
  return field({ to: 'element', id: field(pick(IDS)), side: field(pick(SIDES)), align: field(pick(ALIGNS)), gap: field(num(40)), offset: field(num(80) - 40) })
}

function element(id: unknown): unknown {
  const r = rng()
  const base = { id, at: anchor() }
  if (r < 0.6) return field({ ...base, kind: field('window'), app: field('app'), width: field(num(700) + 50), height: field(num(500) + 50), ...(chance(0.15) ? { max: field(true) } : {}) })
  if (r < 0.85) return field({ ...base, kind: field('zone'), owner: field(pick(IDS)), zone: field('z'), width: field(chance(0.5) ? null : num(300)), height: field(chance(0.5) ? null : num(300)) })
  return field({ ...base, kind: field('control'), control: field('pages'), width: field(chance(0.5) ? null : num(300)), height: field(chance(0.5) ? null : num(300)) })
}

function list(): unknown {
  if (chance(0.05)) return hostile()
  const n = Math.floor(rng() * 9)
  const out: unknown[] = []
  for (let i = 0; i < n; i++) out.push(chance(0.04) ? hostile() : element(chance(0.1) ? hostile() : pick(IDS)))
  return out
}

function rawPage(): unknown {
  if (chance(0.03)) return hostile()
  const page: Record<string, unknown> = { v: field(1, 0.05), elements: list() }
  if (chance(0.4)) page.layouts = field({ desktop: list(), tablet: list(), phone: field(list()), wall: list() })
  if (chance(0.1)) page.overlap = field(false)
  return page
}

const PROFILES = [SPACE_PROFILES.desktop, SPACE_PROFILES.tablet, SPACE_PROFILES.phone, SPACE_PROFILES.wall]
const VIEWS = [{ width: 0, height: 0 }, { width: 320, height: 480 }, { width: 1024, height: 768 }, { width: 1920, height: 1080 }, { width: 3840, height: 2160 }]
const ODD_PROFILES: unknown[] = [null, undefined, 3, 'desktop', {}, { id: 'desktop' }, { id: 'tablet', windows: 'tiled', columns: NaN }, { windows: 'stack', margin: 'x' }]
const ODD_VIEWS: unknown[] = [null, undefined, NaN, 'x', {}, { width: NaN, height: 10 }, { width: Infinity, height: -5 }, { width: 100 }]

const PAGES = 4000
const pages: unknown[] = Array.from({ length: PAGES }, rawPage)

test('the reported case: a page anchor with a corner that is not a string no longer throws', () => {
  const raw = { v: 1, elements: [{ id: 'a', kind: 'window', app: 'x', width: 300, height: 200, at: { to: 'page', corner: 0, x: 8, y: 8 } }] }
  const r = resolve(raw as never, VIEWS[2]!, SPACE_PROFILES.desktop)
  assert.deepEqual(r.elements[0]!.rect, { x: 8, y: 8, width: 300, height: 200 }) // the fallback anchor
  assert.equal(anchorRect({ to: 'page', corner: 0, x: 8, y: 8 } as never, { width: 1, height: 1 }, VIEWS[2]!, () => undefined), null)
})

test('fuzz: resolve and adapt never throw, on raw pages, odd views and odd profiles', () => {
  for (const page of pages) {
    for (const profile of PROFILES) {
      for (const view of VIEWS) {
        resolve(page as never, view, profile)
        adapt((page as { elements?: never })?.elements ?? (page as never), view, profile)
      }
    }
    const p = pick(ODD_PROFILES) as never
    const v = pick(ODD_VIEWS) as never
    resolve(page as never, v, p, pick([undefined, null, {}, { sizes: 3 }, { sizes: { a: { width: NaN, height: 1 } }, rules: 4 }]) as never)
    resolve(page as never, VIEWS[2]!, p)
    adapt(page as never, v, p)
  }
})

test('fuzz: the rectangles of a raw page are whole, finite numbers', () => {
  for (const page of pages.slice(0, 1500)) {
    for (const profile of PROFILES) {
      for (const view of VIEWS) {
        const { elements } = resolve(page as never, view, profile)
        for (const p of elements) for (const k of ['x', 'y', 'width', 'height'] as const) {
          assert.ok(Number.isInteger(p.rect[k]), `${k} of ${p.id} is ${p.rect[k]}`)
        }
      }
    }
  }
})

test('fuzz: the other geometry functions and the budget never throw', () => {
  const rects = (): unknown[] => Array.from({ length: Math.floor(rng() * 4) }, () => (chance(0.3) ? hostile() : { x: field(num()), y: field(num()), width: field(num(300)), height: field(num(300)) }))
  const one = () => (chance(0.3) ? hostile() : { x: field(num()), y: field(num()), width: field(num(300)), height: field(num(300)) })
  for (let i = 0; i < 3000; i++) {
    const view = chance(0.3) ? hostile() : { width: field(num(2000)), height: field(num(2000)) }
    anchorRect(anchor() as never, one() as never, view as never, pick([() => undefined, () => one(), () => { throw new Error('x') }, hostile() as never]) as never)
    nearestAnchor(one() as never, view as never, hostile() as never)
    separate(one() as never, (chance(0.1) ? hostile() : rects()) as never, view as never, pick([undefined, hostile(), { gap: hostile(), margin: hostile() }]) as never)
    detachAt(one() as never, one() as never, hostile() as never)
    magnet(one() as never, (chance(0.1) ? hostile() : rects().map((r) => (chance(0.7) ? { id: field('t'), rect: r } : hostile()))) as never, view as never, pick([undefined, hostile(), { layer: hostile(), snap: hostile(), gap: hostile(), margin: hostile() }, { layer: 'view', snap: 16, gap: 8, margin: 8 }]) as never)
    const resolved = chance(0.5) ? resolve(pick(pages) as never, VIEWS[2]!, pick(PROFILES)) : hostile()
    spaceBudget(resolved as never, pick([...PROFILES, ...ODD_PROFILES]) as never)
  }
})

test('fuzz: sanitizeSpace is idempotent and its page resolves to whole rectangles on every profile and view', () => {
  for (const raw of pages) {
    const clean = sanitizeSpace(raw)
    assert.ok(sameSpace(sanitizeSpace(clean), clean), 'sanitizing twice changes the page')
    for (const profile of PROFILES) {
      for (const view of VIEWS) {
        const { elements } = resolve(clean, view, profile)
        for (const p of elements) for (const k of ['x', 'y', 'width', 'height'] as const) {
          assert.ok(Number.isFinite(p.rect[k]) && Number.isInteger(p.rect[k]), `${k} of ${p.id} is ${p.rect[k]}`)
        }
      }
    }
  }
})
