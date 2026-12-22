import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSpace, spaceWindowView, connectSpaceHandoff, SPACE_WINDOW_KIND } from '../src/space/index.ts'
import type { Space, SpacePage, SpaceWindowViewLike, SpatialLike } from '../src/space/index.ts'
import { createHandoff } from '../src/handoff/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import { makeApps } from './apps-fixtures.ts'
import { page, win } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
const tick = () => new Promise<void>((r) => setImmediate(r))
const at = (x: number, y: number) => ({ to: 'page' as const, corner: 'top-left' as const, x, y })

/** A screen: a space whose page is controlled by a host that applies every commit at once. */
function screenOf(p: SpacePage, o: { knows?: string[]; max?: number } = {}) {
  const { apps } = makeApps()
  const mounts: unknown[] = []
  for (const id of o.knows ?? ['counter', 'clock']) {
    apps.register({
      id, name: id,
      mount(_el, ctx) {
        mounts.push(ctx.state)
        let n = (ctx.state as { n?: number } | undefined)?.n ?? 0
        return { snapshot: () => ({ n }), bump: () => { n += 1 }, unmount() {} } as never
      },
    })
  }
  const space = createSpace({ page: p, view, apps, ...(o.max ? { rules: { maxElements: o.max } } : {}) })
  const commits: string[] = []
  const attached = new WeakSet<object>()
  const mountAll = () => { for (const w of space.page.elements) { const e = space.embedOf(w.id); if (e && !attached.has(e)) { attached.add(e); e.attach({} as HTMLElement) } } }
  space.on('commit', (e) => { commits.push(e.reason); space.setPage(e.page); mountAll() })
  mountAll()
  return { space, apps, mounts, commits, mountAll }
}
const two = (): SpacePage => page([win('a', { app: 'counter', at: at(10, 10) }), win('b', { app: 'clock', at: at(400, 10), width: 320, height: 210, options: { zone: 'x' } })])

// ---- space.open with a state

test('open({ state }): the application mounts with the state once the host applies the page', () => {
  const { space, mounts } = screenOf(page([]))
  const id = space.open('counter', { state: { n: 7 } })
  assert.ok(id)
  assert.deepEqual(mounts, [{ n: 7 }])
  assert.deepEqual(space.snapshot().states, { [id!]: { n: 7 } })
})

test('open without state: nothing is given, and a state left by a refused proposal is not reused by the next window', () => {
  const { space, mounts } = screenOf(page([]))
  space.on('commit', () => {})               // the first listener (the host) applies; here we want a refusal
  const refused = createSpace({ page: page([]), view, apps: space.apps })
  const id = refused.open('counter', { state: { n: 9 } })     // proposal never applied
  assert.equal(id, 'w-1')
  const id2 = refused.open('counter')
  assert.equal(id2, 'w-1')
  refused.setPage({ v: 1, elements: [win('w-1', { app: 'counter' })] })
  refused.embedOf('w-1')!.attach({} as HTMLElement)
  assert.deepEqual(mounts, [undefined])
})

test('a refused proposal forgets the state at the next clean-up', () => {
  const { apps } = makeApps()
  apps.register({ id: 'counter', name: 'c', mount: () => ({ unmount() {} }) as never })
  const space = createSpace({ page: page([]), view, apps })
  space.open('counter', { state: { n: 1 } })                  // nobody applies it
  space.setPage(page([win('other', { app: 'counter' })]))
  assert.deepEqual(space.snapshot().states, {})
})

// ---- grab point

test('SpaceGrabState.point is the last point given, for the three kinds', () => {
  const { space } = screenOf(two())
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  assert.deepEqual(space.grabs()[0]!.point, { x: 30, y: 20 })
  g.move({ x: 80, y: 90 })
  assert.deepEqual(space.grabs()[0]!.point, { x: 80, y: 90 })
  g.cancel()
  const r = space.grab('a', { at: { x: 300, y: 200 }, kind: 'resize', edge: 'se' })!
  r.move({ x: 320, y: 230 })
  assert.deepEqual(space.grabs()[0]!.point, { x: 320, y: 230 })
  r.cancel()
})

