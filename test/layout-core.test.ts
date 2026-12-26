import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import {
  createLayoutCore, layoutKeepOut, LAYOUT_NAV_BINDINGS, ZONE_TOGGLE,
  type LayoutCore, type LayoutCoreOptions, type LayoutEvent, type LayoutPanels, type LayoutView, type ZoneView,
} from '../src/layout/index.ts'
import { createPanelsCore } from '../src/panels/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })

const base = () => ({
  version: 1,
  narrow: 600,
  zones: {
    bottom: { kind: 'dock', items: ['views', 'explode', '|', 'xray', 'wire'] },
    right: { kind: 'rail', items: [['undo', 'redo'], 'layers', 'reset'] },
    strip: { kind: 'strip', items: [] },
    float: { kind: 'panels', items: ['layers-window'], narrow: { kind: 'sheet' } },
    stack: { kind: 'launcher', items: ['save', 'rearrange'], collapsed: true },
  },
  items: {
    views: it('tool', { key: 'V', strip: 'strip', label: 'Vues' }),
    explode: it('tool', { key: 'E', strip: 'strip', modified: 'explodeSet' }),
    xray: it('toggle', { key: 'X', badge: 'count' }),
    wire: it('tool', { key: 'W', show: 'bench', strip: 'strip' }),
    undo: it('action', { key: 'Mod+Z', when: 'canUndo' }),
    redo: it('action', { key: 'Mod+Shift+Z', when: 'canRedo' }),
    layers: it('panel', { key: 'C', label: { fr: 'Calques', en: 'Layers' }, panel: 'layers' }),
    reset: it('action', { confirm: true, label: 'Reset', activeLabel: 'Sure?' }),
    'layers-window': it('panel', { panel: 'layers' }),
    save: it('action'),
    rearrange: it('action'),
  },
  modes: {
    banc: { bottom: ['wire', 'xray'], right: [['undo', 'redo']] },
    plain: { right: null, bottom: ['views'] },
  },
})

type Json = ReturnType<typeof base>

function rig(over: Partial<Json> = {}, opts: LayoutCoreOptions = {}) {
  const state: Record<string, unknown> = { canUndo: true, bench: false, ...((opts as { init?: object }).init ?? {}) }
  let t = 1000
  const timers: { fn: () => void; at: number; h: number }[] = []
  let h = 0
  const clock = {
    get t() { return t },
    advance(ms: number) {
      t += ms
      for (const x of [...timers].sort((a, b) => a.at - b.at)) if (x.at <= t) { timers.splice(timers.indexOf(x), 1); x.fn() }
    },
    pending: () => timers.length,
  }
  const layout = createLayoutCore({ ...base(), ...over }, {
    state: () => state,
    now: () => t,
    setTimer: (fn, ms) => { const x = { fn, at: t + ms, h: ++h }; timers.push(x); return x.h },
    clearTimer: (hh) => { const i = timers.findIndex((x) => x.h === hh); if (i >= 0) timers.splice(i, 1) },
    ...opts,
  })
  return { layout, state, clock }
}

const zoneOf = (v: LayoutView, id: string): ZoneView => v.zones.find((z) => z.id === id)!
const idsIn = (z: ZoneView): string[] => z.entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : e.type === 'group' ? e.items.map((i) => i.id) : ['|']))
const item = (v: LayoutView, zone: string, id: string) =>
  zoneOf(v, zone).entries.flatMap((e) => (e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : [])).find((i) => i.id === id)!

test('view: zones in spec order, kinds, sides, defaults, entries with separators and groups', () => {
  const { layout } = rig()
  const v = layout.view()
  assert.deepEqual(v.zones.map((z) => z.id), ['bottom', 'right', 'strip', 'float', 'stack'])
  assert.deepEqual(v.zones.map((z) => z.kind), ['dock', 'rail', 'strip', 'panels', 'launcher'])
  assert.deepEqual(v.zones.map((z) => z.side), ['bottom', 'right', 'bottom', null, 'left'])
  assert.deepEqual(v.zones.map((z) => z.keepOut), [true, true, true, false, true])
  assert.deepEqual(v.zones.map((z) => z.collapsible), [false, false, false, false, true])
  assert.equal(zoneOf(v, 'stack').collapsed, true)
  assert.equal(zoneOf(v, 'bottom').collapsed, false)
  assert.equal(v.mode, null)
  assert.equal(v.narrow, false)
  assert.equal(v.navigating, false)
  assert.equal(v.focus, null)
  // `wire` is not shown (bench is false): the dock is views, explode, |, xray
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['views', 'explode', '|', 'xray'])
  const right = zoneOf(v, 'right')
  assert.equal(right.entries[0].type, 'group')
  assert.deepEqual(idsIn(right), ['undo', 'redo', 'layers', 'reset'])
  assert.deepEqual(JSON.parse(JSON.stringify(v)), v, 'plain data')
})

test('view: the same object until something visible changes; subscribe is told once per change', () => {
  const { layout, state } = rig()
  const seen: LayoutView[] = []
  const off = layout.subscribe((v) => seen.push(v))
  const v1 = layout.view()
  assert.equal(layout.view(), v1)
  layout.refresh()
  assert.equal(seen.length, 0)
  state.canUndo = false
  layout.refresh()
  layout.refresh()
  assert.equal(seen.length, 1)
  assert.notEqual(seen[0], v1)
  assert.equal(layout.view(), seen[0])
  assert.equal(item(seen[0], 'right', 'undo').enabled, false)
  off()
  state.canUndo = true
  layout.refresh()
  assert.equal(seen.length, 1)
})

