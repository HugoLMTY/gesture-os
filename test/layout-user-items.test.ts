import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { checkLayout, createLayoutCore, type ItemView, type LayoutCore, type LayoutCoreOptions, type MenuView } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, label: type, icon: 'box', ...over })

const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: {
    bar: { kind: 'menubar', items: ['edit'] },
    left: { kind: 'rail', side: 'left', accepts: true, items: [] },
    right: { kind: 'rail', accepts: ['action', 'menu'], items: ['undo'], narrow: false },
    bottom: { kind: 'dock', accepts: true, items: [['select', 'move'], '|', 'grid'] },
    tools: { kind: 'dock', items: ['redo'] },
    panels: { kind: 'panels', items: ['layers'] },
  },
  items: {
    edit: it('menu', { icon: '', items: ['copy', 'paste', 'bare', 'color', 'more'] }),
    more: it('menu', { icon: '', key: 'M', items: ['wipe'] }),
    wipe: it('action', { key: 'Mod+W', confirm: true }),
    copy: it('action', { key: 'Mod+C', command: 'clip.copy', args: { all: true }, show: '!target.locked' }),
    paste: it('action', { show: 'clip', badge: 'count' }),
    bare: it('action', { icon: '', short: 'B' }),
    color: it('action', { input: 'color' }),
    undo: it('action', { show: 'canUndo' }),
    redo: it('action'),
    select: it('tool'),
    move: it('tool', { show: 'canMove' }),
    grid: it('toggle', { setting: 'view.grid' }),
    wire: it('toggle', { command: 'view.wire', args: { fast: true } }),
    pen: it('tool', { show: 'canPen' }),
    layers: it('panel'),
  },
  modes: { sketch: { left: ['redo'], bottom: null, tools: [] } },
  menus: { '*': ['wire', 'pen', 'redo'] },
  ...over,
})

function rig(state: Record<string, unknown> = {}, opts: LayoutCoreOptions = {}, over: Record<string, unknown> = {}) {
  const st: Record<string, unknown> = { canUndo: true, canMove: true, canPen: true, clip: true, ...state }
  const commands = createCommands({ state: () => st })
  const calls: { name: string; args: Record<string, unknown> }[] = []
  const command = (name: string) => commands.command(name, (e) => { calls.push({ name, args: e.args }) })
  command('clip.copy')
  command('view.wire')
  const core = createLayoutCore(spec(over), { commands, state: () => st, ...opts })
  let told = 0
  core.subscribe(() => { told++ })
  return { core, st, commands, calls, command, told: () => told }
}

const zone = (core: LayoutCore, id: string) => core.view().zones.find((z) => z.id === id)!
const items = (core: LayoutCore, id: string): ItemView[] =>
  zone(core, id).entries.flatMap((e) => (e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : []))
const ids = (core: LayoutCore, id: string): string[] =>
  zone(core, id).entries.map((e) => (e.type === 'item' ? e.item.id : e.type === 'group' ? e.items.map((i) => i.id).join('+') : '|'))
const one = (core: LayoutCore, z: string, id: string) => items(core, z).find((i) => i.id === id)!

test('accepts: read by the checker, on button zones only, with known item types', () => {
  assert.deepEqual(checkLayout(spec()).errors, [])
  assert.deepEqual(checkLayout(spec()).warnings, [])
  const bad = (z: Record<string, unknown>) => checkLayout(spec({ zones: { ...spec().zones, extra: z } })).errors.join('\n')
  for (const kind of ['panels', 'sheet', 'menubar']) assert.match(bad({ kind, accepts: true }), /zones\.extra\.accepts: only a/)
  for (const accepts of [false, [], 'action']) assert.match(bad({ kind: 'dock', accepts }), /must be true or a non-empty list/)
  for (const t of ['button', 'header', 'note']) assert.match(bad({ kind: 'dock', accepts: [t] }), /cannot be accepted/)
  assert.equal(bad({ kind: 'strip', accepts: ['tool'], items: [] }), '')
  // written in the JSON, an item still needs an icon, accepting zone or not
  assert.match(bad({ kind: 'dock', accepts: true, items: ['bare'] }), /items\.bare\.icon/)
})

