import test from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import type { GestureEvent, GestureType } from '../src/types.ts'
import type { CommandEvent } from '../src/commands.ts'

function rig(actor?: string) {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const g = createGestures({
    now: () => now, ...(actor !== undefined && { actor }),
    setTimer: (fn, ms) => { const h = ++nextId; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
  })
  const pointer = createVirtualPointer(g, { now: () => now })
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  return { g, pointer, advance }
}

test('every event of an instance carries its actor', () => {
  const r = rig('ann')
  const events: GestureEvent[] = []
  const types: GestureType[] = ['press', 'tap', 'doubleTap', 'hold', 'held', 'holdProgress', 'drag', 'holdDrag', 'cancel']
  for (const t of types) r.g.on(t, (e) => { events.push(e); return t === 'drag' ? true : undefined })
  r.g.on('holdProgress', () => {})
  r.pointer.move(0, 0); r.pointer.down(); r.pointer.up()                       // tap
  r.pointer.down(); r.advance(400); r.pointer.move(50, 0); r.pointer.up()      // held, then a hold drag
  r.pointer.down(); r.pointer.cancel()                                          // cancel
  assert.ok(events.length >= 8)
  assert.deepEqual(new Set(events.map((e) => e.type)).has('held'), true)
  assert.equal(events.every((e) => e.actor === 'ann'), true)
})

test('without an actor option, events have no actor field at all', () => {
  const r = rig()
  const events: GestureEvent[] = []
  r.g.on('press', (e) => { events.push(e) }); r.g.on('tap', (e) => { events.push(e) })
  r.pointer.down(); r.pointer.up()
  assert.equal(events.length, 2)
  assert.equal(events.every((e) => !('actor' in e)), true)
})

test('two instances stamp their own actors', () => {
  const a = rig('ann'), b = rig('bob')
  const seen: (string | undefined)[] = []
  a.g.on('tap', (e) => { seen.push(e.actor) }); b.g.on('tap', (e) => { seen.push(e.actor) })
  a.pointer.down(); a.pointer.up(); b.pointer.down(); b.pointer.up()
  assert.deepEqual(seen, ['ann', 'bob'])
})

test('the command layer takes the actor of the gesture', () => {
  const r = rig('ann')
  const os = createCommands({
    gestures: r.g, bindings: resolveBindings({ go: ['mouse:tap'], slide: ['mouse:drag'] }), mac: false, now: () => 0, ticker: () => () => {},
  })
  const got: CommandEvent[] = []
  os.command('go', (e) => { got.push(e) })
  os.command('slide', { start: (e) => { got.push(e) }, move: (e) => { got.push(e) }, end: (e) => { got.push(e) } })
  r.pointer.move(10, 10); r.pointer.down(); r.pointer.up()
  r.pointer.down(); r.pointer.move(60, 10); r.pointer.move(90, 10); r.pointer.up()
  assert.ok(got.length >= 3)
  assert.equal(got.every((e) => e.actor === 'ann'), true)
  assert.equal(got.some((e) => e.phase === 'end'), true)
})

test('the command layer leaves actor absent when the gesture has none, and run() still takes its own', () => {
  const r = rig()
  const os = createCommands({ gestures: r.g, bindings: resolveBindings({ go: ['mouse:tap'] }), mac: false })
  const got: CommandEvent[] = []
  os.command('go', (e) => { got.push(e) })
  r.pointer.down(); r.pointer.up()
  os.run('go', { actor: 'cat' })
  assert.equal('actor' in got[0], false)
  assert.equal(got[1].actor, 'cat')
})

test('a value written from a gesture says the actor in its ValueEvent', () => {
  const r = rig('ann')
  const os = createCommands({ gestures: r.g, bindings: resolveBindings({ grid: ['mouse:tap'] }), mac: false })
  let on = false
  const seen: (string | undefined)[] = []
  os.toggle('grid', { get: () => on, set: (v, e) => { on = v; seen.push(e.actor) } })
  r.pointer.down(); r.pointer.up()
  assert.equal(on, true)
  assert.deepEqual(seen, ['ann'])
})
