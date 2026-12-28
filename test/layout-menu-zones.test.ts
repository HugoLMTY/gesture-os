import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BindingsLayer } from '../src/bindings.ts'
import { createCommands } from '../src/commands.ts'
import { checkLayout, createLayoutCore, type ItemView, type LayoutCoreOptions, type LayoutView, type MenuEntry, type MenuView } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, label: type, ...over })

// A menu bar (File, Edit, Tools, View), a dock with a menu button, and menu-only options.
const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: {
    bar: { kind: 'menubar', items: ['file', 'edit', 'tools', 'view'] },
    dock: { kind: 'dock', items: ['add', 'undo'] },
  },
  items: {
    file: it('menu', { label: 'File', items: ['save', 'export', 'wipe', 'name'] }),
    edit: it('menu', { label: 'Edit', when: 'canEdit', items: ['copy'] }),
    tools: it('menu', { label: 'Tools', show: 'pro', items: ['copy'] }),
    view: it('menu', { label: 'View', items: ['grid', 'colors', 'fold', 'recent'] }),
    add: it('menu', { label: 'Add', icon: 'plus', items: ['copy', 'more'] }),
    undo: it('action', { icon: 'undo', key: 'Mod+Z' }),
    save: it('action', { label: 'Save', key: 'Mod+S', command: 'file.save', args: { as: false } }),
    export: it('menu', { label: 'Export', items: ['stl'] }),
    stl: it('action', { label: 'STL', key: 'Mod+E', when: 'canExport' }),
    wipe: it('action', { label: 'Wipe', key: 'Mod+W', confirm: true }),
    name: it('action', { label: 'Name', key: 'F2', input: 'color' }),
    copy: it('action', { label: 'Copy', key: 'Mod+C', show: '!target.locked' }),
    more: it('menu', { label: 'More', show: 'pro', items: ['extrude'] }),
    extrude: it('action', { key: 'Mod+X' }),
    grid: it('toggle', { label: 'Grid', key: 'G', setting: 'view.grid' }),
    colors: it('menu', { label: 'Colors', inline: true, items: ['red'] }),
    red: it('toggle', { label: 'Red', key: 'R', choice: 'view.color', option: 'red' }),
    fold: it('menu', { label: 'Fold', inline: true, items: ['wire'] }),
    wire: it('action', { label: 'Wire', key: 'K' }),
    recent: it('menu', { label: 'Recent', provider: 'recent' }),
  },
  ...over,
})

function rig(over: Record<string, unknown> = {}, opts: Omit<LayoutCoreOptions, 'state'> & { state?: Record<string, unknown> } = {}) {
  const { state: initial, ...options } = opts
  const state: Record<string, unknown> = { canEdit: true, canExport: true, pro: true, ...(initial ?? {}) }
  const commands = createCommands({ state: () => state })
  const calls: { name: string; args: Record<string, unknown>; source?: string }[] = []
  for (const name of ['file.save', 'stl', 'copy', 'extrude', 'wire', 'wipe', 'name']) {
    commands.command(name, (e) => { calls.push({ name, args: e.args, source: e.source }) })
  }
  const core = createLayoutCore(spec(over), { commands, state: () => state, providers: { recent: () => [{ id: 'r1', label: 'One' }] }, ...options })
  const menus: (MenuView | null)[] = []
  const views: LayoutView[] = []
  core.menu.subscribe((v) => menus.push(v))
  core.subscribe((v) => views.push(v))
  return { core, state, commands, calls, menus, views }
}

const ids = (entries: MenuEntry[]): string[] => entries.map((e) => (e.type === 'item' || e.type === 'submenu' ? e.item.id : e.type === 'group' ? e.items.map((i) => i.id).join('+') : '|'))
const zoneItems = (v: LayoutView, zone: string): ItemView[] =>
  v.zones.find((z) => z.id === zone)!.entries.flatMap((e) => (e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : []))
