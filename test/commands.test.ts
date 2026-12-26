import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import type { CommandEvent, CommandsOptions } from '../src/commands.ts'
import { createGestures } from '../src/gestures.ts'
import { resolveBindings } from '../src/bindings.ts'
import type { BindingsLayer } from '../src/bindings.ts'
import type { Mods, PressConfig } from '../src/types.ts'

const NO: Mods = { shift: false, ctrl: false, alt: false, meta: false }
const mk = (layer: BindingsLayer, o: CommandsOptions = {}) =>
  createCommands({ bindings: resolveBindings(layer), mac: false, ...o })
const quiet = () => {
  const real = { warn: console.warn, error: console.error }
  const seen = { warn: [] as unknown[][], error: [] as unknown[][] }
  console.warn = (...a: unknown[]) => { seen.warn.push(a) }
  console.error = (...a: unknown[]) => { seen.error.push(a) }
  return { seen, restore() { console.warn = real.warn; console.error = real.error } }
}

test('trigger: a bound command is called with the event', () => {
  const os = mk({ menu: ['mouse:rightClick'] })
  const got: CommandEvent[] = []
  os.command('menu', (e) => { got.push(e) })
  assert.equal(os.trigger('mouse:rightClick', { at: { x: 3, y: 4 }, actor: 'bob', args: { a: 1 } }), true)
  assert.equal(got.length, 1)
  const e = got[0]
  assert.equal(e.command, 'menu')
  assert.equal(e.trigger, 'mouse:rightClick')
  assert.equal(e.source, 'mouse')
  assert.deepEqual(e.at, { x: 3, y: 4 })
  assert.deepEqual(e.mods, NO)
  assert.deepEqual(e.args, { a: 1 })
  assert.equal(e.actor, 'bob')
  assert.equal(e.phase, undefined)
  assert.deepEqual(e.data, {})
  assert.equal(os.trigger('mouse:tap'), false)
  assert.equal(os.trigger('garbage'), false)
})

test('trigger: default source follows the origin', () => {
  const os = mk({ a: ['mouse:tap', 'touch:tap', 'touch2:tap', 'key:A', 'hand:fist', 'hands:spread', 'offhand:x', 'wire:tap'] })
  const sources: string[] = []
  os.command('a', (e) => { sources.push(e.source) })
  for (const t of ['mouse:tap', 'touch:tap', 'touch2:tap', 'key:A', 'hand:fist', 'hands:spread', 'offhand:x', 'wire:tap']) os.trigger(t)
  assert.deepEqual(sources, ['mouse', 'touch', 'touch', 'key', 'hand', 'hand', 'hand', 'layout'])
  os.trigger('mouse:tap', { source: 'mcp' })
  assert.equal(sources.at(-1), 'mcp')
})

test('dispatch order: more modifiers first, then priority, then bindings order, then registration order', () => {
  const calls: string[] = []
  const os = mk({
    plain: ['mouse:drag'],
    shifted: ['mouse:Shift+drag'],
    both: ['mouse:Shift+Ctrl+drag'],
    hi: [{ trigger: 'mouse:tap', priority: 5 }],
    lo: ['mouse:tap'],
    early: ['key:Q'],
    late: ['key:Q'],
  })
  for (const n of ['plain', 'shifted', 'both', 'hi', 'lo', 'early', 'late']) os.command(n, () => { calls.push(n); return false })
  os.trigger('mouse:drag', { mods: { shift: true, ctrl: true }, phase: 'start', measures: {} })
  os.trigger('mouse:drag', { mods: { shift: true } , phase: 'start', measures: {} })
  os.trigger('mouse:drag', { phase: 'start' })
  assert.deepEqual(calls, [])  // plain functions have no `start`: skipped
  os.trigger('mouse:tap')
  os.trigger('key:Q', { mods: {} })
  assert.deepEqual(calls, ['hi', 'lo', 'early', 'late'])
})

test('dispatch order with continuous commands: specific modifiers win', () => {
  const calls: string[] = []
  const os = mk({ plain: ['mouse:drag'], shifted: ['mouse:Shift+drag'], both: ['mouse:Shift+Ctrl+drag'] })
  for (const n of ['plain', 'shifted', 'both']) os.command(n, { start() { calls.push(n); return false } })
  os.trigger('mouse:drag', { mods: { shift: true, ctrl: true }, phase: 'start' })
  os.trigger('mouse:drag', { mods: { shift: true }, phase: 'start' })
  os.trigger('mouse:drag', { phase: 'start' })
  assert.deepEqual(calls, ['both', 'shifted', 'plain', 'shifted', 'plain', 'plain'])
})

