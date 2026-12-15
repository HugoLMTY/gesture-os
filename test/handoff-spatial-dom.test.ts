import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trackHandoffSpatial, type Aim, type HandoffSpatial, type Incoming } from '../src/handoff/index.ts'

class FakeEl {
  attrs = new Map<string, string>()
  props = new Map<string, string>()
  style = { setProperty: (n: string, v: string) => { this.props.set(n, v) }, removeProperty: (n: string) => { this.props.delete(n) } }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
}
function fakeSpatial() {
  const ls = { aim: new Set<(a: Aim | null) => void>(), incoming: new Set<(i: Incoming | null) => void>() }
  const sp = { on: (type: 'aim' | 'incoming', fn: never) => { ls[type].add(fn); return () => { ls[type].delete(fn) } } } as unknown as HandoffSpatial
  return { sp, ls, aim: (a: Aim | null) => ls.aim.forEach((f) => f(a)), incoming: (i: Incoming | null) => ls.incoming.forEach((f) => f(i)) }
}
const aim = (o: Partial<Aim> = {}): Aim => ({ at: { x: 10.12345, y: 20 }, edge: 'right', pos: 0.5, progress: 0.25, target: null, mode: 'move', velocity: { x: 1.5, y: -0.5 }, ...o })
const inc: Incoming = { id: 'i', from: { peer: 'p', name: 'P' }, edge: 'left', pos: 0.3, progress: 0.8, mode: 'copy', kind: 'doc', image: null }
const P = (el: FakeEl, n: string) => el.props.get(`--gos-handoff-${n}`)

test('idle at first, aiming while dragging, back to idle', () => {
  const el = new FakeEl(), t = fakeSpatial()
  const off = trackHandoffSpatial(el, t.sp)
  assert.equal(el.attrs.get('data-gos-handoff'), 'idle')
  assert.ok(!el.attrs.has('data-gos-handoff-edge')); assert.equal(P(el, 'progress'), '0')
  t.aim(aim())
  assert.equal(el.attrs.get('data-gos-handoff'), 'aiming'); assert.equal(el.attrs.get('data-gos-handoff-edge'), 'right'); assert.equal(el.attrs.get('data-gos-handoff-mode'), 'move')
  assert.deepEqual(['progress', 'pos', 'x', 'y', 'vx', 'vy'].map((n) => P(el, n)), ['0.25', '0.5', '10.123', '20', '1.5', '-0.5'])
  t.aim(aim({ edge: null, progress: 0, pos: 0, mode: 'copy' }))                  // dragging, nothing aimed at
  assert.equal(el.attrs.get('data-gos-handoff'), 'aiming'); assert.ok(!el.attrs.has('data-gos-handoff-edge')); assert.equal(el.attrs.get('data-gos-handoff-mode'), 'copy')
  t.aim(null)
  assert.equal(el.attrs.get('data-gos-handoff'), 'idle'); assert.ok(!el.attrs.has('data-gos-handoff-mode')); assert.equal(P(el, 'x'), '0')
  off()
})

test('incoming: the edge it comes through, progress and position; my own drag wins', () => {
  const el = new FakeEl(), t = fakeSpatial()
  trackHandoffSpatial(el, t.sp)
  t.incoming(inc)
  assert.equal(el.attrs.get('data-gos-handoff'), 'incoming'); assert.equal(el.attrs.get('data-gos-handoff-edge'), 'left'); assert.equal(el.attrs.get('data-gos-handoff-mode'), 'copy')
  assert.equal(P(el, 'progress'), '0.8'); assert.equal(P(el, 'pos'), '0.3'); assert.equal(P(el, 'x'), '0')
  t.aim(aim()); assert.equal(el.attrs.get('data-gos-handoff'), 'aiming')
  t.incoming({ ...inc, progress: 0.9 }); assert.equal(el.attrs.get('data-gos-handoff'), 'aiming')
  t.aim(null); assert.equal(el.attrs.get('data-gos-handoff'), 'incoming'); assert.equal(P(el, 'progress'), '0.9')   // back to what is still coming
  t.incoming(null); assert.equal(el.attrs.get('data-gos-handoff'), 'idle')
})

test('the cleanup stops listening and leaves the element clean', () => {
  const el = new FakeEl(), t = fakeSpatial()
  const off = trackHandoffSpatial(el, t.sp)
  t.aim(aim())
  off()
  assert.equal(t.ls.aim.size + t.ls.incoming.size, 0)
  assert.equal(el.attrs.size, 0); assert.equal(el.props.size, 0)
  t.aim(aim()); assert.equal(el.attrs.size, 0)
})

test('an element whose style is a plain object still gets the properties', () => {
  const attrs = new Map<string, string>()
  const el = { setAttribute: (n: string, v: string) => { attrs.set(n, v) }, removeAttribute: (n: string) => { attrs.delete(n) }, style: {} as Record<string, string> }
  const t = fakeSpatial()
  const off = trackHandoffSpatial(el, t.sp)
  t.incoming(inc)
  assert.equal(el.style['--gos-handoff-progress'], '0.8')
  off()
  assert.equal(Object.keys(el.style).length, 0)
})
