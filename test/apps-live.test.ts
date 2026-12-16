// ctx.live: the canvas of an application, from the places the host gave (structurally), closed with the application.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import type { AppContext, AppDefinition } from '../src/apps/index.ts'
import { createPlaces } from '../src/presence/places.ts'
import { rig, screen } from './presence-fixtures.ts'
import { el, tick } from './apps-fixtures.ts'

function capture(id: string) {
  const got: { ctx: AppContext | null; unmounted: number } = { ctx: null, unmounted: 0 }
  const def: AppDefinition = { id, name: id, mount: (_el, ctx) => { got.ctx = ctx; return { unmount: () => { got.unmounted++ } } } }
  return { def, got }
}
async function openApp(apps: ReturnType<typeof createApps>, id: string) {
  const p = apps.open(id); apps.attach(id, el(id)); return p
}
/** The host's wiring: apps take the places lazily, the places read the apps. */
function wire(r: ReturnType<typeof rig>, id: string) {
  const s = screen(r, id, { cursorHz: 0 })
  const holder: { places?: ReturnType<typeof createPlaces> } = {}
  const apps = createApps({ places: { app: (app) => holder.places!.app(app) } })
  holder.places = createPlaces({ presence: s.p, apps })
  return { s, apps, places: holder.places }
}
const settle = (r: ReturnType<typeof rig>) => { for (let i = 0; i < 4; i++) { r.clock.advance(0); r.flush() } }

test('ctx.live is null without places', async () => {
  const apps = createApps()
  const { def, got } = capture('notes')
  apps.register(def)
  assert.equal(await openApp(apps, 'notes'), true)
  assert.equal(got.ctx?.live, null)
})

test('with places: space is app:<id>, here and cursor go through the places, the front application is shown', async () => {
  const r = rig()
  const A = wire(r, 'a'), B = wire(r, 'b')
  const sb = B.s
  const apps = A.apps
  const { def, got } = capture('notes')
  apps.register(def)
  B.apps.register(capture('notes').def)
  await openApp(apps, 'notes'); await openApp(B.apps, 'notes'); settle(r)
  const live = got.ctx?.live
  assert.ok(live)
  assert.equal(live.space, 'app:notes')
  assert.equal(got.ctx?.live, live)                                // the same object while mounted
  const hereA = live.here()
  assert.deepEqual(hereA.map((p) => p.id), ['a', 'b'])             // both screens have it in front
  assert.deepEqual(Object.keys(hereA[0]).sort(), ['color', 'id', 'name', 'self'])
  assert.equal(live.here(), hereA)                                 // the same array until something changes
  live.cursor({ x: 0.5, y: 0.5 }); settle(r)
  assert.equal(sb.p.get('a')?.cursor?.space, 'app:notes')
  live.cursor(null); settle(r)
  assert.equal(sb.p.get('a')?.cursor, null)
})

test('a channel of ctx.live is closed when the application is unmounted, and what it hands out afterwards does nothing', async () => {
  const r = rig()
  const A = wire(r, 'a'), B = wire(r, 'b')
  const pa = A.places, apps = A.apps
  const { def, got } = capture('notes')
  apps.register(def); B.apps.register(capture('notes').def)
  await openApp(apps, 'notes'); await openApp(B.apps, 'notes'); settle(r)
  const live = got.ctx!.live!
  const ch = live.channel<{ n: number }>('score')
  settle(r)
  assert.equal(ch.set({ n: 1 }), true)
  const closed = pa.app('notes').channel('score')                  // the same channel: closing it again is harmless
  assert.equal(closed.state().n, 1)
  assert.equal(await apps.close('notes'), true); await tick()
  assert.equal(got.unmounted, 1)
  assert.equal(ch.set({ n: 2 }), false)                            // closed with the application
  assert.equal(ch.send('go'), false)
  assert.equal(got.ctx?.live, null)                                // the context is dead
  assert.deepEqual(live.here(), [])
  assert.equal(live.channel('later').set({ a: 1 }), false)
  assert.doesNotThrow(() => live.cursor({ x: 0, y: 0 }))
})

test('an application id the places refuse gives no live canvas and breaks nothing', async () => {
  const apps = createApps({ places: { app() { throw new RangeError('no') } } as never })
  const { def, got } = capture('notes')
  apps.register(def)
  const errors: string[] = []
  apps.on('error', (e) => errors.push(e.phase))
  assert.equal(await openApp(apps, 'notes'), true)
  assert.equal(got.ctx?.live, null)
})