// ---- spaceWindowView

test('serialize: the front window by default, a fixed id, a function, a grab in progress, the aimed one', () => {
  const { space } = screenOf(two())
  assert.equal(spaceWindowView(space).serialize().app, 'clock')
  assert.equal(spaceWindowView(space, { id: 'a' }).serialize().app, 'counter')
  let which: string | null = 'a'
  const fn = spaceWindowView(space, { id: () => which })
  assert.equal(fn.serialize().app, 'counter')
  which = null
  assert.throws(() => fn.serialize())
  which = 'nope'
  assert.throws(() => fn.serialize())
  const v = spaceWindowView(space)
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  assert.equal(v.serialize().app, 'counter')
  g.cancel()
  v.aim('a')
  assert.equal(v.serialize().app, 'counter')
  v.aim(null)
  assert.equal(v.serialize().app, 'clock')
  assert.equal(v.kind, SPACE_WINDOW_KIND)
})

test('serialize gives the app, the state, the size and the options', async () => {
  const { space } = screenOf(two())
  await tick()
  const bump = (space.embedOf('b') as unknown as { snapshot(): unknown })
  assert.ok(bump)
  const c = spaceWindowView(space, { id: 'b' }).serialize()
  assert.equal(c.v, 1)
  assert.deepEqual(c.size, { width: 320, height: 210 })
  assert.deepEqual(c.options, { zone: 'x' })
  assert.deepEqual(c.state, { n: 0 })
  const none = screenOf(page([win('z', { app: 'unknown-app' })]))
  assert.equal('state' in spaceWindowView(none.space).serialize(), false)
})

test('serialize with no window throws', () => {
  const { space } = screenOf(page([]))
  assert.throws(() => spaceWindowView(space).serialize())
})

test('hydrate opens the window with state, size and options; the `at` option places it', async () => {
  const { space } = screenOf(page([]))
  const v = spaceWindowView(space, { at: () => ({ x: 200, y: 100 }) })
  await v.hydrate({ v: 1, app: 'counter', state: { n: 3 }, size: { width: 280, height: 190 }, options: { k: 1 } })
  const w = space.page.elements[0]
  assert.equal(w?.kind, 'window')
  assert.equal(w?.kind === 'window' && w.app, 'counter')
  assert.deepEqual(w?.kind === 'window' && w.options, { k: 1 })
  assert.deepEqual(space.snapshot().states[w!.id], { n: 3 })
  const r = space.rectOf(w!.id)!
  assert.equal(r.width, 280)
  assert.equal(r.x, 200)
})

test('hydrate rejects every invalid content, one by one', async () => {
  const { space } = screenOf(page([]))
  const v = spaceWindowView(space)
  const bad: unknown[] = [
    null, 'x', [], 3, {}, { v: 2, app: 'counter' }, { v: 1 }, { v: 1, app: 3 }, { v: 1, app: '' }, { v: 1, app: 'x'.repeat(65) },
    { v: 1, app: 'counter', size: 3 }, { v: 1, app: 'counter', size: { width: 0, height: 10 } }, { v: 1, app: 'counter', size: { width: 10, height: -1 } },
    { v: 1, app: 'counter', size: { width: Infinity, height: 10 } }, { v: 1, app: 'counter', size: { width: '10', height: 10 } },
    { v: 1, app: 'counter', options: 'x' }, { v: 1, app: 'counter', options: [] },
  ]
  for (const c of bad) await assert.rejects(() => v.hydrate(c), Error, JSON.stringify(c))
  assert.deepEqual(space.page.elements, [])
})

