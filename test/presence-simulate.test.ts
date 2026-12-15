import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSimulation } from '../src/presence/simulate.ts'
import { rig, screen, of, settingsRig } from './presence-fixtures.ts'

const opts = (r: ReturnType<typeof rig>) => ({ hub: r.hub, now: r.clock.now, setTimer: r.clock.setTimer, clearTimer: r.clock.clearTimer })

test('the steps play at the right times, and a real screen sees them', () => {
  const r = rig()
  const me = screen(r, 'me', { name: 'Me' })
  const sim = createSimulation({
    ...opts(r),
    participants: [{
      name: 'Ghost', id: 'ghost', color: '#123456', steps: [
        { at: 100, cursor: { x: 0.1, y: 0.1 } },
        { at: 300, cursor: { x: 0.3, y: 0.3 } },
        { at: 200, view: { zoom: 2 } },                     // not in order: played by time
        { at: 400, op: ['note:add', { text: 'hi' }] },
        { at: 500, cursor: null },
      ],
    }],
  })
  assert.equal(sim.running, false)
  assert.deepEqual(sim.participants(), [])
  sim.start()
  assert.equal(sim.running, true)
  assert.equal(sim.participants().length, 1)
  r.clock.advance(0); r.flush()
  assert.equal(me.p.get('ghost')?.name, 'Ghost'); assert.equal(me.p.get('ghost')?.color, '#123456')
  r.clock.advance(99); r.flush()
  assert.equal(of(me, 'cursor').length, 0)
  r.clock.advance(1); r.flush()
  assert.deepEqual(of(me, 'cursor'), [{ id: 'ghost', cursor: { x: 0.1, y: 0.1 } }])
  r.clock.advance(100); r.flush()
  assert.deepEqual(me.p.viewOf('ghost'), { zoom: 2 })
  r.clock.advance(100); r.flush()
  assert.deepEqual(me.p.get('ghost')?.cursor, { x: 0.3, y: 0.3 })
  r.clock.advance(100); r.flush()
  assert.deepEqual(of(me, 'op'), [{ from: 'ghost', type: 'note:add', body: { text: 'hi' }, role: 'full' }])
  assert.equal(sim.running, true)
  r.clock.advance(100); r.flush()
  assert.equal(me.p.get('ghost')?.cursor, null)
  assert.equal(sim.running, false)                          // the script is over; the participant stays
  assert.equal(sim.participants().length, 1)
  sim.stop()
  r.flush()
  assert.equal(me.p.get('ghost'), undefined)
  assert.equal(r.clock.size, 0)
})

test('follow (by id or by name), leave, a role that limits the scripted participant', () => {
  const r = rig()
  const me = screen(r, 'me', { name: 'Me' })
  const sim = createSimulation({
    ...opts(r),
    participants: [
      { name: 'Anna', id: 'anna', steps: [{ at: 10, view: { page: 4 } }] },
      { name: 'Bo', id: 'bo', role: 'observer', owner: false, steps: [
        { at: 50, follow: 'Anna' }, { at: 60, op: ['shape:add'] }, { at: 70, leave: true },
      ] },
    ],
  })
  sim.start(); r.clock.advance(1); r.flush()
  assert.deepEqual(me.p.participants().map((p) => p.id), ['me', 'anna', 'bo'])
  assert.equal(me.p.get('bo')?.role, 'observer')
  r.clock.advance(50); r.flush()
  assert.equal(me.p.get('bo')?.following, 'anna')
  r.clock.advance(10); r.flush()
  assert.equal(of(me, 'op').length, 0)                       // the scripted observer cannot send ops either
  r.clock.advance(10); r.flush()
  assert.equal(me.p.get('bo'), undefined)
  assert.deepEqual(sim.participants().map((p) => p.self.id), ['anna'])
})

test('a setting step is applied by a real screen with its own os', () => {
  const r = rig()
  const S = settingsRig()
  const me = screen(r, 'me', { os: S.os })
  const sim = createSimulation({ ...opts(r), participants: [{ name: 'Ghost', steps: [{ at: 10, setting: ['zoom', 6] }, { at: 20, setting: ['grid', true] }, { at: 30, setting: ['mode', 'b'] }] }] })
  sim.start(); r.clock.advance(31); r.flush()
  assert.deepEqual(S.st, { zoom: 6, grid: true, mode: 'b' })
  assert.deepEqual(of(me, 'setting').length, 3)
  sim.stop()
})

test('loop starts the script again; a participant that left joins again', () => {
  const r = rig()
  const me = screen(r, 'me')
  const sim = createSimulation({ ...opts(r), participants: [{ name: 'Loop', id: 'lp', loop: true, steps: [{ at: 10, cursor: { x: 1, y: 1 } }, { at: 100, leave: true }] }] })
  sim.start(); r.clock.advance(5); r.flush()
  assert.ok(me.p.get('lp'))
  r.clock.advance(10); r.flush()                              // lap 1: the cursor
  assert.equal(of(me, 'cursor').length, 1)
  r.clock.advance(85); r.flush()                              // at 100 it left, and the second lap started at once
  assert.equal(sim.running, true)
  assert.ok(me.p.get('lp'))
  r.clock.advance(10); r.flush()                              // lap 2: the cursor again
  assert.equal(of(me, 'cursor').length, 2)
  r.clock.advance(1000); assert.equal(sim.running, true)
  sim.stop()
  assert.equal(sim.running, false)
  r.flush()
  assert.equal(me.p.get('lp'), undefined)
  r.clock.advance(1000); assert.equal(sim.participants().length, 0)
})

test('start twice is one run; stop then start plays again; two sessions stay apart', () => {
  const r = rig()
  const a = screen(r, 'a', { session: 's1' }), b = screen(r, 'b', { session: 's2' })
  const sim = createSimulation({ ...opts(r), session: 's1', participants: [{ name: 'G', id: 'g', steps: [{ at: 5, op: ['ping'] }] }] })
  sim.start(); sim.start()
  assert.equal(sim.participants().length, 1)
  r.clock.advance(5); r.flush()
  assert.equal(of(a, 'op').length, 1); assert.equal(of(b, 'op').length, 0)
  sim.stop(); sim.start(); r.clock.advance(5); r.flush()
  assert.equal(of(a, 'op').length, 2)
  sim.stop()
})
