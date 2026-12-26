import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import { checkLayout, createLayoutCore, formatKey, parseLayout, type LayoutCoreOptions, type MenuEntry, type MenuProviderEntry, type MenuView } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, label: type, ...over })

const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['tool'] } },
  items: {
    tool: it('tool', { icon: 'circle' }),
    copy: it('action', { label: 'Copy', key: 'Mod+C' }),
    del: it('action', { label: 'Delete', command: 'remove', args: { hard: true }, show: '!target.locked' }),
    lock: it('toggle', { label: 'Lock', active: 'target.locked' }),
    wipe: it('action', { label: 'Wipe', confirm: true }),
    off: it('action', { label: 'Off', when: 'target:nothing' }),
    red: it('action', { label: 'Red', command: 'paint', args: { couleur: 'rouge' }, active: 'target.couleur:rouge' }),
    blue: it('action', { label: 'Blue', command: 'paint', args: { couleur: 'bleu' } }),
    colors: it('menu', { label: 'Color', items: ['red', 'blue'] }),
    recent: it('menu', { label: 'Recent', provider: 'recent' }),
    paste: it('action', { label: 'Paste' }),
    undo: it('action', { label: 'Undo', key: 'Mod+Shift+Z' }),
  },
  menus: {
    piece: ['copy', '|', 'del', 'lock', '|', 'colors', 'recent', '|', 'wipe', 'off'],
    '*': ['paste', 'undo'],
  },
  ...over,
})

function rig(over: Record<string, unknown> = {}, opts: LayoutCoreOptions & { state?: Record<string, unknown> } = {}) {
  const state: Record<string, unknown> = { ...(opts.state ?? {}) }
  const commands = createCommands({ state: () => state })
  const calls: { name: string; args: Record<string, unknown>; at?: unknown; source?: string }[] = []
  for (const name of ['copy', 'remove', 'paint', 'wipe', 'paste', 'undo', 'lock', 'pick', 'f1']) {
    commands.command(name, (e) => { calls.push({ name, args: e.args, at: e.at, source: e.source }) })
  }
  const core = createLayoutCore(spec(over), { commands, state: () => state, ...opts })
  const views: (MenuView | null)[] = []
  core.menu.subscribe((v) => views.push(v))
  return { core, state, commands, calls, views }
}
const ids = (entries: MenuEntry[]): string[] => entries.map((e) => (e.type === 'item' ? e.item.id : e.type === 'submenu' ? e.item.id : e.type === 'group' ? e.items.map((i) => i.id).join('+') : '|'))
const at = { x: 10, y: 20 }
const piece = { type: 'piece', id: 'p1', data: { locked: false, couleur: 'rouge' } }

test('menus: parsing, unknown ids, groups, separators, reserved id, same item in zones and menus', () => {
  const s = parseLayout(spec())
  assert.deepEqual(Object.keys(s.menus ?? {}), ['piece', '*'])
  assert.equal(s.items.del.command, 'remove')
  assert.deepEqual(s.items.del.args, { hard: true })
  assert.equal(s.items.copy.icon, '')
  assert.deepEqual(checkLayout(spec()), { errors: [], warnings: [] })
  assert.ok(checkLayout(spec({ menus: { piece: ['nope'] } })).errors.some((e) => e.includes('menus.piece[0]') && e.includes('"nope"')))
  assert.ok(checkLayout(spec({ menus: [] })).errors.some((e) => e.startsWith('menus:')))
  assert.ok(checkLayout(spec({ menus: { 'bad type': [] } })).errors.some((e) => e.includes('menus.bad type')))
  assert.ok(checkLayout(spec({ menus: { piece: [['copy', ['x']]] } })).errors.some((e) => e.includes('cannot be nested')))
  // an item in a zone and in several menus is fine
  const both = spec({ items: { ...spec().items, copy: it('action', { icon: 'copy' }) }, zones: { bottom: { kind: 'dock', items: ['copy'] } }, menus: { a: ['copy'], b: ['copy', '|', ['paste', 'undo']] } })
  assert.deepEqual(checkLayout(both).errors, [])
  assert.ok(checkLayout(spec({ items: { ...spec().items, menu: it('action', { icon: 'x' }) } })).errors.some((e) => e.includes('items.menu') && e.includes('reserved')))
})

test('menu items: items xor provider, args and command checks, icon rules, cycles', () => {
  const items = spec().items
  const errs = (extra: Record<string, unknown>, menus?: Record<string, unknown>) =>
    checkLayout(spec({ items: { ...items, ...extra }, ...(menus ? { menus } : {}) })).errors
  assert.ok(errs({ m: it('menu') }).some((e) => e.includes('items.m') && e.includes('exactly one')))
  assert.ok(errs({ m: it('menu', { items: ['copy'], provider: 'p' }) }).some((e) => e.includes('exactly one')))
  assert.ok(errs({ m: it('menu', { provider: '' }) }).some((e) => e.includes('items.m.provider')))
  assert.ok(errs({ m: it('menu', { items: ['ghost'] }) }).some((e) => e.includes('items.m.items[0]')))
  assert.ok(errs({ a: it('action', { args: [] }) }).some((e) => e.includes('items.a.args')))
  assert.ok(errs({ a: it('action', { command: '' }) }).some((e) => e.includes('items.a.command')))
  assert.ok(errs({ a: it('menu', { items: ['b'] }), b: it('menu', { items: ['a'] }) }, { '*': ['a'] }).some((e) => e.includes('loop')))
  assert.ok(errs({ a: it('menu', { items: ['a'] }) }, { '*': ['a'] }).some((e) => e.includes('loop')))
  // an icon is required for an item placed in a zone, not for one used in menus or nowhere
  assert.ok(!errs({ z: it('action') }, { '*': ['copy'] }).some((e) => e.includes('items.z.icon')))
  assert.ok(checkLayout(spec({ zones: { bottom: { kind: 'dock', items: ['tool', 'copy'] } } })).errors.some((e) => e.includes('items.copy.icon')))
  assert.ok(checkLayout(spec({ items: { ...items, copy: it('action', { icon: 'Bad' }) } })).errors.some((e) => e.includes('items.copy.icon')))
})