const inZone = (v: LayoutView, zone: string, id: string) => zoneItems(v, zone).find((i) => i.id === id)!
const commandOf = (bindings: BindingsLayer, key: string) => Object.keys(bindings).find((name) => (bindings[name] as string[]).includes(`key:${key}`))

test('a menu item may be placed in a zone, unless it is inline', () => {
  assert.deepEqual(checkLayout(spec()), { errors: [], warnings: [] })
  const inline = spec({ zones: { dock: { kind: 'dock', items: ['colors'] } } })
  assert.ok(checkLayout(inline).errors.includes('items.colors: an inline menu cannot be placed in a zone'))
  // a submenu listed nowhere is reported only when no zone holds it either
  const items = { ...spec().items, lone: it('menu', { icon: 'x', items: ['copy'] }) }
  assert.ok(checkLayout(spec({ items })).warnings.some((w) => w.includes('items.lone') && w.includes('no menu')))
  const placed = spec({ items, zones: { ...spec().zones, rail: { kind: 'rail', items: ['lone'] } } })
  assert.ok(!checkLayout(placed).warnings.some((w) => w.includes('items.lone')))
})

test('menu bar: only menu items, which need no icon there', () => {
  const zone = (items: unknown) => ({ bar: { kind: 'menubar', items } })
  const errors = (over: Record<string, unknown>) => checkLayout(spec(over)).errors
  assert.ok(errors({ zones: zone(['file', 'undo']) }).some((e) => e.includes('zones.bar.items[1]') && e.includes('menu items only')))
  assert.ok(errors({ zones: zone(['file', '|', 'edit']) }).some((e) => e.includes('cannot hold a separator')))
  assert.ok(errors({ zones: zone([['file', 'edit']]) }).some((e) => e.includes('cannot hold a group')))
  // narrow: its own list, the zone's one when narrow changes the kind, and a mode's list
  assert.ok(errors({ zones: { bar: { kind: 'menubar', items: ['file'], narrow: { items: ['undo'] } } } }).some((e) => e.includes('menu items only')))
  assert.ok(errors({ zones: { bar: { kind: 'dock', items: ['undo'], narrow: { kind: 'menubar' } } } }).some((e) => e.includes('menu items only')))
  assert.ok(errors({ modes: { play: { bar: ['undo'] } } }).some((e) => e.includes('menu items only')))
  // an icon is needed anywhere else
  assert.ok(!errors({ zones: zone(['file', 'edit']) }).some((e) => e.includes('icon')))
  assert.ok(errors({ zones: { ...zone(['file']), dock: { kind: 'dock', items: ['file'] } } }).some((e) => e.includes('items.file.icon')))
  assert.ok(errors({ zones: { dock: { kind: 'dock', items: ['edit'] } } }).some((e) => e.includes('items.edit.icon')))
})

test('a menu bar sits at the top, keeps panels and insets, and is navigated like a dock', () => {
  const { core } = rig()
  const bar = core.view().zones.find((z) => z.id === 'bar')!
  assert.deepEqual([bar.kind, bar.side], ['menubar', 'top'])
  core.setHostSize(800, 600)
  core.setZoneRect('bar', { x: 0, y: 0, width: 800, height: 32 })
  assert.equal(core.insets().top, 32)
  assert.equal(core.keepOut({ width: 800, height: 600 }).length, 1)
  assert.equal(core.focusStart('bar'), true)
  assert.equal(inZone(core.view(), 'bar', 'file').focused, true)
  core.next()
  assert.equal(inZone(core.view(), 'bar', 'edit').focused, true)
  core.prev()
  assert.equal(inZone(core.view(), 'bar', 'file').focused, true)
})

