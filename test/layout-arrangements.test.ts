import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLayout, createArrangements, createLayoutCore, type ArrangementsState, type LayoutCore } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, label: type, icon: 'box', ...over })

const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: {
    left: { kind: 'rail', accepts: true, items: [] },
    bottom: { kind: 'dock', accepts: true, items: [['a', 'b'], 'c', 'win'] },
    panels: { kind: 'panels', items: ['win'] },
    bar: { kind: 'menubar', items: ['file'] },
  },
  items: {
    a: it('action'), b: it('action'), c: it('action'), d: it('action', { icon: '' }), win: it('panel'),
    file: it('menu', { icon: '', items: ['d'] }),
    more: it('menu', { key: 'M', items: ['d'] }),
    head: { type: 'header', label: 'H' },
  },
  menus: { '*': ['head', 'more'] },
  arrangements: {
    sculpt: { label: { en: 'Sculpt', fr: 'Sculpture' }, zones: { left: ['a', 'd', 'more', 'win'] } },
    plain: { label: 'Plain', zones: {} },
  },
  ...over,
})

const make = (opts: Parameters<typeof createArrangements>[1] = {}, over: Record<string, unknown> = {}) => {
  const core = createLayoutCore(spec(over), { lang: 'en' })
  return { core, arr: createArrangements(core, opts) }
}
const ids = (core: LayoutCore, zone: string) =>
  core.view().zones.find((z) => z.id === zone)!.entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : e.type === 'group' ? [e.items.map((i) => i.id).join('+')] : []))
const names = (s: ArrangementsState) => s.list.map((a) => a.name)

test('the checker reads arrangements and names every problem', () => {
  assert.deepEqual(checkLayout(spec()).errors, [])
  assert.deepEqual(checkLayout(spec()).warnings, [])
  const bad = (a: unknown) => checkLayout(spec({ arrangements: a })).errors.join('\n')
  assert.match(bad([]), /arrangements: must be an object/)
  assert.match(bad({ 'no way': { label: 'x', zones: {} } }), /not a valid id/)
  assert.match(bad({ p: 1 }), /arrangements\.p: must be an object/)
  assert.match(bad({ p: { zones: {} } }), /p\.label: is required/)
  assert.match(bad({ p: { label: '', zones: {} } }), /p\.label/)
  assert.match(bad({ p: { label: 'x' } }), /p\.zones: must be an object/)
  assert.match(bad({ p: { label: 'x', zones: { nope: [] } } }), /unknown zone "nope"/)
  assert.match(bad({ p: { label: 'x', zones: { panels: ['win'] } } }), /button zones only/)
  assert.match(bad({ p: { label: 'x', zones: { left: ['zzz'] } } }), /"zzz" is not defined/)
  assert.match(bad({ p: { label: 'x', zones: { left: ['a'], bottom: ['a'] } } }), /listed twice/)
  assert.match(bad({ p: { label: 'x', zones: { left: ['head'] } } }), /a header cannot be placed/)
  assert.match(bad({ p: { label: 'x', zones: { bar: ['a'] } } }), /menu items only/)
  const noAccept = checkLayout(spec({ zones: { ...spec().zones, left: { kind: 'rail', items: [] } }, arrangements: { p: { label: 'x', zones: { left: ['d'] } } } }))
  assert.match(noAccept.errors.join('\n'), /"d" has no icon/)
  assert.equal(bad({ p: { label: 'x', zones: { bar: ['file'], left: ['d'] } } }), '')
})

test('presets come first, named in the language, read-only, and applied to the default context', () => {
  const { core, arr } = make()
  assert.deepEqual(arr.state().list.map((a) => [a.id, a.name, a.preset]), [['preset:sculpt', 'Sculpt', true], ['preset:plain', 'Plain', true]])
  assert.deepEqual(arr.state().active, { id: 'preset:plain', name: 'Plain', changed: false })
  assert.equal(arr.choose('preset:sculpt'), true)
  assert.deepEqual(ids(core, 'left'), ['a', 'd', 'more', 'win'])
  assert.deepEqual(ids(core, 'bottom'), ['b', 'c'])
  assert.deepEqual(ids(core, 'panels'), ['win'], 'the window stays')
  assert.deepEqual(arr.state().active, { id: 'preset:sculpt', name: 'Sculpt', changed: false })
  assert.equal(arr.update('preset:sculpt'), false)
  assert.equal(arr.rename('preset:sculpt', 'x'), false)
  assert.equal(arr.remove('preset:sculpt'), null)
  assert.equal(arr.insert(arr.state().list[0], 0), false)
  core.setLang('fr')
  assert.equal(arr.state().list[0].name, 'Sculpture')
})

test('save: a new numeric id, a free name, the current one', () => {
  const { core, arr } = make()
  core.addItem('a', 'left') // refused: already placed
  core.moveItem('a', 'left', 0)
  assert.equal(arr.save(), '1')
  assert.equal(arr.save('Work'), '2')
  assert.equal(arr.save('Work'), '3')
  assert.equal(arr.save('  Work  '), '4')
  assert.equal(arr.save('Sculpt'), '5')
  assert.deepEqual(names(arr.state()).slice(2), ['Arrangement 1', 'Work', 'Work 2', 'Work 3', 'Sculpt 2'])
  assert.equal(arr.state().current, '5')
  assert.equal(make({ nameOf: (n) => `Set ${n}` }).arr.save(' '), '1')
})