test('hydrate rejects an unknown application, a full page, a profile that does not edit, and `accept` false', async () => {
  const s = screenOf(page([]))
  await assert.rejects(() => spaceWindowView(s.space).hydrate({ v: 1, app: 'nope' }))
  const full = screenOf(page([win('a', { app: 'clock' })]), { max: 1 })
  await assert.rejects(() => spaceWindowView(full.space).hydrate({ v: 1, app: 'clock' }))
  s.space.setProfile('wall')
  await assert.rejects(() => spaceWindowView(s.space).hydrate({ v: 1, app: 'clock' }))
  const picky = screenOf(page([]))
  const seen: unknown[] = []
  const v = spaceWindowView(picky.space, { accept: (c, ctx) => { seen.push(c.app, ctx); return false } })
  await assert.rejects(() => v.hydrate({ v: 1, app: 'clock' }, { mode: 'move' }))
  assert.deepEqual(seen, ['clock', { mode: 'move' }])
  assert.deepEqual(picky.space.page.elements, [])
  const boom = spaceWindowView(picky.space, { accept: () => { throw new Error('x') } })
  await assert.rejects(() => boom.hydrate({ v: 1, app: 'clock' }))
})

test('close closes the window serialize chose, even if another came in front; it never throws', () => {
  const { space } = screenOf(two())
  const v = spaceWindowView(space, { id: 'a' })
  v.serialize()
  space.raise('b')
  v.close()
  assert.deepEqual(space.page.elements.map((e) => e.id), ['b'])
  v.close()                                         // nothing retained: nothing happens
  const front = spaceWindowView(space)
  front.serialize()
  space.setPage(page([]))
  assert.doesNotThrow(() => front.close())         // the window is gone already
})

test('preview asks the resolved window for a fresh thumbnail, else null', async () => {
  const { apps } = makeApps()
  let n = 0
  apps.register({ id: 'counter', name: 'counter', mount: () => ({ thumbnail: () => `data:image/png;base64,${++n}`, unmount() {} }) })
  const space = createSpace({ page: page([win('a', { app: 'counter' })]), view, apps })
  space.embedOf('a')!.attach({} as HTMLElement)
  await tick()
  assert.equal(space.thumbnailOf('a'), null)                 // never paused: nothing kept yet
  assert.equal(await spaceWindowView(space, { id: 'a' }).preview(), 'data:image/png;base64,1')
  assert.equal(await spaceWindowView(space).preview(), 'data:image/png;base64,2')
  assert.equal(spaceWindowView(space, { id: 'nope' }).preview(), null)
  assert.equal(spaceWindowView(screenOf(page([])).space).preview(), null)
})

// ---- end to end with the real handoff

function pair(a: SpacePage, b: SpacePage, bo: Parameters<typeof screenOf>[1] = {}, view_?: (s: Space) => SpaceWindowViewLike) {
  const hub = createMemoryHub()
  const A = screenOf(a); const B = screenOf(b, bo)
  const make = (s: Space, id: string, name: string) => {
    const h = createHandoff({ transport: hub.join({ id, name }) })
    const v = (id === 'b' && view_) ? view_(s) : spaceWindowView(s)
    const key = {}
    h.register(key, v)
    return { h, v, key }
  }
  const ha = make(A.space, 'a', 'A'); const hb = make(B.space, 'b', 'B')
  return { A, B, ha, hb }
}

test('end to end: a move closes the window on A and opens it on B with state, size and options', async () => {
  const { A, B, ha } = pair(two(), page([]))
  const emb = A.space.embedOf('a')!
  assert.ok(emb)
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, true)
  assert.deepEqual(A.space.page.elements.map((e) => e.id), ['a'])
  assert.equal(B.space.page.elements.length, 1)
  const w = B.space.page.elements[0]!
  assert.equal(w.kind === 'window' && w.app, 'clock')                // the front window (b) was sent
  assert.deepEqual(w.kind === 'window' && { w: w.width, h: w.height, o: w.options }, { w: 320, h: 210, o: { zone: 'x' } })
  assert.deepEqual(B.space.snapshot().states[w.id], { n: 0 })
})