test('menu.open({ item }) draws the item\'s own entries', () => {
  const { core } = rig()
  assert.equal(core.menu.open({ item: 'file' }), true)
  const v = core.menu.view()!
  assert.deepEqual(ids(v.entries), ['save', 'export', 'wipe', 'name'])
  assert.deepEqual([v.item, v.zone, v.anchor, v.icon, v.title, v.swatch, v.target], ['file', null, null, null, null, null, null])
  assert.deepEqual(v.at, { x: 0, y: 0 })
  core.menu.openSubmenu('export')
  const sub = core.menu.view()!.entries[1]
  assert.deepEqual(sub.type === 'submenu' && ids(sub.entries!), ['stl'])
  // where it came from is passed through
  const anchor = { x: 1, y: 2, width: 3, height: 4 }
  assert.equal(core.menu.open({ item: 'add', zone: 'dock', anchor, at: { x: 5, y: 6 }, target: { type: 'piece', data: { locked: true } } }), true)
  const add = core.menu.view()!
  assert.deepEqual([add.item, add.zone, add.anchor, add.icon, add.at], ['add', 'dock', anchor, 'plus', { x: 5, y: 6 }])
  assert.deepEqual(ids(add.entries), ['more'])   // copy: show: !target.locked
  assert.equal(core.menu.open({ item: 'recent' }), true)
  assert.deepEqual(ids(core.menu.view()!.entries), ['r1'])
})

test('menu.open({ item }) refuses a hidden, disabled, inline, empty or unknown item', () => {
  const r = rig({}, { state: { pro: false, canEdit: false } })
  for (const item of ['tools', 'edit', 'colors', 'undo', 'ghost']) assert.equal(r.core.menu.open({ item }), false, item)
  assert.equal(r.core.menu.view(), null)
  r.state.canEdit = true
  assert.equal(r.core.menu.open({ item: 'edit', target: { type: 'piece', data: { locked: true } } }), false, 'nothing visible')
  assert.equal(r.core.menu.open({ item: 'edit' }), true)
})

test('a target menu has the menu\'s icon, and no item', () => {
  const s = spec({ menus: { '*': { icon: 'box', items: ['copy'] } } })
  assert.deepEqual(checkLayout(s).errors, [])
  assert.ok(checkLayout(spec({ menus: { '*': { icon: 'Box', items: ['copy'] } } })).errors.some((e) => e.includes('menus.*.icon')))
  const { core } = rig({ menus: { '*': { icon: 'box', items: ['copy'] } } })
  core.menu.open({ at: { x: 1, y: 1 } })
  const v = core.menu.view()!
  assert.deepEqual([v.icon, v.item, v.zone, v.anchor], ['box', null, null, null])
})

test('a tap on a menu item opens its menu, a second one closes it, and the item is lit', () => {
  const r = rig()
  assert.equal(inZone(r.core.view(), 'bar', 'file').expands, true)
  assert.equal(inZone(r.core.view(), 'bar', 'file').active, false)
  const anchor = { x: 0, y: 0, width: 50, height: 30 }
  assert.equal(r.core.emit('file', 'tap', { anchor, at: { x: 7, y: 8 } }), true)
  assert.deepEqual([r.core.menu.view()?.item, r.core.menu.view()?.zone, r.core.menu.view()?.anchor, r.core.menu.view()?.at], ['file', 'bar', anchor, { x: 7, y: 8 }])
  assert.equal(inZone(r.views[r.views.length - 1], 'bar', 'file').active, true)
  // open one over another: the light moves, and each view is told once
  let n = r.views.length
  r.core.emit('view', 'tap')
  assert.equal(r.views.length, n + 1)
  assert.deepEqual(zoneItems(r.views[n], 'bar').filter((i) => i.active).map((i) => i.id), ['view'])
  n = r.views.length
  assert.equal(r.core.emit('view', 'tap'), true)
  assert.equal(r.core.menu.view(), null)
  assert.equal(r.views.length, n + 1)
  assert.equal(inZone(r.views[n], 'bar', 'view').active, false)
  // choosing an entry and closing put it out too
  r.core.emit('file', 'tap')
  r.core.menu.activate('save')
  assert.equal(inZone(r.views[r.views.length - 1], 'bar', 'file').active, false)
  r.core.emit('file', 'tap')
  r.core.menu.close()
  assert.equal(inZone(r.views[r.views.length - 1], 'bar', 'file').active, false)
})

