import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLayout, LayoutError, parseLayout } from '../src/layout/index.ts'

const item = (over: Record<string, unknown> = {}) => ({ type: 'action', icon: 'undo-2', label: 'Undo', ...over })
const mk = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['a', '|', 'b'] } },
  items: { a: item(), b: item({ type: 'toggle', icon: 'eye' }) },
  ...over,
})
const errors = (json: unknown, o = {}) => checkLayout(json, o).errors
const warnings = (json: unknown, o = {}) => checkLayout(json, o).warnings
const has = (list: string[], text: string) => list.some((m) => m.includes(text))

test('a valid layout has no error and no warning, and parses with its defaults', () => {
  assert.deepEqual(checkLayout(mk()), { errors: [], warnings: [] })
  const spec = parseLayout(mk())
  assert.equal(spec.narrow, 600)
  assert.deepEqual(spec.modes, {})
  assert.deepEqual(spec.zones.bottom.items, ['a', '|', 'b'])
})

test('not an object, wrong version, bad zones / items / narrow', () => {
  assert.ok(has(errors(null), 'must be an object'))
  assert.ok(has(errors([]), 'must be an object'))
  assert.ok(has(errors('x'), 'must be an object'))
  assert.ok(has(errors(mk({ version: 2 })), 'version'))
  assert.ok(has(errors({ ...mk(), version: undefined }), 'version'))
  assert.ok(has(errors(mk({ zones: [] })), 'zones'))
  assert.ok(has(errors(mk({ items: 3 })), 'items'))
  assert.ok(has(errors(mk({ narrow: 0 })), 'narrow'))
  assert.ok(has(errors(mk({ narrow: 'x' })), 'narrow'))
  assert.equal(parseLayout(mk({ narrow: 700 })).narrow, 700)
})

test('unknown zone kind and item type, with the path', () => {
  const bad = mk({ zones: { bottom: { kind: 'tabbar', items: [] } } })
  assert.ok(has(errors(bad), 'zones.bottom.kind'))
  const bad2 = mk({ items: { a: item({ type: 'slider' }), b: item() } })
  assert.ok(has(errors(bad2), 'items.a.type'))
  assert.ok(has(errors(mk({ zones: { bottom: 3 } })), 'zones.bottom'))
  assert.ok(has(errors(mk({ items: { a: 3, b: item() } })), 'items.a'))
})

test('an item placed but not defined', () => {
  const e = errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', 'zzz', ['b', 'yyy']] } } }))
  assert.ok(has(e, 'zones.bottom.items[1]: item "zzz" is not defined'))
  assert.ok(has(e, 'zones.bottom.items[2][1]: item "yyy" is not defined'))
  assert.ok(has(errors(mk({ modes: { m: { bottom: ['nope'] } } })), 'modes.m.bottom[0]: item "nope" is not defined'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', 'b'], narrow: { items: ['q'] } } } })), 'narrow.items[0]'))
})

test('an item placed twice in the same mode, counting every zone and the mode lists', () => {
  const two = mk({ zones: { bottom: { kind: 'dock', items: ['a', 'b'] }, right: { kind: 'rail', items: ['a'] } } })
  assert.ok(has(errors(two), 'item "a" is placed twice in the base layout (zones "bottom" and "right")'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', 'b', 'a'] } } })), 'twice in the same zone'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', ['b', 'a']] } } })), 'placed twice'))
  // a mode's list replaces the zone's: the duplicate is only in the mode
  const inMode = mk({
    zones: { bottom: { kind: 'dock', items: ['a'] }, right: { kind: 'rail', items: ['b'] } },
    modes: { m: { right: ['a', 'b'] } },
  })
  const e = errors(inMode)
  assert.ok(has(e, 'mode "m"'))
  assert.ok(!has(e, 'base layout'))
  // ... and replacing both zones removes it
  const fine = mk({
    zones: { bottom: { kind: 'dock', items: ['a'] }, right: { kind: 'rail', items: ['b'] } },
    modes: { m: { bottom: ['b'], right: ['a'] } },
  })
  assert.deepEqual(errors(fine), [])
  // narrow lists count too
  const narrow = mk({
    zones: { bottom: { kind: 'dock', items: ['a'], narrow: { items: ['a', 'b'] } }, right: { kind: 'rail', items: ['b'] } },
  })
  assert.ok(has(errors(narrow), 'narrow'))
})

test('bad ids (zones, items, modes), reserved names', () => {
  assert.ok(has(errors(mk({ items: { '1a': item(), b: item() } })), 'items.1a'))
  assert.ok(has(errors(mk({ items: { 'a b': item(), b: item() } })), 'valid id'))
  assert.ok(has(errors(mk({ items: { key: item(), b: item() } })), 'reserved'))
  assert.ok(has(errors(mk({ items: { Hand: item(), b: item() } })), 'reserved'))
  assert.ok(has(errors(mk({ items: { layout: item(), b: item() } })), 'reserved'))
  assert.ok(has(errors(mk({ zones: { mouse: { kind: 'dock', items: [] } } })), 'zones.mouse'))
  assert.ok(has(errors(mk({ modes: { touch2: {} } })), 'modes.touch2'))
  assert.deepEqual(errors(mk({ items: { 'a.b-c_1': item(), b: item() }, zones: { bottom: { kind: 'dock', items: ['a.b-c_1', 'b'] } } })), [])
})

