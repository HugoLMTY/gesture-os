import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import type { Commands, ValueEvent } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import type { BindingsLayer } from '../src/bindings.ts'

const NO = { shift: false, ctrl: false, alt: false, meta: false }

function rig(layer: BindingsLayer = {}, state: Record<string, unknown> = {}) {
  const os = createCommands({ bindings: resolveBindings(layer), mac: false, now: () => 0, state: () => state })
  const t = { on: false, sets: [] as boolean[], commits: [] as [boolean, boolean][], events: [] as ValueEvent[] }
  const c = { v: 'a', opts: ['a', 'b', 'c'], sets: [] as string[], commits: [] as [string, string][], events: [] as ValueEvent[] }
  const offT = os.toggle('grid', {
    get: () => t.on, label: 'Grid',
    set: (v, e) => { t.on = v; t.sets.push(v); t.events.push(e) },
    commit: (a, b) => { t.commits.push([a, b]) },
  })
  const offC = os.choice('mode', {
    options: () => c.opts, get: () => c.v,
    set: (v, e) => { c.v = v; c.sets.push(v); c.events.push(e) },
    commit: (a, b) => { c.commits.push([a, b]) },
  })
  return { os, t, c, offT, offC }
}

test('toggle: run flips, to sets, already there writes nothing, one commit per change', () => {
  const { os, t } = rig()
  assert.equal(os.run('grid'), true)
  assert.equal(t.on, true)
  assert.equal(os.run('grid', { to: true }), true)
  assert.deepEqual(t.sets, [true])
  assert.equal(os.run('grid', { to: false }), true)
  assert.equal(os.run('grid'), true)
  assert.deepEqual(t.commits, [[false, true], [true, false], [false, true]])
  assert.deepEqual(t.sets, [true, false, true])
})

test('toggle: the event carries the name, source, trigger and actor', () => {
  const { os, t } = rig()
  os.run('grid', { source: 'mcp', actor: 'u1' })
  assert.deepEqual(t.events[0], { value: 'grid', source: 'mcp', trigger: 'run', actor: 'u1' })
})

test('toggle: a discrete trigger flips it; key repeat is ignored unless the binding says repeat', () => {
  const { os, t } = rig({ grid: ['key:G', { trigger: 'key:H', repeat: true }] })
  assert.equal(os.key({ key: 'g', mods: NO }), true)
  assert.equal(t.on, true)
  assert.equal(os.key({ key: 'g', mods: NO, repeat: true }), false)
  assert.equal(t.on, true)
  os.key({ key: 'h', mods: NO, repeat: true })
  assert.equal(t.on, false)
})

test('toggle: a drag binding never grabs it, the next candidate is tried', () => {
  const calls: string[] = []
  const { os, t } = rig({ grid: [{ trigger: 'hands:spread', priority: 5 }], other: ['hands:spread'] })
  os.command('other', { start: () => { calls.push('start') }, move: () => {}, end: () => {} })
  assert.equal(os.trigger('hands:spread', { phase: 'start', measures: { y: 0 } }), true)
  assert.deepEqual(calls, ['start'])
  assert.equal(os.holder('grid'), null)
  assert.equal(t.sets.length, 0)
  os.trigger('hands:spread', { phase: 'end' })
  const alone = rig({ grid: ['hands:spread'] })
  assert.equal(alone.os.trigger('hands:spread', { phase: 'start', measures: { y: 0 } }), false)
})

test('toggle: a binding when gates it; so does the def when', () => {
  const st: Record<string, unknown> = { edit: false }
  const { os, t } = rig({ grid: [{ trigger: 'key:G', when: 'edit' }] }, st)
  assert.equal(os.key({ key: 'g', mods: NO }), false)
  st.edit = true
  assert.equal(os.key({ key: 'g', mods: NO }), true)
  const os2 = createCommands({ mac: false, state: () => ({}) })
  os2.toggle('x', { get: () => false, set: () => {}, when: 'nope' })
  assert.equal(os2.run('x'), false)
  assert.equal(t.on, true)
})