test('separators never lead, trail or double up; an empty group disappears; an empty zone is not visible', () => {
  const { layout, state } = rig({
    zones: { ...base().zones, bottom: { kind: 'dock', items: ['|', 'wire', '|', '|', 'xray', '|', 'views', '|'] } },
    items: { ...base().items, wire: it('toggle', { show: 'bench' }) },
  } as never)
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['xray', '|', 'views'])
  state.bench = true
  layout.refresh()
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['wire', '|', 'xray', '|', 'views'])
  const g = rig({
    zones: { ...base().zones, right: { kind: 'rail', items: [['undo', 'redo'], 'layers'] } },
  })
  g.state.canUndo = false
  const e = zoneOf(g.layout.view(), 'right').entries
  assert.equal(e[0].type, 'group')   // disabled is drawn, not removed
  const hide = rig({ items: { ...base().items, undo: it('action', { show: 'nope' }), redo: it('action', { show: 'nope' }) } } as never)
  const right = zoneOf(hide.layout.view(), 'right')
  assert.deepEqual(idsIn(right), ['layers', 'reset'])
  const none = rig({ zones: { ...base().zones, bottom: { kind: 'dock', items: ['wire'] } } })
  assert.equal(zoneOf(none.layout.view(), 'bottom').visible, false)
  assert.deepEqual(zoneOf(none.layout.view(), 'bottom').entries, [])
})

test('show / when / active / modified / badge', () => {
  const { layout, state } = rig()
  let v = layout.view()
  assert.equal(item(v, 'right', 'undo').enabled, true)
  assert.equal(item(v, 'right', 'redo').enabled, false)
  assert.equal(item(v, 'bottom', 'xray').active, false)
  assert.equal(item(v, 'bottom', 'xray').badge, null)
  assert.equal(item(v, 'bottom', 'explode').modified, false)
  Object.assign(state, { xray: true, count: 3, explodeSet: true, canRedo: true, bench: true })
  layout.refresh()
  v = layout.view()
  assert.equal(item(v, 'bottom', 'xray').active, true, 'toggle: the state key named like the item')
  assert.equal(item(v, 'bottom', 'xray').badge, 3)
  assert.equal(item(v, 'bottom', 'explode').modified, true)
  assert.equal(item(v, 'right', 'redo').enabled, true)
  assert.equal(item(v, 'bottom', 'wire').id, 'wire')
  for (const none of [0, '', null, undefined, NaN, true]) {
    state.count = none
    layout.refresh()
    assert.equal(item(layout.view(), 'bottom', 'xray').badge, null, String(none))
  }
  state.count = 'new'
  layout.refresh()
  assert.equal(item(layout.view(), 'bottom', 'xray').badge, 'new')
})

test('an explicit `active` condition wins over the default; action and value are never active by default', () => {
  const { layout, state } = rig({
    items: { ...base().items, xray: it('toggle', { active: 'mode:dark', activeIcon: 'moon', activeLabel: 'Dark' }), undo: it('action') },
  } as never)
  assert.equal(item(layout.view(), 'bottom', 'xray').active, false)
  state.mode = 'dark'
  state.undo = true
  layout.refresh()
  const x = item(layout.view(), 'bottom', 'xray')
  assert.equal(x.active, true)
  assert.equal(x.icon, 'moon')
  assert.equal(x.label, 'Dark')
  assert.equal(item(layout.view(), 'right', 'undo').active, false)
})

test('item view fields: strip, panel, value, color, compact, key, title', () => {
  const { layout } = rig({
    items: {
      ...base().items,
      xray: it('value', { color: 'danger', compact: true, title: 'long' }),
      save: it('value', { value: 'speed' }),
    },
  } as never)
  const v = layout.view()
  const x = item(v, 'bottom', 'xray')
  assert.deepEqual([x.value, x.color, x.compact, x.title, x.panel, x.strip], ['xray', 'danger', true, 'long', null, null])
  assert.equal(item(v, 'stack', 'save').value, 'speed')
  assert.equal(item(v, 'right', 'layers').panel, 'layers')
  assert.equal(item(v, 'bottom', 'views').strip, 'strip')
  assert.equal(item(v, 'bottom', 'views').key, 'V')
})

test('labels follow the language, fall back to the first one', () => {
  const { layout } = rig()
  assert.equal(item(layout.view(), 'right', 'layers').label, 'Calques', 'the first language with none chosen')
  layout.setLang('en')
  assert.equal(layout.view().lang, 'en')
  assert.equal(item(layout.view(), 'right', 'layers').label, 'Layers')
  layout.setLang('en-GB')
  assert.equal(item(layout.view(), 'right', 'layers').label, 'Layers')
  layout.setLang('de')
  assert.equal(item(layout.view(), 'right', 'layers').label, 'Calques')
  assert.equal(item(layout.view(), 'bottom', 'views').label, 'Vues')
  const fr = rig({}, { lang: 'fr' })
  assert.equal(item(fr.layout.view(), 'right', 'layers').label, 'Calques')
})

test('modes: replace the zone items, null hides, a zone not listed keeps its items', () => {
  const { layout, state } = rig()
  state.bench = true
  layout.setMode('banc')
  let v = layout.view()
  assert.equal(v.mode, 'banc')
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['wire', 'xray'])
  assert.deepEqual(idsIn(zoneOf(v, 'right')), ['undo', 'redo'])
  assert.deepEqual(idsIn(zoneOf(v, 'stack')), ['save', 'rearrange'])
  layout.setMode('plain')
  v = layout.view()
  assert.equal(zoneOf(v, 'right').visible, false)
  assert.deepEqual(zoneOf(v, 'right').entries, [])
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['views'])
  layout.setMode(null)
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['views', 'explode', '|', 'xray', 'wire'])
  layout.setMode('unknown')
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['views', 'explode', '|', 'xray', 'wire'], 'a mode the spec does not know is the base layout')
  assert.equal(layout.view().mode, 'unknown')
})