test('end to end: the named window is sent with its counter, and the one closed is the one sent', async () => {
  const { A, B, ha } = pair(two(), page([]))
  ;(A.space.embedOf('a') as unknown as { snapshot(): unknown })
  ha.v.aim('a')
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, true)
  assert.deepEqual(A.space.page.elements.map((e) => e.id), ['b'])
  assert.equal(B.space.page.elements[0]!.kind === 'window' && (B.space.page.elements[0] as { app: string }).app, 'counter')
})

test('end to end: B refuses (unknown application), A keeps its window and B opens nothing', async () => {
  const { A, B, ha } = pair(two(), page([]), { knows: ['counter'] })
  ha.v.aim('b')
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, false)
  assert.equal(!r.ok && r.reason, 'failed')
  assert.deepEqual(A.space.page.elements.map((e) => e.id), ['a', 'b'])
  assert.deepEqual(B.space.page.elements, [])
})

test('end to end: B refuses with `accept`, A keeps its window', async () => {
  const { A, B, ha } = pair(two(), page([]), {}, (s) => spaceWindowView(s, { accept: () => false }))
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, false)
  assert.equal(A.space.page.elements.length, 2)
  assert.equal(B.space.page.elements.length, 0)
})

test('end to end: a full page on B refuses', async () => {
  const { A, B, ha } = pair(two(), page([win('x', { app: 'clock' })]), { max: 1 })
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, false)
  assert.equal(A.space.page.elements.length, 2)
  assert.equal(B.space.page.elements.length, 1)
})

test('end to end: A with no window fails cleanly', async () => {
  const { ha } = pair(page([]), page([]))
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, false)
})

test('end to end: a copy keeps the window on A and gives it to B', async () => {
  const { A, B, ha } = pair(two(), page([]))
  ha.v.aim('a')
  const r = await ha.h.copy('b', { view: ha.key })
  assert.equal(r.ok, true)
  assert.equal(A.space.page.elements.length, 2)
  assert.equal(B.space.page.elements.length, 1)
})

// ---- connectSpaceHandoff

function fakeSpatial(log: string[], o: { start?: boolean; end?: () => Promise<unknown> } = {}): SpatialLike {
  const p = (q: { x: number; y: number }) => `${q.x},${q.y}`
  return {
    start: (q, opts) => { log.push(`start ${p(q)} ${opts?.view ? 'view' : ''}`.trim()); return o.start ?? true },
    move: (q) => { log.push(`move ${p(q)}`) },
    end: (q) => { log.push(`end ${q ? p(q) : ''}`.trim()); return o.end ? o.end() : Promise.resolve(null) },
    cancel: () => { log.push('cancel') },
  }
}

test('connectSpaceHandoff: start, move, end in order, with the grab\'s points', async () => {
  const { space } = screenOf(two())
  const log: string[] = []
  const key = {}
  connectSpaceHandoff(space, fakeSpatial(log), { view: key })
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 100, y: 50 })
  g.move({ x: 700, y: 60 })
  g.drop()
  await tick()
  assert.deepEqual(log, ['start 30,20 view', 'move 100,50', 'move 700,60', 'end 700,60'])
})

test('connectSpaceHandoff: toSpatial maps the points', () => {
  const { space } = screenOf(two())
  const log: string[] = []
  connectSpaceHandoff(space, fakeSpatial(log), { view: {}, toSpatial: (p) => ({ x: p.x + 1000, y: p.y }) })
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 40, y: 20 })
  g.cancel()
  assert.deepEqual(log, ['start 1030,20 view', 'move 1040,20', 'cancel'])
})