test('a menu that stops holding puts its item out, and a handler that takes the tap opens nothing', async () => {
  const r = rig()
  r.core.emit('edit', 'tap')
  r.state.canEdit = false
  r.core.refresh()
  await Promise.resolve()
  assert.equal(r.core.menu.view(), null)
  assert.equal(inZone(r.views[r.views.length - 1], 'bar', 'edit').active, false)
  r.core.on('file:tap', () => true)
  r.core.emit('file', 'tap')
  assert.equal(r.core.menu.view(), null)
})

test('only the item of the zone the menu came from is lit', () => {
  const { core } = rig()
  core.menu.open({ item: 'add', zone: 'bar' })
  assert.equal(inZone(core.view(), 'dock', 'add').active, false)
  core.menu.open({ item: 'add', zone: 'dock' })
  assert.equal(inZone(core.view(), 'dock', 'add').active, true)
  core.menu.open({ item: 'add' })
  assert.equal(inZone(core.view(), 'dock', 'add').active, true, 'a menu that knows no zone')
})

test('in a menu bar, ArrowLeft and ArrowRight go to the neighbouring menu', () => {
  const r = rig({}, { state: { canEdit: false } })
  r.core.emit('file', 'tap', { anchor: { x: 0, y: 0, width: 1, height: 1 } })
  // Edit is disabled: skipped
  assert.equal(r.core.menu.key('ArrowRight'), true)
  let v = r.core.menu.view()!
  assert.deepEqual([v.item, v.zone, v.anchor, v.focus], ['tools', 'bar', null, 'copy'])
  r.core.menu.key('ArrowRight')
  r.core.menu.key('ArrowRight')
  assert.equal(r.core.menu.view()?.item, 'file', 'wraps')
  r.core.menu.key('ArrowLeft')
  assert.equal(r.core.menu.view()?.item, 'view', 'wraps the other way')
  // Tools hidden: skipped
  r.state.pro = false
  r.core.refresh()
  r.core.menu.key('ArrowLeft')
  assert.equal(r.core.menu.view()?.item, 'file')
})

test('in a menu bar, ArrowRight on a side submenu opens it and ArrowLeft closes it first', () => {
  const r = rig()
  r.core.menu.open({ item: 'file', zone: 'bar', source: 'key' })
  r.core.menu.key('ArrowDown')
  assert.equal(r.core.menu.view()?.focus, 'export')
  r.core.menu.key('ArrowRight')
  {
    const v = r.core.menu.view()!
    assert.deepEqual([v.item, v.path, v.focus], ['file', ['export'], 'stl'])
  }
  r.core.menu.key('ArrowLeft')
  assert.deepEqual([r.core.menu.view()?.item, r.core.menu.view()?.path, r.core.menu.view()?.focus], ['file', [], 'export'])
  // inside an open side submenu, ArrowRight on a plain entry goes on to the next menu
  r.core.menu.key('ArrowRight')
  r.core.menu.key('ArrowRight')
  assert.equal(r.core.menu.view()?.item, 'edit')
})

test('a programmatic menu of a bar item steps too; a menu button in a dock does not', () => {
  const r = rig()
  r.core.menu.open({ item: 'file' })
  r.core.menu.key('ArrowRight')
  assert.equal(r.core.menu.view()?.item, 'edit')
  r.core.menu.open({ item: 'add', zone: 'dock', source: 'key' })
  assert.equal(r.core.menu.key('ArrowLeft'), false)
  r.core.menu.key('ArrowRight')
  assert.equal(r.core.menu.view()?.item, 'add')
})