test('icons: kebab-case Lucide names', () => {
  for (const icon of ['Undo2', 'undo_2', 'undo-', '-undo', '', 3, undefined]) {
    assert.ok(has(errors(mk({ items: { a: item({ icon }), b: item() } })), 'items.a.icon'), String(icon))
  }
  assert.ok(has(errors(mk({ items: { a: item({ activeIcon: 'Eye' }), b: item() } })), 'items.a.activeIcon'))
  assert.deepEqual(errors(mk({ items: { a: item({ icon: 'square-dashed-mouse-pointer', activeIcon: 'layers-2' }), b: item() } })), [])
})

test('labels: a string or one per language', () => {
  assert.ok(has(errors(mk({ items: { a: item({ label: undefined }), b: item() } })), 'items.a.label: is required'))
  assert.ok(has(errors(mk({ items: { a: item({ label: '' }), b: item() } })), 'items.a.label'))
  assert.ok(has(errors(mk({ items: { a: item({ label: {} }), b: item() } })), 'items.a.label'))
  assert.ok(has(errors(mk({ items: { a: item({ label: { fr: 3 } }), b: item() } })), 'items.a.label'))
  assert.ok(has(errors(mk({ items: { a: item({ title: 3 }), b: item() } })), 'items.a.title'))
  assert.deepEqual(errors(mk({ items: { a: item({ label: { fr: 'Annuler', en: 'Undo' }, title: 'x', activeLabel: { fr: 'ok' } }), b: item() } })), [])
})

test('keys: normalizeKey syntax, canonical in the spec', () => {
  assert.ok(has(errors(mk({ items: { a: item({ key: '' }), b: item() } })), 'items.a.key'))
  assert.ok(has(errors(mk({ items: { a: item({ key: 'Bogus+Z' }), b: item() } })), 'items.a.key'))
  assert.ok(has(errors(mk({ items: { a: item({ key: 3 }), b: item() } })), 'items.a.key'))
  const s = parseLayout(mk({ items: { a: item({ key: 'mod+shift+z' }), b: item({ key: 'w' }) } }))
  assert.equal(s.items.a.key, 'Mod+Shift+Z')
  assert.equal(s.items.b.key, 'W')
  assert.equal(parseLayout(mk({ items: { a: item({ key: 'space' }), b: item() } })).items.a.key, 'Space')
})

test('strip: an existing strip zone, on a tool only', () => {
  const zones = { bottom: { kind: 'dock', items: ['a', 'b'] }, strip: { kind: 'strip', items: [] } }
  const tool = (over: Record<string, unknown>) => item({ type: 'tool', ...over })
  assert.deepEqual(errors(mk({ zones, items: { a: tool({ strip: 'strip' }), b: item() } })), [])
  assert.ok(has(errors(mk({ zones, items: { a: tool({ strip: 'nowhere' }), b: item() } })), 'unknown zone "nowhere"'))
  assert.ok(has(errors(mk({ zones, items: { a: tool({ strip: 'bottom' }), b: item() } })), 'not a strip zone'))
  assert.ok(has(errors(mk({ zones, items: { a: item({ strip: 'strip' }), b: item() } })), 'only a tool can own a strip'))
  assert.ok(has(errors(mk({ zones, items: { a: tool({ strip: 3 }), b: item() } })), 'items.a.strip'))
})

test('confirm: actions only', () => {
  assert.deepEqual(errors(mk({ items: { a: item({ confirm: true }), b: item() } })), [])
  assert.ok(has(errors(mk({ items: { a: item({ type: 'toggle', confirm: true }), b: item() } })), 'only an action can be confirmed'))
  assert.ok(has(errors(mk({ items: { a: item({ confirm: 'yes' }), b: item() } })), 'items.a.confirm'))
})

test('modes: unknown zone, bad shape, null hides', () => {
  assert.ok(has(errors(mk({ modes: { m: { nowhere: [] } } })), 'modes.m.nowhere: unknown zone'))
  assert.ok(has(errors(mk({ modes: { m: 3 } })), 'modes.m'))
  assert.ok(has(errors(mk({ modes: [] })), 'modes'))
  assert.ok(has(errors(mk({ modes: { m: { bottom: 'a' } } })), 'modes.m.bottom'))
  const spec = parseLayout(mk({ modes: { m: { bottom: null } } }))
  assert.equal(spec.modes.m.bottom, null)
})

test('groups are one level deep; no separator in a group; bad entries', () => {
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', [['b']]] } } })), 'groups cannot be nested'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', ['b', '|']] } } })), 'separator'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: ['a', 3, 'b'] } } })), 'zones.bottom.items[1]'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: 'a' } } })), 'zones.bottom.items'))
  assert.deepEqual(errors(mk({ zones: { bottom: { kind: 'dock', items: [['a', 'b']] } } })), [])
})