test('active and changed follow the screen; update takes it', () => {
  const { core, arr } = make()
  core.moveItem('c', 'left', 0)
  const id = arr.save('One')
  core.moveItem('b', 'left', 0)
  assert.deepEqual(arr.state().active, { id, name: 'One', changed: true })
  assert.equal(arr.update(id), true)
  assert.deepEqual(arr.state().active, { id, name: 'One', changed: false })
  assert.equal(arr.update('99'), false)
})

test('rename, remove and insert', () => {
  const { core, arr } = make()
  core.moveItem('c', 'left', 0)
  arr.save('One')
  arr.save('Two')
  assert.equal(arr.rename('2', 'One'), true)
  assert.equal(names(arr.state())[3], 'One 2')
  assert.equal(arr.rename('2', 'One 2'), true, 'its own name is free')
  assert.equal(names(arr.state())[3], 'One 2')
  assert.equal(arr.rename('2', '  '), false)
  assert.equal(arr.rename('9', 'x'), false)
  const gone = arr.remove('2')!
  assert.equal(gone.index, 1)
  assert.equal(gone.arrangement.name, 'One 2')
  assert.equal(arr.state().current, null)
  assert.equal(arr.remove('2'), null)
  arr.save('One 2')
  assert.equal(arr.insert(gone.arrangement, gone.index), true)
  assert.deepEqual(arr.state().list.slice(2).map((a) => [a.id, a.name]), [['1', 'One'], ['3', 'One 2 2'], ['2', 'One 2']], 'the id taken meanwhile is replaced')
  assert.equal(arr.remove('1')!.index, 0)
})

test('choose sets aside what was not saved, and drops it when it is a listed one', () => {
  const { core, arr } = make()
  assert.equal(arr.choose(null), false)
  assert.equal(arr.choose('9'), false)
  core.moveItem('c', 'left', 0)
  const mine = core.items()
  assert.equal(arr.choose('preset:sculpt'), true)
  assert.deepEqual(arr.state().draft, mine)
  assert.equal(arr.choose('preset:plain'), true)
  assert.deepEqual(core.items(), {})
  assert.deepEqual(arr.state().draft, mine, 'a listed one does not replace the draft')
  assert.equal(arr.choose(null), true)
  assert.deepEqual(core.items(), mine)
  assert.equal(arr.state().current, null)
  assert.equal(arr.state().draft, null)
  arr.choose('preset:sculpt')
  arr.choose(null)
  const id = arr.save('Kept')
  arr.choose('preset:plain')
  assert.equal(arr.state().draft, null)
  core.moveItem('b', 'left', 0)
  arr.choose(id)
  assert.ok(arr.state().draft)
  core.setItems(arr.state().draft)
  arr.save('Same')
  assert.equal(arr.state().draft, null, 'saved: no longer a draft')
})

test('initial is read leniently; toJSON comes back the same', () => {
  for (const junk of [undefined, null, 3, 'x', [], { list: 'no', current: 4, draft: 'x' }]) {
    assert.equal(make({ initial: junk }).arr.state().list.length, 2)
  }
  const { arr } = make({
    initial: {
      list: [null, { id: 1, name: 'n' }, { id: '1', name: 'One', items: { '*': { left: ['a', 'gone'] } } }, { id: '1', name: 'Twice' },
        { id: 'preset:sculpt', name: 'Fake' }, { id: '2', name: '' }, { id: '4', name: 'Four', items: 'junk' }],
      current: '1',
      draft: { '*': { left: ['b'] } },
    },
  })
  assert.deepEqual(arr.state().list.slice(2), [
    { id: '1', name: 'One', items: { '*': { left: ['a'] } } }, { id: '4', name: 'Four', items: {} },
  ])
  assert.equal(arr.state().current, '1')
  assert.deepEqual(arr.state().draft, { '*': { left: ['b'] } })
  assert.equal(arr.save(), '5')
  const again = make({ initial: JSON.parse(JSON.stringify(arr.toJSON())) }).arr
  assert.deepEqual(again.toJSON(), arr.toJSON())
  assert.equal((again.toJSON() as { list: unknown[] }).list.length, 3)
})

test('subscribe: told of each change once, from saves and from the layout, until destroy', () => {
  const { core, arr } = make()
  let n = 0
  arr.subscribe(() => { n++ })
  core.moveItem('c', 'left', 0)
  assert.equal(n, 1)
  arr.save('One')
  assert.equal(n, 2)
  core.moveItem('b', 'left', 0)
  assert.equal(n, 3)
  core.moveItem('b', 'left', 0)
  assert.equal(n, 3)
  arr.choose('1')
  assert.equal(n, 4)
  arr.destroy()
  core.resetItems()
  assert.equal(n, 4)
  assert.equal(arr.save(), '')
})
