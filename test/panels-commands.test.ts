import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPanelsCore } from '../src/panels/store.ts'
import { panelCommands, activePanel } from '../src/panels/commands.ts'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import { resolvePanelsConfig } from '../src/panels/config.ts'

const NO = { shift: false, ctrl: false, alt: false, meta: false }

function setup(layer = {}) {
  const core = createPanelsCore({ autosave: false, config: resolvePanelsConfig({ panels: { minOpacity: 0.4 } }) })
  core.setHostBox({ width: 1000, height: 800 })
  const a = core.define({ id: 'a', width: 200 })
  const b = core.define({ id: 'b', width: 200 })
  const c = core.define({ id: 'c', width: 200 })
  const os = createCommands({ bindings: resolveBindings(layer), mac: false, ticker: () => () => {} })
  const off = panelCommands(core, os)
  return { core, a, b, c, os, off }
}

test('the active panel is the visible one with the highest order', () => {
  const { core, a, b, c } = setup()
  assert.equal(activePanel(core), c)           // defined last = on top
  a.bringToFront()
  assert.equal(activePanel(core), a)
  a.hide()
  assert.equal(activePanel(core), c)
  b.bringToFront(); c.hide()
  assert.equal(activePanel(core), b)
  b.hide()
  assert.equal(activePanel(core), undefined)
})

test('pin and collapse: toggle on the active panel, or set with `on`', () => {
  const { a, c, os } = setup()
  assert.equal(os.run('panel.pin'), true)
  assert.equal(c.state.pinned, true)
  os.run('panel.pin')
  assert.equal(c.state.pinned, false)
  os.run('panel.pin', { on: true }); os.run('panel.pin', { on: true })
  assert.equal(c.state.pinned, true)
  os.run('panel.pin', { on: false })
  assert.equal(c.state.pinned, false)
  assert.equal(os.run('panel.collapse', { id: 'a' }), true)
  assert.equal(a.state.collapsed, true)
  assert.equal(c.state.collapsed, false)
  os.run('panel.collapse', { id: 'a', on: false })
  assert.equal(a.state.collapsed, false)
  os.run('panel.collapse', { on: true })
  assert.equal(c.state.collapsed, true)
})

test('an id that names no panel is not a target; no active panel means false', () => {
  const { core, a, b, c, os } = setup()
  assert.equal(os.run('panel.pin', { id: 'nope' }), false)
  assert.equal(c.state.pinned, false)
  a.hide(); b.hide(); c.hide()
  assert.equal(os.run('panel.pin'), false)
  assert.equal(os.run('panel.collapse'), false)
  assert.equal(os.run('panel.close'), false)
  assert.equal(os.run('panel.reset'), false)
  assert.equal(core.list().length, 3)
})

test('close, open, toggle', () => {
  const { a, c, os } = setup()
  assert.equal(os.run('panel.close'), true)             // active = c
  assert.equal(c.state.visible, false)
  assert.equal(os.run('panel.close', { id: 'a' }), true)
  assert.equal(a.state.visible, false)
  assert.equal(os.run('panel.open', { id: 'a' }), true)
  assert.equal(a.state.visible, true)
  assert.equal(activePanel({ list: () => [a, c] }), a)  // opened = brought to front
  os.run('panel.toggle', { id: 'c' })
  assert.equal(c.state.visible, true)
  assert.equal(activePanel({ list: () => [a, c] }), c)
  os.run('panel.toggle', { id: 'c' })
  assert.equal(c.state.visible, false)
})

test('reset: position and size go back to the defaults', () => {
  const { a, os } = setup()
  const home = { x: a.rect.x, y: a.rect.y }
  a.moveTo(300, 300)
  a.resizeTo(350)
  assert.equal(a.state.width, 350)
  assert.equal(os.run('panel.reset', { id: 'a' }), true)
  assert.equal(a.state.width, null)
  assert.equal(a.state.x, null)
  assert.deepEqual({ x: a.rect.x, y: a.rect.y }, home)
})

test('panels.save, revert, rearrange', async () => {
  const saved: unknown[] = []
  const core = createPanelsCore({
    autosave: false,
    store: { load: () => ({}), async save(_s, changed) { saved.push(changed); return 'saved' } },
  })
  core.setHostBox({ width: 1000, height: 800 })
  const a = core.define({ id: 'a', width: 200 })
  const os = createCommands({ mac: false })
  panelCommands(core, os)
  await core.ready
  a.moveTo(100, 120)
  assert.equal(core.dirty, true)
  assert.equal(os.run('panels.revert'), true)
  assert.equal(core.dirty, false)
  a.moveTo(100, 120)
  assert.equal(os.run('panels.save'), true)
  await new Promise((r) => setImmediate(r))
  assert.equal(saved.length, 1)
  assert.equal(core.dirty, false)
  a.moveTo(50, 60)
  assert.equal(os.run('panels.rearrange'), true)
  assert.equal(a.state.x, null)
})