test('menu per target, with the "*" fallback and no menu at all', () => {
  const { core } = rig()
  assert.equal(core.menu.open({ at, target: piece }), true)
  assert.deepEqual(core.menu.view()?.target, piece)
  assert.deepEqual(core.menu.view()?.at, at)
  assert.ok(ids(core.menu.view()!.entries).includes('colors'))
  core.menu.open({ at, target: { type: 'fil' } })
  assert.deepEqual(ids(core.menu.view()!.entries), ['paste', 'undo'])
  core.menu.open({ at, source: 'mouse' })
  assert.equal(core.menu.view()?.target, null)
  assert.equal(core.menu.view()?.source, 'mouse')
  assert.deepEqual(ids(core.menu.view()!.entries), ['paste', 'undo'])
  const bare = rig({ menus: { piece: ['copy'] } })
  assert.equal(bare.core.menu.open({ at, target: { type: 'fil' } }), false)
  assert.equal(bare.core.menu.view(), null)
  const none = createLayoutCore(parseLayout({ ...spec(), menus: undefined }))
  assert.equal(none.menu.open({ at }), false)
})

test('conditions read target, target.<key> and target.id', () => {
  const { core } = rig()
  core.menu.open({ at, target: piece })
  const root = core.menu.view()!.entries
  assert.ok(ids(root).includes('del'))
  const lock = root.find((e) => e.type === 'item' && e.item.id === 'lock')
  assert.equal(lock?.type === 'item' && lock.item.active, false)
  core.menu.open({ at, target: { ...piece, data: { locked: true } } })
  const locked = core.menu.view()!.entries
  assert.ok(!ids(locked).includes('del'))   // show: !target.locked
  assert.equal(locked.find((e) => e.type === 'item' && e.item.id === 'lock')?.type, 'item')
  const l2 = locked.find((e) => e.type === 'item' && e.item.id === 'lock')
  assert.equal(l2?.type === 'item' && l2.item.active, true)
  const off = locked.find((e) => e.type === 'item' && e.item.id === 'off')
  assert.equal(off?.type === 'item' && off.item.enabled, false)   // when: target:nothing
  const k = rig({
    items: { ...spec().items, a: it('action', { show: ['target:piece', 'target.id:p1'] }), b: it('action', { show: 'target:fil' }) },
    menus: { '*': ['a', 'b'] },
  }).core
  k.menu.open({ at, target: piece })
  assert.deepEqual(ids(k.menu.view()!.entries), ['a'])
})

test('state changes (and the app state) reach the open menu through subscribe', () => {
  const r = rig({ items: { ...spec().items, a: it('action', { show: 'flag' }) }, menus: { '*': ['a', 'paste'] } })
  r.core.menu.open({ at })
  assert.deepEqual(ids(r.core.menu.view()!.entries), ['paste'])
  const n = r.views.length
  r.state.flag = true
  r.core.refresh()
  assert.deepEqual(ids(r.core.menu.view()!.entries), ['a', 'paste'])
  assert.equal(r.views.length, n + 1)
  r.core.refresh()
  assert.equal(r.views.length, n + 1)   // never twice for the same view
  r.core.menu.close()
  assert.equal(r.views[r.views.length - 1], null)
  assert.equal(r.core.menu.close(), false)
})

test('separators collapse, hidden items go, disabled ones stay, empty submenus go', () => {
  const r = rig({
    items: { ...spec().items, h1: it('action', { show: 'no' }), h2: it('action', { show: 'no' }), sub: it('menu', { items: ['h1'] }) },
    menus: { '*': ['|', 'h1', '|', 'paste', '|', '|', 'h2', '|', 'sub', 'off', '|'] },
  })
  r.core.menu.open({ at })
  assert.deepEqual(ids(r.core.menu.view()!.entries), ['paste', '|', 'off'])
  const off = r.core.menu.view()!.entries[2]
  assert.equal(off.type === 'item' && off.item.enabled, false)
  // everything hidden: it does not open
  const none = rig({ menus: { '*': ['h1'] }, items: { ...spec().items, h1: it('action', { show: 'no' }) } })
  assert.equal(none.core.menu.open({ at }), false)
  // groups stay together
  const g = rig({ menus: { '*': [['paste', 'undo'], '|', 'copy'] } })
  g.core.menu.open({ at })
  assert.deepEqual(ids(g.core.menu.view()!.entries), ['paste+undo', '|', 'copy'])
})

test('providers: entries, command and args, active, enabled, key, sync only, a missing or failing provider drops the submenu', () => {
  const seen: unknown[] = []
  const r = rig({}, {
    lang: 'en',
    providers: {
      recent: (t) => { seen.push(t); return [{ id: 'f1', label: { fr: 'Un', en: 'One' }, icon: 'file', args: { n: 1 }, key: 'Mod+1' }, { id: 'f2', label: 'Two', command: 'pick', enabled: false, active: true }] },
    },
  })
  r.core.menu.open({ at, target: piece })
  assert.deepEqual(seen[0], piece)
  r.core.menu.openSubmenu('recent')
  const sub = r.core.menu.view()!.entries.find((e) => e.type === 'submenu' && e.item.id === 'recent')
  assert.ok(sub && sub.type === 'submenu' && sub.open)
  const list = (sub as Extract<MenuEntry, { type: 'submenu' }>).entries!
  assert.deepEqual(ids(list), ['f1', 'f2'])
  const f1 = list[0].type === 'item' ? list[0].item : null
  assert.equal(f1?.label, 'One')
  assert.equal(f1?.icon, 'file')
  assert.equal(f1?.keyLabel, formatKey('Mod+1'))
  const f2 = list[1].type === 'item' ? list[1].item : null
  assert.deepEqual([f2?.enabled, f2?.active], [false, true])
  assert.equal(r.core.menu.activate('f2'), false)
  assert.equal(r.core.menu.activate('f1'), true)
  assert.equal(r.calls.length, 1)
  assert.equal(r.calls[0].name, 'f1')   // command defaults to the entry id
  assert.equal(r.calls[0].args.n, 1)
  // no provider given, or one that throws
  const none = rig()
  none.core.menu.open({ at, target: piece })
  assert.ok(!ids(none.core.menu.view()!.entries).includes('recent'))
  const origError = console.error
  console.error = () => {}
  try {
    const bad = rig({}, { providers: { recent: () => { throw new Error('boom') } } })
    bad.core.menu.open({ at, target: piece })
    assert.ok(!ids(bad.core.menu.view()!.entries).includes('recent'))
  } finally { console.error = origError }
})

