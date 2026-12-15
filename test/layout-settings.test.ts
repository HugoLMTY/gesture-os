import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import { createLayoutCore } from '../src/layout/index.ts'
import { checkLayout, parseLayout } from '../src/layout/spec.ts'
import type { LayoutCore, LayoutView } from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })
const spec = (items: Record<string, unknown>) => ({
  version: 1,
  zones: { bar: { kind: 'dock', items: Object.keys(items) } },
  items,
})
const item = (l: LayoutCore, id: string) => l.view().zones[0].entries.flatMap((e) => e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : []).find((i) => i.id === id)!

function setup(items: Record<string, unknown> = { grid: it('toggle') }, layer = {}) {
  const os = createCommands({ mac: false, bindings: resolveBindings(layer) })
  const s = { on: false, commits: 0 }
  const reg = (name = 'grid') => os.toggle(name, { get: () => s.on, set: (v) => { s.on = v }, commit: () => { s.commits++ } })
  const layout = createLayoutCore(spec(items), { commands: os })
  return { os, s, reg, layout }
}

test('toggle item: without a registered toggle it follows the app state, as before', () => {
  const st = { grid: true }
  const layout = createLayoutCore(spec({ grid: it('toggle') }), { state: () => st })
  assert.equal(item(layout, 'grid').active, true)
  st.grid = false
  layout.refresh()
  assert.equal(item(layout, 'grid').active, false)
  assert.equal(layout.emit('grid', 'tap'), false)
})

test('toggle item: active follows the toggle named like the item, a tap flips it once', () => {
  const { s, reg, layout } = setup()
  reg()
  assert.equal(item(layout, 'grid').active, false)
  assert.equal(layout.emit('grid', 'tap'), true)
  assert.equal(s.on, true)
  assert.equal(s.commits, 1)
  assert.equal(item(layout, 'grid').active, true)
  layout.emit('grid', 'tap')
  assert.equal(item(layout, 'grid').active, false)
})

test('toggle item: `setting` names another toggle; the item id is not needed', () => {
  const { s, reg, layout } = setup({ btn: it('toggle', { setting: 'grid' }) })
  reg('grid')
  layout.emit('btn', 'tap')
  assert.equal(s.on, true)
  assert.equal(item(layout, 'btn').active, true)
})

test('toggle item: an explicit active condition still wins over the setting', () => {
  const { reg, layout } = setup({ grid: it('toggle', { active: 'never' }) })
  reg()
  layout.emit('grid', 'tap')
  assert.equal(item(layout, 'grid').active, false)
})

test('toggle item: the view refreshes when the setting changes from anywhere', () => {
  const { os, s, reg, layout } = setup()
  reg()
  const seen: boolean[] = []
  layout.subscribe((v: LayoutView) => seen.push(v.zones[0].entries.flatMap((e) => e.type === 'item' ? [e.item] : [])[0].active))
  os.run('grid', { source: 'mcp' })
  assert.deepEqual(seen, [true])
  s.on = false
  os.notify('grid')
  assert.deepEqual(seen, [true, false])
})

test("toggle item: the app's own handler or binding for the tap wins", () => {
  const a = setup()
  a.reg()
  a.layout.on('grid:tap', () => true)
  a.layout.emit('grid', 'tap')
  assert.equal(a.s.on, false)
  const calls: string[] = []
  const b = setup({ grid: it('toggle'), other: it('action') }, { other: ['grid:tap'] })
  b.reg()
  b.os.command('other', () => { calls.push('other') })
  b.layout.emit('grid', 'tap')
  assert.deepEqual(calls, ['other'])
  assert.equal(b.s.on, false)
})

test('toggle item: a handler that declines lets the tap flip the setting', () => {
  const { s, reg, layout } = setup()
  reg()
  layout.on('grid:tap', () => false)
  layout.emit('grid', 'tap')
  assert.equal(s.on, true)
})

test('toggle item: late registration lights it up and notifies; unregistration goes back to the state', () => {
  const { s, reg, layout } = setup()
  const seen: boolean[] = []
  layout.subscribe((v) => seen.push((v.zones[0].entries[0] as { item: { active: boolean } }).item.active))
  assert.equal(layout.emit('grid', 'tap'), false)
  s.on = true
  const off = reg()
  assert.equal(item(layout, 'grid').active, true)
  assert.deepEqual(seen, [true])
  off()
  assert.equal(item(layout, 'grid').active, false)
  assert.deepEqual(seen, [true, false])
  assert.equal(layout.emit('grid', 'tap'), false)
})