test('priority: binding priority beats registration priority; registration priority is the default', () => {
  const calls: string[] = []
  const os = mk({ a: ['key:Q'], b: ['key:Q'], c: [{ trigger: 'key:Q', priority: 9 }] })
  os.command('a', () => { calls.push('a'); return false }, { priority: 2 })
  os.command('b', () => { calls.push('b'); return false }, { priority: 7 })
  os.command('c', () => { calls.push('c'); return false }, { priority: -1 })
  os.key({ key: 'q', mods: NO })
  assert.deepEqual(calls, ['c', 'b', 'a'])
})

test('false means not taken: the next candidate is tried; undefined and true take it', () => {
  const calls: string[] = []
  const os = mk({ a: ['key:Q'], b: ['key:Q'], c: ['key:Q'] })
  os.command('a', () => { calls.push('a'); return false })
  os.command('b', () => { calls.push('b') })
  os.command('c', () => { calls.push('c') })
  assert.equal(os.key({ key: 'q', mods: NO }), true)
  assert.deepEqual(calls, ['a', 'b'])
})

test('a throwing handler counts as not taken and the dispatcher survives', () => {
  const q = quiet()
  try {
    const calls: string[] = []
    const os = mk({ a: ['key:Q'], b: ['key:Q'] })
    os.command('a', () => { throw new Error('boom') })
    os.command('b', () => { calls.push('b') })
    assert.equal(os.key({ key: 'q', mods: NO }), true)
    assert.deepEqual(calls, ['b'])
    assert.equal(q.seen.error.length, 1)
    os.destroy()
  } finally { q.restore() }
})

test('when: binding when, registration when (string and function) skip a candidate', () => {
  const calls: string[] = []
  let state: Record<string, unknown> = { mode: 'a' }
  const os = mk({
    x: [{ trigger: 'key:Q', when: 'mode:b' }],
    y: ['key:Q'],
    z: ['key:Q'],
    w: ['key:Q'],
  }, { state: () => state })
  os.command('x', () => { calls.push('x') })
  os.command('y', () => { calls.push('y') }, { when: '!mode:a' })
  os.command('z', () => { calls.push('z') }, { when: (e) => e.command === 'z' && state.mode === 'b' })
  os.command('w', () => { calls.push('w') })
  os.key({ key: 'q', mods: NO })
  state = { mode: 'b' }
  os.key({ key: 'q', mods: NO })
  assert.deepEqual(calls, ['w', 'x'])
  state = { mode: 'c' }
  os.key({ key: 'q', mods: NO })
  assert.equal(calls.at(-1), 'y')
})

test('implicit <obj>:tap: the command named like the layout object, no binding line needed', () => {
  const calls: string[] = []
  const os = mk({})
  os.command('undo', (e) => { calls.push(`${e.command}:${e.trigger}:${e.source}`) })
  os.value('level', { range: [0, 1], get: () => 0, set: () => {} })
  assert.equal(os.trigger('undo:tap'), true)
  assert.deepEqual(calls, ['undo:undo:tap:layout'])
  assert.equal(os.trigger('level:tap'), false)      // values are not implicit
  assert.equal(os.trigger('nothing:tap'), false)
  assert.equal(os.trigger('undo:hold'), false)      // only tap
  assert.equal(os.trigger('mouse:tap'), false)      // reserved origins are never implicit
})

test('implicit binding only when no candidate exists', () => {
  const calls: string[] = []
  const os = mk({ other: ['undo:tap'] })
  os.command('undo', () => { calls.push('undo') })
  os.command('other', () => { calls.push('other') })
  os.trigger('undo:tap')
  assert.deepEqual(calls, ['other'])
  // a candidate that is skipped by `when` still counts as a candidate
  const os2 = mk({ other: [{ trigger: 'undo:tap', when: 'no' }] })
  os2.command('undo', () => { calls.push('undo2') })
  os2.command('other', () => { calls.push('other2') })
  assert.equal(os2.trigger('undo:tap'), false)
})

test('mouse and touch: unlisted modifiers are free; Mod resolves to ctrl or meta', () => {
  const calls: string[] = []
  const os = mk({ a: ['mouse:Mod+tap'], b: ['mouse:tap'] })
  os.command('a', () => { calls.push('a') })
  os.command('b', () => { calls.push('b') })
  os.trigger('mouse:tap', { mods: { ctrl: true } })
  os.trigger('mouse:tap', { mods: { meta: true } })
  os.trigger('mouse:tap', { mods: { shift: true } })
  assert.deepEqual(calls, ['a', 'b', 'b'])
  const calls2: string[] = []
  const mac = mk({ a: ['mouse:Mod+tap'], b: ['mouse:tap'] }, { mac: true })
  mac.command('a', () => { calls2.push('a') })
  mac.command('b', () => { calls2.push('b') })
  mac.trigger('mouse:tap', { mods: { ctrl: true } })
  mac.trigger('mouse:tap', { mods: { meta: true } })
  assert.deepEqual(calls2, ['b', 'a'])
})