test('submenus: open, switch, close, only the open one lists its entries', () => {
  const r = rig({ items: { ...spec().items, deep: it('menu', { label: 'Deep', items: ['red', ['blue']] }), colors: it('menu', { label: 'Color', items: ['deep', 'blue'] }) } })
  r.core.menu.open({ at, target: piece })
  const colors = () => r.core.menu.view()!.entries.find((e) => e.type === 'submenu' && e.item.id === 'colors') as Extract<MenuEntry, { type: 'submenu' }>
  assert.deepEqual([colors().open, colors().entries], [false, null])
  assert.equal(r.core.menu.openSubmenu('colors'), true)
  assert.deepEqual(r.core.menu.view()!.path, ['colors'])
  assert.deepEqual(ids(colors().entries!), ['deep', 'blue'])
  assert.equal(r.core.menu.openSubmenu('deep'), true)
  assert.deepEqual(r.core.menu.view()!.path, ['colors', 'deep'])
  assert.equal(r.core.menu.openSubmenu('recent'), false)   // not a submenu with entries (no provider)
  assert.equal(r.core.menu.openSubmenu('copy'), false)
  assert.equal(r.core.menu.openSubmenu('ghost'), false)
  r.core.menu.openSubmenu('colors')   // back to one level
  assert.deepEqual(r.core.menu.view()!.path, ['colors'])
  // a closed menu has no submenu to open
  r.core.menu.close()
  assert.equal(r.core.menu.openSubmenu('colors'), false)
})

test('activation runs the command with the args, target, at and source menu, then closes', () => {
  const r = rig()
  r.core.menu.open({ at, target: piece, source: 'mouse' })
  assert.equal(r.core.menu.activate('del'), true)
  assert.deepEqual(r.calls[0], { name: 'remove', args: { hard: true, target: piece }, at, source: 'menu' })
  assert.equal(r.core.menu.view(), null)
  assert.equal(r.views[r.views.length - 1], null)
  // a submenu item with command + args
  r.core.menu.open({ at, target: piece })
  r.core.menu.openSubmenu('colors')
  r.core.menu.activate('blue')
  assert.equal(r.calls[1].name, 'paint')
  assert.equal(r.calls[1].args.couleur, 'bleu')
  assert.equal(r.calls[1].source, 'menu')
  // default command is the item id; a null target is passed as null
  r.core.menu.open({ at })
  r.core.menu.activate('paste')
  assert.deepEqual(r.calls[2], { name: 'paste', args: { target: null }, at, source: 'menu' })
  // disabled, hidden, unknown, and a closed menu
  r.core.menu.open({ at, target: piece })
  assert.equal(r.core.menu.activate('off'), false)
  assert.equal(r.core.menu.activate('ghost'), false)
  assert.equal(r.core.menu.activate('colors'), true)   // opens
  assert.equal(r.calls.length, 3)
  r.core.menu.close()
  assert.equal(r.core.menu.activate('copy'), false)
})

test('toggle in a menu: choice + option and setting follow the commands', () => {
  const state: Record<string, unknown> = {}
  const commands = createCommands({ state: () => state })
  let grid = false
  commands.toggle('grid', { get: () => grid, set: (v) => { grid = v } })
  let mode = 'a'
  commands.choice('mode', { options: ['a', 'b'], get: () => mode, set: (v) => { mode = v } })
  const core = createLayoutCore({
    version: 1, zones: {}, items: {
      grid: it('toggle', { label: 'Grid' }), modeB: it('toggle', { label: 'B', choice: 'mode', option: 'b' }),
    }, menus: { '*': ['grid', 'modeB'] },
  }, { commands })
  core.menu.open({ at })
  const act = (id: string) => { const e = core.menu.view()!.entries.find((x) => x.type === 'item' && x.item.id === id); return e?.type === 'item' ? e.item.active : null }
  assert.deepEqual([act('grid'), act('modeB')], [false, false])
  core.menu.activate('grid')
  assert.equal(grid, true)
  core.menu.open({ at })
  assert.equal(act('grid'), true)
  core.menu.activate('modeB')
  assert.equal(mode, 'b')
  core.menu.open({ at })
  assert.equal(act('modeB'), true)
})

test('confirm: the first activation arms, the second fires; closing drops it', () => {
  const r = rig()
  r.core.menu.open({ at, target: piece })
  assert.equal(r.core.menu.activate('wipe'), true)
  assert.equal(r.calls.length, 0)
  const item = () => { const e = r.core.menu.view()!.entries.find((x) => x.type === 'item' && x.item.id === 'wipe'); return e?.type === 'item' ? e.item : null }
  assert.equal(item()?.armed, true)
  r.core.menu.activate('wipe')
  assert.equal(r.calls.length, 1)
  assert.equal(r.calls[0].name, 'wipe')
  assert.equal(r.core.menu.view(), null)
  r.core.menu.open({ at, target: piece })
  r.core.menu.activate('wipe')
  r.core.menu.close()
  r.core.menu.open({ at, target: piece })
  assert.equal(item()?.armed, false)
})

test('keyboard: arrows skip disabled and separators and wrap, Home/End, submenus, Enter, Space, Escape', () => {
  const r = rig()
  r.core.menu.open({ at, target: piece })
  const focus = () => r.core.menu.view()!.focus
  assert.equal(focus(), null)
  assert.equal(r.core.menu.key('ArrowDown'), true)
  assert.equal(focus(), 'copy')
  r.core.menu.key('ArrowDown'); assert.equal(focus(), 'del')
  r.core.menu.key('ArrowDown'); assert.equal(focus(), 'lock')
  r.core.menu.key('ArrowDown'); assert.equal(focus(), 'colors')
  r.core.menu.key('End'); assert.equal(focus(), 'wipe')   // `off` is disabled
  r.core.menu.key('ArrowDown'); assert.equal(focus(), 'copy')   // wraps
  r.core.menu.key('ArrowUp'); assert.equal(focus(), 'wipe')
  r.core.menu.key('Home'); assert.equal(focus(), 'copy')
  const focused = r.core.menu.view()!.entries.flatMap((e) => (e.type === 'item' && e.item.focused ? [e.item.id] : []))
  assert.deepEqual(focused, ['copy'])
  assert.equal(r.core.menu.key('ArrowRight'), false)   // not a submenu
  r.core.menu.key('ArrowDown'); r.core.menu.key('ArrowDown'); r.core.menu.key('ArrowDown')
  assert.equal(focus(), 'colors')
  assert.equal(r.core.menu.key('ArrowRight'), true)
  assert.deepEqual(r.core.menu.view()!.path, ['colors'])
  assert.equal(focus(), 'red')
  r.core.menu.key('ArrowDown'); assert.equal(focus(), 'blue')
  r.core.menu.key('ArrowDown'); assert.equal(focus(), 'red')
  assert.equal(r.core.menu.key('ArrowLeft'), true)
  assert.deepEqual([r.core.menu.view()!.path, focus()], [[], 'colors'])
  assert.equal(r.core.menu.key('ArrowLeft'), false)
  r.core.menu.key('Enter')   // opens the submenu
  assert.deepEqual(r.core.menu.view()!.path, ['colors'])
  r.core.menu.key('Escape')  // one level
  assert.deepEqual([r.core.menu.view()!.path, focus()], [[], 'colors'])
  r.core.menu.key('ArrowUp'); r.core.menu.key('ArrowUp'); assert.equal(focus(), 'del')
  assert.equal(r.core.menu.key(' '), true)
  assert.equal(r.calls[0].name, 'remove')
  assert.equal(r.core.menu.view(), null)
  assert.equal(r.core.menu.key('ArrowDown'), false)   // closed
  r.core.menu.open({ at, target: piece })
  assert.equal(r.core.menu.key('Enter'), false)   // nothing focused
  assert.equal(r.core.menu.key('Escape'), true)
  assert.equal(r.core.menu.view(), null)
  assert.equal(r.core.menu.key('Escape'), false)
  r.core.menu.open({ at, target: piece, source: 'key' })
  assert.equal(r.core.menu.view()!.focus, 'copy')   // opened from the keyboard: the first entry has the focus
  assert.equal(r.core.menu.key('x'), false)
})

