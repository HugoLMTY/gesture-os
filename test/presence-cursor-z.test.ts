// A cursor may carry a third coordinate (`z`): kept when finite, dropped (not the cursor) when not, absent by default.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSimulation } from '../src/presence/simulate.ts'
import { rig, screen, of, raw } from './presence-fixtures.ts'

test('cursor z: a finite z travels and is given back in participant.cursor and the cursor event', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  a.p.cursor({ x: 0.1, y: 0.2, z: -3.5, space: 'model', down: true }); r.flush()
  assert.deepEqual(b.p.get('a')?.cursor, { x: 0.1, y: 0.2, z: -3.5, down: true, space: 'model' })
  assert.deepEqual(of(b, 'cursor'), [{ id: 'a', cursor: { x: 0.1, y: 0.2, z: -3.5, down: true, space: 'model' } }])
  assert.deepEqual(a.p.self.cursor, { x: 0.1, y: 0.2, z: -3.5, down: true, space: 'model' })
  assert.deepEqual(r.log.find((e) => e.type === 'cursor')?.body, { c: { x: 0.1, y: 0.2, z: -3.5, down: true, space: 'model' } })
})

test('cursor z: a z that is not a finite number is dropped, the cursor is kept; so is one out of range', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  for (const z of [Infinity, NaN, '3', null, true, {}, [1], 1e12]) {
    raw(a, 'cursor', { c: { x: 1, y: 2, z } }); r.flush()
    assert.deepEqual(b.p.get('a')?.cursor, { x: 1, y: 2 }, String(z))
  }
  a.p.cursor({ x: 1, y: 2, z: Infinity }); r.clock.advance(100); r.flush()
  assert.deepEqual(a.p.self.cursor, { x: 1, y: 2 })
  assert.deepEqual(b.p.get('a')?.cursor, { x: 1, y: 2 })
  raw(a, 'cursor', { c: { x: 1, y: 2, z: 0 } }); r.flush()
  assert.deepEqual(b.p.get('a')?.cursor, { x: 1, y: 2, z: 0 })      // zero is a coordinate
})

test('cursor z: absent by default and the wire shape without it is unchanged', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  a.p.cursor({ x: 0.5, y: 0.25 }); r.flush()
  assert.deepEqual(b.p.get('a')?.cursor, { x: 0.5, y: 0.25 })
  assert.equal('z' in (b.p.get('a')?.cursor ?? {}), false)
  const c = r.log.filter((e) => e.type === 'cursor').at(-1)
  assert.deepEqual(c?.body, { c: { x: 0.5, y: 0.25 } })
})

test('cursor z: a scripted participant of the simulation passes it through', () => {
  const r = rig()
  const host = screen(r, 'host')
  const sim = createSimulation({ hub: r.hub, now: r.clock.now, setTimer: r.clock.setTimer, clearTimer: r.clock.clearTimer, participants: [
    { name: 'Ghost', id: 'ghost', steps: [{ at: 10, cursor: { x: 1, y: 2, z: 3 } }] },
  ] })
  sim.start(); r.flush(); r.clock.advance(50); r.flush()
  assert.deepEqual(host.p.get('ghost')?.cursor, { x: 1, y: 2, z: 3 })
  sim.stop()
})
