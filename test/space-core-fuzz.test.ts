import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSpace, SPACE_PROFILES } from '../src/space/index.ts'
import type { Space, SpacePage } from '../src/space/index.ts'
import { makeApps, probeApp } from './apps-fixtures.ts'

// A fixed-seed generator (mulberry32): every run sees the same sequences.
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
const rng = seeded(20261218)
const pick = <T>(l: readonly T[]): T => l[Math.floor(rng() * l.length)]!
const chance = (p: number) => rng() < p
const num = (m = 1200) => Math.floor(rng() * m) - 100
const HOSTILE: readonly (() => unknown)[] = [() => null, () => undefined, () => NaN, () => Infinity, () => -1e308, () => '', () => '__proto__', () => ({}), () => [], () => true, () => 'a'.repeat(80)]
const maybe = (v: unknown, p = 0.08) => (chance(p) ? pick(HOSTILE)() : v)
const IDS = ['a', 'b', 'c', 'd', 'e', 'f', '__proto__']
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']

const anchor = (): unknown => chance(0.7)
  ? { to: pick(['page', 'view']), corner: maybe(pick(CORNERS)), x: maybe(num()), y: maybe(num()) }
  : { to: 'element', id: maybe(pick(IDS)), side: pick(['left', 'right', 'top', 'bottom']), align: pick(['start', 'center', 'end']), gap: num(40), offset: num(40) }
const element = (): unknown => {
  const r = rng()
  const base = { id: maybe(pick(IDS)), at: anchor() }
  if (r < 0.65) return maybe({ ...base, kind: 'window', app: pick(['clock', 'gl', 'ghost']), width: maybe(num(700) + 80), height: maybe(num(500) + 80), ...(chance(0.1) ? { max: true } : {}) })
  if (r < 0.85) return maybe({ ...base, kind: 'zone', owner: maybe(pick(IDS)), zone: 'dock', width: num(300), height: num(100) })
  return maybe({ ...base, kind: 'control', control: 'pages', width: null, height: null })
}
// typed as a page, hostile on purpose: the controller cleans whatever it gets
const rawPage = (): SpacePage => junkPage()
const junkPage = (): any => chance(0.03) ? pick(HOSTILE)() : {
  v: 1, elements: Array.from({ length: Math.floor(rng() * 8) }, element),
  ...(chance(0.3) ? { layouts: { tablet: Array.from({ length: 3 }, element) } } : {}),
  ...(chance(0.1) ? { overlap: false } : {}),
}
const PROFILES = [SPACE_PROFILES.desktop, SPACE_PROFILES.tablet, SPACE_PROFILES.phone, SPACE_PROFILES.wall, 'tablet', 'nope', null, { id: 'x', windows: 'tiled', columns: NaN }]
const VIEWS: unknown[] = [{ width: 0, height: 0 }, { width: 320, height: 480 }, { width: 1024, height: 768 }, { width: 3840, height: 2160 }, null, { width: NaN, height: 5 }]
const point = () => maybe({ x: num(), y: num() }, 0.05)
const id = () => maybe(pick(IDS), 0.05)

function check(space: Space, apps: ReturnType<typeof makeApps>['apps'] | null): void {
  const p = space.profile
  const resolved = space.resolved
  for (const e of resolved.elements) {
    for (const v of [e.rect.x, e.rect.y, e.rect.width, e.rect.height]) assert.ok(Number.isInteger(v), `integer rect ${v}`)
  }
  const b = space.budget
  assert.ok(b.animated.length <= Math.max(0, p.animated))
  for (const w of b.animated) assert.ok(space.mountOf(w) === 'animated' || space.mountOf(w) === 'frozen')
  for (const w of b.frozen) assert.equal(space.mountOf(w), 'frozen')
  for (const w of b.unmounted) assert.equal(space.mountOf(w), 'unmounted')
  const present = new Set<string>()
  for (const e of [space.page.elements, ...Object.values(space.page.layouts ?? {})].flat()) if (e.kind === 'window') present.add(e.id)
  for (const w of [...b.animated, ...b.frozen, ...b.unmounted]) assert.ok(present.has(w))
  if (apps) {
    const live = new Set(apps.embeds().map((r) => r.run))
    for (const el of space.page.elements) { const em = space.embedOf(el.id); if (em) assert.ok(live.has(em.run)) }
  }
  assert.ok(Object.isFrozen(space.page))
}

test('random sequences of calls never throw and keep the invariants', () => {
  for (let run = 0; run < 150; run++) {
    const { apps } = makeApps()
    apps.register(probeApp('clock').def)
    apps.register(probeApp('gl', { gl: true }).def)
    const reg = chance(0.8) ? apps : null
    const space = createSpace({ page: rawPage(), view: pick(VIEWS) as never, ...(reg ? { apps: reg } : {}), ...(chance(0.5) ? { profile: pick(PROFILES) as never } : {}) })
    const applies = chance(0.7)
    space.on('commit', (e) => { if (applies) space.setPage(e.page) })
    const held: { move(p: never, o?: object): void; drop(): boolean; cancel(): void }[] = []
    for (let i = 0; i < 60; i++) {
      const r = Math.floor(rng() * 22)
      const call = (): unknown => {
        switch (r) {
          case 0: return space.setPage(rawPage())
          case 1: return space.setView(pick(VIEWS) as never)
          case 2: return space.setProfile(pick(PROFILES) as never)
          case 3: return space.setActive(chance(0.5))
          case 4: { const g = space.grab(id() as string, { at: point() as never, pointer: pick(['p1', 'p2', 'p3']), kind: chance(0.3) ? 'resize' : 'move', edge: pick(['n', 's', 'e', 'w', 'nw', 'se', 'x']) as never }); if (g) held.push(g as never); return g }
          case 5: return held.length && pick(held).move(point() as never, { free: chance(0.3) })
          case 6: return held.length && pick(held).drop()
          case 7: return held.length && pick(held).cancel()
          case 8: return space.cancel(chance(0.5) ? 'p1' : undefined)
          case 9: return space.raise(id() as string)
          case 10: return space.max(id() as string, chance(0.5) ? undefined : chance(0.5))
          case 11: return space.pin(id() as string, pick(['page', 'view', 'x']) as never)
          case 12: return space.moveTo(id() as string, point() as never)
          case 13: return space.resizeTo(id() as string, point() as never)
          case 14: return space.open(pick(['clock', 'gl', 'nope', 3 as never]), { id: id() as string, at: point() as never })
          case 15: return space.close(id() as string)
          case 16: return space.detach(id() as string, 'dock', { x: num(), y: num(), width: num(200), height: num(100) })
          case 17: return space.attach(id() as string)
          case 18: return chance(0.5) ? space.ownLayout() : space.autoLayout()
          case 19: return space.measure(id() as string, maybe({ width: num(500), height: num(300) }) as never)
          case 20: return space.hit(point() as never)
          default: return chance(0.5) ? space.setPage(space.page) : space.snapshot()
        }
      }
      assert.doesNotThrow(call, `run ${run} step ${i} case ${r}`)
      check(space, reg)
    }
    space.destroy()
    assert.doesNotThrow(() => { space.setPage(rawPage()); space.raise('a'); space.grab('a', { at: { x: 1, y: 1 } }) })
    if (reg) assert.equal(reg.embeds().length, 0)
  }
})
