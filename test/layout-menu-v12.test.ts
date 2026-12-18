import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { checkLayout, createLayoutCore, parseLayout, type LayoutCoreOptions, type MenuEntry, type MenuProviderEntry } from '../src/layout/index.ts'

// ---- v1.2: note, swatches row, accordion submenu ----

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, label: type, ...over })
const COLORS = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ffffff']

const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['tool'] } },
  items: {
    tool: it('tool', { icon: 'circle' }),
    n1: it('note', { label: 'Angle : lancer l\u2019essai ({target.path})', icon: 'info' }),
    n2: it('note', { label: { count: 'target.count', one: '1 pièce', other: '{target.count} pièces' } }),
    h: it('header', { label: 'Titre' }),
    plain: it('action', { label: 'Plain' }),
    plate: it('action', { label: 'Plaque', input: 'swatches', swatches: COLORS, swatch: 'target.color', command: 'paint', keepOpen: true }),
    plate2: it('action', { label: 'Plaque 2', input: 'swatches', swatchesFrom: 'colors', swatch: '#00ff00', command: 'paint' }),
    a1: it('action', { label: 'Un' }),
    a2: it('action', { label: 'Deux' }),
    a3: it('action', { label: 'Trois', keepOpen: true }),
    b1: it('action', { label: 'Bun' }),
    add: it('menu', { label: 'Ajouter', open: 'inline', items: ['a1', 'a2', 'a3'] }),
    more: it('menu', { label: 'Plus', open: 'inline', items: ['b1'] }),
    side: it('menu', { label: 'Côté', items: ['a1'] }),
    byprov: it('menu', { label: 'Prov', open: 'inline', provider: 'prov' }),
  },
  menus: {
    notes: ['n1', '|', 'n2'],
    onlyh: ['h', 'n1'],
    mixed: ['n1', 'plain'],
    sep: ['plain', '|', 'n1', '|', 'plain'],
    plates: ['plain', 'plate', 'plate2'],
    acc: ['plain', 'add', 'more', 'side', 'n1'],
    accn: ['add', 'more'],
    accp: ['byprov'],
  },
  ...over,
})

function rig(over: Record<string, unknown> = {}, opts: LayoutCoreOptions = {}) {
  const state: Record<string, unknown> = {}
  const commands = createCommands({ state: () => state })
  const calls: { name: string; args: Record<string, unknown>; at?: unknown; source?: string }[] = []
  for (const name of ['paint', 'plain', 'a1', 'a2', 'a3', 'b1']) commands.command(name, (e) => { calls.push({ name, args: e.args, at: e.at, source: e.source }) })
  const core = createLayoutCore(spec(over) as never, { commands, state: () => state, ...opts })
  return { core, calls }
}
const at = { x: 1, y: 2 }
const open = (r: ReturnType<typeof rig>, type: string, data: Record<string, unknown> = {}, source?: string) =>
  r.core.menu.open({ at, target: { type, id: 'x', data }, ...(source ? { source } : {}) })
const shape = (es: MenuEntry[]): string[] => es.flatMap((e) => {
  if (e.type === 'note') return [`N:${e.label}`]
  if (e.type === 'header') return [`H:${e.id}`]
  if (e.type === 'item') return [e.item.id]
  if (e.type === 'group') return [e.items.map((i) => i.id).join('+')]
  if (e.type === 'submenu') return [`S:${e.item.id}:${e.mode}:${e.open ? 'open' : 'closed'}`, ...(e.entries ? shape(e.entries).map((x) => `  ${x}`) : [])]
  return ['|']
})
const keys = (r: ReturnType<typeof rig>, ...ks: string[]) => ks.map((k) => r.core.menu.key(k))
const E = (items: Record<string, unknown>, menus?: Record<string, unknown>) => checkLayout(spec({ items: { ...spec().items, ...items }, ...(menus ? { menus } : {}) }) as never)