test('ZoneView.accepts, and an empty accepting zone is a zone with no entry that is not visible', () => {
  const { core } = rig()
  assert.deepEqual(core.view().zones.map((z) => [z.id, z.accepts]),
    [['bar', false], ['left', true], ['right', true], ['bottom', true], ['tools', false], ['panels', false]])
  assert.equal(zone(core, 'left').visible, false)
  assert.deepEqual(zone(core, 'left').entries, [])
  const narrowed = rig({}, { narrow: true }, { zones: { ...spec().zones, left: { kind: 'rail', accepts: true, narrow: { kind: 'sheet' } } } })
  assert.equal(zone(narrowed.core, 'left').accepts, false)
  assert.equal(narrowed.core.canPlace('copy', 'left'), false)
})

test('addItem: at the end or at an index, counting groups and separators', () => {
  const { core, told } = rig()
  assert.equal(core.addItem('copy', 'left'), true)
  assert.equal(told(), 1)
  assert.equal(core.addItem('paste', 'left'), true)
  assert.equal(core.addItem('redo', 'bottom'), false, 'already in tools')
  assert.equal(core.addItem('wire', 'bottom', 1), true)
  assert.deepEqual(ids(core, 'left'), ['copy', 'paste'])
  assert.deepEqual(ids(core, 'bottom'), ['select+move', 'wire', '|', 'grid'])
  assert.equal(core.addItem('pen', 'bottom', -5), true)
  assert.equal(core.addItem('wipe', 'bottom', 99), true)
  assert.deepEqual(ids(core, 'bottom'), ['pen', 'select+move', 'wire', '|', 'grid', 'wipe'])
})

test('addItem: every refusal changes nothing', () => {
  const { core, told } = rig()
  const refused: [string, string, number?][] = [
    ['nope', 'left'], ['copy', 'nope'], ['copy', 'left', Number.NaN],
    ['redo', 'left'], ['undo', 'right'],                 // already in a zone
    ['color', 'left'],                                   // asks for a value
    ['bare', 'tools'],                                   // no icon, and the zone does not accept
    ['copy', 'bar'],                                     // a menu bar takes menus
    ['copy', 'panels'],                                  // a window takes panels
    ['layers', 'panels'], ['layers', 'panels', 0],
  ]
  for (const [item, z, index] of refused) assert.equal(core.addItem(item, z, index), false, `${item} -> ${z}`)
  assert.equal(told(), 0)
  assert.deepEqual(core.items(), {})
  // not gated by `accepts`: the application may place what the user may not
  assert.equal(core.addItem('pen', 'right'), true)
  assert.equal(core.addItem('wire', 'tools'), true)
  core.destroy()
  assert.equal(core.addItem('copy', 'left'), false)
  assert.equal(core.removeItem('pen'), false)
})

test('addItem: headers, notes and inline menus are never placed; a panel keeps its two placements', () => {
  const { core } = rig({}, {}, {
    items: { ...spec().items, head: { type: 'header', label: 'H' }, info: { type: 'note', label: 'N' }, fold: it('menu', { inline: true, items: ['wipe'] }) },
    menus: { '*': ['head', 'info', 'fold', 'wire', 'pen'] },
  })
  for (const id of ['head', 'info', 'fold']) {
    assert.equal(core.addItem(id, 'left'), false)
    assert.equal(core.canPlace(id, 'left'), false)
  }
  assert.equal(core.addItem('layers', 'left'), true, 'the button of a window')
  assert.equal(core.addItem('layers', 'bottom'), false)
  assert.equal(core.removeItem('layers'), true)
  assert.deepEqual(ids(core, 'panels'), ['layers'])
  assert.equal(core.removeItem('layers', 'panels'), true)
  assert.equal(core.addItem('layers', 'panels'), true)
})