test('target option, DOM lookup with a fake element, "*" when nothing', () => {
  const el = (attrs: Record<string, string>, parent?: unknown) => ({
    closest: (sel: string) => (sel === '[data-gos-target]' ? (parent ?? { getAttribute: (n: string) => attrs[n] ?? null }) : null),
  })
  const piece1 = { getAttribute: (n: string) => ({ 'data-gos-target': 'piece', 'data-gos-id': 'p9' } as Record<string, string>)[n] ?? null }
  const r = rig()
  r.core.menu.open({ at, native: { target: el({}, piece1) } })
  assert.deepEqual(r.core.menu.view()!.target, { type: 'piece', id: 'p9' })
  assert.ok(ids(r.core.menu.view()!.entries).includes('copy'))
  r.core.menu.open({ at, native: { target: { closest: () => null } } })
  assert.equal(r.core.menu.view()!.target, null)
  r.core.menu.open({ at, native: { target: {} } })   // no closest (text node, SSR)
  assert.equal(r.core.menu.view()!.target, null)
  // the option wins, with the native event passed; null falls back to the DOM
  const got: unknown[] = []
  const o = rig({}, { target: (p, n) => { got.push([p, n]); return n && (n as { x?: number }).x === 1 ? { type: 'piece', id: 'o1', data: { locked: true } } : null } })
  const native = { x: 1, target: el({}, piece1) }
  o.core.menu.open({ at, native: native as unknown as Event })
  assert.deepEqual(got[0], [at, native])
  assert.deepEqual(o.core.menu.view()!.target, { type: 'piece', id: 'o1', data: { locked: true } })
  o.core.menu.open({ at, native: { x: 2, target: el({}, piece1) } as unknown as Event })
  assert.equal(o.core.menu.view()!.target?.id, 'p9')
  // an explicit target beats both
  o.core.menu.open({ at, target: { type: 'fil' }, native: native as unknown as Event })
  assert.equal(o.core.menu.view()!.target?.type, 'fil')
})

test('the menu command: opened by os.run at e.at, an app command of the same name wins', () => {
  const r = rig()
  assert.equal(r.commands.run('menu', { at, source: 'mouse', target: piece }), true)
  assert.deepEqual(r.core.menu.view()?.target, piece)
  assert.equal(r.core.menu.view()?.source, 'mouse')
  assert.deepEqual(r.core.menu.view()?.at, at)
  r.core.menu.close()
  // the command goes with the layout
  const own = { calls: 0 }
  const commands = createCommands({ state: () => ({}) })
  const core = createLayoutCore(spec(), { commands })
  const off = commands.command('menu', () => { own.calls++ })
  commands.run('menu', { at })
  assert.equal(own.calls, 1)
  assert.equal(core.menu.view(), null)
  off()
  commands.run('menu', { at })
  assert.notEqual(core.menu.view(), null)
  // a layout without menus registers none
  const c2 = createCommands({ state: () => ({}) })
  createLayoutCore({ ...spec(), menus: undefined }, { commands: c2 })
  assert.equal(c2.describe().some((d) => d.name === 'menu'), false)
  core.destroy()
  assert.equal(core.menu.open({ at }), false)
})

test('shortcuts: the item key, else the key bound to its command; keyLabel for the platform', () => {
  const state = {}
  const commands = createCommands({ state: () => state, bindings: () => resolveBindings({ remove: ['key:Mod+Backspace', 'mouse:rightClick'], paste: ['key:Mod+V'] }) })
  for (const n of ['remove', 'paste']) commands.command(n, () => {})
  const core = createLayoutCore(spec(), { commands })
  core.menu.open({ at, target: piece })
  const get = (id: string) => { const e = core.menu.view()!.entries.find((x) => x.type === 'item' && x.item.id === id); return e?.type === 'item' ? e.item : null }
  assert.equal(get('copy')?.key, 'Mod+C')
  assert.equal(get('del')?.key, 'Mod+Backspace')   // `remove` is the command of `del`
  assert.equal(get('lock')?.key, null)
  assert.equal(get('lock')?.keyLabel, null)
  assert.equal(get('copy')?.keyLabel, formatKey('Mod+C'))
  core.menu.open({ at })
  assert.equal(get('paste')?.key, 'Mod+V')
  // zone items carry a keyLabel too
  const z = createLayoutCore({ version: 1, zones: { d: { kind: 'dock', items: ['a'] } }, items: { a: it('action', { icon: 'x', key: 'Mod+Shift+Z' }) } })
  const a = z.view().zones[0].entries[0]
  assert.equal(a.type === 'item' && a.item.keyLabel, formatKey('Mod+Shift+Z'))
})