test('note: validation', () => {
  assert.deepEqual(checkLayout(spec() as never).errors, [])
  assert.equal(parseLayout(spec() as never).items.n1.type, 'note')
  assert.equal(parseLayout(spec() as never).items.n1.icon, 'info')
  // label required, plural accepted
  assert.ok(E({ x: { type: 'note' } }, { m: ['x'] }).errors.some((e) => e.includes('items.x.label')))
  assert.deepEqual(E({ x: it('note') }, { m: ['x', 'plain'] }).errors, [])
  // in a zone: warning; in a group: error
  const z = checkLayout(spec({ zones: { bottom: { kind: 'dock', items: ['tool', 'n1'] } } }) as never)
  assert.ok(z.warnings.some((w) => w.includes('items.n1') && w.includes('note')))
  assert.ok(z.errors.every((e) => !e.includes('icon: must')))
  assert.ok(E({}, { m: [['plain', 'n1']] }).errors.some((e) => e.includes('note') && e.includes('group')))
  // key / command / confirm / args ignored with a warning
  const w = E({ x: it('note', { key: 'Mod+K', command: 'c', confirm: true, args: { a: 1 } }) }, { m: ['x'] })
  assert.deepEqual(w.errors, [])
  for (const k of ['key', 'command', 'confirm', 'args']) assert.ok(w.warnings.some((m) => m.includes(`items.x.${k}`)), k)
  const parsed = parseLayout(spec({ items: { ...spec().items, x: it('note', { key: 'Mod+K', command: 'c' }) } }) as never)
  assert.equal(parsed.items.x.key, undefined)
  assert.equal(parsed.items.x.command, undefined)
  // in no menu
  assert.ok(E({ x: it('note') }).warnings.some((m) => m.includes('items.x') && m.includes('no menu')))
})

test('note: view, placeholders, plural, never focused, never trimmed', () => {
  const r = rig()
  assert.ok(open(r, 'notes', { path: 'Circuit > Essai', count: 3 }))
  const es = r.core.menu.view()!.entries
  assert.deepEqual(shape(es), ['N:Angle : lancer l\u2019essai (Circuit > Essai)', '|', 'N:3 pièces'])
  const first = es[0]
  assert.equal(first.type === 'note' && first.icon, 'info')
  const second = es[2]
  assert.equal(second.type === 'note' && second.icon, null)
  r.core.menu.close()
  open(r, 'notes', { path: 'P', count: 1 })
  assert.equal(r.core.menu.view()!.entries[2].type === 'note' && (r.core.menu.view()!.entries[2] as { label: string }).label, '1 pièce')
  // a menu with only notes opens; keyboard has nothing to focus and activate refuses
  r.core.menu.close()
  assert.equal(open(r, 'notes', { count: 2 }, 'key'), true)
  assert.equal(r.core.menu.view()!.focus, null)
  r.core.menu.key('ArrowDown')
  assert.equal(r.core.menu.view()!.focus, null)
  assert.equal(r.core.menu.activate('n1'), false)
  // header + note: the header keeps its place (a note is content)
  r.core.menu.close()
  open(r, 'onlyh')
  assert.deepEqual(shape(r.core.menu.view()!.entries).map((x) => x.split(':')[0]), ['H', 'N'])
  // separators around a note are kept like around an item
  r.core.menu.close()
  open(r, 'sep')
  assert.deepEqual(shape(r.core.menu.view()!.entries).map((x) => x.split(':')[0]), ['plain', '|', 'N', '|', 'plain'])
  // note and items: the keyboard skips the note
  r.core.menu.close()
  open(r, 'mixed', {}, 'key')
  assert.equal(r.core.menu.view()!.focus, 'plain')
  r.core.menu.key('ArrowDown')
  assert.equal(r.core.menu.view()!.focus, 'plain')
})

test('note: show hides it; provider entries of kind note', () => {
  const r = rig({ items: { ...spec().items, n1: it('note', { label: 'Info', show: 'target.on' }) } })
  open(r, 'notes', { on: false, count: 1 })
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['N:1 pièce'])
  const prov = (): MenuProviderEntry[] => [
    { id: 'pn', kind: 'note', label: 'Deux pièces', icon: 'info' },
    { id: 'pn2', kind: 'note', label: 'Sans icône' },
    { id: 'pn', kind: 'note', label: 'dup' },
    { id: 'pa', label: 'Action' },
  ]
  const p = rig({}, { providers: { prov } })
  open(p, 'accp')
  p.core.menu.activate('byprov')
  assert.deepEqual(shape(p.core.menu.view()!.entries), ['S:byprov:inline:open', '  N:Deux pièces', '  N:Sans icône', '  pa'])
  const e = (p.core.menu.view()!.entries[0] as { entries: MenuEntry[] }).entries[0]
  assert.deepEqual(e, { type: 'note', id: 'pn', label: 'Deux pièces', icon: 'info' })
  // a provider list of notes only still opens
  const only = rig({}, { providers: { prov: () => [{ id: 'q', kind: 'note', label: 'Seul' }] } })
  open(only, 'accp')
  only.core.menu.activate('byprov')
  assert.deepEqual(shape(only.core.menu.view()!.entries), ['S:byprov:inline:open', '  N:Seul'])
})

