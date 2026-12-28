import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLayout, createArrangements, createLayoutCore, maxZoneMarks, SEPARATOR, separator, spacer, type LayoutCore, type LayoutCoreOptions } from '../src/layout/index.ts'

const it = (type: string) => ({ type, label: type, icon: 'box' })

const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: {
    bar: { kind: 'menubar', items: ['file'] },
    dock: { kind: 'dock', accepts: true, items: ['a', '|', 'b', 'c'] },
    rail: { kind: 'rail', accepts: true, items: [] },
    fixed: { kind: 'dock', items: ['d', '~', 'e'] },
  },
  items: { file: { ...it('menu'), items: ['a'] }, a: it('action'), b: it('action'), c: it('action'), d: it('action'), e: it('action') },
  ...over,
})

const make = (opts: LayoutCoreOptions = {}, over: Record<string, unknown> = {}) => createLayoutCore(spec(over), opts)
const entries = (core: LayoutCore, zone: string) => core.view().zones.find((z) => z.id === zone)!.entries
const look = (core: LayoutCore, zone: string): string =>
  entries(core, zone).map((e) => (e.type === 'item' ? e.item.id : e.type === 'group' ? e.items.map((i) => i.id).join('+') : e.type === 'spacer' ? '~' : '|')).join(' ')
const list = (core: LayoutCore, zone: string) => core.items()['*']?.[zone]

test('spec: "~" goes in the items of a zone, and nowhere else', () => {
  assert.deepEqual(checkLayout(spec()).errors, [])
  const errors = (over: Record<string, unknown>) => checkLayout(spec(over)).errors.join('\n')
  const zones = spec().zones
  assert.match(errors({ zones: { ...zones, bar: { kind: 'menubar', items: ['file', '~'] } } }), /menu bar cannot hold a spacer/)
  assert.match(errors({ zones: { ...zones, rail: { kind: 'rail', items: [['a', '~']] } } }), /group cannot hold a spacer/)
  assert.match(errors({ items: { ...spec().items, file: { ...it('menu'), items: ['a', '~'] } } }), /spacer \("~"\) only goes in the items of a zone/)
  assert.match(errors({ menus: { '*': ['~'] } }), /spacer \("~"\) only goes in the items of a zone/)
  assert.equal(errors({ modes: { m: { rail: ['~'] } } }), '')
})

test('SEPARATOR stays as the former name of separator', () => {
  assert.equal(separator, '|')
  assert.equal(SEPARATOR, separator)
})

test('view: every entry says where it is in the list, and a spacer is its own entry', () => {
  const core = make()
  assert.deepEqual(entries(core, 'fixed').map((e) => [e.type, e.at]), [['item', 0], ['spacer', 1], ['item', 2]])
  assert.deepEqual(entries(core, 'dock')[1], { type: 'separator', at: 1 })
})

test('view: a separator never leads, trails or doubles; a spacer may lead or trail, and two are one', () => {
  const view = (items: unknown[]) => look(make({}, { zones: { ...spec().zones, dock: { kind: 'dock', items: [] }, rail: { kind: 'rail', items } } }), 'rail')
  assert.equal(view(['|', 'a', '|', '|', 'b', '|']), 'a | b')
  assert.equal(view(['~', 'a', '~', '~', 'b', '~']), '~ a ~ b ~')
  assert.equal(view(['a', '|', '~', '|', 'b']), 'a | ~ | b')
  assert.equal(view(['|', '~', 'a', '~', '|']), '~ a ~')
  assert.equal(view(['~', '|', '~']), '')
})

test('a spacer and its gap count for nothing when a zone is fitted', () => {
  const zones = { ...spec().zones, rail: { kind: 'rail', fit: 'end', items: ['b', '~', 'c'] }, dock: { kind: 'dock', items: [] } }
  const core = make({}, { zones })
  core.setItemExtents('rail', { b: 50, c: 50 }, { gap: 10, padding: 0 })
  core.setHostSize(400, 110)             // 50 + 10 + 50, and nothing for the spacer nor its gap
  assert.equal(look(core, 'rail'), 'b ~ c')
  core.setHostSize(400, 100)
  assert.equal(look(core, 'rail'), 'b ~')
})

test('a renderer that draws a fixed break gives its length, and fit counts it, still with no gap around it', () => {
  const zones = { ...spec().zones, rail: { kind: 'rail', fit: 'end', items: ['b', '~', 'c'] }, dock: { kind: 'dock', items: [] } }
  const core = make({}, { zones })
  core.setItemExtents('rail', { b: 50, c: 50 }, { gap: 10, spacer: 16, padding: 0 })
  core.setHostSize(400, 126)             // 50 + 10 + 50 + 16
  assert.equal(look(core, 'rail'), 'b ~ c')
  core.setHostSize(400, 125)
  assert.equal(look(core, 'rail'), 'b ~')
  core.setItemExtents('rail', { b: 50, c: 50 }, { spacer: 0 })
  assert.equal(look(core, 'rail'), 'b ~ c')
})

test('addMark: at an index, clamped, at the end without one; the person’s marks say placed', () => {
  const core = make()
  let told = 0
  core.subscribeItems(() => { told++ })
  assert.equal(core.addMark('spacer', 'dock', -5), true)
  assert.equal(core.addMark('separator', 'dock', 4), true)
  assert.equal(core.addMark('spacer', 'dock'), true)
  assert.deepEqual(list(core, 'dock'), ['~', 'a', '|', 'b', '|', 'c', '~'])
  assert.deepEqual(entries(core, 'dock').map((e) => (e.type === 'separator' || e.type === 'spacer' ? e.placed === true : null)),
    [true, null, false, null, true, null, true])
  assert.equal(told, 3)
})