test('narrow: replaces the kind and / or the items, false hides, a mode list wins over narrow.items', () => {
  const spec = base()
  const s = {
    ...spec,
    zones: {
      ...spec.zones,
      bottom: { kind: 'dock', items: ['views', 'explode', 'xray'], narrow: { items: ['views'] } },
      right: { kind: 'rail', items: ['layers', 'reset'], narrow: false },
      float: { kind: 'panels', items: ['layers-window'], narrow: { kind: 'sheet' } },
    },
    modes: { m: { bottom: ['xray', 'explode'] } },
  }
  const { layout } = rig(s as never)
  let v = layout.view()
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['views', 'explode', 'xray'])
  assert.equal(zoneOf(v, 'float').kind, 'panels')
  assert.equal(zoneOf(v, 'float').keepOut, false)
  layout.setNarrow(true)
  v = layout.view()
  assert.equal(v.narrow, true)
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['views'])
  assert.equal(zoneOf(v, 'right').visible, false)
  assert.deepEqual(zoneOf(v, 'right').entries, [])
  assert.equal(zoneOf(v, 'float').kind, 'sheet')
  assert.equal(zoneOf(v, 'float').side, 'bottom', 'the side of the new kind')
  layout.setMode('m')
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['xray', 'explode'])
  layout.setNarrow(false)
  assert.equal(layout.view().zones.find((z) => z.id === 'right')!.visible, true)
})

test('a strip is visible only while a tool that owns it is active, even empty; owner says which', () => {
  const { layout, state } = rig()
  state.bench = true
  assert.equal(zoneOf(layout.view(), 'strip').visible, false)
  assert.equal(zoneOf(layout.view(), 'strip').owner, null)
  assert.equal(layout.emit('views', 'tap'), true)
  let v = layout.view()
  assert.equal(zoneOf(v, 'strip').visible, true)
  assert.equal(zoneOf(v, 'strip').owner, 'views')
  assert.deepEqual(zoneOf(v, 'strip').entries, [])
  assert.equal(item(v, 'bottom', 'views').active, true)
  // another tool of the same zone takes over
  layout.emit('explode', 'tap')
  v = layout.view()
  assert.equal(zoneOf(v, 'strip').owner, 'explode')
  assert.equal(item(v, 'bottom', 'views').active, false)
  // a second tap closes it
  layout.emit('explode', 'tap')
  assert.equal(zoneOf(layout.view(), 'strip').visible, false)
  // a mode that does not show the tool drops it
  layout.emit('views', 'tap')
  layout.setMode('banc')
  assert.equal(zoneOf(layout.view(), 'strip').visible, false)
  layout.setMode(null)
  assert.equal(zoneOf(layout.view(), 'strip').visible, false, 'the tool was forgotten with its mode')
  // an `active` condition drives the strip as well
  const c = rig({ items: { ...base().items, views: it('tool', { strip: 'strip', active: 'tool:views' }) } } as never)
  assert.equal(zoneOf(c.layout.view(), 'strip').visible, false)
  c.state.tool = 'views'
  c.layout.refresh()
  assert.equal(zoneOf(c.layout.view(), 'strip').owner, 'views')
})

test('collapsing: only collapsible zones, serialised in the view', () => {
  const { layout } = rig()
  layout.toggleCollapsed('stack')
  assert.equal(zoneOf(layout.view(), 'stack').collapsed, false)
  layout.setCollapsed('stack', true)
  assert.equal(zoneOf(layout.view(), 'stack').collapsed, true)
  layout.toggleCollapsed('bottom')
  assert.equal(zoneOf(layout.view(), 'bottom').collapsed, false, 'a dock does not collapse')
  layout.toggleCollapsed('nowhere')
  const c = rig({ zones: { ...base().zones, right: { kind: 'rail', items: ['layers'], collapsible: true, collapsed: true } } } as never)
  assert.equal(zoneOf(c.layout.view(), 'right').collapsed, true)
})

// ---- triggers ----

const named = () => {
  const seen: LayoutEvent[] = []
  return { seen, fn: (e: LayoutEvent) => { seen.push(e) } }
}

test('emit: a hidden, disabled or unknown item emits nothing, nor does a wrong gesture', () => {
  const { layout, state } = rig()
  const h = named()
  layout.on('*', h.fn)
  assert.equal(layout.emit('wire', 'tap'), false, 'hidden')
  assert.equal(layout.emit('redo', 'tap'), false, 'disabled')
  assert.equal(layout.emit('nope', 'tap'), false)
  assert.equal(layout.emit('xray', 'nope' as never), false)
  assert.equal(layout.emit('xray', 'open'), false, 'window gestures are for panel items')
  layout.emit('layers', 'open')
  assert.equal(h.seen.filter((e) => e.item !== 'layers').length, 0)
  state.canRedo = true
  assert.equal(layout.emit('redo', 'tap'), true, 'now enabled: the handler takes it')
  assert.equal(layout.emit('xray', 'tap', { zone: 'right' }), false, 'not in that zone')
})

