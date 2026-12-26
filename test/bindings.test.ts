import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkBindings, DEFAULT_BINDINGS, evalWhen, normalizeTrigger, parseTrigger, resolveBindings,
} from '../src/bindings.ts'
import { checkConfig, resolveConfig, DEFAULT_CONFIG } from '../src/config.ts'

test('normalizeTrigger: modifiers ordered and capitalised, keys named', () => {
  assert.equal(normalizeTrigger('  mouse:tap '), 'mouse:tap')
  assert.equal(normalizeTrigger('key:shift+mod+z'), 'key:Mod+Shift+Z')
  assert.equal(normalizeTrigger('key:Shift+Alt+Meta+Ctrl+Mod+a'), 'key:Mod+Ctrl+Meta+Alt+Shift+A')
  assert.equal(normalizeTrigger('key:e'), 'key:E')
  assert.equal(normalizeTrigger('key:Esc'), 'key:Escape')
  assert.equal(normalizeTrigger('key: '), 'key:Space')
  assert.equal(normalizeTrigger('key:Spacebar'), 'key:Space')
  assert.equal(normalizeTrigger('key:Del'), 'key:Delete')
  assert.equal(normalizeTrigger('key:Up'), 'key:ArrowUp')
  assert.equal(normalizeTrigger('key:left'), 'key:ArrowLeft')
  assert.equal(normalizeTrigger('key:f10'), 'key:F10')
  assert.equal(normalizeTrigger('key:shift+f10'), 'key:Shift+F10')
  assert.equal(normalizeTrigger('key:?'), 'key:?')
  assert.equal(normalizeTrigger('key:+'), 'key:+')
  assert.equal(normalizeTrigger('key:Mod++'), 'key:Mod++')
  assert.equal(normalizeTrigger('mouse:shift+drag'), 'mouse:Shift+drag')
  assert.equal(normalizeTrigger('mouse:Shift+Mod+rightDrag'), 'mouse:Mod+Shift+rightDrag')
  assert.equal(normalizeTrigger('touch2:tap'), 'touch2:tap')
  assert.equal(normalizeTrigger('undo:tap'), 'undo:tap')
  assert.equal(normalizeTrigger('offhand:fist+hand:pinch'), 'offhand:fist+hand:pinch')
  // mouse and touch gesture names are case-sensitive
  assert.equal(normalizeTrigger('mouse:Drag'), 'mouse:Drag')
})

test('normalizeTrigger: malformed is null', () => {
  for (const bad of ['', 'tap', ':tap', 'mouse:', 'key:', 'key:Shift+', 'key:Foo+E', 'mouse:Foo+drag', 'mouse:+drag', 'hand:  ', '  '])
    assert.equal(normalizeTrigger(bad), null, bad)
  assert.equal(normalizeTrigger(42 as unknown as string), null)
})

test('parseTrigger returns the parts', () => {
  assert.deepEqual(parseTrigger('mouse:shift+drag'), { origin: 'mouse', gesture: 'drag', mods: ['Shift'] })
  assert.deepEqual(parseTrigger('key:Mod+z'), { origin: 'key', gesture: 'Z', mods: ['Mod'], key: 'Z' })
  assert.deepEqual(parseTrigger('hands:spread'), { origin: 'hands', gesture: 'spread', mods: [] })
  assert.deepEqual(parseTrigger('offhand:fist+hand:pinch'), { origin: 'offhand', gesture: 'fist+hand:pinch', mods: [] })
  assert.equal(parseTrigger('nope'), null)
})

test('evalWhen: name, negation, name:value, lists', () => {
  const st = { focus: 'explode', busy: true, off: 0, n: 3 }
  assert.equal(evalWhen(undefined, st), true)
  assert.equal(evalWhen('busy', st), true)
  assert.equal(evalWhen('off', st), false)
  assert.equal(evalWhen('missing', st), false)
  assert.equal(evalWhen('!off', st), true)
  assert.equal(evalWhen('!busy', st), false)
  assert.equal(evalWhen('focus:explode', st), true)
  assert.equal(evalWhen('focus:other', st), false)
  assert.equal(evalWhen('!focus:other', st), true)
  assert.equal(evalWhen('!focus:explode', st), false)
  assert.equal(evalWhen('n:3', st), true)
  assert.equal(evalWhen(['busy', 'focus:explode'], st), true)
  assert.equal(evalWhen(['busy', 'focus:nope'], st), false)
  assert.equal(evalWhen([], st), true)
})