test('removeItem: from a zone or from whichever holds it; resetItems brings the spec back', () => {
  const { core } = rig()
  core.addItem('copy', 'left')
  assert.equal(core.removeItem('copy', 'right'), false)
  assert.equal(core.removeItem('copy', 'nope'), false)
  assert.equal(core.removeItem('nope'), false)
  assert.equal(core.removeItem('paste'), false)
  assert.equal(core.removeItem('copy'), true)
  assert.deepEqual(core.items(), {}, 'back to the spec: nothing kept')
  assert.equal(core.removeItem('select'), true)
  assert.equal(core.removeItem('move', 'bottom'), true)
  assert.deepEqual(ids(core, 'bottom'), ['grid'])
  core.addItem('paste', 'bottom')
  assert.equal(core.resetItems('bottom'), true)
  assert.deepEqual(ids(core, 'bottom'), ['select+move', '|', 'grid'])
  core.addItem('copy', 'left')
  core.resetItems()
  assert.deepEqual(core.items(), {})
  assert.deepEqual(ids(core, 'left'), [])
})

test('addItem and removeItem keep modes and widths apart', () => {
  const { core } = rig()
  core.addItem('copy', 'left')
  core.setMode('sketch')
  assert.equal(core.addItem('copy', 'bottom'), false, 'hidden in this mode')
  assert.equal(core.addItem('paste', 'left'), true)
  assert.deepEqual(ids(core, 'left'), ['redo', 'paste'])
  core.setMode(null)
  assert.deepEqual(ids(core, 'left'), ['copy'])
  core.setNarrow(true)
  assert.deepEqual(ids(core, 'left'), [])
  assert.equal(core.addItem('wire', 'right'), false, 'narrow: false')
  assert.equal(core.addItem('wire', 'left'), true)
  assert.deepEqual(Object.keys(core.items()).sort(), ['*', '*@narrow', 'sketch'])
})

test('zoneOf: the button zone, hidden ones too, never a window', () => {
  const { core } = rig()
  assert.equal(core.zoneOf('redo'), 'tools')
  assert.equal(core.zoneOf('grid'), 'bottom')
  assert.equal(core.zoneOf('layers'), null)
  assert.equal(core.zoneOf('copy'), null)
  assert.equal(core.zoneOf('nope'), null)
  core.addItem('copy', 'left')
  assert.equal(core.zoneOf('copy'), 'left')
  core.setMode('sketch')
  assert.equal(core.zoneOf('grid'), 'bottom', 'the mode hides bottom')
  assert.equal(core.zoneOf('redo'), 'left', 'a shown zone first')
  core.setMode(null)
  core.setNarrow(true)
  assert.equal(core.zoneOf('undo'), 'right')
})

test('canPlace: a visible accepting zone, the item type, what the zone can draw', () => {
  const { core } = rig()
  assert.equal(core.canPlace('copy', 'left'), true, 'an empty zone is a place to drop')
  assert.equal(core.canPlace('copy', 'right'), true)
  assert.equal(core.canPlace('select', 'right'), false, 'the type is not accepted')
  assert.equal(core.canPlace('undo', 'right'), true, 'a reorder')
  assert.equal(core.canPlace('select', 'bottom'), true)
  assert.equal(core.canPlace('bare', 'left'), true)
  assert.equal(core.canPlace('edit', 'left'), true)
  assert.equal(core.canPlace('color', 'left'), false)
  assert.equal(core.canPlace('copy', 'tools'), false)
  assert.equal(core.canPlace('nope', 'left'), false)
  assert.equal(core.canPlace('copy', 'nope'), false)
  core.setMode('sketch')
  assert.equal(core.canPlace('copy', 'bottom'), false, 'hidden')
})

test('an item without an icon: drawn in an accepting zone or a menu bar, refused elsewhere', () => {
  const { core } = rig()
  assert.equal(core.addItem('bare', 'left'), true)
  assert.equal(one(core, 'left', 'bare').icon, '')
  assert.equal(one(core, 'left', 'bare').short, 'B')
  assert.equal(core.moveItem('bare', 'tools', 0), false)
  assert.equal(core.moveItem('bare', 'bottom', 0), true)
  core.restore({ overrides: { '*': { tools: ['bare', 'edit', 'redo'] } } })
  assert.deepEqual(ids(core, 'tools'), ['redo'])
})