test('toggle: a set that throws is logged, no watcher is told, no commit', () => {
  const os = createCommands({ mac: false })
  const logged: unknown[] = []
  const q = console.error; console.error = (...a: unknown[]) => { logged.push(a) }
  try {
    let commits = 0
    os.toggle('x', { get: () => false, set: () => { throw new Error('boom') }, commit: () => { commits++ } })
    const told: boolean[] = []
    os.watch<boolean>('x', (v) => told.push(v))
    assert.equal(os.run('x'), false)
    assert.deepEqual(told, [])
    assert.equal(commits, 0)
    assert.equal(logged.length, 1)
  } finally { console.error = q }
})

test('toggle: a throwing commit or watcher does not break the library', () => {
  const os = createCommands({ mac: false })
  const q = console.error; console.error = () => {}
  try {
    let on = false
    os.toggle('x', { get: () => on, set: (v) => { on = v }, commit: () => { throw new Error('c') } })
    os.watch('x', () => { throw new Error('w') })
    assert.equal(os.run('x'), true)
    assert.equal(on, true)
  } finally { console.error = q }
})

test('choice: to sets, an unknown option is refused, same option writes nothing', () => {
  const { os, c } = rig()
  assert.equal(os.run('mode', { to: 'c' }), true)
  assert.equal(c.v, 'c')
  assert.equal(os.run('mode', { to: 'zzz' }), false)
  assert.equal(c.v, 'c')
  assert.equal(os.run('mode', { to: 'c' }), true)
  assert.deepEqual(c.sets, ['c'])
  assert.deepEqual(c.commits, [['a', 'c']])
})

test('choice: next wraps, by moves n steps both ways, wrapping', () => {
  const { os, c } = rig()
  os.run('mode'); assert.equal(c.v, 'b')
  os.run('mode'); os.run('mode'); assert.equal(c.v, 'a')
  os.run('mode', { by: 2 }); assert.equal(c.v, 'c')
  os.run('mode', { by: -1 }); assert.equal(c.v, 'b')
  os.run('mode', { by: -5 }); assert.equal(c.v, 'c')
  os.run('mode', { by: 3 }); assert.equal(c.v, 'c')
  assert.equal(c.sets.length, 6)   // by 3 is a full turn: nothing written
})

test('choice: a current value outside the options goes to the first option', () => {
  const { os, c } = rig()
  c.v = 'old'
  os.run('mode'); assert.equal(c.v, 'a')
  c.v = 'old'
  os.run('mode', { by: -1 }); assert.equal(c.v, 'c')
})

test('choice: a binding step moves n options; the key repeat rule is the one of values', () => {
  const { os, c } = rig({ mode: [{ trigger: 'key:M', step: 2 }, { trigger: 'key:N', repeat: false }] })
  os.key({ key: 'm', mods: NO }); assert.equal(c.v, 'c')
  os.key({ key: 'm', mods: NO, repeat: true }); assert.equal(c.v, 'b')   // step implies repeat
  os.key({ key: 'n', mods: NO }); assert.equal(c.v, 'c')
  os.key({ key: 'n', mods: NO, repeat: true }); assert.equal(c.v, 'c')
})

test('choice: options is read live and an empty list refuses', () => {
  const { os, c } = rig()
  c.opts = ['a', 'z']
  os.run('mode'); assert.equal(c.v, 'z')
  c.opts = []
  assert.equal(os.run('mode'), false)
  assert.equal(os.run('mode', { to: 'z' }), false)
})

test('choice: a drag binding does not take it', () => {
  const { os } = rig({ mode: ['hands:spread'] })
  assert.equal(os.trigger('hands:spread', { phase: 'start', measures: { y: 0 } }), false)
})

test('watch: every kind, typed; told after set, with the event', () => {
  const { os } = rig()
  const seen: unknown[] = []
  os.watch<boolean>('grid', (v, e) => seen.push(['grid', v, e.source]))
  os.watch<string>('mode', (v, e) => seen.push(['mode', v, e.trigger]))
  os.run('grid'); os.run('mode', { to: 'b', source: 'mcp' })
  assert.deepEqual(seen, [['grid', true, 'api'], ['mode', 'b', 'run']])
})