test('panels.collapse and panels.close: collapse every panel, close those that can be opened again', () => {
  const core = createPanelsCore({ autosave: false })
  const a = core.define({ id: 'a', reopenable: true })
  const b = core.define({ id: 'b' })
  const os = createCommands({ mac: false })
  panelCommands(core, os)
  assert.equal(os.run('panels.collapse'), true)
  assert.deepEqual([a.state.collapsed, b.state.collapsed], [true, true])
  assert.equal(os.run('panels.close'), true)
  assert.deepEqual([a.state.visible, b.state.visible], [false, true])
  // A target without them (an older or hand-made one) does not get the two commands.
  const os2 = createCommands({ mac: false })
  const { collapseAll: _c, hideReopenable: _h, ...bare } = core
  panelCommands(bare as never, os2)
  assert.equal(os2.describe().some((d) => d.name === 'panels.collapse' || d.name === 'panels.close'), false)
})

test('opacity value: bounds from config, active panel, 1 without one', () => {
  const { core, a, b, c, os } = setup()
  assert.equal(os.get('panel.opacity'), 1)
  const g = os.grab('panel.opacity', 'slider')!
  g.to(0.7)
  assert.equal(c.state.opacity, 0.7)
  g.to(0.1)                                      // below minOpacity: clamped
  assert.equal(c.state.opacity, 0.4)
  g.to(5)
  assert.equal(c.state.opacity, 1)
  g.to(0.5)
  g.end()
  assert.equal(os.get('panel.opacity'), 0.5)
  assert.equal(a.state.opacity, 1)
  b.bringToFront()
  assert.equal(os.get('panel.opacity'), 1)       // b is active now and still opaque
  assert.equal(os.run('panel.opacity', { by: -0.2 }), true)
  assert.equal(b.state.opacity, 0.8)
  assert.equal(os.run('panel.opacity', { to: 0 }), true)
  assert.equal(b.state.opacity, 0.4)
  for (const p of core.list()) p.hide()
  assert.equal(os.get('panel.opacity'), 1)
  os.run('panel.opacity', { to: 0.6 })           // no active panel: set is a no-op
  assert.deepEqual(core.list().map((p) => p.state.opacity), [1, 0.4, 0.5])
})

test('opacity range follows a live config', () => {
  let min = 0.4
  const core = createPanelsCore({ autosave: false, config: () => resolvePanelsConfig({ panels: { minOpacity: min } }) })
  const p = core.define({ id: 'a' })
  const os = createCommands({ mac: false })
  panelCommands(core, os)
  os.run('panel.opacity', { to: 0 })
  assert.equal(p.state.opacity, 0.4)
  min = 0.2
  os.run('panel.opacity', { to: 0 })
  assert.equal(p.state.opacity, 0.2)
})

test('a custom prefix, bindings by the app, describe, and unregister', () => {
  const core = createPanelsCore({ autosave: false })
  core.setHostBox({ width: 1000, height: 800 })
  const p = core.define({ id: 'a' })
  const os = createCommands({ bindings: resolveBindings({ 'win.pin': ['key:Alt+L'], 'wins.save': [] }), mac: false })
  const off = panelCommands(core, os, { prefix: 'win' })
  const names = os.describe().map((d) => d.name)
  assert.deepEqual(names, [
    'win.close', 'win.collapse', 'win.opacity', 'win.open', 'win.pin', 'win.reset', 'win.toggle',
    'wins.close', 'wins.collapse', 'wins.rearrange', 'wins.revert', 'wins.save',
  ])
  assert.deepEqual(os.describe().find((d) => d.name === 'win.opacity'), { name: 'win.opacity', kind: 'value', label: 'Opacity', triggers: [] })
  assert.equal(os.key({ key: 'l', mods: { ...NO, alt: true } }), true)
  assert.equal(p.state.pinned, true)
  assert.equal(os.run('panel.pin'), false)
  off()
  assert.deepEqual(os.describe(), [])
  assert.equal(os.key({ key: 'l', mods: { ...NO, alt: true } }), false)
})

test('no default bindings are added', () => {
  const { os } = setup()
  assert.ok(os.describe().every((d) => d.triggers.length === 0))
})