test('toggle item: a key bound to the item flips the setting', () => {
  const { os, s, reg } = setup({ grid: it('toggle', { key: 'G' }) })
  reg()
  assert.equal(os.key({ key: 'g', mods: { shift: false, ctrl: false, alt: false, meta: false } }), false, 'bindings come from the layout core only when it owns the commands')
  assert.equal(os.run('grid'), true)
  assert.equal(s.on, true)
})

test('toggle item: with the layout own commands, the item key flips it and the fallback comes back', () => {
  const layout = createLayoutCore(spec({ grid: it('toggle', { key: 'G' }) }))
  const s = { on: false }
  const off = layout.commands.toggle('grid', { get: () => s.on, set: (v) => { s.on = v } })
  const NO = { shift: false, ctrl: false, alt: false, meta: false }
  layout.commands.key({ key: 'g', mods: NO })
  assert.equal(s.on, true)
  assert.equal(item(layout, 'grid').active, true)
  off()
  assert.equal(layout.commands.describe().find((d) => d.name === 'grid')?.kind, 'command')
})

test('toggle item: a disabled item emits nothing and does not flip', () => {
  const { s, reg, layout } = setup({ grid: it('toggle', { when: 'on' }) })
  reg()
  assert.equal(layout.emit('grid', 'tap'), false)
  assert.equal(s.on, false)
})

test('toggle item: destroy stops listening', () => {
  const { s, reg, layout } = setup()
  reg()
  let n = 0
  layout.subscribe(() => n++)
  layout.destroy()
  s.on = true
  assert.equal(n, 0)
})

// ---- choice items ----

function choiceSetup() {
  const os = createCommands({ mac: false })
  const s = { v: 'a' }
  os.choice('mode', { options: ['a', 'b', 'c'], get: () => s.v, set: (v) => { s.v = v } })
  const layout = createLayoutCore(spec({
    ma: it('toggle', { choice: 'mode', option: 'a' }),
    mb: it('toggle', { choice: 'mode', option: 'b' }),
  }), { commands: os })
  return { os, s, layout }
}

test('choice items: active when the choice equals the option; a tap sets it', () => {
  const { s, layout } = choiceSetup()
  assert.deepEqual([item(layout, 'ma').active, item(layout, 'mb').active], [true, false])
  assert.equal(layout.emit('mb', 'tap'), true)
  assert.equal(s.v, 'b')
  assert.deepEqual([item(layout, 'ma').active, item(layout, 'mb').active], [false, true])
})

test('choice items: follow an outside change and a late choice; no choice means the state', () => {
  const { os, s, layout } = choiceSetup()
  const seen: string[] = []
  layout.subscribe((v) => seen.push(v.zones[0].entries.map((e) => (e as { item: { id: string; active: boolean } }).item).filter((i) => i.active).map((i) => i.id).join()))
  os.run('mode', { to: 'b' })
  assert.deepEqual(seen, ['mb'])
  assert.equal(s.v, 'b')
  const bare = createLayoutCore(spec({ ma: it('toggle', { choice: 'mode', option: 'a' }) }), { state: () => ({ ma: true }) })
  assert.equal(item(bare, 'ma').active, true)
})

// ---- spec ----

test('spec: setting, choice and option are validated like their neighbours', () => {
  const ok = checkLayout(spec({ a: it('toggle', { setting: 'grid' }), b: it('toggle', { choice: 'm', option: 'x' }) }))
  assert.deepEqual(ok.errors, [])
  const parsed = parseLayout(spec({ a: it('toggle', { setting: 'grid' }), b: it('toggle', { choice: 'm', option: 'x' }) }))
  assert.equal(parsed.items.a.setting, 'grid')
  assert.equal(parsed.items.b.option, 'x')
  const bad = (over: Record<string, unknown>, type = 'toggle') => checkLayout(spec({ a: it(type, over) }))
  assert.ok(bad({ setting: '' }).errors.some((e) => e.includes('items.a.setting')))
  assert.ok(bad({ setting: 3 }).errors.some((e) => e.includes('items.a.setting')))
  assert.ok(bad({ choice: 'm' }).errors.some((e) => e.includes('go together')))
  assert.ok(bad({ option: 'x' }).errors.some((e) => e.includes('go together')))
  assert.ok(bad({ choice: 'm', option: 'x', setting: 's' }).errors.some((e) => e.includes('exclusive')))
  assert.ok(bad({ setting: 'g' }, 'action').warnings.some((w) => w.includes('not a toggle')))
  assert.equal(bad({ setting: 'g' }, 'action').errors.length, 0)
})