test('short names: text, per language, plural, absent', () => {
  const items = {
    ...spec().items,
    a: it('action', { icon: 'x', short: 'Ab' }),
    b: it('action', { icon: 'x', short: { en: 'En', fr: 'Fr' } }),
    c: it('action', { icon: 'x', short: { count: 'n', one: '{n} part', other: '{n} parts' } }),
    d: it('action', { icon: 'x' }),
  }
  const s = spec({ items, zones: { dock: { kind: 'dock', items: ['a', 'b', 'c', 'd'] } } })
  assert.deepEqual(checkLayout(s).errors, [])
  const state: Record<string, unknown> = { n: 2 }
  const core = createLayoutCore(s, { state: () => state, lang: 'fr' })
  assert.deepEqual(zoneItems(core.view(), 'dock').map((i) => i.short), ['Ab', 'Fr', '2 parts', null])
  state.n = 1
  core.setLang('en')
  assert.deepEqual(zoneItems(core.view(), 'dock').map((i) => i.short), ['Ab', 'En', '1 part', null])
  assert.ok(checkLayout(spec({ items: { ...items, a: it('action', { short: 3 }) } })).errors.some((e) => e.includes('items.a.short')))
  const header = checkLayout(spec({ items: { ...items, h: it('header', { short: 'H' }) }, menus: { '*': ['h', 'copy'] } }))
  assert.ok(header.warnings.some((w) => w.includes('items.h.short') && w.includes('ignored')))
})

test('layout.item: the view of any item, placed or not', () => {
  const r = rig()
  const stl = r.core.item('stl')!
  assert.deepEqual([stl.label, stl.key, stl.enabled, stl.focused], ['STL', 'Mod+E', true, false])
  r.state.canExport = false
  assert.equal(r.core.item('stl')?.enabled, false)
  assert.equal(r.core.item('copy')?.id, 'copy')
  const file = r.core.item('file')!
  assert.deepEqual([file.expands, file.active], [true, false])
  r.core.emit('file', 'tap')
  assert.equal(r.core.item('file')?.active, true)
  r.state.pro = false
  assert.equal(r.core.item('tools'), null)
  assert.equal(r.core.item('ghost'), null)
  const other = createLayoutCore(spec({ items: { ...spec().items, h: it('header'), n: it('note'), u: it('action', { command: 'go' }) }, menus: { '*': ['h', 'n', 'u'] } }))
  other.commands.command('go', () => {})
  assert.equal(other.item('h'), null)
  assert.equal(other.item('n'), null)
  assert.equal(other.item('u')?.key, null)
})

test('bindings: the options of the menus of a zone, when their conditions hold', () => {
  const r = rig()
  const b = r.core.bindings()
  assert.deepEqual(b.undo, ['key:Mod+Z'])
  assert.deepEqual([b.save, b.stl, b.copy, b.extrude, b.grid, b.red, b.wire], [['key:Mod+S'], ['key:Mod+E'], ['key:Mod+C'], ['key:Mod+X'], ['key:G'], ['key:R'], ['key:K']])
  assert.equal(b.wipe, undefined, 'confirm')
  assert.equal(b.name, undefined, 'input')
  assert.equal(b.r1, undefined, 'a provider is not walked')
  // the entry's own condition, then those of each submenu above
  r.state.canExport = false
  r.state.pro = false
  r.core.refresh()
  const c = r.core.bindings()
  assert.equal(c.stl, undefined)
  assert.equal(c.extrude, undefined, 'the submenu "more" is hidden')
  r.state.canEdit = false
  r.core.refresh()
  assert.deepEqual(r.core.bindings().copy, ['key:Mod+C'], 'still reached through the button of the dock')
})

test('bindings: a zone item comes first, and a zone a mode hides takes its menus\' keys with it', () => {
  const items = { ...spec().items, undo: it('action', { icon: 'undo', key: 'Mod+S' }) }
  const r = rig({ items, modes: { play: { bar: null, dock: null } } })
  assert.deepEqual(r.core.bindings().undo, ['key:Mod+S'])
  r.core.setMode('play')
  assert.deepEqual(r.core.bindings(), {})
  assert.equal(r.commands.run('save'), false)
  assert.equal(r.calls.length, 0)
})