test('formatKey: macOS symbols, elsewhere names', () => {
  assert.equal(formatKey('Mod+Shift+Z', { mac: true }), '⇧⌘Z')
  assert.equal(formatKey('Mod+Alt+Shift+Ctrl+k', { mac: true }), '⌃⌥⇧⌘K')
  assert.equal(formatKey('Meta+D', { mac: true }), '⌘D')
  assert.equal(formatKey('Alt+ArrowUp', { mac: true }), '⌥↑')
  assert.equal(formatKey('Shift+F10', { mac: true }), '⇧F10')
  assert.equal(formatKey('Mod+Shift+Z', { mac: false }), 'Ctrl+Shift+Z')
  assert.equal(formatKey('Mod+D', { mac: false }), 'Ctrl+D')
  assert.equal(formatKey('Alt+Space', { mac: false }), 'Alt+Space')
  assert.equal(formatKey('Delete', { mac: false }), 'Delete')
  assert.equal(formatKey('Mod++', { mac: false }), 'Ctrl++')
  assert.equal(formatKey('', { mac: true }), '')
  // default: detected from navigator, none under node
  assert.equal(formatKey('Mod+D'), typeof (globalThis as { navigator?: unknown }).navigator === 'undefined' ? 'Ctrl+D' : formatKey('Mod+D'))
})

test('menu title: object form with i18n label, array form stays valid, bad forms are errors', () => {
  const o = { piece: { label: { fr: 'Pièce', en: 'Piece' }, items: ['copy', 'del'] }, fil: ['copy'], '*': { items: ['paste'] } }
  const s = parseLayout(spec({ menus: o }))
  assert.deepEqual(s.menus?.piece, { label: { fr: 'Pièce', en: 'Piece' }, items: ['copy', 'del'] })
  assert.deepEqual(s.menus?.fil, { items: ['copy'] })
  assert.deepEqual(parseLayout(s as unknown as Record<string, unknown>).menus, s.menus)   // idempotent
  assert.deepEqual(checkLayout(spec({ menus: o })).errors, [])
  assert.ok(checkLayout(spec({ menus: { piece: { label: 3, items: ['copy'] } } })).errors.some((e) => e.startsWith('menus.piece.label')))
  assert.ok(checkLayout(spec({ menus: { piece: { label: 'x' } } })).errors.some((e) => e.startsWith('menus.piece.items')))
  assert.ok(checkLayout(spec({ menus: { piece: { items: ['nope'] } } })).errors.some((e) => e.includes('menus.piece.items[0]')))
  const r = rig({ menus: o })
  r.core.menu.open({ at, target: piece })
  assert.equal(r.core.menu.view()?.title, 'Pièce')
  r.core.setLang('en')
  assert.equal(r.core.menu.view()?.title, 'Piece')
  r.core.menu.open({ at, target: { type: 'fil' } })
  assert.equal(r.core.menu.view()?.title, null)
  r.core.menu.open({ at })
  assert.equal(r.core.menu.view()?.title, null)
})

test('menu command: Shift + right click leaves the native menu alone, Shift+F10 and plain right click open', () => {
  const commands = createCommands({ state: () => ({}), bindings: () => resolveBindings({ menu: ['mouse:rightClick', 'key:Shift+F10'] }) })
  const r = rig({}, { commands })
  assert.equal(commands.trigger('mouse:rightClick', { at, mods: { shift: true } }), false)
  assert.equal(r.core.menu.view(), null)
  assert.equal(commands.trigger('mouse:rightClick', { at }), true)
  assert.notEqual(r.core.menu.view(), null)
  r.core.menu.close()
  assert.equal(commands.trigger('key:Shift+F10', { at, mods: { shift: true } }), true)
  assert.notEqual(r.core.menu.view(), null)
})

// ---- v1.1: titles, headers, inline, computed labels, swatches, keepOpen, input, duplicate keys, touch2 ----

const v11 = (over: Record<string, unknown> = {}) => spec({
  items: {
    tool: it('tool', { icon: 'circle', key: 'Mod+Z' }),
    h: it('header', { label: 'Fils' }),
    h2: it('header', { label: 'Autre' }),
    wires: it('menu', { provider: 'wires', inline: true }),
    inl: it('menu', { items: ['red', 'blue'], inline: true, when: 'target.ok' }),
    unbridge: it('action', {
      color: 'danger', confirm: true,
      label: { count: 'target.bridges', one: 'Retirer le pont', other: 'Retirer les {target.bridges} ponts' },
    }),
    undo: it('action', { label: 'Annuler', key: 'Mod+Z', keepOpen: true }),
    tint: it('action', { label: 'Couleur', input: 'color', swatch: 'target.color', command: 'paint', keepOpen: true }),
    red: it('action', { label: 'Rouge', swatch: '#ff0000', command: 'paint', args: { value: '#ff0000' } }),
    blue: it('action', { label: 'Bleu', command: 'paint' }),
    esc: it('action', { label: 'Pas {{x} {x}' }),
  },
  menus: {
    piece: { label: '{target.name}', swatch: 'target.color', items: ['undo', '|', 'h', 'wires', '|', 'tint', 'unbridge', 'esc'] },
    selection: { label: { count: 'target.count', one: '1 pièce choisie', other: '{target.count} pièces choisies', zero: 'Rien' }, items: ['tint'] },
    inl: ['h2', 'inl'],
    onlyhead: ['h', '|', 'h2'],
    mix: ['red', 'h', '|', 'blue'],
  },
  ...over,
})
const wires = (): MenuProviderEntry[] => [
  { id: 'w1', label: 'Fil 1', color: 'danger', swatch: '#00ff00', keepOpen: true, confirm: true, command: 'paint' },
  { id: 'w1', label: 'dup' },
  { id: 'hw', kind: 'header', label: 'Sous' },
  { id: 'sep', label: '-', kind: 'separator' },
  { id: 'w2', label: 'Fil 2' },
]
const items = (es: MenuEntry[]) => es.flatMap((e) => (e.type === 'item' ? [e.item] : []))