test('emit: on() handlers: patterns, priority, specificity, registration order, false passes, when', () => {
  const { layout, state } = rig()
  const order: string[] = []
  const on = (p: string, tag: string, ret?: boolean, o = {}) => layout.on(p, () => { order.push(tag); return ret }, o)
  on('*', 'any', false)
  on('*:tap', 'any-tap', false)
  on('xray:*', 'xray-any', false)
  on('xray:tap', 'xray-tap', false)
  on('xray:tap', 'xray-tap-2', false)
  layout.emit('xray', 'tap')
  assert.deepEqual(order, ['xray-tap', 'xray-tap-2', 'xray-any', 'any-tap', 'any'], 'specificity, then registration order')

  const l = rig()
  const o2: string[] = []
  l.layout.on('xray:tap', () => { o2.push('low'); return true })
  l.layout.on('*:tap', () => { o2.push('high'); return false }, { priority: 5 })
  l.layout.on('xray:tap', () => { o2.push('mid'); return false }, { priority: 1 })
  assert.equal(l.layout.emit('xray', 'tap'), true)
  assert.deepEqual(o2, ['high', 'mid', 'low'], 'priority first; one taker: the others are not asked')

  const w = rig()
  const o3: string[] = []
  w.layout.on('xray:tap', () => { o3.push('a'); return undefined }, { when: 'go' })
  w.layout.on('xray:tap', () => { o3.push('b') }, { when: (e) => e.mode === 'banc' })
  assert.equal(w.layout.emit('xray', 'tap'), false)
  w.state.go = true
  assert.equal(w.layout.emit('xray', 'tap'), true, 'undefined is taken')
  assert.deepEqual(o3, ['a'])
  assert.equal(state.go, undefined)

  const off = layout.on('hold:x', () => true)
  off()
  assert.doesNotThrow(() => layout.on('bad', () => true))
})

test('emit: the event carries the item, gesture, trigger, zone, mode, source, at, mods, native, actor', () => {
  const { layout } = rig()
  const h = named()
  layout.on('xray:hold', h.fn)
  layout.setMode('banc')
  const native = { n: 1 }
  assert.equal(layout.emit('xray', 'hold', { source: 'touch', at: { x: 3, y: 4 }, mods: { shift: true }, native, actor: 'bob' }), true)
  const e = h.seen[0]
  assert.equal(e.item, 'xray')
  assert.equal(e.gesture, 'hold')
  assert.equal(e.trigger, 'xray:hold')
  assert.equal(e.zone, 'bottom')
  assert.equal(e.mode, 'banc')
  assert.equal(e.source, 'touch')
  assert.deepEqual(e.at, { x: 3, y: 4 })
  assert.deepEqual(e.mods, { shift: true, ctrl: false, alt: false, meta: false })
  assert.equal(e.native, native)
  assert.equal(e.actor, 'bob')
  layout.emit('xray', 'hold')
  assert.equal(h.seen[1].source, 'layout')
  assert.equal(h.seen[1].at, undefined)
})

test('emit: the zone of the event is where the item is; the moved item keeps its trigger', () => {
  const { layout } = rig()
  const h = named()
  layout.on('*:tap', h.fn)
  layout.emit('layers', 'tap')
  assert.equal(h.seen[0].zone, 'right')
  assert.equal(layout.moveItem('layers', 'bottom', 0), true)
  layout.emit('layers', 'tap')
  assert.equal(h.seen[1].zone, 'bottom')
  assert.equal(h.seen[1].trigger, 'layers:tap')
})

test('emit: an app binding on the trigger wins; the command named like the item is the default for a tap', () => {
  const os = createCommands({ state: () => ({}), mac: false, bindings: resolveBindings({ custom: ['xray:tap'] }) })
  const calls: string[] = []
  os.command('custom', (e) => { calls.push(`custom:${e.trigger}:${e.source}:${JSON.stringify(e.args)}`) })
  os.command('xray', () => { calls.push('xray') })
  os.command('undo', () => { calls.push('undo') })
  const layout = createLayoutCore(base(), { commands: os, state: () => ({ canUndo: true }) })
  assert.equal(layout.emit('xray', 'tap'), true)
  assert.equal(layout.emit('undo', 'tap', { source: 'mouse' }), true)
  assert.deepEqual(calls, ['custom:xray:tap:layout:{"item":"xray","zone":"bottom","mode":null}', 'undo'])
  assert.equal(layout.commands, os)
  layout.destroy()
})

test('emit: a command with a binding that declines falls back to the command named like the item (once)', () => {
  const os = createCommands({ mac: false, bindings: resolveBindings({ other: ['xray:tap'] }) })
  const calls: string[] = []
  os.command('other', () => { calls.push('other'); return false })
  os.command('xray', () => { calls.push('xray') })
  const layout = createLayoutCore(base(), { commands: os })
  assert.equal(layout.emit('xray', 'tap'), true)
  assert.deepEqual(calls, ['other', 'xray'])
  // a declining command bound to its own name is not asked twice
  const os2 = createCommands({ mac: false, bindings: resolveBindings({ xray: ['xray:tap'] }) })
  let n = 0
  os2.command('xray', () => { n++; return false })
  const l2 = createLayoutCore(base(), { commands: os2 })
  l2.emit('xray', 'tap')
  assert.equal(n, 1)
})

test('actions register commands, as os.command would', () => {
  const calls: string[] = []
  const { layout } = rig({}, { actions: { xray: () => { calls.push('xray') }, other: () => { calls.push('other') } } })
  assert.equal(layout.emit('xray', 'tap'), true)
  assert.equal(layout.commands.run('other'), true)
  assert.deepEqual(calls, ['xray', 'other'])
  assert.ok(layout.commands.describe().some((d) => d.name === 'other'))
  layout.destroy()
  assert.equal(layout.commands.run('other'), false, 'unregistered with the layout')
})

test('an item with no command and no handler: only the built-ins take a tap; other gestures are not taken', () => {
  const { layout } = rig()
  assert.equal(layout.emit('xray', 'tap'), false)
  assert.equal(layout.emit('xray', 'hold'), false)
  assert.equal(layout.emit('xray', 'doubleTap'), false)
})