test('addMark refuses a double of its kind, a zone that accepts nothing, a bad index and a destroyed layout', () => {
  const core = make()
  assert.equal(core.addMark('separator', 'dock', 1), false)
  assert.equal(core.addMark('separator', 'dock', 2), false)
  assert.equal(core.addMark('spacer', 'dock', 1), true)        // a spacer beside a separator is fine
  assert.equal(core.addMark('spacer', 'dock', 1), false)
  assert.equal(core.addMark('spacer', 'fixed'), false)
  assert.equal(core.addMark('spacer', 'bar'), false)
  assert.equal(core.addMark('spacer', 'nope'), false)
  assert.equal(core.addMark('spacer', 'dock', NaN), false)
  assert.equal(core.addMark('line' as 'spacer', 'dock'), false)
  assert.equal(core.canPlaceMark('spacer', 'dock'), true)
  assert.equal(core.canPlaceMark('spacer', 'fixed'), false)
  core.destroy()
  assert.equal(core.addMark('spacer', 'rail'), false)
  assert.equal(core.canPlaceMark('spacer', 'rail'), false)
})

test('a zone holds at most maxZoneMarks marks', () => {
  const core = make()
  core.setItems({ '*': { rail: Array.from({ length: maxZoneMarks }, (_, i) => (i % 2 ? '|' : spacer)) } })
  assert.equal(list(core, 'rail')!.length, maxZoneMarks)
  assert.equal(core.canPlaceMark('spacer', 'rail'), false)
  assert.equal(core.addMark('spacer', 'rail', 0), false)
  assert.equal(core.moveMark('dock', 1, 'rail', 0), false)
  core.setItems({ '*': { rail: Array.from({ length: maxZoneMarks + 5 }, () => '|') } })
  assert.equal(list(core, 'rail')!.length, maxZoneMarks)
})

test('moveMark: the index counts with the mark taken out; a stale index is refused', () => {
  const core = make()
  assert.equal(core.moveMark('dock', 1, 'dock', 2), true)
  assert.deepEqual(list(core, 'dock'), ['a', 'b', '|', 'c'])
  assert.equal(core.moveMark('dock', 1, 'dock', 0), false)     // an item now, not a mark
  assert.equal(core.moveMark('dock', 9, 'dock', 0), false)
  assert.equal(core.moveMark('dock', 2, 'fixed', 0), false)
  assert.equal(core.moveMark('fixed', 1, 'dock', 0), false)
  assert.equal(core.moveMark('dock', 2, 'rail', 7), true)
  assert.deepEqual([list(core, 'dock'), list(core, 'rail')], [['a', 'b', 'c'], ['|']])
})

test('removeMark takes out the person’s and the spec’s alike, and resetItems gives the spec’s back', () => {
  const core = make()
  assert.equal(core.removeMark('dock', 0), false)
  assert.equal(core.removeMark('fixed', 1), false)
  assert.equal(core.removeMark('dock', 1), true)
  assert.deepEqual(list(core, 'dock'), ['a', 'b', 'c'])
  core.addMark('spacer', 'dock')
  assert.equal(core.resetItems('dock'), true)
  assert.equal(look(core, 'dock'), 'a | b c')
})

test('a change that brings the spec’s list back leaves no override', () => {
  const core = make()
  core.addMark('spacer', 'dock')
  core.removeMark('dock', 4)
  assert.deepEqual(core.items(), {})
})

test('marks travel with items/setItems, snapshot/restore and a named arrangement', () => {
  const core = make()
  core.addMark('spacer', 'dock', 0)
  const other = make()
  other.setItems(core.items())
  assert.equal(look(other, 'dock'), '~ a | b c')
  const third = make()
  third.restore(core.snapshot())
  assert.equal(look(third, 'dock'), '~ a | b c')
  const book = createArrangements(core)
  assert.ok(book.save('mine'))
  core.resetItems()
  assert.equal(look(core, 'dock'), 'a | b c')
  assert.equal(book.choose(book.state().list.find((a) => a.name === 'mine')!.id), true)
  assert.equal(look(core, 'dock'), '~ a | b c')
})

test('cleanItems keeps "~" where a zone can hold it and drops it elsewhere', () => {
  const core = make()
  const clean = core.cleanItems({ '*': { dock: ['~', 'a', ['~', 'b']], bar: ['~', 'file'] } })
  assert.deepEqual(clean['*'].dock, ['~', 'a', ['b']])
  assert.deepEqual(clean['*'].bar, ['file'])
})

test('narrow screens and modes keep their own marks', () => {
  const core = make({}, { modes: { m: {} } })
  core.addMark('spacer', 'dock', 0)
  core.setMode('m')
  assert.equal(look(core, 'dock'), 'a | b c')
  core.addMark('spacer', 'dock')
  core.setMode(null)
  assert.equal(look(core, 'dock'), '~ a | b c')
  core.setNarrow(true)
  assert.equal(look(core, 'dock'), 'a | b c')
  core.addMark('spacer', 'dock', 1)
  assert.equal(look(core, 'dock'), 'a ~ | b c')
  core.setNarrow(false)
  assert.equal(look(core, 'dock'), '~ a | b c')
})