test('conditions: show, when, active, modified in evalWhen syntax', () => {
  for (const k of ['show', 'when', 'active', 'modified']) {
    assert.deepEqual(errors(mk({ items: { a: item({ [k]: ['x', '!y', 'z:1'] }), b: item() } })), [], k)
    assert.ok(has(errors(mk({ items: { a: item({ [k]: 3 }), b: item() } })), `items.a.${k}`), k)
    assert.ok(has(errors(mk({ items: { a: item({ [k]: ['x', 3] }), b: item() } })), `items.a.${k}`), k)
    assert.ok(has(errors(mk({ items: { a: item({ [k]: '!' }), b: item() } })), `items.a.${k}`), k)
    assert.ok(has(errors(mk({ items: { a: item({ [k]: ':x' }), b: item() } })), `items.a.${k}`), k)
  }
})

test('zone fields: side, booleans, narrow', () => {
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: [], side: 'middle' } } })), 'zones.bottom.side'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: [], collapsed: 'yes' } } })), 'zones.bottom.collapsed'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: [], keepOut: 1 } } })), 'zones.bottom.keepOut'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: [], narrow: true } } })), 'zones.bottom.narrow'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: [], narrow: { kind: 'bar' } } } })), 'narrow.kind'))
  assert.ok(has(errors(mk({ zones: { bottom: { kind: 'dock', items: [], label: 3 } } })), 'zones.bottom.label'))
  const s = parseLayout(mk({ zones: { bottom: { kind: 'dock', items: ['a', 'b'], narrow: false } } }))
  assert.equal(s.zones.bottom.narrow, false)
})

test('warnings: placed nowhere, same key twice, unknown fields, ignored panel / value', () => {
  assert.deepEqual(warnings(mk({ items: { a: item(), b: item(), c: item() } })), ['items.c: defined but placed in no zone'])
  // placed in a mode or a narrow list only is placed
  assert.deepEqual(warnings(mk({ items: { a: item(), b: item(), c: item() }, modes: { m: { bottom: ['c'] } } })), [])
  assert.deepEqual(warnings(mk({ items: { a: item(), b: item(), c: item() }, zones: { bottom: { kind: 'dock', items: ['a', 'b'], narrow: { items: ['c'] } } } })), [])
  const keys = warnings(mk({ items: { a: item({ key: 'W' }), b: item({ key: 'w' }) } }))
  assert.ok(has(keys, 'items.b.key: "W" is also the key of "a"'))
  assert.ok(has(warnings(mk({ items: { a: item({ colour: 'red' }), b: item() } })), 'items.a.colour: unknown field'))
  assert.ok(has(warnings(mk({ items: { a: item({ panel: 'x' }), b: item() } })), 'items.a.panel'))
  assert.ok(has(warnings(mk({ items: { a: item({ value: 'x' }), b: item() } })), 'items.a.value'))
  assert.ok(has(warnings(mk({ zones: { bottom: { kind: 'dock', items: ['a', 'b'], sid: 'x' } } })), 'zones.bottom.sid'))
})

test('a key declared on an item and bound to another command in bindings is a warning', () => {
  const json = mk({ items: { a: item({ key: 'Mod+Z' }), b: item({ key: 'W' }) } })
  const w = warnings(json, { bindings: { redo: ['key:mod+z'], b: ['key:W'], other: [{ trigger: 'key:Mod+Z', when: 'x' }] } })
  assert.equal(w.length, 2)
  assert.ok(has(w, 'items.a.key: "Mod+Z" is also bound to "redo"'))
  assert.ok(has(w, 'bound to "other"'))
  // the item's own command, or nothing bound: clean
  assert.deepEqual(warnings(json, { bindings: { a: ['key:Mod+Z'], b: [] } }), [])
  assert.deepEqual(warnings(json, { bindings: null }), [])
  assert.deepEqual(warnings(json), [])
})

test('checkLayout never throws; parseLayout throws a LayoutError with every error', () => {
  for (const junk of [undefined, null, 1, 'x', [], {}, { version: 1, zones: null }, { version: 1, zones: {}, items: {}, modes: { m: null } }]) {
    assert.doesNotThrow(() => checkLayout(junk))
  }
  const bad = mk({ items: { a: item({ icon: 'X', type: 'nope' }), b: item({ icon: 'Y' }) }, zones: { bottom: { kind: 'x', items: [] } } })
  try {
    parseLayout(bad)
    assert.fail('should throw')
  } catch (err) {
    assert.ok(err instanceof LayoutError)
    assert.ok(err instanceof Error)
    assert.ok((err as LayoutError).errors.length >= 3)
    assert.deepEqual((err as LayoutError).errors, checkLayout(bad).errors)
  }
  assert.throws(() => parseLayout(null), LayoutError)
})

test('parseLayout is idempotent: its result is itself a valid layout', () => {
  const spec = parseLayout(mk({ narrow: 640, modes: { m: { bottom: ['b'] } } }))
  assert.deepEqual(parseLayout(spec), spec)
})