test('opaque origins match by string equality', () => {
  const calls: string[] = []
  const os = mk({ a: ['offhand:fist+hand:pinch'], b: ['hand:pinchDrag'] })
  os.command('a', () => { calls.push('a') })
  os.command('b', { run() { calls.push('b') } })
  assert.equal(os.trigger('offhand:fist+hand:pinch'), true)
  assert.equal(os.trigger('hand:pinchDrag'), true)
  assert.equal(os.trigger('hand:pinch'), false)
  assert.deepEqual(calls, ['a', 'b'])
})

test('run: calls the command with trigger run; unknown and failing registrations give false', () => {
  const os = mk({}, { state: () => ({ ok: false }) })
  const got: CommandEvent[] = []
  os.command('a', (e) => { got.push(e) })
  os.command('b', { run: (e) => { got.push(e) } })
  os.command('c', { start() {} })       // no run
  os.command('d', () => false)
  os.command('e', () => {}, { when: 'ok' })
  assert.equal(os.run('a', { id: 'p', source: 'mcp', actor: 'z', at: { x: 1, y: 2 } }), true)
  assert.equal(os.run('b'), true)
  assert.equal(os.run('c'), false)
  assert.equal(os.run('d'), false)
  assert.equal(os.run('e'), false)
  assert.equal(os.run('nope'), false)
  assert.equal(got[0].trigger, 'run')
  assert.equal(got[0].source, 'mcp')
  assert.equal(got[0].actor, 'z')
  assert.deepEqual(got[0].at, { x: 1, y: 2 })
  assert.deepEqual(got[0].args, { id: 'p' })
  assert.equal(got[1].source, 'api')
  assert.deepEqual(got[1].args, {})
})

test('registering twice replaces and warns; unregister is idempotent and does not remove a replacement', () => {
  const q = quiet()
  try {
    const calls: string[] = []
    const os = mk({ a: ['key:Q'] })
    const off1 = os.command('a', () => { calls.push('one') })
    const off2 = os.command('a', () => { calls.push('two') })
    assert.equal(q.seen.warn.length, 1)
    off1()
    os.key({ key: 'q', mods: NO })
    off2(); off2()
    assert.equal(os.key({ key: 'q', mods: NO }), false)
    assert.deepEqual(calls, ['two'])
  } finally { q.restore() }
})

test('describe: sorted, triggers from the current bindings, no implicit ones, labels', () => {
  let b = resolveBindings({ menu: ['mouse:rightClick', 'key:shift+f10'] })
  const os = createCommands({ bindings: () => b, mac: false })
  os.command('zeta', () => {})
  os.command('menu', () => {}, { label: 'Context menu' })
  os.value('alpha', { range: [0, 1], get: () => 0, set: () => {}, label: 'Alpha' })
  assert.deepEqual(os.describe(), [
    { name: 'alpha', kind: 'value', label: 'Alpha', triggers: [] },
    { name: 'menu', kind: 'command', label: 'Context menu', triggers: ['mouse:rightClick', 'key:Shift+F10'] },
    { name: 'zeta', kind: 'command', triggers: [] },
  ])
  b = resolveBindings({ zeta: ['key:Z'] })
  assert.deepEqual(os.describe().map((d) => d.triggers), [[], [], ['key:Z']])
})

test('bindings as a function are read at each dispatch', () => {
  let b = resolveBindings({ a: ['key:Q'] })
  const os = createCommands({ bindings: () => b, mac: false })
  let n = 0
  os.command('a', () => { n++ })
  os.key({ key: 'q', mods: NO })
  b = resolveBindings({ a: ['key:W'] })
  assert.equal(os.key({ key: 'q', mods: NO }), false)
  assert.equal(os.key({ key: 'w', mods: NO }), true)
  assert.equal(n, 2)
})