test('v1.1: validation of the new fields, header, plural and inline', () => {
  const E = (over: Record<string, unknown>, extra: Record<string, unknown> = {}) => checkLayout(v11({ items: { ...v11().items, ...over }, ...extra })).errors
  const W = (over: Record<string, unknown>, extra: Record<string, unknown> = {}) => checkLayout(v11({ items: { ...v11().items, ...over }, ...extra })).warnings
  assert.deepEqual(checkLayout(v11()).errors, [])
  // plural
  assert.ok(E({ a: it('action', { label: {} }) }).length > 0)
  assert.ok(E({ a: it('action', { label: { count: 'n', one: 'x' } }) }).some((e) => e.includes('items.a.label') && e.includes('other')))
  assert.ok(E({ a: it('action', { label: { count: '', one: 'x', other: 'y' } }) }).some((e) => e.includes('count')))
  assert.ok(E({ a: it('action', { label: { count: 'n', one: 'x', other: 'y', many: 'z' } }) }).some((e) => e.includes('many')))
  assert.deepEqual(E({ a: it('action', { activeLabel: { count: 'n', one: 'x', other: 'y' } }) }), [])
  assert.deepEqual(E({ a: it('action', { ariaLabel: { count: 'n', one: 'x', other: 'y' } }) }), [])
  assert.ok(E({ a: it('action', { title: { count: 'n', one: 'x' } }) }).some((e) => e.includes('items.a.title') && e.includes('other')))
  assert.ok(E({}, { menus: { m: { label: { count: 'n', other: 'y' }, items: [] } } }).some((e) => e.includes('menus.m.label')))
  // swatch, keepOpen, input
  assert.ok(E({ a: it('action', { swatch: '' }) }).some((e) => e.includes('items.a.swatch')))
  assert.ok(E({}, { menus: { m: { swatch: 3, items: [] } } }).some((e) => e.includes('menus.m.swatch')))
  assert.ok(E({ a: it('action', { keepOpen: 'yes' }) }).some((e) => e.includes('items.a.keepOpen')))
  assert.ok(W({ m2: it('menu', { items: ['red'], keepOpen: true }) }).some((e) => e.includes('items.m2.keepOpen') && e.includes('ignored')))
  assert.ok(W({ h3: it('header', { keepOpen: true }) }).some((e) => e.includes('items.h3.keepOpen')))
  assert.ok(E({ a: it('action', { input: 'date' }) }).some((e) => e.includes('items.a.input')))
  assert.ok(E({ a: it('toggle', { input: 'color' }) }).some((e) => e.includes('items.a.input')))
  assert.ok(E({ a: it('action', { input: 'color', confirm: true }) }).some((e) => e.includes('items.a.input') && e.includes('confirm')))
  // inline
  assert.ok(E({ a: it('action', { inline: true }) }).some((e) => e.includes('items.a.inline')))
  assert.ok(E({ a: it('menu', { items: ['red'], inline: 1 }) }).some((e) => e.includes('items.a.inline')))
  assert.ok(!E({ a: it('menu', { provider: 'p', inline: true, label: undefined }) }).some((e) => e.includes('items.a.label')))
  assert.ok(E({ a: it('menu', { provider: 'p', label: undefined }) }).some((e) => e.includes('items.a.label')))
  // header: no icon, no command; in a zone a warning, in a group an error; key/command/confirm ignored with a warning
  assert.deepEqual(checkLayout(v11()).warnings.filter((w) => w.includes('header')), [])
  const hz = checkLayout(v11({ zones: { bottom: { kind: 'dock', items: ['tool', 'h'] } } }))
  assert.deepEqual(hz.errors, [])
  assert.ok(hz.warnings.some((w) => w.includes('items.h') && w.includes('header')))
  assert.ok(E({}, { menus: { m: [['h', 'red']] } }).some((e) => e.includes('header') && e.includes('group')))
  const hw = W({ h4: it('header', { key: 'Mod+K', command: 'c', confirm: true }) }, { menus: { m: ['h4'] } })
  for (const k of ['key', 'command', 'confirm']) assert.ok(hw.some((w) => w.includes(`items.h4.${k}`) && w.includes('ignored')), k)
  assert.equal(parseLayout(v11({ items: { ...v11().items, h4: it('header', { key: 'Mod+K', command: 'c', confirm: true }) } })).items.h4.key, undefined)
})

test('v1.1: duplicate keys count only for items placed in a zone, placedIds', async () => {
  const { placedIds } = await import('../src/layout/index.ts')
  const dup = (zoneItems: string[]) => spec({
    zones: { bottom: { kind: 'dock', items: zoneItems } },
    items: { ...spec().items, a: it('action', { icon: 'x', key: 'Mod+K' }), b: it('action', { icon: 'x', key: 'Mod+K' }) },
    menus: { m: ['a', 'b'] },
  })
  const both = checkLayout(dup(['a', 'b']))
  assert.ok(both.warnings.some((w) => w.includes('is also the key of')))
  assert.ok(!checkLayout(dup(['a'])).warnings.some((w) => w.includes('is also the key of')))   // b is only in a menu
  assert.ok(!checkLayout(dup([])).warnings.some((w) => w.includes('is also the key of')))
  assert.deepEqual([...placedIds(parseLayout(dup(['a'])))], ['a'])
  // bindings: an item only in menus does not warn
  const layer = { rename: ['key:Mod+K'] } as never
  assert.ok(checkLayout(dup(['a']), { bindings: layer }).warnings.some((w) => w.includes('items.a.key') && w.includes('rename')))
  assert.ok(!checkLayout(dup(['a']), { bindings: layer }).warnings.some((w) => w.includes('items.b.key')))
})

test('v1.1: menu title: {key}, plural, swatch, braces', () => {
  const r = rig(v11() as never, { providers: { wires } })
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: { name: 'Roue', color: '#abcdef', bridges: 2 } } })
  assert.equal(r.core.menu.view()?.title, 'Roue')
  assert.equal(r.core.menu.view()?.swatch, '#abcdef')
  r.core.menu.close()
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: { color: 'not a colour!', bridges: 2 } } })
  assert.equal(r.core.menu.view()?.title, null)   // an empty title is no title
  assert.equal(r.core.menu.view()?.swatch, null)
  r.core.menu.close()
  for (const [n, title] of [[0, 'Rien'], [1, '1 pièce choisie'], [3, '3 pièces choisies']] as const) {
    r.core.menu.open({ at, target: { type: 'selection', data: { count: n } } })
    assert.equal(r.core.menu.view()?.title, title)
    r.core.menu.close()
  }
  // an absent count falls on `other`, an absent key is ''
  r.core.menu.open({ at, target: { type: 'selection' } })
  assert.equal(r.core.menu.view()?.title, ' pièces choisies')
})