test('swatches: validation', () => {
  assert.deepEqual(E({}).errors, [])
  const row = (over: Record<string, unknown>) => E({ x: it('action', { input: 'swatches', ...over }) }, { m: ['x'] })
  assert.deepEqual(row({ swatches: ['#fff'] }).errors, [])
  assert.deepEqual(row({ swatchesFrom: 'colors' }).errors, [])
  assert.ok(row({}).errors.some((e) => e.includes('exactly one')))
  assert.ok(row({ swatches: ['#fff'], swatchesFrom: 'c' }).errors.some((e) => e.includes('exactly one')))
  assert.ok(row({ swatches: [] }).errors.some((e) => e.includes('swatches')))
  assert.ok(row({ swatches: ['#fff', ''] }).errors.some((e) => e.includes('swatches')))
  assert.ok(row({ swatches: 'red' }).errors.some((e) => e.includes('swatches')))
  assert.ok(row({ swatchesFrom: '' }).errors.some((e) => e.includes('swatchesFrom')))
  assert.ok(row({ swatches: ['#fff'], confirm: true }).errors.some((e) => e.includes('confirm')))
  assert.ok(E({ x: it('toggle', { input: 'swatches', swatches: ['#fff'] }) }, { m: ['x'] }).errors.some((e) => e.includes('items.x.input')))
  assert.ok(E({ x: it('action', { input: 'nope' }) }, { m: ['x'] }).errors.some((e) => e.includes('items.x.input')))
  // swatches without the input: ignored with a warning
  const w = E({ x: it('action', { swatches: ['#fff'] }) }, { m: ['x'] })
  assert.deepEqual(w.errors, [])
  assert.ok(w.warnings.some((m) => m.includes('items.x.swatches')))
  const p = parseLayout(spec() as never).items.plate
  assert.equal(p.input, 'swatches')
  assert.deepEqual(p.swatches, COLORS)
})

test('swatches: view, current value, activate', () => {
  const r = rig({}, { providers: { colors: (): MenuProviderEntry[] => [
    { id: 'r', label: 'Rouge', swatch: '#ff0000' }, { id: 'v', label: 'Vert', swatch: '#00ff00' }, { id: 'v', label: 'dup', swatch: '#123456' },
    { id: 'x', label: 'Sans', kind: 'header' }, { id: 'nc', label: 'Pas une couleur', swatch: 'notacolor!' }, { id: 'off', label: 'Off', swatch: '#111111', enabled: false },
    { id: 'k', label: { fr: 'Clé' }, swatch: 'target.color' },
  ] } })
  open(r, 'plates', { color: '#0000FF' })
  const rows = r.core.menu.view()!.entries.flatMap((e) => (e.type === 'item' ? [e.item] : []))
  const plate = rows.find((i) => i.id === 'plate')!
  assert.equal(plate.input, 'swatches')
  assert.deepEqual(plate.swatches, COLORS.map((value) => ({ value, label: null })))
  assert.equal(plate.swatch, '#0000FF')
  assert.equal(rows.find((i) => i.id === 'plain')!.swatches, null)
  const from = rows.find((i) => i.id === 'plate2')!
  assert.deepEqual(from.swatches, [{ value: '#ff0000', label: 'Rouge' }, { value: '#00ff00', label: 'Vert' }, { value: '#0000FF', label: 'Clé' }])
  assert.equal(from.swatch, '#00ff00')
  // activate: a value of the list (any case), keepOpen honoured
  assert.equal(r.core.menu.activate('plate'), false)
  assert.equal(r.core.menu.activate('plate', {}), false)
  assert.equal(r.core.menu.activate('plate', { value: '#abcdef' }), false)
  assert.equal(r.core.menu.activate('plate', { value: 3 }), false)
  assert.equal(r.calls.length, 0)
  assert.equal(r.core.menu.activate('plate', { value: '#FF0000' }), true)
  assert.equal(r.calls.length, 1)
  assert.equal(r.calls[0].name, 'paint')
  assert.equal(r.calls[0].args.value, '#ff0000')
  assert.deepEqual(r.calls[0].at, at)
  assert.equal(r.calls[0].source, 'menu')
  assert.ok(r.core.menu.view(), 'keepOpen: stays open')
  // without keepOpen it closes
  assert.equal(r.core.menu.activate('plate2', { value: '#00ff00' }), true)
  assert.equal(r.core.menu.view(), null)
  assert.equal(r.calls[1].args.value, '#00ff00')
})

test('swatches: an empty provider list hides the row', () => {
  const r = rig({}, { providers: { colors: () => [] } })
  open(r, 'plates', { color: '#fff' })
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['plain', 'plate'])
})