test('connectSpaceHandoff: resize, second grab, zones and controls do nothing', () => {
  const p = page([win('a', { app: 'counter' }), win('b', { app: 'clock', at: at(400, 10) })])
  const { space } = screenOf(p)
  const log: string[] = []
  connectSpaceHandoff(space, fakeSpatial(log), { view: {} })
  const r = space.grab('a', { at: { x: 300, y: 200 }, kind: 'resize', edge: 'se', pointer: 'p1' })!
  r.move({ x: 320, y: 220 })
  r.drop()
  assert.deepEqual(log, [])
  const first = space.grab('a', { at: { x: 30, y: 20 }, pointer: 'p1' })!
  const second = space.grab('b', { at: { x: 430, y: 20 }, pointer: 'p2' })!
  second.move({ x: 500, y: 60 })
  first.move({ x: 60, y: 60 })
  second.drop()
  assert.deepEqual(log, ['start 30,20 view', 'move 60,60'])
  first.cancel()
  assert.deepEqual(log, ['start 30,20 view', 'move 60,60', 'cancel'])
})

test('connectSpaceHandoff: a start that is refused is not retried until the grab ends', () => {
  const { space } = screenOf(two())
  const log: string[] = []
  connectSpaceHandoff(space, fakeSpatial(log, { start: false }), { view: {} })
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 60, y: 60 })
  g.move({ x: 90, y: 60 })
  g.cancel()
  assert.deepEqual(log, ['start 30,20 view'])
})

test('connectSpaceHandoff: undo stops following and cancels a drag in progress', () => {
  const { space } = screenOf(two())
  const log: string[] = []
  const off = connectSpaceHandoff(space, fakeSpatial(log), { view: {} })
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 60, y: 60 })
  off()
  g.move({ x: 90, y: 60 })
  g.drop()
  assert.deepEqual(log, ['start 30,20 view', 'move 60,60', 'cancel'])
  off()
})

test('connectSpaceHandoff: bad arguments give a no-op', () => {
  const { space } = screenOf(two())
  assert.equal(typeof connectSpaceHandoff(space, fakeSpatial([]), {} as never), 'function')
  assert.equal(typeof connectSpaceHandoff(space, null as never, { view: {} }), 'function')
})

test('connectSpaceHandoff with the real handoff: dropped at the edge, A\'s window goes to B and closes on A', async () => {
  const hub = createMemoryHub()
  const A = screenOf(two()); const B = screenOf(page([]))
  const ha = createHandoff({ transport: hub.join({ id: 'a', name: 'A' }) })
  const hb = createHandoff({ transport: hub.join({ id: 'b', name: 'B' }) })
  const va = spaceWindowView(A.space)
  ha.register(va, va)
  hb.register({}, spaceWindowView(B.space))
  const order: string[] = []
  A.space.on('commit', (e) => order.push(e.reason))
  // The spatial controller stand-in: the drag that ends sends to B.
  const spatial: SpatialLike = {
    start: () => true, move: () => {}, cancel: () => {},
    end: async () => { order.push('send'); return ha.send('b', { view: va }) },
  }
  connectSpaceHandoff(A.space, spatial, { view: va })
  const g = A.space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 700, y: 60 })
  g.drop()
  A.space.raise('b')                                   // another window comes in front while the transfer is pending
  for (let i = 0; i < 5; i++) await tick()
  assert.deepEqual(A.space.page.elements.map((e) => e.id), ['b'])
  assert.equal(B.space.page.elements.length, 1)
  assert.equal((B.space.page.elements[0] as { app: string }).app, 'counter')
  assert.ok(order.indexOf('move') < order.indexOf('close'), order.join())
})

test('connectSpaceHandoff with the real handoff: a refusal leaves the window where the drop put it', async () => {
  const hub = createMemoryHub()
  const A = screenOf(two()); const B = screenOf(page([]), { knows: [] })
  const ha = createHandoff({ transport: hub.join({ id: 'a', name: 'A' }) })
  const hb = createHandoff({ transport: hub.join({ id: 'b', name: 'B' }) })
  const va = spaceWindowView(A.space)
  ha.register(va, va)
  hb.register({}, spaceWindowView(B.space))
  let result: unknown
  const spatial: SpatialLike = { start: () => true, move: () => {}, cancel: () => {}, end: async () => (result = await ha.send('b', { view: va })) }
  connectSpaceHandoff(A.space, spatial, { view: va })
  const g = A.space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 700, y: 60 })
  g.drop()
  for (let i = 0; i < 5; i++) await tick()
  assert.equal((result as { ok: boolean }).ok, false)
  assert.deepEqual(A.space.page.elements.map((e) => e.id).sort(), ['a', 'b'])
  assert.ok(A.space.rectOf('a')!.x > 400)                // it stayed where it was dropped
})

