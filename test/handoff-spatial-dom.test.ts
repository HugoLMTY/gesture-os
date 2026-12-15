import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trackHandoffSpatial, watchEdgeEntries, type Aim, type HandoffSpatial, type Incoming } from '../src/handoff/index.ts'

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
const aim = (o: Partial<Aim> = {}): Aim => ({ at: { x: 10.12345, y: 20 }, edge: 'right', pos: 0.5, progress: 0.25, target: null, mode: 'move', velocity: { x: 1.5, y: -0.5 }, passed: 0, behind: 0, ...o })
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

// ---- watchEdgeEntries ----
class FakeTarget {
  handlers = new Map<string, Set<(e: any) => void>>()
  opts: unknown[] = []
  addEventListener(t: string, fn: (e: any) => void, o?: unknown) { this.opts.push(o); let s = this.handlers.get(t); if (!s) this.handlers.set(t, (s = new Set())); s.add(fn) }
  removeEventListener(t: string, fn: (e: any) => void) { this.handlers.get(t)?.delete(fn) }
  getBoundingClientRect() { return { left: 100, top: 50, width: 1000, height: 600 } }
  fire(t: string, e: { pointerId?: number; pointerType?: string; clientX: number; clientY: number }) {
    let prevented = false
    const ev = { pointerId: 1, pointerType: 'mouse', ...e, preventDefault: () => { prevented = true }, stopPropagation: () => { prevented = true } }
    for (const f of [...(this.handlers.get(t) ?? [])]) f(ev)
    return prevented
  }
  get count() { return [...this.handlers.values()].reduce((n, s) => n + s.size, 0) }
}
const watch = (opts?: Parameters<typeof watchEdgeEntries>[2]) => {
  const el = new FakeTarget(), calls: { edge: string; pos: number }[] = []
  const sp = { aim: null as Aim | null, entered: (e: { edge: string; pos: number }) => { calls.push(e); return true } }
  const off = watchEdgeEntries(el, sp as never, opts)
  return { el, calls, sp, off }
}

test('a pointer that comes in from each edge and moves inward is reported with its position along the edge', () => {
  const cases: [string, number, number, number, number, number][] = [   // edge, x, y, then the move, expected pos
    ['left', 100, 350, 20, 0, 0.5], ['right', 1100, 200, -20, 0, 0.25], ['top', 600, 50, 0, 20, 0.5], ['bottom', 850, 650, 0, -20, 0.75],
  ]
  for (const [edge, x, y, dx, dy, pos] of cases) {
    const { el, calls } = watch()
    el.fire('pointerenter', { clientX: x, clientY: y })
    el.fire('pointermove', { clientX: x + dx / 4, clientY: y + dy / 4 })
    assert.equal(calls.length, 0)                                   // not yet inward enough
    el.fire('pointermove', { clientX: x + dx, clientY: y + dy })
    assert.deepEqual(calls, [{ edge, pos }])
    el.fire('pointermove', { clientX: x + dx * 2, clientY: y + dy * 2 })
    assert.equal(calls.length, 1)                                   // once
  }
})

test('not from the middle, not outward, not along the edge, not after leaving', () => {
  const { el, calls } = watch()
  el.fire('pointerenter', { clientX: 600, clientY: 350 }); el.fire('pointermove', { clientX: 650, clientY: 350 })   // the middle
  el.fire('pointerenter', { clientX: 110, clientY: 350 }); el.fire('pointermove', { clientX: 100, clientY: 350 })   // outward
  el.fire('pointerenter', { clientX: 110, clientY: 350 }); el.fire('pointermove', { clientX: 110, clientY: 400 }); el.fire('pointermove', { clientX: 110, clientY: 460 })   // along, then far
  el.fire('pointerenter', { clientX: 110, clientY: 350 }); el.fire('pointerleave', { clientX: 100, clientY: 350 }); el.fire('pointermove', { clientX: 140, clientY: 350 })
  el.fire('pointerdown', { clientX: 110, clientY: 350 }); el.fire('pointerup', { clientX: 110, clientY: 350 }); el.fire('pointermove', { clientX: 140, clientY: 350 })
  assert.equal(calls.length, 0)
})

test('touch: a finger that lands in the edge zone and moves inward; pointers are told apart; a drag of my own is not an entry', () => {
  const { el, calls, sp } = watch({ edgeZone: 40, inward: 10 })
  el.fire('pointerdown', { pointerId: 7, pointerType: 'touch', clientX: 120, clientY: 300 })
  el.fire('pointerdown', { pointerId: 8, pointerType: 'touch', clientX: 600, clientY: 300 })    // another finger, in the middle
  el.fire('pointermove', { pointerId: 8, pointerType: 'touch', clientX: 650, clientY: 300 })
  el.fire('pointermove', { pointerId: 7, pointerType: 'touch', clientX: 125, clientY: 300 })
  assert.equal(calls.length, 0)
  el.fire('pointermove', { pointerId: 7, pointerType: 'touch', clientX: 135, clientY: 300 })
  assert.deepEqual(calls, [{ edge: 'left', pos: (300 - 50) / 600 }])
  sp.aim = { edge: null } as Aim
  el.fire('pointerdown', { pointerId: 9, pointerType: 'touch', clientX: 120, clientY: 300 }); el.fire('pointermove', { pointerId: 9, pointerType: 'touch', clientX: 160, clientY: 300 })
  assert.equal(calls.length, 1)
  el.fire('pointerdown', { pointerId: 7, pointerType: 'pen', clientX: 1090, clientY: 300 }); sp.aim = null; el.fire('pointermove', { pointerId: 7, clientX: 1060, clientY: 300 })
  assert.equal(calls[1]?.edge, 'right')
})

test('passive listeners, no preventDefault, and the cleanup removes them all', () => {
  const { el, calls, off } = watch()
  assert.ok(el.count >= 4)
  assert.ok(el.opts.every((o) => (o as { passive?: boolean; capture?: boolean }).passive === true && (o as { capture?: boolean }).capture === undefined))
  let prevented = false
  for (const [t, e] of [['pointerenter', { clientX: 100, clientY: 300 }], ['pointermove', { clientX: 130, clientY: 300 }], ['pointerdown', { clientX: 100, clientY: 300 }], ['pointerup', { clientX: 100, clientY: 300 }]] as const) prevented ||= el.fire(t, e)
  assert.equal(prevented, false); assert.equal(calls.length, 1)
  off()
  assert.equal(el.count, 0)
})