test('snapshot then restore brings the added items into a fresh layout', () => {
  const a = rig()
  a.core.addItem('copy', 'left')
  a.core.addItem('edit', 'bottom')
  a.core.addItem('bare', 'right')
  a.core.addItem('layers', 'left')
  const b = rig()
  b.core.restore(JSON.parse(JSON.stringify(a.core.snapshot())))
  for (const z of ['left', 'right', 'bottom', 'panels']) assert.deepEqual(zone(b.core, z), zone(a.core, z))
  assert.deepEqual(ids(b.core, 'panels'), ['layers'], 'the window stays beside the button')
})

test('items and setItems: the moves alone, cleaned as restore cleans them', () => {
  const { core, told } = rig()
  core.addItem('copy', 'left')
  const moves = core.items()
  moves['*'].left = ['paste']
  assert.deepEqual(ids(core, 'left'), ['copy'], 'a copy')
  const before = told()
  core.setItems({ '*': { left: ['paste', 'paste', 'nope'], nowhere: ['copy'] }, ghost: { left: ['copy'] } })
  assert.equal(told(), before + 1)
  assert.deepEqual(core.items(), { '*': { left: ['paste'] } })
  core.setItems('junk')
  assert.deepEqual(core.items(), { '*': { left: ['paste'] } })
  core.setItems({ '*': { tools: ['redo'] } })
  assert.deepEqual(core.items(), {}, 'the same as the spec: nothing kept')
  assert.deepEqual(core.cleanItems({ '*': { left: ['copy'] } }), { '*': { left: ['copy'] } })
  assert.deepEqual(core.items(), {})
  assert.equal(core.snapshot().mode, null)
})

test('subscribeItems: told of a change of moves, even one that shows nothing', () => {
  const { core } = rig()
  let n = 0
  const off = core.subscribeItems(() => { n++ })
  core.setItems({ sketch: { left: ['copy'] } })
  core.refresh()
  assert.equal(n, 1)
  off()
  core.setItems({})
  assert.equal(n, 1)
})

test('a tile the user placed keeps its place, disabled, while its show does not hold', () => {
  const { core, st, calls } = rig({ clip: false, count: 3, canPen: true })
  core.addItem('paste', 'left')
  core.addItem('copy', 'left')
  assert.deepEqual(ids(core, 'left'), ['paste', 'copy'])
  const paste = one(core, 'left', 'paste')
  assert.equal(paste.enabled, false)
  assert.equal(paste.badge, null)
  assert.equal(paste.active, false)
  assert.equal(core.emit('paste', 'tap'), false)
  assert.equal(core.focusStart('left'), true)
  assert.equal(core.view().focus!.item, 'copy', 'the disabled tile is skipped')
  core.exit()
  assert.ok(!('paste' in core.bindings()))
  st.clip = true
  core.refresh()
  assert.equal(one(core, 'left', 'paste').enabled, true)
  assert.equal(one(core, 'left', 'paste').badge, 3)
  assert.equal(calls.length, 0)

  // an item of the zone's own list is hidden, and so is one put into a zone that does not accept
  st.canUndo = false
  st.clip = false
  core.moveItem('paste', 'tools', 0)
  core.refresh()
  assert.deepEqual(ids(core, 'right'), [])
  assert.deepEqual(ids(core, 'tools'), ['redo'])
  core.moveItem('undo', 'left', 0)
  assert.equal(one(core, 'left', 'undo').enabled, false, 'moved there by the user')
})

test('an active tool that stops being shown, or is removed, is no longer active', () => {
  const { core, st } = rig()
  core.addItem('pen', 'left')
  core.emit('pen', 'tap')
  assert.equal(core.snapshot().tools.left, 'pen')
  st.canPen = false
  core.refresh()
  assert.equal(one(core, 'left', 'pen').active, false)
  assert.equal(core.snapshot().tools.left, undefined)
  st.canPen = true
  core.emit('pen', 'tap')
  core.removeItem('pen')
  assert.equal(core.snapshot().tools.left, undefined)
})