test('continuous command: start owns the stream, move and end go to the owner with the same data', () => {
  const log: string[] = []
  const os = mk({ orbit: ['mouse:drag'], pan: ['mouse:drag'] })
  os.command('orbit', {
    start(e) { e.data.n = 1; log.push(`orbit start ${e.phase}`); return false },
    move() { log.push('orbit move') },
  })
  os.command('pan', {
    start(e) { e.data.n = 7; log.push('pan start') },
    move(e) { log.push(`pan move ${e.data.n} ${e.at?.x}`) },
    end(e) { log.push(`pan end ${e.cancelled} ${e.data.n}`) },
  })
  assert.equal(os.trigger('mouse:drag', { phase: 'start', id: 1 }), true)
  assert.equal(os.trigger('mouse:drag', { phase: 'move', id: 1, at: { x: 5, y: 0 } }), true)
  assert.equal(os.trigger('mouse:drag', { phase: 'move', id: 2 }), false)   // another stream id: no owner
  assert.equal(os.trigger('mouse:drag', { phase: 'end', id: 1, cancelled: true }), true)
  assert.equal(os.trigger('mouse:drag', { phase: 'move', id: 1 }), false)   // finished
  assert.deepEqual(log, ['orbit start start', 'pan start', 'pan move 7 5', 'pan end true 7'])
})

test('two concurrent streams are routed by id', () => {
  const log: string[] = []
  const os = mk({ grab: ['hand:pinchDrag'] })
  os.command('grab', {
    start(e) { e.data.id = e.args.who; return true },
    move(e) { log.push(`move ${e.data.id}`) },
    end(e) { log.push(`end ${e.data.id}`) },
  })
  os.trigger('hand:pinchDrag', { phase: 'start', id: 'L', args: { who: 'left' } })
  os.trigger('hand:pinchDrag', { phase: 'start', id: 'R', args: { who: 'right' } })
  os.trigger('hand:pinchDrag', { phase: 'move', id: 'R' })
  os.trigger('hand:pinchDrag', { phase: 'move', id: 'L' })
  os.trigger('hand:pinchDrag', { phase: 'end', id: 'L' })
  os.trigger('hand:pinchDrag', { phase: 'move', id: 'R' })
  os.trigger('hand:pinchDrag', { phase: 'end', id: 'R' })
  assert.deepEqual(log, ['move right', 'move left', 'end left', 'move right', 'end right'])
})

test('destroy: nothing is dispatched afterwards', () => {
  const os = mk({ a: ['key:Q'] })
  let n = 0
  os.command('a', () => { n++ })
  os.destroy(); os.destroy()
  assert.equal(os.key({ key: 'q', mods: NO }), false)
  assert.equal(os.run('a'), false)
  assert.equal(n, 0)
})

// ---- From a Gestures instance ----

const cfg: PressConfig = { tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14 }
function rig(layer: BindingsLayer, o: CommandsOptions = {}, priority?: number) {
  let now = 0
  let id = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const g = createGestures({
    config: cfg, now: () => now,
    setTimer: (fn, ms) => { const h = ++id; timers.set(h, { at: now + ms, fn }); return h },
    clearTimer: (h) => { timers.delete(h as number) },
    ticker: () => () => {},
  })
  const os = createCommands({
    gestures: g, bindings: resolveBindings(layer), mac: false, now: () => now, scale: () => 1000, ticker: () => () => {},
    ...(priority === undefined ? {} : { priority }), ...o,
  })
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  return { g, os, advance }
}
const down = (g: ReturnType<typeof createGestures>, o: Record<string, unknown> = {}) =>
  g.pointerDown({ pointerId: 1, kind: 'mouse', button: 'left', x: 100, y: 100, mods: NO, ...o } as never)
const move = (g: ReturnType<typeof createGestures>, x: number, y: number, o: Record<string, unknown> = {}) =>
  g.pointerMove({ pointerId: 1, x, y, mods: NO, ...o } as never)
const up = (g: ReturnType<typeof createGestures>, x = 100, y = 100, o: Record<string, unknown> = {}) =>
  g.pointerUp({ pointerId: 1, x, y, mods: NO, ...o } as never)

test('gestures: tap, rightClick, hold and the pen counts as touch', () => {
  const r = rig({ sel: ['mouse:tap'], menu: ['mouse:rightClick', 'touch:hold'], pen: ['touch:tap'] })
  const log: string[] = []
  for (const n of ['sel', 'menu', 'pen']) r.os.command(n, (e) => { log.push(`${n} ${e.trigger} ${e.source} ${e.at?.x},${e.at?.y} ${e.gesture?.type}`) })
  down(r.g); r.advance(50); up(r.g)
  down(r.g, { button: 'right' }); r.advance(50); up(r.g)
  down(r.g, { kind: 'touch' }); r.advance(400); up(r.g)
  down(r.g, { kind: 'pen' }); r.advance(50); up(r.g)
  assert.deepEqual(log, [
    'sel mouse:tap mouse 100,100 tap',
    'menu mouse:rightClick mouse 100,100 tap',
    'menu touch:hold touch 100,100 hold',
    'pen touch:tap touch 100,100 tap',
  ])
  r.os.destroy()
})

