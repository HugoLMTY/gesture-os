// A cursor can name the object aimed at inside a canvas: `canvas.cursor(c, { sub })` goes to `${space}/${sub}`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlaces, spaceWithin } from '../src/presence/places.ts'
import type { Places } from '../src/presence/places.ts'
import { rig, screen } from './presence-fixtures.ts'
import type { Rig } from './presence-fixtures.ts'

function mk(r: Rig, id: string): { p: ReturnType<typeof screen>['p']; places: Places } {
  const s = screen(r, id, { cursorHz: 0 })
  return { p: s.p, places: createPlaces({ presence: s.p }) }
}
const settle = (r: Rig) => { for (let i = 0; i < 4; i++) { r.clock.advance(0); r.flush() } }

test('spaceWithin: the root and what is under a slash, nothing else', () => {
  assert.equal(spaceWithin('canvas:a', 'canvas:a'), true)
  assert.equal(spaceWithin('canvas:a/p:42', 'canvas:a'), true)
  assert.equal(spaceWithin('canvas:a/p/42', 'canvas:a'), true)
  assert.equal(spaceWithin('canvas:ab', 'canvas:a'), false)
  assert.equal(spaceWithin('canvas:ab/x', 'canvas:a'), false)
  assert.equal(spaceWithin('canvas:', 'canvas:a'), false)
  assert.equal(spaceWithin('canvas:a', 'canvas:a/x'), false)
  assert.equal(spaceWithin('canvas:a', ''), false)
  assert.equal(spaceWithin(undefined as never, 'canvas:a'), false)
})

test('owns: the canvas space and its sub-spaces', () => {
  const r = rig(); const a = mk(r, 'a')
  const v = a.places.canvas('view'), w = a.places.canvas('vie')
  assert.equal(v.owns('canvas:view'), true)
  assert.equal(v.owns('canvas:view/p:1'), true)
  assert.equal(v.owns('canvas:viewer'), false)
  assert.equal(w.owns('canvas:view'), false)
  assert.equal(a.places.page('p1').owns('page:p1/x'), true)
  assert.equal(a.places.app('notes').owns('app:notes/x'), true)
  assert.equal(a.places.app('notes').owns('canvas:notes'), false)
})

test('cursor with a sub is published in space/sub; without it, as before', () => {
  const r = rig(); const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const v = a.places.canvas('view3d', { shown: true }); settle(r)
  v.cursor({ x: 0.1, y: 0.2 }, { sub: 'p:42' }); settle(r)
  assert.deepEqual(b.p.get('a')?.cursor, { x: 0.1, y: 0.2, space: 'canvas:view3d/p:42' })
  v.cursor({ x: 0.3, y: 0.4 }); settle(r)
  assert.equal(b.p.get('a')?.cursor?.space, 'canvas:view3d')
  v.cursor({ x: 0.3, y: 0.4 }, {}); settle(r)
  assert.equal(b.p.get('a')?.cursor?.space, 'canvas:view3d')
})

test('a sub is a place of the canvas: here, together and at are those of the canvas', () => {
  const r = rig(); const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const va = a.places.canvas('view3d', { shown: true }), vb = b.places.canvas('view3d', { shown: true }); settle(r)
  va.cursor({ x: 0, y: 0 }, { sub: 'p:7' }); settle(r)
  assert.equal(a.places.placeOf('a')?.at, 'view3d')
  assert.equal(b.places.placeOf('a')?.at, 'view3d')
  assert.deepEqual(vb.here().map((p) => p.id), ['b', 'a'])
  assert.equal(b.places.together('a'), true)
  assert.equal(a.places.space(), 'canvas:view3d')            // the main surface is the canvas, never `…/p:7`
  assert.equal(b.p.get('a')?.cursor && vb.owns(b.p.get('a')!.cursor!.space!), true)
})

test('null clears my cursor when it is on a sub-space of this canvas, not of another', () => {
  const r = rig(); const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const v = a.places.canvas('view', { shown: true }), w = a.places.canvas('vie', { shown: true }); settle(r)
  v.cursor({ x: 0, y: 0 }, { sub: 'x' }); settle(r)
  w.cursor(null); settle(r)                                  // `canvas:vie` does not own `canvas:view/x`
  assert.equal(b.p.get('a')?.cursor?.space, 'canvas:view/x')
  v.cursor(null); settle(r)
  assert.equal(b.p.get('a')?.cursor, null)
})

test('hiding or destroying a canvas clears a cursor that sits on its sub-space', () => {
  const r = rig(); const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const v = a.places.canvas('view', { shown: true }); settle(r)
  v.cursor({ x: 0, y: 0 }, { sub: 'x' }); settle(r)
  v.show(false); settle(r)
  assert.equal(b.p.get('a')?.cursor, null)
  v.show(true); v.cursor({ x: 0, y: 0 }, { sub: 'y' }); settle(r)
  assert.equal(b.p.get('a')?.cursor?.space, 'canvas:view/y')
  v.destroy(); settle(r)
  assert.equal(b.p.get('a')?.cursor, null)
})

test('an invalid sub never throws: the cursor goes to the canvas alone, with a warning', () => {
  const r = rig(); const a = mk(r, 'a'), b = mk(r, 'b'); settle(r)
  const v = a.places.canvas('view', { shown: true }); settle(r)
  const warns: unknown[][] = []
  const warn = console.warn; console.warn = (...x: unknown[]) => { warns.push(x) }
  try {
    for (const bad of ['', 'a b', 'tab\t', 'x'.repeat(33), 'nl\n', 7 as never, null as never, {} as never]) {
      assert.doesNotThrow(() => v.cursor({ x: 0.5, y: 0.5 }, { sub: bad }))
      settle(r)
      assert.equal(b.p.get('a')?.cursor?.space, 'canvas:view', JSON.stringify(bad))
    }
    assert.equal(warns.length, 8)
  } finally { console.warn = warn }
  v.cursor({ x: 0.5, y: 0.5 }, { sub: 'x'.repeat(32) }); settle(r)
  assert.equal(b.p.get('a')?.cursor?.space, `canvas:view/${'x'.repeat(32)}`)
})