test('the end of a grab says whether it was cancelled: a drop that proposes, a drop that changes nothing, a cancel', () => {
  const { space } = screenOf(two())
  const ends: { dropped: boolean; cancelled: boolean }[] = []
  space.on('grab', (e) => { for (const x of e.ended) ends.push({ dropped: x.dropped, cancelled: x.cancelled }) })
  const g = space.grab('a', { at: { x: 30, y: 20 } })!
  g.move({ x: 700, y: 60 })
  g.drop()
  const r = space.rectOf('a')!
  const h = space.grab('a', { at: { x: r.x + 20, y: r.y + 10 } })!
  h.move({ x: r.x + 400, y: r.y + 10 })
  h.drop()
  const c = space.grab('a', { at: { x: 30, y: 20 }, pointer: 'p2' })!
  c.move({ x: 60, y: 60 })
  c.cancel()
  assert.deepEqual(ends, [{ dropped: true, cancelled: false }, { dropped: false, cancelled: false }, { dropped: false, cancelled: true }])
})

test('connectSpaceHandoff: a window already against the edge, dragged further, is ended (sent), not cancelled', () => {
  const { space } = screenOf(two())
  const g0 = space.grab('a', { at: { x: 30, y: 20 } })!
  g0.move({ x: 700, y: 60 })
  g0.drop()
  const r = space.rectOf('a')!
  const log: string[] = []
  connectSpaceHandoff(space, fakeSpatial(log), { view: {} })
  const g = space.grab('a', { at: { x: r.x + 20, y: r.y + 10 } })!
  g.move({ x: r.x + 400, y: r.y + 10 })
  g.drop()
  assert.equal(log[log.length - 1]!.startsWith('end '), true, log.join())
  assert.equal(log.includes('cancel'), false)
})

test('connectSpaceHandoff with the real handoff: a window already against the edge is sent when dragged further', async () => {
  const hub = createMemoryHub()
  const A = screenOf(two()); const B = screenOf(page([]))
  const ha = createHandoff({ transport: hub.join({ id: 'a', name: 'A' }) })
  const hb = createHandoff({ transport: hub.join({ id: 'b', name: 'B' }) })
  const va = spaceWindowView(A.space)
  ha.register(va, va)
  hb.register({}, spaceWindowView(B.space))
  const spatial: SpatialLike = { start: () => true, move: () => {}, cancel: () => {}, end: async () => ha.send('b', { view: va }) }
  const g0 = A.space.grab('a', { at: { x: 30, y: 20 } })!
  g0.move({ x: 700, y: 60 })
  g0.drop()
  const r = A.space.rectOf('a')!
  connectSpaceHandoff(A.space, spatial, { view: va })
  const g = A.space.grab('a', { at: { x: r.x + 20, y: r.y + 10 } })!
  g.move({ x: r.x + 400, y: r.y + 10 })
  g.drop()
  for (let i = 0; i < 5; i++) await tick()
  assert.deepEqual(A.space.page.elements.map((e) => e.id), ['b'])
  assert.equal(B.space.page.elements.length, 1)
})

test('end to end: the counter keeps its value across the screens', async () => {
  const { A, B, ha } = pair(page([]), page([]))
  const id = A.space.open('counter', { state: { n: 5 } })!
  await tick()
  ha.v.aim(id)
  const r = await ha.h.send('b', { view: ha.key })
  assert.equal(r.ok, true)
  await tick()
  assert.deepEqual(A.space.page.elements, [])
  assert.deepEqual(B.mounts, [{ n: 5 }])
  assert.deepEqual(B.space.snapshot().states, { [B.space.page.elements[0]!.id]: { n: 5 } })
})