test('gestures: Ctrl+click as right is the adapter work; mods are passed through', () => {
  const r = rig({ menu: ['mouse:rightClick'], sel: ['mouse:Shift+tap'] })
  const log: string[] = []
  r.os.command('menu', (e) => { log.push(`menu ${e.mods.ctrl}`) })
  r.os.command('sel', (e) => { log.push(`sel ${e.mods.shift}`) })
  // what dom.ts sends for ctrl+click on a Mac: button right, ctrl stays true
  down(r.g, { button: 'right', mods: { ...NO, ctrl: true } }); up(r.g, 100, 100, { mods: { ...NO, ctrl: true } })
  down(r.g, { mods: { ...NO, shift: true } }); up(r.g, 100, 100, { mods: { ...NO, shift: true } })
  down(r.g); up(r.g)
  assert.deepEqual(log, ['menu true', 'sel true'])
})

test('gestures: Shift + right click: Shift is listed or ignored, never required by a plain binding', () => {
  const r = rig({ menu: ['mouse:rightClick'], alt: ['mouse:Shift+rightClick'] })
  const log: string[] = []
  r.os.command('menu', () => { log.push('menu') })
  r.os.command('alt', () => { log.push('alt') })
  const shift = { ...NO, shift: true }
  down(r.g, { button: 'right' }); up(r.g)
  down(r.g, { button: 'right', mods: shift }); up(r.g, 100, 100, { mods: shift })
  // documented: a binding needs the modifiers it lists, extra ones do not block it (the more specific binding wins)
  assert.deepEqual(log, ['menu', 'alt'])
  r.os.destroy()
})

test('gestures: touch2:tap comes from multiTap with that finger count', () => {
  const r = rig({ menu: ['touch2:tap'], undo: ['touch3:tap'] })
  const log: string[] = []
  r.os.command('menu', (e) => { log.push(`menu ${e.trigger} ${e.at?.x}`) })
  r.os.command('undo', (e) => { log.push(`undo ${e.gesture?.fingers}`) })
  const f = (id: number, x: number) => ({ pointerId: id, kind: 'touch', button: 'left', x, y: 50, mods: NO } as never)
  r.g.pointerDown(f(1, 100)); r.g.pointerDown(f(2, 200)); r.advance(100)
  r.g.pointerUp({ pointerId: 1, x: 100, y: 50, mods: NO }); r.g.pointerUp({ pointerId: 2, x: 200, y: 50, mods: NO })
  r.g.pointerDown(f(1, 100)); r.g.pointerDown(f(2, 200)); r.g.pointerDown(f(3, 300)); r.advance(100)
  for (const i of [1, 2, 3]) r.g.pointerUp({ pointerId: i, x: 0, y: 50, mods: NO })
  assert.deepEqual(log, ['menu touch2:tap 150', 'undo 3'])
})

test('gestures: touch2:drag comes from multiDrag with that finger count, start to end', () => {
  const r = rig({ switcher: ['touch2:drag'], other: ['touch3:drag'] })
  const log: string[] = []
  r.os.command('switcher', {
    start(e) { log.push(`start ${e.trigger} ${e.at?.y}`); return true },
    move(e) { log.push(`move ${e.gesture?.dy}`) },
    end(e) { log.push(`end ${e.cancelled}`) },
  })
  r.os.command('other', { start() { log.push('three'); return true } })
  const f = (id: number, x: number, y: number) => ({ pointerId: id, kind: 'touch', button: 'left', x, y, mods: NO } as never)
  r.g.pointerDown(f(1, 100, 300)); r.g.pointerDown(f(2, 200, 300))
  for (const y of [280, 200]) { r.g.pointerMove({ pointerId: 1, x: 100, y, mods: NO }); r.g.pointerMove({ pointerId: 2, x: 200, y, mods: NO }) }
  r.g.pointerUp({ pointerId: 1, x: 100, y: 200, mods: NO }); r.g.pointerUp({ pointerId: 2, x: 200, y: 200, mods: NO })
  assert.deepEqual(log, ['start touch2:drag 280', 'move -60', 'move -100', 'end false'])
})