test('v1.1: computed labels on items (plural, {{, language), swatch and color on item views', () => {
  const r = rig(v11() as never, { providers: { wires } })
  const labelOf = (id: string) => {
    const e = r.core.menu.view()?.entries.flatMap((x) => (x.type === 'item' ? [x.item] : [])).find((i) => i.id === id)
    return e
  }
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: { name: 'N', color: '#123456', bridges: 1 } } })
  assert.equal(labelOf('unbridge')?.label, 'Retirer le pont')
  assert.equal(labelOf('unbridge')?.color, 'danger')
  assert.equal(labelOf('esc')?.label, 'Pas {x} ')
  assert.equal(labelOf('tint')?.swatch, '#123456')
  assert.equal(labelOf('tint')?.input, 'color')
  assert.equal(labelOf('undo')?.input, null)
  r.state.target = 1
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: { bridges: 4, color: 'url(x)' } } })
  assert.equal(labelOf('unbridge')?.label, 'Retirer les 4 ponts')
  assert.equal(labelOf('tint')?.swatch, null)   // the state value is no colour (url(...) is not one)
  // a literal swatch
  r.core.menu.close()
  r.core.menu.open({ at, target: { type: 'inl', data: { ok: true } } })
  assert.equal(labelOf('red')?.swatch, '#ff0000')
  assert.equal(labelOf('blue')?.swatch, null)
})

test('v1.1: headers and trimSeparators', () => {
  const r = rig(v11() as never, { providers: { wires } })
  const shape = (type: string, data: Record<string, unknown> = {}) => {
    r.core.menu.close()
    if (!r.core.menu.open({ at, target: { type, data } })) return null
    return r.core.menu.view()?.entries.map((e) => (e.type === 'header' ? `H:${e.id}:${e.label}` : e.type === 'item' ? e.item.id : e.type === 'separator' ? '|' : e.type))
  }
  // header followed by entries stays; a header with a separator / header / the end after it goes (with the separators it leaves doubled)
  assert.deepEqual(shape('mix'), ['red', '|', 'blue'])
  assert.equal(shape('onlyhead'), null)   // nothing is left
  assert.deepEqual(shape('inl', { ok: false }), ['H:h2:Autre', 'red', 'blue'])
  // a header followed by an empty provider goes
  const r2 = rig(v11() as never, { providers: { wires: () => [] } })
  r2.core.menu.open({ at, target: { type: 'piece', id: 'p', data: {} } })
  assert.ok(!r2.core.menu.view()?.entries.some((e) => e.type === 'header'))
  // a header hidden by `show`
  const r3 = rig(v11({ items: { ...v11().items, h: it('header', { label: 'Fils', show: 'target.on' }) } }) as never, { providers: { wires } })
  r3.core.menu.open({ at, target: { type: 'piece', id: 'p', data: {} } })
  assert.ok(!r3.core.menu.view()?.entries.some((e) => e.type === 'header'))
  // a header is no focus target: the keyboard skips it
  r.core.menu.close()
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: {} }, source: 'key' })
  const seen: (string | null)[] = []
  for (let i = 0; i < 8; i++) { seen.push(r.core.menu.view()?.focus ?? null); r.core.menu.key('ArrowDown') }
  assert.ok(!seen.includes('h'))
  assert.equal(r.core.menu.activate('h'), false)
})

test('v1.1: inline provider and inline items at the first level, show/when, provider entries fields and duplicate ids', () => {
  const r = rig(v11() as never, { providers: { wires } })
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: { name: 'N' } } })
  const es = r.core.menu.view()!.entries
  const flat = es.map((e) => (e.type === 'header' ? `H:${e.label}` : e.type === 'item' ? e.item.id : e.type === 'separator' ? '|' : e.type))
  assert.deepEqual(flat, ['undo', '|', 'H:Fils', 'w1', '|', 'w2', '|', 'tint', 'unbridge', 'esc'])
  const w1 = items(es).find((i) => i.id === 'w1')!
  assert.equal(w1.color, 'danger')
  assert.equal(w1.swatch, '#00ff00')
  assert.equal(items(es).filter((i) => i.id === 'w1').length, 1)
  assert.equal(items(es).find((i) => i.id === 'w1')?.label, 'Fil 1')   // the first wins
  // confirm of a provider entry: first activation arms, the second runs; keepOpen keeps the menu
  assert.equal(r.core.menu.activate('w1'), true)
  assert.equal(r.calls.length, 0)
  assert.equal(items(r.core.menu.view()!.entries).find((i) => i.id === 'w1')?.armed, true)
  assert.equal(r.core.menu.activate('w1'), true)
  assert.equal(r.calls.length, 1)
  assert.ok(r.core.menu.view())
  // inline items: `when` false disables them all
  r.core.menu.close()
  r.core.menu.open({ at, target: { type: 'inl', data: { ok: false } } })
  assert.deepEqual(items(r.core.menu.view()!.entries).map((i) => [i.id, i.enabled]), [['red', false], ['blue', false]])
})

test('v1.1: inline menu hidden by show leaves nothing', () => {
  const r = rig(v11({ items: { ...v11().items, inl: it('menu', { items: ['blue'], inline: true, show: 'target.ok' }) }, menus: { inl: ['inl', 'red'] } }) as never, { providers: { wires } })
  r.core.menu.open({ at, target: { type: 'inl', data: { ok: false } } })
  assert.deepEqual(items(r.core.menu.view()!.entries).map((i) => i.id), ['red'])
  r.core.menu.close()
  r.core.menu.open({ at, target: { type: 'inl', data: { ok: true } } })
  assert.deepEqual(items(r.core.menu.view()!.entries).map((i) => i.id), ['blue', 'red'])
})

test('v1.1: keepOpen keeps the menu, path, focus, and re-reads the target; others close', () => {
  let live: { type: string; id: string; data: Record<string, unknown> } = { type: 'piece', id: 'p', data: { name: 'Avant', bridges: 1 } }
  const r = rig(v11() as never, { providers: { wires }, target: () => live })
  r.core.menu.open({ at, native: {}, source: 'key' })
  assert.equal(r.core.menu.view()?.title, 'Avant')
  r.core.menu.key('ArrowDown')
  const focus = r.core.menu.view()?.focus
  assert.ok(focus)
  live = { type: 'piece', id: 'p', data: { name: 'Après', bridges: 3 } }
  assert.equal(r.core.menu.activate('undo'), true)
  assert.equal(r.calls.at(-1)?.name, 'undo')
  assert.equal(r.core.menu.view()?.title, 'Après')
  assert.equal(items(r.core.menu.view()!.entries).find((i) => i.id === 'unbridge')?.label, 'Retirer les 3 ponts')
  assert.equal(r.core.menu.view()?.focus, focus)
  // a different target id is not adopted
  live = { type: 'piece', id: 'other', data: { name: 'Autre' } }
  r.core.menu.activate('undo')
  assert.equal(r.core.menu.view()?.title, 'Après')
  // the args of the call still carry the target as it was
  assert.equal((r.calls.at(-1)?.args.target as { id: string }).id, 'p')
  // a command that is not keepOpen closes
  r.core.menu.activate('esc')
  assert.equal(r.core.menu.view(), null)
  // notifications: no duplicate
  const n = r.views.length
  r.core.menu.close()
  assert.equal(r.views.length, n)
})