test('built-ins: a tool toggles itself as the active tool of its zone; one at a time', () => {
  const { layout } = rig()
  assert.equal(layout.emit('views', 'tap'), true)
  assert.equal(item(layout.view(), 'bottom', 'views').active, true)
  assert.equal(layout.emit('explode', 'tap'), true)
  assert.equal(item(layout.view(), 'bottom', 'views').active, false)
  assert.equal(item(layout.view(), 'bottom', 'explode').active, true)
  assert.equal(layout.emit('explode', 'tap'), true)
  assert.equal(item(layout.view(), 'bottom', 'explode').active, false)
  layout.setTool('bottom', 'views')
  assert.equal(item(layout.view(), 'bottom', 'views').active, true)
  layout.setTool('bottom', 'xray')   // not a tool: ignored
  assert.equal(item(layout.view(), 'bottom', 'views').active, true)
  layout.setTool('bottom', null)
  assert.equal(item(layout.view(), 'bottom', 'views').active, false)
})

test('an app handler or command takes the tap before the built-in toggle', () => {
  const { layout } = rig()
  layout.on('views:tap', () => true)
  layout.emit('views', 'tap')
  assert.equal(item(layout.view(), 'bottom', 'views').active, false)
  const os = rig({}, { actions: { explode: () => true } })
  os.layout.emit('explode', 'tap')
  assert.equal(item(os.layout.view(), 'bottom', 'explode').active, false)
  const declines = rig({}, { actions: { explode: () => false } })
  declines.layout.emit('explode', 'tap')
  assert.equal(item(declines.layout.view(), 'bottom', 'explode').active, true, 'a command that declines leaves it to the built-in')
})

class FakePanels implements LayoutPanels {
  visible = new Map<string, boolean>()
  toggled: string[] = []
  fronted: string[] = []
  relayouts = 0
  listeners = new Set<(p: { ids: string[] }) => void>()
  get(id: string) {
    if (!this.has.has(id)) return undefined
    const self = this
    return {
      get state() { return { visible: self.visible.get(id) === true } },
      toggle() { self.toggled.push(id); self.visible.set(id, !self.visible.get(id)); self.fire() },
      show() { self.visible.set(id, true); self.fire() },
      hide() { self.visible.set(id, false); self.fire() },
      bringToFront() { self.fronted.push(id) },
    }
  }
  has = new Set(['layers'])
  relayout() { this.relayouts++ }
  on(_t: 'change', fn: (p: { ids: string[] }) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  fire() { for (const fn of [...this.listeners]) fn({ ids: [] }) }
}

test('built-ins: a panel item toggles its panel and is active while the panel is visible', () => {
  const panels = new FakePanels()
  const { layout } = rig({}, { panels })
  const seen: LayoutView[] = []
  layout.subscribe((v) => seen.push(v))
  assert.equal(item(layout.view(), 'right', 'layers').active, false)
  assert.equal(layout.emit('layers', 'tap'), true)
  assert.deepEqual(panels.toggled, ['layers'])
  assert.deepEqual(panels.fronted, ['layers'])
  assert.equal(item(layout.view(), 'right', 'layers').active, true)
  assert.equal(seen.at(-1) && item(seen.at(-1)!, 'right', 'layers').active, true, 'told through the panels events')
  // the window item of the panels zone names the same panel
  assert.equal(item(layout.view(), 'float', 'layers-window').active, true)
  panels.get('layers')!.hide()
  assert.equal(item(layout.view(), 'right', 'layers').active, false)
  assert.equal(panels.fronted.length, 1)
  // an unknown panel, or none attached: not taken
  const none = rig()
  assert.equal(none.layout.emit('layers', 'tap'), false)
  const missing = rig({}, { panels: new FakePanels() })
  ;(missing.layout as LayoutCore).attachPanels(Object.assign(new FakePanels(), { has: new Set<string>() }))
  assert.equal(missing.layout.emit('layers', 'tap'), false)
})

test('attachPanels after creation, and detach', () => {
  const { layout } = rig()
  const panels = new FakePanels()
  const off = layout.attachPanels(panels)
  assert.equal(layout.emit('layers', 'tap'), true)
  assert.equal(item(layout.view(), 'right', 'layers').active, true)
  off()
  assert.equal(item(layout.view(), 'right', 'layers').active, false)
  assert.equal(panels.listeners.size, 0)
  assert.equal(layout.emit('layers', 'tap'), false)
})

test('window gestures reach the handlers of a panel item', () => {
  const panels = new FakePanels()
  const { layout } = rig({}, { panels })
  const h = named()
  layout.on('layers:*', h.fn)
  for (const g of ['open', 'close', 'collapse', 'pin', 'opacity', 'move'] as const) assert.equal(layout.emit('layers', g), true, g)
  assert.deepEqual(h.seen.map((e) => e.gesture), ['open', 'close', 'collapse', 'pin', 'opacity', 'move'])
  assert.equal(panels.toggled.length, 0, 'no built-in for them')
})

test('confirm: the first tap arms, a second within the delay runs, arming expires on its own', () => {
  const { layout, clock } = rig()
  const calls: string[] = []
  layout.on('reset:tap', () => { calls.push('reset') })
  const seen: LayoutView[] = []
  layout.subscribe((v) => seen.push(v))
  assert.equal(layout.emit('reset', 'tap'), true)
  assert.deepEqual(calls, [])
  assert.equal(item(layout.view(), 'right', 'reset').armed, true)
  assert.equal(item(layout.view(), 'right', 'reset').label, 'Sure?')
  assert.equal(seen.length, 1)
  clock.advance(2999)
  assert.equal(item(layout.view(), 'right', 'reset').armed, true)
  layout.emit('reset', 'tap')
  assert.deepEqual(calls, ['reset'])
  assert.equal(item(layout.view(), 'right', 'reset').armed, false)
  assert.equal(clock.pending(), 0, 'the timer is cleared')
  // expiry: back to unarmed, subscribers told
  layout.emit('reset', 'tap')
  const n = seen.length
  clock.advance(3000)
  assert.equal(item(layout.view(), 'right', 'reset').armed, false)
  assert.equal(seen.length, n + 1)
  layout.emit('reset', 'tap')
  assert.deepEqual(calls, ['reset'], 'after expiry the next tap arms again')
  // other gestures do not arm; a custom delay
  assert.equal(layout.emit('reset', 'hold'), false)
  const short = rig({}, { confirmMs: 50 })
  short.layout.emit('reset', 'tap')
  short.clock.advance(51)
  assert.equal(item(short.layout.view(), 'right', 'reset').armed, false)
})

// ---- commands and keys ----

test('keys: layout.bindings() lists the shown, enabled items with a key; the internal commands take them', () => {
  const { layout, state } = rig()
  assert.deepEqual(layout.bindings(), {
    views: ['key:V'], explode: ['key:E'], xray: ['key:X'], undo: ['key:Mod+Z'], layers: ['key:C'],
  })
  state.canUndo = false
  state.bench = true
  assert.deepEqual(Object.keys(layout.bindings()).sort(), ['explode', 'layers', 'views', 'wire', 'xray'])
  state.bench = false
  const calls: LayoutEvent[] = []
  layout.on('xray:tap', (e) => { calls.push(e) })
  assert.equal(layout.commands.key({ key: 'x', mods: { shift: false, ctrl: false, alt: false, meta: false } }), true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].source, 'key')
  assert.equal(calls[0].trigger, 'xray:tap')
  // the built-in tool toggle, from a key
  assert.equal(layout.commands.key({ key: 'v', mods: { shift: false, ctrl: false, alt: false, meta: false } }), true)
  assert.equal(item(layout.view(), 'bottom', 'views').active, true)
  // a disabled item does not take its key
  assert.equal(layout.commands.key({ key: 'z', mods: { shift: false, ctrl: true, alt: false, meta: false } }), false)
  // the app's own command of that name wins
  const own = rig({}, { actions: { views: () => { calls.push({ item: 'own' } as LayoutEvent) } } })
  own.layout.commands.key({ key: 'v', mods: { shift: false, ctrl: false, alt: false, meta: false } })
  assert.equal(calls.at(-1)!.item, 'own')
  assert.equal(item(own.layout.view(), 'bottom', 'views').active, false)
})