test('gestures: drag ownership, move and end reach the command; cancelled is passed', () => {
  const r = rig({ orbit: ['mouse:drag'], pan: ['mouse:Shift+drag', 'mouse:middleDrag'] })
  const log: string[] = []
  r.os.command('orbit', {
    start(e) { log.push(`orbit start ${e.at?.x}`); return true },
    move(e) { log.push(`orbit move ${e.at?.x} ${e.gesture?.dx}`) },
    end(e) { log.push(`orbit end ${e.cancelled}`) },
  })
  r.os.command('pan', { start() { log.push('pan start') }, end(e) { log.push(`pan end ${e.cancelled}`) } })
  down(r.g); move(r.g, 120, 100); move(r.g, 150, 100); up(r.g, 150, 100)
  assert.equal(r.g.busy, false)
  down(r.g); move(r.g, 120, 100)
  assert.equal(r.g.busy, true)
  assert.equal(r.g.active.owner, 'commands')
  r.g.cancel('escape')
  down(r.g, { mods: { ...NO, shift: true } }); move(r.g, 130, 100, { mods: { ...NO, shift: true } }); up(r.g, 130, 100)
  down(r.g, { button: 'middle' }); move(r.g, 130, 100); up(r.g, 130, 100)
  assert.deepEqual(log, [
    'orbit start 120', 'orbit move 150 50', 'orbit end false',
    'orbit start 120', 'orbit end true',
    'pan start', 'pan end false',
    'pan start', 'pan end false',
  ])
})

test('gestures: a drag nobody takes leaves the gesture to lower-priority raw handlers', () => {
  const r = rig({ orbit: ['mouse:drag'] })
  r.os.command('orbit', { start: () => false })
  const raw: string[] = []
  r.g.on('drag', (e) => { raw.push(`${e.phase}`); return e.phase === 'start' }, { priority: -5 })
  down(r.g); move(r.g, 130, 100); move(r.g, 140, 100); up(r.g, 140, 100)
  assert.deepEqual(raw, ['start', 'move', 'end'])   // the first move past the tolerance is the start
})

test('gestures: raw handlers of higher priority still win; ours is priority 0 by default and configurable', () => {
  const r = rig({ sel: ['mouse:tap'] })
  let n = 0
  r.os.command('sel', () => { n++ })
  const raw = r.g.on('tap', () => true, { priority: 10 })
  down(r.g); up(r.g)
  assert.equal(n, 0)
  raw()
  down(r.g); up(r.g)
  assert.equal(n, 1)
  assert.deepEqual(r.g.describe().filter((d) => d.id === 'commands').map((d) => `${d.type}:${d.priority}`).sort(),
    ['doubleTap:0', 'drag:0', 'hold:0', 'holdDrag:0', 'multiDrag:0', 'multiTap:0', 'tap:0'])
  const r2 = rig({ sel: ['mouse:tap'] }, {}, 20)
  let m = 0
  r2.os.command('sel', () => { m++ })
  r2.g.on('tap', () => true, { priority: 10 })
  down(r2.g); up(r2.g)
  assert.equal(m, 1)
})

test('gestures: doubleTap falls back to tap; holdDrag never falls back to drag', () => {
  const r = rig({ sel: ['mouse:tap'], zoom: ['mouse:doubleTap'], move: ['mouse:drag'], rsel: ['mouse:rightClick'] })
  const log: string[] = []
  r.os.command('sel', (e) => { log.push(`sel ${e.gesture?.type}`) })
  r.os.command('move', { start() { log.push('move start'); return true } })
  r.os.command('rsel', () => { log.push('rsel') })
  down(r.g); up(r.g); r.advance(100)
  down(r.g); up(r.g)                                   // second tap = doubleTap, nobody bound: tap
  assert.deepEqual(log, ['sel tap', 'sel doubleTap'])
  r.advance(1000)
  log.length = 0
  r.os.command('zoom', () => { log.push('zoom') })
  down(r.g); up(r.g); r.advance(100); down(r.g); up(r.g)
  assert.deepEqual(log, ['sel tap', 'zoom'])
  // right button: rightDoubleTap falls back to rightClick
  r.advance(1000); log.length = 0
  down(r.g, { button: 'right' }); up(r.g); r.advance(100); down(r.g, { button: 'right' }); up(r.g)
  assert.deepEqual(log, ['rsel', 'rsel'])
  // holdDrag: bound only to `drag`, the held press does not start it
  r.advance(1000); log.length = 0
  down(r.g); r.advance(400); move(r.g, 150, 100); up(r.g, 150, 100)
  assert.deepEqual(log, [])
  down(r.g); move(r.g, 150, 100); up(r.g, 150, 100)
  assert.deepEqual(log, ['move start'])
})