test("watch('*'): any change of any setting, after the setting's own watchers", () => {
  const { os } = rig()
  os.value('zoom', { range: [0, 10], get: () => 1, set: () => {} })
  const seen: string[] = []
  os.watch('*', (v, e) => seen.push(`*:${e.value}=${String(v)}`))
  os.watch('grid', () => seen.push('own'))
  os.run('grid'); os.run('mode'); os.run('zoom', { to: 4 })
  assert.deepEqual(seen, ['own', '*:grid=true', '*:mode=b', '*:zoom=4'])
})

test('get: returns the setting whatever its kind', () => {
  const { os, t, c } = rig()
  os.value('zoom', { range: [0, 10], get: () => 3, set: () => {} })
  t.on = true; c.v = 'b'
  assert.equal(os.get<boolean>('grid'), true)
  assert.equal(os.get<string>('mode'), 'b')
  assert.equal(os.get('zoom'), 3)
  assert.equal(os.get('nope'), undefined)
  os.command('cmd', () => {})
  assert.equal(os.get('cmd'), undefined)
})

test('notify: tells the watchers of a change made behind the back, once', () => {
  const { os, t, c } = rig()
  const seen: unknown[] = []
  os.watch<boolean>('grid', (v, e) => seen.push([v, e.source]))
  os.watch<string>('mode', (v) => seen.push(v))
  t.on = true; c.v = 'c'
  os.notify('grid'); os.notify('grid'); os.notify('mode', 'mcp')
  assert.deepEqual(seen, [[true, 'app'], 'c'])
})

test('describe: kind toggle / choice, a choice lists its options', () => {
  const { os } = rig({ grid: ['key:G'] })
  os.command('cmd', () => {})
  assert.deepEqual(os.describe(), [
    { name: 'cmd', kind: 'command', triggers: [] },
    { name: 'grid', kind: 'toggle', label: 'Grid', triggers: ['key:G'] },
    { name: 'mode', kind: 'choice', triggers: [], options: ['a', 'b', 'c'] },
  ])
})

test('snapshot / restore: round trip of the three kinds, plain JSON, source restore, no commit', () => {
  const a = rig()
  a.os.value('zoom', { range: [0, 10], get: () => 4, set: () => {} })
  a.t.on = true; a.c.v = 'c'
  const snap = JSON.parse(JSON.stringify(a.os.snapshot()))
  assert.deepEqual(snap, { values: { zoom: 4 }, toggles: { grid: true }, choices: { mode: 'c' } })
  const b = rig()
  let zoom = 0
  b.os.value('zoom', { range: [0, 10], get: () => zoom, set: (v) => { zoom = v } })
  const told: string[] = []
  b.os.watch('*', (_v, e) => told.push(`${e.value}:${e.source}`))
  b.os.restore(snap)
  assert.equal(b.t.on, true); assert.equal(b.c.v, 'c'); assert.equal(zoom, 4)
  assert.deepEqual(b.t.commits, []); assert.deepEqual(b.c.commits, [])
  assert.deepEqual(told.sort(), ['grid:restore', 'mode:restore', 'zoom:restore'])
})

test('restore: lenient with unknown names, wrong types, options outside the list, missing parts, held values', () => {
  const { os, t, c } = rig()
  let zoom = 1
  os.value('zoom', { range: [0, 10], get: () => zoom, set: (v) => { zoom = v } })
  os.restore({})
  os.restore({ toggles: { grid: 'yes', ghost: true } as never, choices: { mode: 'zzz', nope: 'a' }, values: { zoom: 'x' } as never })
  os.restore({ toggles: null, choices: 5, values: [] } as never)
  os.restore(null as never)
  assert.equal(t.on, false); assert.equal(c.v, 'a'); assert.equal(zoom, 1)
  os.restore({ toggles: { mode: true } as never, choices: { grid: 'a' } })   // wrong kind
  assert.equal(c.v, 'a'); assert.equal(t.on, false)
  const g = os.grab('zoom', 'hand')
  os.restore({ values: { zoom: 9 } })
  assert.equal(zoom, 1)
  g?.cancel()
  os.restore({ values: { zoom: 9 }, choices: { mode: 'b' } })
  assert.equal(zoom, 9); assert.equal(c.v, 'b')
})