test('keys: an item shown in no zone of this mode has no key', () => {
  const { layout, state } = rig()
  state.bench = true
  layout.setMode('banc')
  const b = layout.bindings()
  assert.ok(b.wire && b.xray && !b.views && !b.layers)
})

test('keys: a confirm action armed by a key; the key reaches the on handlers as an item tap', () => {
  const { layout } = rig({ items: { ...base().items, reset: it('action', { confirm: true, key: 'Shift+R' }) } } as never)
  const calls: string[] = []
  layout.on('reset:tap', (e) => { calls.push(e.source) })
  const k = { key: 'R', mods: { shift: true, ctrl: false, alt: false, meta: false } }
  assert.equal(layout.commands.key(k), true)
  assert.deepEqual(calls, [])
  layout.commands.key(k)
  assert.deepEqual(calls, ['key'])
})

test('keys with an app-provided commands instance: merge layout.bindings() lazily, before the layout exists', () => {
  let layout: LayoutCore | undefined
  const os = createCommands({
    mac: false,
    state: () => ({ ...layout?.layoutState() }),
    bindings: () => resolveBindings(layout?.bindings(), LAYOUT_NAV_BINDINGS, { mine: ['key:Q'] }),
  })
  const calls: string[] = []
  os.command('mine', () => { calls.push('mine') })
  assert.equal(os.key({ key: 'q', mods: { shift: false, ctrl: false, alt: false, meta: false } }), true, 'works while layout is undefined')
  layout = createLayoutCore(base(), { commands: os, state: () => ({ canUndo: true }) })
  layout.on('xray:tap', () => { calls.push('xray') })
  assert.equal(os.key({ key: 'x', mods: { shift: false, ctrl: false, alt: false, meta: false } }), true)
  assert.deepEqual(calls, ['mine', 'xray'])
  assert.equal(layout.layoutState()['layout.navigating'], false)
})

test('a built-in command yields to a command registered before or after it, without a warning', () => {
  const warns: unknown[][] = []
  const real = console.warn
  console.warn = (...a: unknown[]) => { warns.push(a) }
  try {
    const os = createCommands({ mac: false })
    const calls: string[] = []
    os.command('views', () => { calls.push('before') })
    const layout = createLayoutCore(base(), { commands: os })
    os.command('xray', () => { calls.push('after') })
    layout.emit('views', 'tap')
    layout.emit('xray', 'tap')
    assert.deepEqual(calls, ['before', 'after'])
    assert.deepEqual(warns, [])
    os.command('xray', () => { calls.push('twice') })   // a real duplicate still warns
    assert.equal(warns.length, 1)
  } finally { console.warn = real }
})

test('the state of the commands includes layout.navigating / layout.mode / layout.narrow', () => {
  const { layout } = rig()
  assert.deepEqual(layout.layoutState(), { 'layout.navigating': false, 'layout.mode': '', 'layout.narrow': false })
  layout.setMode('banc')
  layout.setNarrow(true)
  layout.focusStart()
  assert.deepEqual(layout.layoutState(), { 'layout.navigating': true, 'layout.mode': 'banc', 'layout.narrow': true })
  const w = rig({ items: { ...base().items, undo: it('action', { show: 'layout.mode:banc' }) } } as never)
  assert.equal(zoneOf(w.layout.view(), 'right').entries.length > 0, true)
  assert.equal(idsIn(zoneOf(w.layout.view(), 'right')).includes('undo'), false)
  w.layout.setMode('banc')
  assert.equal(idsIn(zoneOf(w.layout.view(), 'right')).includes('undo'), true)
})

