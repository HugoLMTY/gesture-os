import test from 'node:test'
import assert from 'node:assert/strict'
import { createPointerField } from '../src/field.ts'
import type { FieldEvent, FieldHandler, PointerFieldOptions } from '../src/field.ts'
import type { FieldEvent as RootFieldEvent } from '../src/index.ts'
import { createGauge } from '../src/gauge.ts'
import type { GestureEvent, GestureType } from '../src/types.ts'

/** A field on one manual clock with fake timers. Targets are the strings 'A' (x < 100) and 'B' (x >= 100). */
function rig(o: PointerFieldOptions<string> = {}) {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const field = createPointerField<string>({
    now: () => now,
    setTimer: (fn, ms) => { const h = ++nextId; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
    targetAt: (x) => (x < 100 ? 'A' : 'B'),
    ...o,
  })
  const events: GestureEvent[] = []
  const types: GestureType[] = ['press', 'tap', 'hold', 'held', 'cancel', 'drag', 'holdDrag']
  const watch = () => types.map((t) => field.on(t, (e) => { events.push(e) }))
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  const of = (actor: string, type?: GestureType) => events.filter((e) => e.actor === actor && (!type || e.type === type))
  return { field, events, watch, advance, of, timers }
}

test('two actors press two targets at once, each event carries its actor', () => {
  const r = rig(); r.watch()
  r.field.move('ann', 10, 10); r.field.move('bob', 150, 10)
  r.field.down('ann'); r.field.down('bob')
  assert.deepEqual([...r.field.pressed()].sort(), ['A', 'B'])
  r.field.up('ann'); r.field.up('bob')
  assert.deepEqual(r.of('ann').map((e) => e.type), ['press', 'tap'])
  assert.deepEqual(r.of('bob').map((e) => e.type), ['press', 'tap'])
  assert.equal(r.of('ann', 'tap')[0].target, 'A')
  assert.equal(r.of('bob', 'tap')[0].target, 'B')
  assert.notEqual(r.of('ann')[0].pointerId, r.of('bob')[0].pointerId)
  assert.equal(r.events.every((e) => e.actor === 'ann' || e.actor === 'bob'), true)
  assert.equal(r.field.pressed().size, 0)
})

test('two actors on the same target: pressed() holds it once', () => {
  const r = rig()
  r.field.move('ann', 10, 10); r.field.move('bob', 20, 20)
  r.field.down('ann'); r.field.down('bob')
  assert.deepEqual([...r.field.pressed()], ['A'])
  r.field.up('ann')
  assert.deepEqual([...r.field.pressed()], ['A'])
  r.field.up('bob')
  assert.equal(r.field.pressed().size, 0)
})

test('a handler registered before an actor arrives receives its events; the unsubscribe removes it everywhere', () => {
  const r = rig()
  const seen: string[] = []
  const off = r.field.on('tap', (e) => { seen.push(e.actor ?? '?') })
  r.field.move('ann', 1, 1); r.field.down('ann'); r.field.up('ann')
  r.field.move('bob', 1, 1); r.field.down('bob'); r.field.up('bob')
  assert.deepEqual(seen, ['ann', 'bob'])
  off()
  r.advance(1000)   // outside the double-tap window
  r.field.down('ann'); r.field.up('ann'); r.field.down('bob'); r.field.up('bob')
  assert.deepEqual(seen, ['ann', 'bob'])
  off()   // twice: harmless
  // a handler added later reaches the actors already there
  r.field.on('tap', (e) => { seen.push('late:' + e.actor) })
  r.advance(1000)
  r.field.down('ann'); r.field.up('ann')
  assert.deepEqual(seen, ['ann', 'bob', 'late:ann'])
})

test('handlers keep their priority and the first one returning true takes a tap, per actor', () => {
  const r = rig()
  const calls: string[] = []
  r.field.on('tap', () => { calls.push('low') ; return true }, { priority: 0 })
  r.field.on('tap', () => { calls.push('high'); return true }, { priority: 5 })
  r.field.move('ann', 1, 1); r.field.down('ann'); r.field.up('ann')
  assert.deepEqual(calls, ['high'])
})

test('sync creates, moves and removes; an actor removed during a press gets a cancel', () => {
  const r = rig(); r.watch()
  r.field.sync([{ actor: 'ann', x: 10, y: 10 }, { actor: 'bob', x: 150, y: 10, down: true }])
  assert.deepEqual(r.field.pointers().map((p) => [p.actor, p.x, p.y, p.isDown, p.inside]),
    [['ann', 10, 10, false, true], ['bob', 150, 10, true, true]])
  assert.ok(r.field.gesturesOf('bob'))
  const bob = r.field.gesturesOf('bob')!
  r.field.sync([{ actor: 'ann', x: 30, y: 40, down: true }])   // bob is absent: removed
  assert.equal(r.field.gesturesOf('bob'), undefined)
  assert.deepEqual(r.field.pointers().map((p) => [p.actor, p.x, p.y, p.isDown]), [['ann', 30, 40, true]])
  const cancel = r.of('bob', 'cancel')
  assert.equal(cancel.length, 1)
  assert.equal(cancel[0].reason, 'api')
  assert.equal(bob.pressed(), false)
  r.field.sync([{ actor: 'ann', x: 30, y: 40, down: false }])
  assert.equal(r.field.pointers()[0].isDown, false)
  assert.equal(r.of('ann', 'tap').length, 1)
  r.field.sync([])
  assert.equal(r.field.pointers().length, 0)
})

test('sync releases when `down` is omitted, as with down: false', () => {
  const r = rig(); r.watch()
  r.field.sync([{ actor: 'ann', x: 10, y: 10, down: true }])
  r.field.sync([{ actor: 'ann', x: 12, y: 10 }])
  assert.equal(r.field.pointers()[0].isDown, false)
  assert.equal(r.field.pressed().size, 0)
  assert.equal(r.of('ann', 'tap').length, 1)
  r.field.sync([{ actor: 'ann', x: 12, y: 10, down: true }])   // the button was released: a new press
  assert.equal(r.of('ann', 'press').length, 2)
})

test('sync without `down` also releases a press opened by down(), and re-arms after one that ended on its own', () => {
  const r = rig(); r.watch()
  r.field.down('ann')
  r.field.sync([{ actor: 'ann', x: 0, y: 0 }])
  assert.equal(r.of('ann', 'tap').length, 1)
  r.field.sync([{ actor: 'ann', x: 0, y: 0, down: true }])
  r.field.cancel()
  r.field.sync([{ actor: 'ann', x: 0, y: 0 }])
  r.field.sync([{ actor: 'ann', x: 0, y: 0, down: true }])
  assert.equal(r.of('ann', 'press').length, 3)
})

test('sync repeated with down: true opens one press, and never reopens one that ended on its own', () => {
  let open = true
  const r = rig({ map: (x, y) => (open ? { x, y } : null) }); r.watch()
  const frame = () => r.field.sync([{ actor: 'ann', x: 10, y: 10, down: true }])
  frame(); frame(); frame()
  assert.equal(r.of('ann', 'press').length, 1)
  r.field.cancel()                       // the app ends every press; the tracker still says "down"
  frame(); frame()
  assert.equal(r.field.pointers()[0].isDown, false)
  assert.equal(r.of('ann', 'press').length, 1, 'a held button does not press again')
  r.field.sync([{ actor: 'ann', x: 10, y: 10, down: false }])
  assert.equal(r.of('ann', 'tap').length, 0, 'nothing left to release')
  frame()                                // the button goes down again: a new press
  assert.equal(r.of('ann', 'press').length, 2)
  open = false; frame()                  // off the surface: leave
  assert.equal(r.of('ann', 'cancel').at(-1)!.reason, 'leave')
  open = true; frame(); frame()          // back on it, button still down: no press
  assert.equal(r.field.pointers()[0].inside, true)
  assert.equal(r.field.pointers()[0].isDown, false)
  assert.equal(r.of('ann', 'press').length, 2)
})

test('sync: a button already down when the cursor reaches the surface does not press; down() still does', () => {
  let open = false
  const r = rig({ map: (x, y) => (open ? { x, y } : null) }); r.watch()
  r.field.sync([{ actor: 'ann', x: 10, y: 10, down: true }])
  open = true
  r.field.sync([{ actor: 'ann', x: 10, y: 10, down: true }])
  assert.equal(r.of('ann', 'press').length, 0)
  r.field.down('ann')                    // an explicit press, as on a virtual pointer
  assert.equal(r.of('ann', 'press').length, 1)
  r.field.up('ann')
  r.field.sync([{ actor: 'ann', x: 10, y: 10, down: true }])   // up() released the button: this is a new press
  assert.equal(r.of('ann', 'press').length, 2)
})

test('remove cancels a press and a later contact starts a new cursor', () => {
  const r = rig(); r.watch()
  r.field.move('ann', 10, 10); r.field.down('ann')
  r.field.remove('ann'); r.field.remove('ann')
  assert.equal(r.of('ann', 'cancel').length, 1)
  assert.equal(r.field.pointers().length, 0)
  r.field.move('ann', 5, 5)
  assert.equal(r.field.pointers().length, 1)
  assert.equal(r.field.pointers()[0].isDown, false)
})

test('map returning null cancels the press with leave and isDown goes false; coming back allows a new press', () => {
  // A surface 0..100 wide, mapped to 0..1; anything else is off the surface.
  const r = rig({
    map: (x, y) => (x >= 0 && x <= 100 ? { x: x / 100, y: y / 100 } : null),
    targetAt: () => 'cell',
  })
  r.watch()
  r.field.move('ann', 50, 50)
  assert.deepEqual([r.field.pointers()[0].x, r.field.pointers()[0].y], [0.5, 0.5])
  r.field.down('ann')
  assert.equal(r.field.pointers()[0].isDown, true)
  r.field.move('ann', 150, 50)
  const p = r.field.pointers()[0]
  assert.equal(p.isDown, false); assert.equal(p.inside, false)
  assert.deepEqual([p.x, p.y], [0.5, 0.5], 'the last position inside is kept')
  assert.equal(r.field.pressed().size, 0)
  const c = r.of('ann', 'cancel')
  assert.equal(c.length, 1); assert.equal(c[0].reason, 'leave')
  r.field.up('ann')                       // nothing to release
  assert.equal(r.of('ann', 'tap').length, 0)
  r.field.down('ann')                     // still outside: ignored
  assert.equal(r.field.pointers()[0].isDown, false)
  r.field.move('ann', 20, 50)
  assert.equal(r.field.pointers()[0].inside, true)
  r.field.down('ann')
  assert.equal(r.field.pointers()[0].isDown, true)
  r.field.up('ann')
  assert.equal(r.of('ann', 'tap').length, 1)
})

test('map is read again at down (a recalibrated surface counts)', () => {
  let open = true
  const r = rig({ map: (x, y) => (open ? { x, y } : null) })
  r.field.move('ann', 10, 10)
  open = false
  r.field.down('ann')
  assert.equal(r.field.pointers()[0].isDown, false)
  assert.equal(r.field.pointers()[0].inside, false)
})

test('handlers receive mapped coordinates and the actor reaches targetAt', () => {
  const asked: string[] = []
  const r = rig({ map: (x, y) => ({ x: x * 2, y: y * 2 }), targetAt: (x, y, a) => { asked.push(`${a}@${x},${y}`); return 'T' } })
  r.watch()
  r.field.move('ann', 3, 4); r.field.down('ann')
  assert.deepEqual(asked, ['ann@6,8'])
  assert.equal(r.of('ann', 'press')[0].x, 6)
})

test('a hold works per actor on the shared clock', () => {
  const r = rig(); r.watch()
  r.field.move('ann', 10, 10); r.field.move('bob', 150, 10)
  r.field.down('ann'); r.advance(100); r.field.down('bob')
  r.advance(250)   // ann passes holdMs (300), bob does not
  assert.equal(r.of('ann', 'held').length, 1)
  assert.equal(r.of('bob', 'held').length, 0)
  r.advance(100)
  assert.equal(r.of('bob', 'held').length, 1)
})

test('cancel(actor) and cancel() end presses with the api reason', () => {
  const r = rig(); r.watch()
  r.field.move('ann', 10, 10); r.field.move('bob', 150, 10)
  r.field.down('ann'); r.field.down('bob')
  r.field.cancel('ann')
  assert.deepEqual([...r.field.pressed()], ['B'])
  r.field.cancel()
  assert.equal(r.field.pressed().size, 0)
  assert.equal(r.of('ann', 'cancel').length, 1)
  assert.equal(r.of('bob', 'cancel')[0].reason, 'api')
})

test('config is given to every instance (a function is read live)', () => {
  let hold = 300
  const r = rig({ config: () => ({ tapPx: 5, holdPx: null, holdTouchPx: null, touchFactor: 2.4, holdMs: hold, doubleMs: 320, doublePx: 24, multiTapMs: 400, multiTapPx: 12 } as never) })
  r.watch()
  r.field.move('ann', 10, 10); hold = 100
  r.field.down('ann'); r.advance(150)
  assert.equal(r.of('ann', 'held').length, 1)
})

test('a shared gauge fed by the field fills while an actor holds a target', () => {
  let t = 0
  const gauge = createGauge({ fillMs: 1000, drainMs: 500, now: () => t })
  const r = rig({ now: () => t })
  r.field.move('ann', 10, 10); r.field.down('ann')
  const feed = () => { for (const p of r.field.pointers()) (p.isDown ? gauge.hold(p.actor) : gauge.release(p.actor)) }
  feed(); t = 500
  assert.equal(gauge.read(), 0.5)
  r.field.up('ann'); feed(); t = 750
  assert.equal(gauge.read(), 0)
})

test('destroy leaves no timer, ends presses and ignores later calls', () => {
  const r = rig(); r.watch()
  r.field.move('ann', 10, 10); r.field.move('bob', 150, 10)
  r.field.down('ann'); r.field.down('bob')
  assert.ok(r.timers.size > 0)
  r.field.destroy()
  assert.equal(r.timers.size, 0)
  assert.equal(r.field.pointers().length, 0)
  assert.equal(r.field.pressed().size, 0)
  const n = r.events.length
  r.field.move('cat', 1, 1); r.field.down('cat'); r.field.sync([{ actor: 'dan', x: 1, y: 1, down: true }])
  const off = r.field.on('tap', () => {})
  off()
  r.advance(5000)
  assert.equal(r.field.pointers().length, 0)
  assert.equal(r.events.length, n)
  assert.equal(r.timers.size, 0)
  r.field.destroy()
})

test('with a holdProgress handler, destroy also leaves no frame pending', () => {
  const frames = new Set<number>()
  let id = 0
  const r = rig({ ticker: (cb) => { const h = ++id; frames.add(h); void cb; return () => { frames.delete(h) } } })
  r.field.on('holdProgress', () => {})
  r.field.move('ann', 10, 10); r.field.down('ann')
  assert.equal(frames.size, 1)
  r.field.destroy()
  assert.equal(frames.size, 0)
  assert.equal(r.timers.size, 0)
})

test('every event of a cursor carries its actor and the target of targetAt', () => {
  let targets: 'A' | null = 'A'
  const frames: (() => void)[] = []
  const r = rig({ targetAt: () => targets, ticker: (cb) => { frames.push(() => cb(0)); return () => {} } })
  const seen: FieldEvent<string>[] = []
  const all: GestureType[] = ['press', 'held', 'holdProgress', 'tap', 'doubleTap', 'hold', 'drag', 'holdDrag', 'multiTap', 'multiDrag', 'cancel']
  for (const t of all) r.field.on(t, (e) => { seen.push(e); return t === 'drag' || t === 'holdDrag' })
  const press = () => { r.advance(1000); r.field.move('ann', 10, 10); r.field.down('ann'); frames.splice(0).forEach((f) => f()) }
  const run = () => {
    press(); r.field.up('ann'); r.field.down('ann'); r.field.up('ann')                 // tap, doubleTap
    press(); r.advance(400); r.field.up('ann')                                        // held, hold
    press(); r.field.move('ann', 80, 10); r.field.move('ann', 90, 10); r.field.up('ann')   // drag
    press(); r.advance(400); r.field.move('ann', 80, 10); r.field.up('ann')           // holdDrag
    press(); r.field.move('ann', 80, 10); r.field.cancel('ann')                       // cancel, a cancelled drag
    press(); r.field.remove('ann')                                                    // cancel by removal
  }
  run()
  // one pointer per instance: the two multi-finger events never come from a field's own cursors
  assert.deepEqual([...new Set(seen.map((e) => e.type))].sort(), all.filter((t) => !t.startsWith('multi')).sort())
  assert.equal(seen.every((e) => e.actor === 'ann' && e.target === 'A'), true)
  seen.length = 0; targets = null; run()
  assert.equal(seen.every((e) => e.actor === 'ann' && e.target === null), true)
})

test('without targetAt the target is null, for a touch field too', () => {
  const field = createPointerField({ kind: 'touch' })
  const seen: unknown[] = []
  field.on('press', (e) => { seen.push([e.actor, e.target]) })
  field.down('ann')
  assert.deepEqual(seen, [['ann', null]])
  field.destroy()
})

test('field.on types the target and the actor (checked by `npm run typecheck`)', () => {
  interface Tile { id: string }
  const field = createPointerField<Tile>()
  field.on('tap', (e) => {
    const target: Tile | null = e.target
    const actor: string = e.actor
    const id: string | undefined = e.target?.id
    // @ts-expect-error the target may be null
    e.target.id
    return Boolean(target && actor && id)
  })
  const typed: FieldHandler<Tile> = (e: RootFieldEvent<Tile>) => e.target !== null
  const plain: (e: GestureEvent) => void = () => {}   // a handler written for any instance still fits
  field.on('tap', typed)
  field.on('tap', plain)
  field.destroy()
})