test('v1.1: keepOpen inside a submenu keeps the path', () => {
  const r = rig(v11({
    items: { ...v11().items, sub: it('menu', { label: 'Sub', items: ['undo', 'blue'] }) },
    menus: { piece: ['sub', 'red'] },
  }) as never)
  r.core.menu.open({ at, target: { type: 'piece', id: 'p' } })
  r.core.menu.openSubmenu('sub')
  assert.deepEqual(r.core.menu.view()?.path, ['sub'])
  r.core.menu.activate('undo')
  assert.deepEqual(r.core.menu.view()?.path, ['sub'])
})

test('v1.1: input color: value required and valid, passed as value, never with confirm, keyboard needs the picker', () => {
  const r = rig(v11() as never, { providers: { wires } })
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: { name: 'N' } } })
  assert.equal(r.core.menu.activate('tint'), false)
  assert.equal(r.core.menu.activate('tint', {}), false)
  assert.equal(r.core.menu.activate('tint', { value: 'red' }), false)
  assert.equal(r.core.menu.activate('tint', { value: '#12345' }), false)
  assert.equal(r.core.menu.activate('tint', { value: 42 }), false)
  assert.equal(r.calls.length, 0)
  assert.equal(r.core.menu.activate('tint', { value: '#A1b2C3' }), true)
  assert.equal(r.calls.length, 1)
  assert.equal(r.calls[0].name, 'paint')
  assert.equal(r.calls[0].args.value, '#A1b2C3')
  assert.equal(r.calls[0].source, 'menu')
  assert.ok(r.core.menu.view())   // keepOpen
  // Enter on it (no picker here): false; the menu stays
  r.core.menu.open({ at, target: { type: 'piece', id: 'p', data: {} }, source: 'key' })
  const seen = []
  for (let i = 0; i < 10 && r.core.menu.view()?.focus !== 'tint'; i++) { r.core.menu.key('ArrowDown'); seen.push(1) }
  assert.equal(r.core.menu.key('Enter'), false)
  // the input given to an ordinary action is ignored
  assert.equal(r.core.menu.activate('undo', { value: '#ffffff' }), true)
  assert.equal('value' in r.calls.at(-1)!.args, false)
  // a value overrides the item's own args.value
  r.core.menu.close()
  r.core.menu.open({ at, target: { type: 'inl', data: { ok: true } } })
  assert.equal(r.core.menu.activate('red'), true)
  assert.equal(r.calls.at(-1)?.args.value, '#ff0000')
})

test('v1.1: touch2:tap opens the menu at the centre of the fingers (default menu command)', async () => {
  const { createGestures } = await import('../src/gestures.ts')
  const cfg = { tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14 }
  let now = 0
  const g = createGestures({ config: cfg, now: () => now, setTimer: () => 1, clearTimer: () => {}, ticker: () => () => {} })
  const state: Record<string, unknown> = {}
  const commands = createCommands({
    gestures: g, bindings: resolveBindings({ menu: ['mouse:rightClick', { trigger: 'touch:hold', when: '!tool:lasso' }, 'touch2:tap', 'key:Shift+F10'] }),
    mac: false, now: () => now, scale: () => 1000, ticker: () => () => {}, state: () => state,
  })
  const core = createLayoutCore(v11(), { commands, state: () => state, target: () => ({ type: 'piece', id: 'p', data: { name: 'T' } }) })
  const NO = { shift: false, ctrl: false, alt: false, meta: false }
  const f = (id: number, x: number, y: number) => ({ pointerId: id, kind: 'touch', button: 'left', x, y, mods: NO } as never)
  g.pointerDown(f(1, 100, 40)); g.pointerDown(f(2, 200, 160)); now += 100
  g.pointerUp({ pointerId: 1, x: 100, y: 40, mods: NO } as never); g.pointerUp({ pointerId: 2, x: 200, y: 160, mods: NO } as never)
  assert.deepEqual(core.menu.view()?.at, { x: 150, y: 100 })
  assert.equal(core.menu.view()?.title, 'T')
  core.destroy()
})

test('confirm in a menu: confirming, closing and replacing tell the zone\'s subscribers it is no longer armed', async () => {
  const r = rig({ zones: { bottom: { kind: 'dock', items: ['wipe'] } }, items: { ...spec().items, wipe: it('action', { label: 'Wipe', confirm: true, icon: 'x' }) } })
  let drawn: boolean | undefined
  r.core.subscribe((v) => { const e = v.zones[0].entries[0]; if (e.type === 'item') drawn = e.item.armed })
  const arm = () => { r.core.menu.open({ at, target: piece }); r.core.menu.activate('wipe'); assert.equal(drawn, true) }
  arm()
  r.core.menu.activate('wipe')
  assert.equal(drawn, false, 'confirmed')
  arm()
  r.core.menu.close()
  assert.equal(drawn, false, 'closed')
  arm()
  r.core.menu.open({ at, target: null })
  assert.equal(drawn, false, 'replaced')
  arm()
  r.state.gone = true
  r.core.menu.close()
  assert.equal(drawn, false)
})

test('default target through a captured pointer: the element under the pointer, not the one that captured it', () => {
  const hit = (type: string) => ({ getAttribute: (n: string) => (n === 'data-gos-target' ? type : null) })
  const piece1 = { closest: () => hit('piece') }
  let under: unknown = piece1
  // `attach` captures on the view: the pointerup that opens the menu has the view as its target
  const view = { closest: () => null, contains: (n: unknown) => n === piece1, getRootNode: () => ({ elementFromPoint: () => under }) }
  const r = rig()
  r.core.menu.open({ at, native: { target: view, clientX: 40, clientY: 50 } })
  assert.equal(r.core.menu.view()!.target?.type, 'piece')
  under = { closest: () => hit('fil') }   // outside the view (an open menu over it): the native target keeps the say
  r.core.menu.open({ at, native: { target: view, clientX: 40, clientY: 50 } })
  assert.equal(r.core.menu.view()!.target, null)
})