// ---- keep out ----

test('keepOut: visible zones with keepOut, by their rects; panels zones never; one coalesced relayout()', async () => {
  const panels = new FakePanels()
  const { layout } = rig({}, { panels })
  await Promise.resolve()
  assert.equal(panels.relayouts, 1, 'once when attached')
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [])
  layout.setZoneRect('bottom', { x: 0, y: 540, width: 800, height: 60 })
  layout.setZoneRect('right', { x: 740, y: 0, width: 60, height: 300 })
  layout.setZoneRect('float', { x: 100, y: 100, width: 200, height: 200 })
  layout.setZoneRect('strip', { x: 0, y: 500, width: 800, height: 40 })   // hidden: no tool is active
  layout.setZoneRect('nowhere', { x: 0, y: 0, width: 1, height: 1 })
  await Promise.resolve()
  assert.equal(panels.relayouts, 2, 'several changes, one relayout')
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [
    { x: 0, y: 540, width: 800, height: 60 },
    { x: 740, y: 0, width: 60, height: 300 },
  ])
  layout.setZoneRect('bottom', { x: 0, y: 540, width: 800, height: 60 })
  await Promise.resolve()
  assert.equal(panels.relayouts, 2, 'the same rect again: nothing')
  // a strip appears with its tool: its rect now counts
  layout.emit('views', 'tap')
  await Promise.resolve()
  assert.equal(panels.relayouts, 3)
  assert.equal(layout.keepOut({ width: 800, height: 600 }).length, 3)
  // a zone that hides leaves; a zone with a rect removed leaves
  layout.setMode('plain')
  await Promise.resolve()
  assert.equal(panels.relayouts, 4)
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }).map((r) => r.y), [540, 500])
  layout.setZoneRect('bottom', null)
  await Promise.resolve()
  assert.equal(panels.relayouts, 5)
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }).map((r) => r.y), [500])
  layout.setZoneRect('strip', null)
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [])
  // a keepOut: false zone or an empty rect never counts
  layout.setZoneRect('bottom', { x: 0, y: 0, width: 0, height: 10 })
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [])
  layout.destroy()
})

test('keepOut feeds createPanels whatever is created first (layoutKeepOut)', async () => {
  const { createPanels } = await import('../src/panels/index.ts')
  let layout: LayoutCore | undefined
  const panels = createPanels({ autosave: false, keepOut: layoutKeepOut(() => layout), window: {} as never })
  layout = createLayoutCore(base(), { panels })
  layout.setZoneRect('bottom', { x: 0, y: 540, width: 800, height: 60 })
  assert.deepEqual(layoutKeepOut(() => layout)({ width: 800, height: 600 }), [{ x: 0, y: 540, width: 800, height: 60 }])
  assert.deepEqual(layoutKeepOut(() => undefined)({ width: 1, height: 1 }), [])
  // the real panels object fits the LayoutPanels type
  const typed: LayoutPanels = panels
  assert.equal(typeof typed.relayout, 'function')
  layout.destroy()
  panels.destroy()
})

// ---- snapshot, moves ----

test('snapshot / restore round trip: mode, collapsed, tools, moves; the app state is not in it', () => {
  const a = rig()
  a.state.bench = true
  a.layout.setMode('banc')
  a.layout.toggleCollapsed('stack')
  a.layout.emit('wire', 'tap')
  a.layout.moveItem('xray', 'right', 1)
  const snap = a.layout.snapshot()
  assert.equal(snap.v, 1)
  assert.equal(snap.mode, 'banc')
  assert.equal(snap.collapsed.stack, false)
  assert.deepEqual(snap.tools, { bottom: 'wire' })
  assert.deepEqual(Object.keys(snap.overrides), ['banc'])
  assert.ok(!JSON.stringify(snap).includes('canUndo'))
  const text = JSON.stringify(snap)
  const b = rig()
  b.state.bench = true
  b.layout.restore(JSON.parse(text))
  assert.deepEqual(b.layout.view(), a.layout.view())
  assert.deepEqual(b.layout.snapshot(), snap)
})

test('restore is lenient: unknown zones, items, modes and junk are ignored and never throw', () => {
  const { layout } = rig()
  for (const junk of [null, undefined, 1, 'x', [], {}, { v: 1, mode: 3, collapsed: 4, tools: 5, overrides: 6 }]) {
    assert.doesNotThrow(() => layout.restore(junk))
  }
  const before = layout.view()
  layout.restore({
    v: 1, mode: 'nope',
    collapsed: { stack: false, nowhere: true, bottom: 'x' },
    tools: { bottom: 'xray', right: 'views', nowhere: 'views', float: 3 },
    overrides: {
      'nope': { bottom: ['views'] },
      '*': {
        bottom: ['views', 'ghost', ['xray', 'ghost', 'xray'], 'views', '|', 3, null],
        nowhere: ['views'],
        right: 'x',
      },
      '*@narrow': 7,
    },
  })
  const snap = layout.snapshot()
  assert.equal(snap.mode, null)
  assert.equal(snap.collapsed.stack, false)
  assert.equal(snap.collapsed.bottom, false)
  assert.deepEqual(snap.tools, {}, 'xray is no tool, views is not in the right zone')
  assert.deepEqual(snap.overrides, { '*': { bottom: ['views', ['xray'], '|'], right: [] } })
  assert.notEqual(layout.view(), before)
  layout.restore({ mode: null })
  assert.equal(layout.view().mode, null)
  layout.restore({ mode: 'banc' })
  assert.equal(layout.view().mode, 'banc')
})