test('resolveBindings: strings become specs, triggers normalised, invalid dropped', () => {
  const b = resolveBindings({
    menu: ['mouse:rightClick', 'KEY:shift+f10' as string, 'broken', { trigger: 'touch:hold', when: 'a' }, 42 as never],
    explode: [{ trigger: 'key:e', step: 0.25, repeat: false, gain: 2, smooth: 100, map: 'distance', priority: 3 }],
  })
  assert.deepEqual(b.menu.map((s) => s.trigger), ['mouse:rightClick', 'key:Shift+F10', 'touch:hold'])
  assert.deepEqual(b.menu[2], { trigger: 'touch:hold', when: 'a' })
  assert.deepEqual(b.explode[0], { trigger: 'key:E', step: 0.25, repeat: false, gain: 2, smooth: 100, map: 'distance', priority: 3 })
})

test('resolveBindings: invalid fields are dropped, the entry stays', () => {
  const b = resolveBindings({ a: [{ trigger: 'key:E', gain: NaN, step: 0, smooth: -1, bogus: 1 } as never] })
  assert.deepEqual(b.a, [{ trigger: 'key:E' }])
})

/** What was written to console.warn while `fn` ran. */
const warnings = (fn: () => void): string[] => {
  const real = console.warn
  const seen: string[] = []
  console.warn = (...a: unknown[]) => { seen.push(a.join(' ')) }
  try { fn() } finally { console.warn = real }
  return seen
}

test('resolveBindings: an entry with an unreadable when is skipped and warned about once, never kept without its condition', () => {
  const layer = { paint: ['key:P', { trigger: 'mouse:tap', when: 3 } as never] }
  let b = resolveBindings()
  const seen = warnings(() => { b = resolveBindings(layer); resolveBindings(layer) })
  assert.deepEqual(b.paint, [{ trigger: 'key:P' }])
  assert.equal(seen.length, 1)
  assert.match(seen[0], /^gesture-os: bindings\.paint\[1\]\.when must be a string or a list of strings; ignored$/)
})

test('resolveBindings: a list with nothing readable in it leaves the lower layer, and warns', () => {
  const app = { save: ['key:Mod+S'] }
  let b = resolveBindings()
  const seen = warnings(() => { b = resolveBindings(app, { save: ['broken', 42 as never], extra: ['nope'] }) })
  assert.deepEqual(b, { save: [{ trigger: 'key:Mod+S' }] })
  assert.equal(seen.length, 3)
  assert.match(seen[0], /bindings\.save\[0\]: malformed trigger "broken".*; ignored$/)
})

test('resolveBindings: a later layer replaces the whole list of a name; null and [] unbind', () => {
  const app = { menu: ['mouse:rightClick', 'touch:hold'], undo: ['key:Mod+Z'], zoom: ['key:Z'] }
  const user = { menu: ['key:M'], undo: null, zoom: [] as string[], extra: ['key:X'] }
  const b = resolveBindings(app, null, undefined, user)
  assert.deepEqual(b.menu.map((s) => s.trigger), ['key:M'])
  assert.equal('undo' in b, false)
  assert.equal('zoom' in b, false)
  assert.deepEqual(b.extra.map((s) => s.trigger), ['key:X'])
  // a layer that is not a list leaves the lower layer alone
  assert.deepEqual(resolveBindings(app, { menu: 'x' as never }).menu.length, 2)
  // names keep their place when replaced
  assert.deepEqual(Object.keys(resolveBindings(app, { menu: ['key:M'] })), ['menu', 'undo', 'zoom'])
})

test('resolveBindings: fresh objects, never throws', () => {
  const layer = { a: [{ trigger: 'key:A', when: ['x'] }] }
  const b = resolveBindings(layer)
  assert.notEqual(b.a[0], layer.a[0])
  assert.notEqual(b.a[0].when, layer.a[0].when)
  assert.deepEqual(resolveBindings(null, undefined, 3 as never, [] as never), {})
  assert.deepEqual(DEFAULT_BINDINGS, {})
  assert.deepEqual(resolveBindings(), {})
})

test('checkBindings: clean layers give []', () => {
  assert.deepEqual(checkBindings({
    menu: ['mouse:rightClick', 'touch:hold', 'touch2:tap', 'hand:fist', 'key:Shift+F10'],
    explode: [{ trigger: 'hands:spread', map: 'distance', gain: 1.25 }, { trigger: 'key:E', step: 0.25 }],
    undo: null,
  }), [])
  assert.deepEqual(checkBindings(undefined), [])
  assert.deepEqual(checkBindings({}), [])
})

