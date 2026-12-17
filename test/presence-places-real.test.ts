// Places with the real pages and applications of the library (the other places tests use hand-written ones): what they
// read structurally must fit, and a follow must bring the page and the application without stopping itself.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlaces } from '../src/presence/places.ts'
import { createPages } from '../src/pages/core.ts'
import { createApps } from '../src/apps/core.ts'
import { rig, screen } from './presence-fixtures.ts'
import type { Rig } from './presence-fixtures.ts'
import { el } from './apps-fixtures.ts'

const settle = async (r: Rig) => { for (let i = 0; i < 6; i++) { r.clock.advance(0); r.flush(); await new Promise<void>((done) => setImmediate(done)) } }
const app = (id: string) => ({ id, name: id, mount: () => ({ unmount() {} }) })

function side(r: Rig, id: string) {
  const s = screen(r, id, { cursorHz: 0 })
  const pages = createPages({ pages: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }] })
  const apps = createApps()
  apps.register(app('notes')); apps.register(app('maps'))
  apps.on('front', (e) => { if (e.front !== null) apps.attach(e.front, el(e.front)) })   // what a stage does: an element as soon as it is in front
  const places = createPlaces({ presence: s.p, pages, apps })
  return { s, pages, apps, places }
}

test('real pages and applications: places, a follow that brings both, and a change of mine that stops it', async () => {
  const r = rig()
  const a = side(r, 'a'), b = side(r, 'b')
  await settle(r)
  assert.equal(a.places.placeOf('b')?.page, b.pages.current)
  assert.equal(a.places.space(), `page:${a.pages.current}`)

  a.s.p.follow('b'); await settle(r)
  b.pages.go('p3'); await settle(r)
  assert.equal(a.pages.current, 'p3')
  assert.equal(a.s.p.self.following, 'b')                          // the follow's own page change does not stop it

  void b.apps.open('notes'); await settle(r)
  assert.equal(a.apps.front(), 'notes')
  assert.equal(a.places.space(), 'app:notes')
  assert.equal(a.places.together('b'), true)
  assert.equal(a.places.app('notes').shown, true)
  assert.equal(a.s.p.self.following, 'b')

  b.apps.home(); await settle(r)
  assert.equal(a.apps.front(), null)
  assert.equal(a.s.p.self.following, 'b')

  a.pages.go('p1'); await settle(r)                                // my own page change
  assert.equal(a.s.p.self.following, null)
  a.s.p.follow('b'); await settle(r)
  assert.equal(a.pages.current, 'p3')
  void a.apps.open('maps'); await settle(r)                       // my own application
  assert.equal(a.s.p.self.following, null)
})
