import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import { checkLayout, createLayoutCore, formatKey, parseLayout, type LayoutCoreOptions, type MenuEntry, type MenuView } from '../src/layout/index.ts'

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