test('swatches: keyboard', () => {
  const r = rig({}, { providers: { colors: (): MenuProviderEntry[] => [{ id: 'r', label: 'Rouge', swatch: '#ff0000' }] } })
  open(r, 'plates', { color: '#00ff00' }, 'key')
  const v = () => r.core.menu.view()!
  assert.equal(v().focus, 'plain')
  assert.equal(v().focusSwatch, null)
  r.core.menu.key('ArrowDown')
  assert.equal(v().focus, 'plate')
  assert.equal(v().focusSwatch, 1)   // the current colour
  assert.deepEqual(keys(r, 'ArrowRight', 'ArrowRight'), [true, true])
  assert.equal(v().focusSwatch, 3)
  assert.deepEqual(keys(r, 'ArrowRight', 'ArrowRight', 'ArrowRight'), [true, true, true])
  assert.equal(v().focusSwatch, 4)   // stops at the end
  keys(r, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft')
  assert.equal(v().focusSwatch, 0)
  assert.equal(r.core.menu.key('ArrowLeft'), true)   // never closes a level
  assert.ok(v())
  keys(r, 'ArrowRight')
  assert.equal(r.core.menu.key('Enter'), true)
  assert.equal(r.calls.at(-1)?.args.value, '#00ff00')
  assert.ok(v(), 'keepOpen')
  assert.equal(v().focusSwatch, 1)
  assert.equal(r.core.menu.key(' '), true)
  assert.equal(r.calls.length, 2)
  // leaving the row clears the sub-focus; coming back starts from the current colour
  r.core.menu.key('ArrowDown')
  assert.equal(v().focus, 'plate2')
  r.core.menu.key('ArrowUp')
  assert.equal(v().focus, 'plate')
  assert.equal(v().focusSwatch, 1)
  // the last row (no keepOpen) closes on Enter
  r.core.menu.key('ArrowDown')
  r.core.menu.key('Enter')
  assert.equal(r.core.menu.view(), null)
  assert.equal(r.calls.at(-1)?.name, 'paint')
})

test('accordion: validation', () => {
  assert.deepEqual(E({}).errors, [])
  assert.equal(parseLayout(spec() as never).items.add.open, 'inline')
  assert.equal(parseLayout(spec() as never).items.side.open, undefined)
  assert.deepEqual(E({ x: it('menu', { items: ['a1'], open: 'side' }) }, { m: ['x'] }).errors, [])
  assert.ok(E({ x: it('menu', { items: ['a1'], open: 'nope' }) }, { m: ['x'] }).errors.some((e) => e.includes('items.x.open')))
  assert.ok(E({ x: it('menu', { items: ['a1'], open: 'inline', inline: true }) }, { m: ['x'] }).errors.some((e) => e.includes('items.x.open')))
  assert.ok(E({ x: it('action', { open: 'inline' }) }, { m: ['x'] }).errors.some((e) => e.includes('items.x.open')))
})

test('accordion: view and toggling', () => {
  const r = rig()
  open(r, 'accn')
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['S:add:inline:closed', 'S:more:inline:closed'])
  const first = r.core.menu.view()!.entries[0]
  assert.equal(first.type === 'submenu' && first.entries, null)
  assert.equal(r.core.menu.openSubmenu('add'), true)
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['S:add:inline:open', '  a1', '  a2', '  a3', 'S:more:inline:closed'])
  assert.deepEqual(r.core.menu.view()!.path, [])
  // one at a time
  r.core.menu.openSubmenu('more')
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['S:add:inline:closed', 'S:more:inline:open', '  b1'])
  // toggles
  r.core.menu.openSubmenu('more')
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['S:add:inline:closed', 'S:more:inline:closed'])
  // activate on the row toggles too; a child runs and closes the menu
  r.core.menu.activate('add')
  assert.equal(r.core.menu.activate('a2'), true)
  assert.equal(r.calls[0].name, 'a2')
  assert.equal(r.core.menu.view(), null)
  // keepOpen child keeps it open and the accordion unfolded
  open(r, 'accn')
  r.core.menu.openSubmenu('add')
  r.core.menu.activate('a3')
  assert.equal(r.core.menu.view()?.entries[0].type === 'submenu' && (r.core.menu.view()!.entries[0] as { open: boolean }).open, true)
  // a menu reopened starts folded
  r.core.menu.close()
  open(r, 'accn')
  assert.deepEqual(shape(r.core.menu.view()!.entries), ['S:add:inline:closed', 'S:more:inline:closed'])
  // a disabled accordion does not open
  const d = rig({ items: { ...spec().items, add: it('menu', { label: 'A', open: 'inline', items: ['a1'], when: 'target.ok' }) } })
  open(d, 'accn', { ok: false })
  assert.equal(d.core.menu.openSubmenu('add'), false)
  assert.equal(d.core.menu.openSubmenu('nope'), false)
})