test('bindings: nothing of the context menus is bound', () => {
  const { core } = rig({ zones: { dock: { kind: 'dock', items: ['undo'] } }, menus: { '*': ['copy', 'save'] } })
  assert.deepEqual(Object.keys(core.bindings()), ['undo'])
})

test('a bound key runs what the menu entry does', () => {
  const settings: Record<string, unknown> = { 'view.grid': false, 'view.color': 'blue' }
  const r = rig()
  r.commands.toggle('view.grid', { get: () => settings['view.grid'] as boolean, set: (v) => { settings['view.grid'] = v } })
  r.commands.choice('view.color', { options: ['red', 'blue'], get: () => settings['view.color'] as string, set: (v) => { settings['view.color'] = v } })
  const run = (key: string) => r.commands.run(commandOf(r.core.bindings(), key)!, { source: 'key' })
  // a command and its args
  assert.equal(run('Mod+S'), true)
  assert.deepEqual([r.calls[0].name, r.calls[0].args.as, r.calls[0].args.target, r.calls[0].source], ['file.save', false, null, 'key'])
  // an app command named like the item
  assert.equal(run('Mod+E'), true)
  assert.equal(r.calls[1].name, 'stl')
  // a toggle of a setting, a toggle of a choice
  assert.equal(run('G'), true)
  assert.equal(settings['view.grid'], true)
  assert.equal(run('R'), true)
  assert.equal(settings['view.color'], 'red')
})

test('the key command of a menu option refuses what is not reachable or not enabled', () => {
  const r = rig()
  assert.equal(r.commands.run('save'), true)
  r.state.canEdit = false
  r.state.pro = false
  r.core.refresh()
  assert.equal(r.commands.run('red', { source: 'key' }), false, 'no such choice declared')
  r.state.canExport = false
  r.core.refresh()
  assert.equal(r.commands.run('wipe'), true, 'the app has its own command of that name')
  const own = createLayoutCore(spec({ modes: { play: { bar: null } } }), { state: () => ({}) })
  let ran = 0
  own.commands.command('file.save', () => { ran++ })
  assert.equal(own.commands.run('save'), true)
  own.setMode('play')
  assert.equal(own.commands.run('save'), false)
  assert.equal(ran, 1)
})

test('the key of a placed menu item opens its menu and focuses the first entry', () => {
  const items = { ...spec().items, file: it('menu', { label: 'File', key: 'Alt+F', items: ['save', 'export'] }) }
  const r = rig({ items })
  assert.deepEqual(r.core.bindings().file, ['key:Alt+F'])
  assert.equal(r.commands.run('file', { source: 'key' }), true)
  assert.deepEqual([r.core.menu.view()?.item, r.core.menu.view()?.focus], ['file', 'save'])
  assert.equal(r.commands.run('file', { source: 'key' }), true)
  assert.equal(r.core.menu.view(), null)
})

test('two items on one key are reported through the menus of a placed menu item', () => {
  const items = { ...spec().items, undo: it('action', { icon: 'undo', key: 'Mod+X' }) }
  assert.ok(checkLayout(spec({ items })).warnings.some((w) => w.includes('Mod+X') && w.includes('extrude') && w.includes('undo')))
  // not through a menu that no zone holds, nor a confirm entry
  assert.deepEqual(checkLayout(spec({ items, zones: { dock: { kind: 'dock', items: ['undo'] } } })).warnings.filter((w) => w.includes('Mod+X')), [])
  const wipe = { ...spec().items, undo: it('action', { icon: 'undo', key: 'Mod+W' }) }
  assert.deepEqual(checkLayout(spec({ items: wipe })).warnings.filter((w) => w.includes('Mod+W')), [])
})