test('gestures: pointer measures x and y (up positive, scaled), used by values', () => {
  let v = 0
  const r = rig({ zoom: [{ trigger: 'mouse:drag', map: 'y', gain: 2 }] }, { scale: () => 500, ticker: (cb) => { frames.push(cb); return () => {} } })
  const frames: ((t: number) => void)[] = []
  r.os.value('zoom', { range: [0, 10], get: () => v, set: (n) => { v = n } })
  down(r.g, { y: 300 }); move(r.g, 100, 280); move(r.g, 100, 250)
  frames.splice(0).forEach((f) => f(0))
  // the drag starts at the first move past the tolerance (y 280); then 30 px up = 0.06 units, gain 2
  assert.ok(Math.abs(v - 0.12) < 1e-9)
  up(r.g, 100, 250)
})

test('gestures: destroy unregisters the handlers', () => {
  const r = rig({ sel: ['mouse:tap'] })
  let n = 0
  r.os.command('sel', () => { n++ })
  r.os.destroy()
  assert.deepEqual(r.g.describe().filter((d) => d.id === 'commands'), [])
  down(r.g); up(r.g)
  assert.equal(n, 0)
})

test('gestures: implicit layout tap through trigger() does not touch the gestures layer', () => {
  const r = rig({})
  let n = 0
  r.os.command('undo', () => { n++ })
  assert.equal(r.os.trigger('undo:tap'), true)
  assert.equal(n, 1)
})

test('fallback: yields to the app command silently and comes back when it goes away', () => {
  const os = createCommands()
  const warn = console.warn
  const warned: unknown[] = []
  console.warn = (...a: unknown[]) => { warned.push(a) }
  try {
    const calls: string[] = []
    os.command('layers', () => { calls.push('fallback') }, { fallback: true })
    const off = os.command('layers', () => { calls.push('app') })
    os.run('layers')
    off()
    os.run('layers')
    os.command('layers', () => { calls.push('app2') })
    os.command('layers', () => { calls.push('late fallback') }, { fallback: true })
    os.run('layers')
    assert.deepEqual(calls, ['app', 'fallback', 'app2'])
    assert.equal(warned.length, 0)
  } finally { console.warn = warn }
})

// ---- bindings in either form ----

const lax = (o: unknown) => o as BindingsLayer
test('bindings: the layer form, without resolveBindings', () => {
  const os = createCommands({ bindings: { undo: ['key:mod+z'], zoom: [{ trigger: 'wire:wheel', when: 'canZoom' }], save: null }, mac: false, state: () => ({ canZoom: true }) })
  const seen: string[] = []
  for (const n of ['undo', 'zoom', 'save']) os.command(n, (e) => { seen.push(`${n} ${e.trigger}`) })
  assert.equal(os.trigger('key:Mod+Z'), true)
  assert.equal(os.trigger('wire:wheel'), true)
  assert.deepEqual(seen, ['undo key:Mod+Z', 'zoom wire:wheel'])
  assert.deepEqual(os.describe().map((d) => [d.name, d.triggers]), [['save', []], ['undo', ['key:Mod+Z']], ['zoom', ['wire:wheel']]])
})

test('bindings: the resolved form and a mixed object', () => {
  const os = createCommands({
    bindings: { ...resolveBindings({ a: ['mouse:tap'] }), b: ['mouse:rightClick', { trigger: 'key:B' }], c: [{ trigger: 'key:C' }] },
  })
  const seen: string[] = []
  for (const n of ['a', 'b', 'c']) os.command(n, () => { seen.push(n) })
  for (const t of ['mouse:tap', 'mouse:rightClick', 'key:B', 'key:C']) assert.equal(os.trigger(t), true)
  assert.deepEqual(seen, ['a', 'b', 'b', 'c'])
})

// An entry whose `trigger` counts its reads: resolving reads it, comparing the object with the last one does not.
const countedEntry = (trigger: string) => {
  const entry = { reads: 0 } as { reads: number; trigger: string }
  Object.defineProperty(entry, 'trigger', { enumerable: true, get: () => { entry.reads++; return trigger } })
  return entry
}

test('bindings: an unchanged object is not resolved again', () => {
  const entry = countedEntry('key:A')
  const os = createCommands({ bindings: lax({ a: [entry] }) })
  os.command('a', () => {})
  assert.equal(os.trigger('key:A'), true)
  const after = entry.reads
  os.trigger('key:A'); os.trigger('key:A'); os.describe()
  assert.equal(entry.reads, after)
})