test('checkBindings: every kind of warning', () => {
  const has = (layer: unknown, re: RegExp) => {
    const w = checkBindings(layer)
    assert.ok(w.some((m) => re.test(m)), `${JSON.stringify(layer)} -> ${JSON.stringify(w)}`)
    assert.ok(w.every((m) => m.startsWith('bindings.') || m.startsWith('bindings ')), w.join('|'))
  }
  has(5, /must be an object/)
  has([], /must be an object/)
  has({ a: 'mouse:tap' }, /bindings\.a must be a list/)
  has({ a: [3] }, /bindings\.a\[0\] must be a trigger string or an object/)
  has({ a: [{}] }, /no trigger/)
  has({ a: ['nonsense'] }, /malformed trigger "nonsense"/)
  has({ a: ['key:Shift+'] }, /has no key/)
  has({ a: ['key:'] }, /has no key/)
  has({ a: ['mouse:swipe'] }, /unknown gesture "swipe" for "mouse"/)
  has({ a: ['touch:rightClick'] }, /unknown gesture "rightClick" for "touch"/)
  has({ a: ['touch2:hold'] }, /unknown gesture "hold" for "touch2" \(tap, drag\)/)
  assert.deepEqual(checkBindings({ a: ['touch2:drag', 'touch3:tap'] }), [])
  has({ a: [{ trigger: 'key:E', nope: 1 }] }, /unknown field "nope"/)
  has({ a: [{ trigger: 'key:E', gain: Infinity }] }, /gain must be a finite number/)
  has({ a: [{ trigger: 'key:E', smooth: -5 }] }, /smooth must be a finite number >= 0/)
  has({ a: [{ trigger: 'key:E', smooth: 'x' }] }, /smooth/)
  has({ a: [{ trigger: 'key:E', step: 0 }] }, /step must be a finite number other than 0/)
  has({ a: [{ trigger: 'key:E', step: NaN }] }, /step/)
  has({ a: [{ trigger: 'key:E', when: 5 }] }, /when must be a string or a list of strings/)
  has({ a: [{ trigger: 'key:E', when: [1] }] }, /when must be/)
  has({ a: [{ trigger: 'key:E', priority: 'hi' }] }, /priority/)
  has({ a: [{ trigger: 'key:E', repeat: 'yes' }] }, /repeat/)
})

test('checkBindings: duplicates name both, unless a `when` separates them', () => {
  const w = checkBindings({ a: ['mouse:tap'], b: ['mouse:tap'] })
  assert.equal(w.length, 1)
  assert.match(w[0], /bindings\.a\[0\].*bindings\.b\[0\].*"mouse:tap" is bound twice/)
  // twice for one name
  assert.equal(checkBindings({ a: ['mouse:tap', 'mouse:tap'] }).length, 1)
  // spelling differences are the same canonical trigger
  assert.equal(checkBindings({ a: ['key:shift+mod+z'], b: ['key:Mod+Shift+Z'] }).length, 1)
  assert.equal(checkBindings({ a: ['key:Mod+Z'], b: ['key:Mod+Y'] }).length, 0)
  // a `when` on either side separates them
  assert.equal(checkBindings({ a: [{ trigger: 'key:E', when: 'x' }], b: [{ trigger: 'key:E', when: '!x' }] }).length, 0)
  assert.equal(checkBindings({ a: [{ trigger: 'key:E', when: 'x' }], b: ['key:E'] }).length, 0)
  // a key declared for two names
  assert.match(checkBindings({ undo: ['key:Mod+Z'], redo: ['key:Mod+Z'] })[0], /bindings\.undo\[0\].*bindings\.redo\[0\]/)
  // three uses = three pairs
  assert.equal(checkBindings({ a: ['key:Q'], b: ['key:Q'], c: ['key:Q'] }).length, 3)
})

test('config: bindings key is accepted, checked with the bindings. prefix and ignored by resolveConfig', () => {
  assert.deepEqual(checkConfig({ press: { tapPx: 5 }, bindings: { menu: ['mouse:rightClick'] } }), [])
  const w = checkConfig({ bindings: { menu: ['mouse:swipe'] } })
  assert.equal(w.length, 1)
  assert.match(w[0], /^bindings\.menu\[0\]/)
  assert.match(checkConfig({ bindings: 'x' })[0], /bindings/)
  assert.match(checkConfig({ bindings: null })[0], /bindings/)
  assert.deepEqual(resolveConfig({ bindings: { a: ['key:A'] } } as never), DEFAULT_CONFIG)
})