test('a pinned option reads its target condition without a target', () => {
  const { core } = rig()
  core.addItem('copy', 'tools')
  assert.equal(one(core, 'tools', 'copy').enabled, true)
  const free = rig({}, {}, { items: { ...spec().items, copy: it('action', { show: '!target' }) } })
  free.core.addItem('copy', 'tools')
  assert.deepEqual(ids(free.core, 'tools'), ['redo', 'copy'])
  // a `target` key of the app's own state is still read, as it was before zones had this rule
  const own = rig({ target: 'x' }, {}, { items: { ...spec().items, copy: it('action', { show: '!target' }) } })
  own.core.addItem('copy', 'tools')
  assert.deepEqual(ids(own.core, 'tools'), ['redo'])
})

test('a tap on a pinned option runs its command with its args, once', () => {
  const { core, calls } = rig()
  core.addItem('copy', 'left')
  core.addItem('wire', 'left')
  assert.equal(core.emit('copy', 'tap', { source: 'pointer' }), true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].name, 'clip.copy')
  assert.deepEqual(calls[0].args, { all: true, target: null, item: 'copy', zone: 'left', mode: null })
  assert.equal(core.emit('wire', 'tap'), true)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].args.fast, true)
})

test('a command that refuses is asked once, and the tap says false', () => {
  const { core, commands } = rig()
  let n = 0
  commands.command('clip.copy', () => { n++; return false })
  core.addItem('copy', 'left')
  assert.equal(core.emit('copy', 'tap'), false)
  assert.equal(n, 1)
})

test('a handler, a binding and a command named like the item each win over its command', () => {
  const handled = rig()
  handled.core.addItem('copy', 'left')
  handled.core.on('copy:tap', () => {})
  assert.equal(handled.core.emit('copy', 'tap'), true)
  assert.equal(handled.calls.length, 0)

  const commands = createCommands({ state: () => ({}), bindings: { 'other': ['copy:tap'] } })
  const seen: string[] = []
  commands.command('other', () => { seen.push('other') })
  commands.command('clip.copy', () => { seen.push('clip') })
  const bound = createLayoutCore(spec(), { commands })
  bound.addItem('copy', 'left')
  assert.equal(bound.emit('copy', 'tap'), true)
  assert.deepEqual(seen, ['other'])

  const named = rig()
  named.command('copy')
  named.core.addItem('copy', 'left')
  assert.equal(named.core.emit('copy', 'tap'), true)
  assert.deepEqual(named.calls.map((c) => c.name), ['copy'])
})

test('a toggle following a registered setting flips it once', () => {
  const { core, commands, calls } = rig()
  let on = false
  let sets = 0
  commands.toggle('view.grid', { get: () => on, set: (v) => { on = v; sets++ } })
  assert.equal(core.emit('grid', 'tap'), true)
  assert.equal(sets, 1)
  assert.equal(calls.length, 0)
})

test('the key of a pinned option runs it, from the zone', () => {
  const { core, commands, calls } = rig()
  core.addItem('copy', 'left')
  assert.deepEqual(core.bindings().copy, ['key:Mod+C'])
  assert.equal(commands.run('copy', { source: 'key' }), true)
  assert.deepEqual(calls.map((c) => [c.name, c.args.zone]), [['clip.copy', 'left']])
})

test('a pinned submenu opens its menu and takes its key, and leaves with it', () => {
  const { core, commands } = rig()
  const menus: (MenuView | null)[] = []
  core.menu.subscribe((m) => menus.push(m))
  assert.equal(commands.run('more'), false, 'no command while it is in no zone')
  core.addItem('more', 'left')
  assert.equal(one(core, 'left', 'more').expands, true)
  assert.equal(commands.run('more', { source: 'key' }), true)
  assert.equal(core.menu.view()!.item, 'more')
  assert.equal(core.emit('more', 'tap'), true)
  assert.equal(core.menu.view(), null)
  core.emit('more', 'tap')
  assert.equal(core.removeItem('more'), true)
  assert.equal(core.menu.view(), null)
})

test('a menu stays when the item leaves another zone than the one that opened it', () => {
  const { core } = rig()
  core.addItem('edit', 'left')
  core.emit('edit', 'tap', { zone: 'bar' })
  core.removeItem('edit', 'left')
  assert.equal(core.menu.view()!.item, 'edit')
})