test('moveItem: another zone or place, per mode and per narrow; refuses what it cannot place', () => {
  const { layout, state } = rig()
  assert.equal(layout.moveItem('xray', 'right', 0), true)
  let v = layout.view()
  assert.deepEqual(idsIn(zoneOf(v, 'right')), ['xray', 'undo', 'redo', 'layers', 'reset'])
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['views', 'explode'])   // the separator now trails: not drawn
  // within a zone; the index does not count the item itself
  assert.equal(layout.moveItem('views', 'bottom', 5), true)
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['explode', '|', 'views'])
  assert.equal(layout.moveItem('views', 'bottom', 0), true)
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['views', 'explode'])
  // out of a group
  assert.equal(layout.moveItem('redo', 'bottom', 1), true)
  v = layout.view()
  assert.deepEqual(idsIn(zoneOf(v, 'bottom')), ['views', 'redo', 'explode'])
  assert.deepEqual(idsIn(zoneOf(v, 'right')), ['xray', 'undo', 'layers', 'reset'])
  // refused: unknown item or zone, a hidden zone, an item that is not placed in this context
  assert.equal(layout.moveItem('nope', 'bottom', 0), false)
  assert.equal(layout.moveItem('views', 'nope', 0), false)
  assert.equal(layout.moveItem('views', 'bottom', NaN), false)
  assert.equal(layout.moveItem('layers-window', 'right', 0), true)
  state.bench = true
  layout.setMode('plain')
  assert.equal(layout.moveItem('views', 'right', 0), false, 'right is hidden in this mode')
  assert.equal(layout.moveItem('xray', 'bottom', 0), false, 'xray is not placed in this mode')
  // the moves of another mode stay where they were
  assert.deepEqual(Object.keys(layout.snapshot().overrides), ['*'])
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['views'])
  layout.setMode(null)
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['views', 'redo', 'explode', '|', 'wire'])
  // narrow has its own moves
  layout.setNarrow(true)
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), ['views', 'explode', '|', 'xray', 'wire'])
  assert.equal(layout.moveItem('wire', 'right', 0), true)
  assert.deepEqual(Object.keys(layout.snapshot().overrides).sort(), ['*', '*@narrow'])
})

test('resetItems: all of them, or one zone with what moved in or out of it; moving back drops the override', () => {
  const { layout } = rig()
  const original = layout.view()
  layout.moveItem('xray', 'right', 0)
  assert.equal(layout.resetItems(), true)
  assert.deepEqual(layout.view(), original)
  assert.equal(layout.resetItems(), false, 'nothing to reset')
  assert.deepEqual(layout.snapshot().overrides, {})

  layout.moveItem('layers', 'bottom', 1)
  assert.equal(layout.resetItems('right'), true, 'the zone it left')
  assert.deepEqual(layout.view(), original)
  layout.moveItem('layers', 'bottom', 1)
  assert.equal(layout.resetItems('bottom'), true, 'the zone it entered')
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'right')).sort(), idsIn(zoneOf(original, 'right')).sort())
  assert.deepEqual(idsIn(zoneOf(layout.view(), 'bottom')), idsIn(zoneOf(original, 'bottom')))
  assert.equal(layout.resetItems('nowhere'), false)
  // moving everything back by hand leaves no override
  layout.moveItem('xray', 'right', 0)
  layout.moveItem('xray', 'bottom', 3)
  assert.deepEqual(layout.snapshot().overrides, {})
})

test('destroy unregisters everything and silences the layout', async () => {
  const panels = new FakePanels()
  const os = createCommands({ mac: false })
  const { layout, clock } = rig({}, { panels, commands: os })
  const names = () => os.describe().map((d) => d.name)
  assert.ok(names().includes('xray'))
  layout.emit('reset', 'tap')
  layout.subscribe(() => assert.fail('destroyed'))
  layout.destroy()
  layout.destroy()
  assert.deepEqual(names(), [])
  assert.equal(panels.listeners.size, 0)
  assert.equal(clock.pending(), 0)
  assert.equal(layout.emit('xray', 'tap'), false)
  layout.refresh()
  clock.advance(5000)
  await Promise.resolve()
})

test('confirm: the confirming press tells subscribers the item is no longer armed, even when nothing else changes', () => {
  const { layout, clock } = rig()
  layout.on('reset:tap', () => true)
  let drawn: boolean | undefined
  layout.subscribe((v) => { drawn = item(v, 'right', 'reset').armed })
  layout.emit('reset', 'tap')
  assert.equal(drawn, true)
  layout.emit('reset', 'tap')
  assert.equal(drawn, false)
  assert.equal(clock.pending(), 0)
})

test('keepOut: a panel item read back from a real panels controller does not recurse', () => {
  let layout: LayoutCore | undefined
  const panels = createPanelsCore({ autosave: false, keepOut: layoutKeepOut(() => layout) })
  const win = panels.define({ id: 'layers', width: 220 })
  panels.setHostBox({ width: 800, height: 600 })
  panels.reportGeometry('layers', { width: 220, height: 100 })
  layout = rig({}, { panels }).layout
  layout.setZoneRect('right', { x: 0, y: 0, width: 60, height: 600 })
  assert.doesNotThrow(() => panels.relayout())
  assert.equal(item(layout.view(), 'right', 'layers').active, true)
  assert.equal(win.rect.x >= 60, true, 'the window keeps off the rail')
  assert.deepEqual(layout.keepOut({ width: 800, height: 600 }), [{ x: 0, y: 0, width: 60, height: 600 }])
  assert.equal(item(layout.view(), 'right', 'layers').active, true, 'keepOut did not leave a stale view')
})