test('accordion: keyboard', () => {
  const r = rig()
  open(r, 'acc', {}, 'key')
  const v = () => r.core.menu.view()!
  assert.equal(v().focus, 'plain')
  r.core.menu.key('ArrowDown')
  assert.equal(v().focus, 'add')
  r.core.menu.key('ArrowRight')
  assert.equal(v().entries[1].type === 'submenu' && (v().entries[1] as { open: boolean }).open, true)
  assert.equal(v().focus, 'add')
  assert.deepEqual(v().path, [])
  // ArrowRight on the open row goes to its first child; Up/Down walk through the children and out
  r.core.menu.key('ArrowRight')
  assert.equal(v().focus, 'a1')
  r.core.menu.key('ArrowDown')
  r.core.menu.key('ArrowDown')
  assert.equal(v().focus, 'a3')
  r.core.menu.key('ArrowDown')
  assert.equal(v().focus, 'more')
  r.core.menu.key('ArrowUp')
  assert.equal(v().focus, 'a3')
  r.core.menu.key('ArrowLeft')   // on a child: folds the accordion, focus on its row
  assert.equal(v().focus, 'add')
  assert.deepEqual(shape(v().entries).filter((x) => x.startsWith('S:add')), ['S:add:inline:closed'])
  // Enter toggles; ArrowLeft on the open row folds it
  r.core.menu.key('Enter')
  assert.ok(shape(v().entries).includes('S:add:inline:open'))
  r.core.menu.key('ArrowLeft')
  assert.equal(v().focus, 'add')
  assert.ok(shape(v().entries).includes('S:add:inline:closed'))
  // End/Home/wrap count the children of an open accordion
  r.core.menu.key('Enter')
  r.core.menu.key('End')
  assert.equal(v().focus, 'side')
  r.core.menu.key('Home')
  r.core.menu.key('ArrowUp')
  assert.equal(v().focus, 'side')
  // a child runs its command and closes the menu
  r.core.menu.key('Home')
  r.core.menu.key('ArrowDown')
  r.core.menu.key('ArrowDown')
  assert.equal(v().focus, 'a1')
  r.core.menu.key('Enter')
  assert.equal(r.calls.at(-1)?.name, 'a1')
  assert.equal(r.core.menu.view(), null)
})

test('accordion: ArrowLeft with nothing to fold, Escape, and a side submenu alongside', () => {
  const r = rig()
  open(r, 'acc', {}, 'key')
  const v = () => r.core.menu.view()!
  assert.equal(r.core.menu.key('ArrowLeft'), false)   // no accordion, no level: as before
  // Escape closes the menu even with an accordion open
  r.core.menu.key('ArrowDown')
  r.core.menu.key('Enter')
  assert.ok(shape(v().entries).includes('S:add:inline:open'))
  assert.equal(r.core.menu.key('Escape'), true)
  assert.equal(r.core.menu.view(), null)
  // a side submenu still opens a level, and ArrowLeft there closes the level (no accordion in it)
  open(r, 'acc', {}, 'key')
  keys(r, 'ArrowDown', 'ArrowDown', 'ArrowDown')
  assert.equal(v().focus, 'side')
  r.core.menu.key('ArrowRight')
  assert.deepEqual(v().path, ['side'])
  assert.equal(v().focus, 'a1')
  r.core.menu.key('ArrowLeft')
  assert.deepEqual(v().path, [])
  assert.equal(v().focus, 'side')
  // an accordion open at the first level stays open while a side level is open on it
  keys(r, 'Home', 'ArrowDown', 'Enter')
  assert.ok(shape(v().entries).includes('S:add:inline:open'))
  r.core.menu.close()
})

test('accordion: provider children and a swatch row inside', () => {
  const p = rig({
    items: { ...spec().items, add: it('menu', { label: 'Ajouter', open: 'inline', items: ['plate', 'a1'] }) },
  })
  open(p, 'accn', { color: '#ff0000' }, 'key')
  p.core.menu.key('Enter')
  assert.equal(p.core.menu.view()!.focus, 'add')
  p.core.menu.key('ArrowRight')
  assert.equal(p.core.menu.view()!.focus, 'plate')
  assert.equal(p.core.menu.view()!.focusSwatch, 0)
  // Left/Right on the swatch row never fold the accordion
  keys(p, 'ArrowRight', 'ArrowLeft', 'ArrowLeft')
  assert.ok(shape(p.core.menu.view()!.entries).includes('S:add:inline:open'))
  assert.equal(p.core.menu.view()!.focus, 'plate')
})