test('snapshot: a setting whose get throws or answers the wrong type is left out', () => {
  const os = createCommands({ mac: false })
  const q = console.error; console.error = () => {}
  try {
    os.toggle('bad', { get: () => { throw new Error('x') }, set: () => {} })
    os.choice('bad2', { options: ['a'], get: () => 5 as never, set: () => {} })
    assert.deepEqual(os.snapshot(), { values: {}, toggles: {}, choices: {} })
    assert.equal(os.run('bad'), false)
  } finally { console.error = q }
})

test('names: the last registration replaces the previous one, across kinds, with a warning', () => {
  const os = createCommands({ mac: false })
  const warns: unknown[] = []
  const q = console.warn; console.warn = (...a: unknown[]) => { warns.push(a) }
  try {
    os.value('x', { range: [0, 1], get: () => 0, set: () => {} })
    os.toggle('x', { get: () => false, set: () => {} })
    assert.equal(warns.length, 1)
    assert.equal(os.describe()[0].kind, 'toggle')
    os.choice('x', { options: ['a'], get: () => 'a', set: () => {} })
    assert.equal(os.describe()[0].kind, 'choice')
    assert.deepEqual(os.snapshot(), { values: {}, toggles: {}, choices: { x: 'a' } })
  } finally { console.warn = q }
})

test('names: a fallback command stays quiet, yields to a toggle and comes back when it is removed', () => {
  const os = createCommands({ mac: false })
  const warns: unknown[] = []
  const q = console.warn; console.warn = (...a: unknown[]) => { warns.push(a) }
  try {
    const calls: string[] = []
    os.command('x', () => { calls.push('fb') }, { fallback: true })
    const off = os.toggle('x', { get: () => false, set: () => {} })
    assert.equal(warns.length, 0)
    assert.equal(os.describe()[0].kind, 'toggle')
    off()
    assert.equal(os.describe()[0].kind, 'command')
    os.run('x')
    assert.deepEqual(calls, ['fb'])
  } finally { console.warn = q }
})

test('unregister: the setting is gone, a stale unregister of a replaced one does nothing', () => {
  const { os, offT, offC } = rig()
  offT(); offC()
  assert.equal(os.run('grid'), false)
  assert.equal(os.get('mode'), undefined)
  assert.deepEqual(os.describe(), [])
  const os2 = createCommands({ mac: false })
  const off1 = os2.toggle('x', { get: () => false, set: () => {} })
  const q = console.warn; console.warn = () => {}
  os2.toggle('x', { get: () => true, set: () => {} })
  console.warn = q
  off1()
  assert.equal(os2.get('x'), true)
})

test('onSettings: told when a setting is registered or removed, not when it changes', () => {
  const os = createCommands({ mac: false })
  let n = 0
  const off = os.onSettings(() => { n++ })
  const un = os.toggle('x', { get: () => false, set: () => {} })
  assert.equal(n, 1)
  os.run('x'); assert.equal(n, 1)
  un(); assert.equal(n, 2)
  os.command('c', () => {}); assert.equal(n, 2)
  off()
  os.toggle('y', { get: () => false, set: () => {} })
  assert.equal(n, 2)
})

test('destroy: settings stop answering, the triggers do nothing', () => {
  const { os, t } = rig({ grid: ['key:G'] })
  os.destroy()
  assert.equal(os.run('grid'), false)
  assert.equal(os.key({ key: 'g', mods: NO }), false)
  assert.equal(t.on, false)
  assert.equal(os.get('grid'), undefined)
  assert.deepEqual(os.snapshot(), { values: {}, toggles: {}, choices: {} })
  os.restore({ toggles: { grid: true } })
  assert.equal(t.on, false)
  const o: Commands = os
  assert.equal(typeof o.toggle('z', { get: () => false, set: () => {} }), 'function')
})