test('bindings: a function is read at each dispatch, the same object is not resolved again', () => {
  const first = countedEntry('key:A')
  const second = countedEntry('key:B')
  let current = lax({ a: [first] })
  let calls = 0
  const os = createCommands({ bindings: () => { calls++; return current } })
  os.command('a', () => {})
  assert.equal(os.trigger('key:A'), true)
  const after = first.reads
  assert.equal(os.trigger('key:A'), true)
  assert.equal(calls, 2)
  assert.equal(first.reads, after)
  current = lax({ a: [second] })
  assert.equal(os.trigger('key:A'), false)
  assert.equal(os.trigger('key:B'), true)
})

test('bindings: an object edited in place is read again', () => {
  const layer: Record<string, (string | { trigger: string; when?: string })[] | null> = { a: ['key:A'] }
  const os = createCommands({ bindings: layer, state: () => ({ never: false }) })
  for (const n of ['a', 'b']) os.command(n, () => {})
  assert.equal(os.trigger('key:A'), true)
  layer.a!.push('key:K')                           // an entry added to a list
  assert.equal(os.trigger('key:K'), true)
  layer.a![0] = 'key:Z'                            // an entry replaced
  assert.equal(os.trigger('key:A'), false)
  assert.equal(os.trigger('key:Z'), true)
  layer.b = ['key:B']                              // a command added
  assert.equal(os.trigger('key:B'), true)
  delete layer.a                                   // a command removed
  assert.equal(os.trigger('key:Z'), false)
  layer.b = null                                   // unbound
  assert.equal(os.trigger('key:B'), false)
  const entry = { trigger: 'key:E' } as { trigger: string; when?: string }
  layer.b = [entry]
  assert.equal(os.trigger('key:E'), true)
  entry.when = 'never'                             // a field changed inside an entry: not seen, replace the entry
  assert.equal(os.trigger('key:E'), true)
  layer.b = [{ ...entry }]
  assert.equal(os.trigger('key:E'), false)
})

test('bindings: null unbinds, without a warning', () => {
  const q = quiet()
  try {
    const os = createCommands({ bindings: { a: null } })
    os.command('a', () => {})
    assert.equal(os.trigger('key:A'), false)
    assert.deepEqual(q.seen.warn, [])
  } finally { q.restore() }
})

const BAD: [string, unknown, RegExp][] = [
  ['a trigger that does not parse', 'nonsense', /bindings\.a\[0\]: malformed trigger "nonsense"/],
  ['a key trigger without a key', 'key:', /bindings\.a\[0\]/],
  ['an entry that is a number', 42, /bindings\.a\[0\] must be a trigger string or an object/],
  ['a null entry', null, /bindings\.a\[0\] must be a trigger string or an object/],
  ['an object without trigger', { when: 'x' }, /bindings\.a\[0\] has no trigger string/],
  ['a bad when', { trigger: 'key:A', when: { x: true } }, /bindings\.a\[0\]\.when must be/],
]
for (const [title, entry, message] of BAD) {
  test(`bindings: ${title} is skipped and warned about once`, () => {
    const q = quiet()
    try {
      // a new object at each read: resolved again, warned about once
      const os = createCommands({ bindings: () => lax({ a: [entry, 'key:K'], b: ['key:B'] }) })
      let a = 0, b = 0
      os.command('a', () => { a++ })
      os.command('b', () => { b++ })
      assert.equal(os.trigger('key:A'), false)
      assert.equal(os.trigger('key:K'), true)
      assert.equal(os.trigger('key:B'), true)
      os.describe()
      assert.deepEqual([a, b], [1, 1])
      assert.equal(q.seen.warn.length, 1)
      assert.match(String(q.seen.warn[0][0]), message)
      assert.match(String(q.seen.warn[0][0]), /^gesture-os: .*; ignored$/)
    } finally { q.restore() }
  })
}

test('bindings: a list that is no list, a whole value that is no object, an entry that throws', () => {
  const q = quiet()
  try {
    const os = createCommands({ bindings: lax({ a: 'key:A', b: ['key:B'] }) })
    os.command('a', () => {})
    os.command('b', () => {})
    assert.equal(os.trigger('key:A'), false)
    assert.equal(os.trigger('key:B'), true)
    assert.equal(q.seen.warn.length, 1)
    assert.match(String(q.seen.warn[0][0]), /bindings\.a must be a list/)

    const whole = createCommands({ bindings: lax('key:A') })
    assert.equal(whole.trigger('key:A'), false)
    assert.equal(whole.trigger('key:A'), false)
    assert.equal(q.seen.warn.length, 2)

    const hostile = { get trigger(): string { throw new Error('boom') } }
    const c = createCommands({ bindings: lax({ a: [hostile], b: ['key:B'] }) })
    c.command('b', () => {})
    assert.equal(c.trigger('key:B'), true)
  } finally { q.restore() }
})
