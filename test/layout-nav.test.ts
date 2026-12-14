import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { parseTrigger } from '../src/bindings.ts'
import {
  createLayoutCore, layoutCommands, LAYOUT_BINDINGS, LAYOUT_KEY_BINDINGS, LAYOUT_NAV_BINDINGS, ZONE_TOGGLE,
  type LayoutCore, type LayoutEvent, type LayoutView,
} from '../src/layout/index.ts'

const it = (type: string, over: Record<string, unknown> = {}) => ({ type, icon: 'circle', label: type, ...over })
const spec = () => ({
  version: 1,
  zones: {
    bottom: { kind: 'dock', items: ['a', 'b', 'c'] },
    right: { kind: 'rail', items: ['d', 'e'] },
    stack: { kind: 'launcher', items: ['f'], collapsed: true },
  },
  items: {
    a: it('action'), b: it('action', { when: 'bOn' }), c: it('action'),
    d: it('action'), e: it('action', { show: 'eShown' }), f: it('action'),
  },
  modes: { small: { right: null } },
})
const noMods = { shift: false, ctrl: false, alt: false, meta: false }
const key = (k: string, shift = false) => ({ key: k, mods: { ...noMods, shift } })

function rig() {
  const state: Record<string, unknown> = { bOn: false, eShown: true }
  const layout = createLayoutCore(spec(), { state: () => state })
  const calls: LayoutEvent[] = []
  layout.on('*:*', (e) => { calls.push(e) })
  const focus = () => layout.view().focus
  return { layout, state, calls, focus }
}
const at = (l: LayoutCore) => { const f = l.view().focus; return f ? `${f.zone}/${f.item}` : null }

test('the hand bindings are the plan\'s, and they all parse', () => {
  assert.deepEqual(Object.keys(LAYOUT_NAV_BINDINGS).sort(), ['layout:activate', 'layout:exit', 'layout:focus', 'layout:next', 'layout:prev', 'layout:zone'])
  for (const list of Object.values(LAYOUT_BINDINGS)) {
    for (const b of list ?? []) {
      const t = typeof b === 'string' ? b : b.trigger
      assert.doesNotThrow(() => parseTrigger(t), t)
    }
  }
  for (const list of Object.values(LAYOUT_KEY_BINDINGS)) for (const b of list ?? []) assert.equal(typeof b === 'string' ? '' : b.when, 'layout.navigating')
})

test('focusStart lands on the first live zone; next / prev wrap; a disabled item is skipped', () => {
  const { layout, state } = rig()
  assert.equal(layout.next(), false, 'not navigating')
  assert.equal(layout.focusStart(), true)
  assert.equal(at(layout), 'bottom/a')
  assert.equal(layout.view().navigating, true)
  layout.next()
  assert.equal(at(layout), 'bottom/c', 'b is disabled')
  layout.next()
  assert.equal(at(layout), 'bottom/a', 'wraps')
  layout.prev()
  assert.equal(at(layout), 'bottom/c')
  state.bOn = true
  layout.refresh()
  layout.prev()
  assert.equal(at(layout), 'bottom/b', 'enabled again')
  state.bOn = false
  layout.refresh()
  assert.equal(at(layout), 'bottom/c', 'the focus left a disabled item')
})

test('zones cycle; a collapsed launcher is its own toggle; activate on it opens it', () => {
  const { layout, calls } = rig()
  layout.focusStart()
  layout.nextZone()
  assert.equal(at(layout), 'right/d')
  layout.nextZone()
  assert.equal(at(layout), `stack/${ZONE_TOGGLE}`)
  assert.equal(layout.view().zones.find((z) => z.id === 'stack')!.toggleFocused, true)
  assert.equal(layout.activate(), true)
  assert.equal(layout.view().zones.find((z) => z.id === 'stack')!.collapsed, false)
  assert.deepEqual(calls, [], 'a toggle is not an item')
  layout.next()
  assert.equal(at(layout), 'stack/f')
  layout.nextZone()
  assert.equal(at(layout), 'bottom/a', 'wraps')
  layout.prevZone()
  assert.equal(at(layout), 'stack/f')
})

test('focusStart(zone), a zone that is not live, and an empty layout', () => {
  const { layout } = rig()
  layout.focusStart('right')
  assert.equal(at(layout), 'right/d')
  layout.exit()
  layout.focusStart('nowhere')
  assert.equal(at(layout), 'bottom/a')
  const empty = createLayoutCore({ version: 1, zones: { z: { kind: 'dock', items: [] } }, items: {} })
  assert.equal(empty.focusStart(), false)
  assert.equal(empty.view().navigating, false)
})

test('the focus follows a change: a hidden item moves it on; a zone that goes ends or moves it', () => {
  const { layout, state } = rig()
  layout.focusStart('right')
  layout.next()
  assert.equal(at(layout), 'right/e')
  state.eShown = false
  layout.refresh()
  assert.equal(at(layout), 'right/d')
  layout.setMode('small')
  assert.equal(at(layout), `stack/${ZONE_TOGGLE}`, 'the zone is gone, the focus goes to the next live one')
  layout.setMode(null)
  assert.equal(at(layout), `stack/${ZONE_TOGGLE}`)
})

test('activate emits the focused item as a tap with the given source; exit ends it', () => {
  const { layout, calls } = rig()
  assert.equal(layout.activate(), false)
  layout.focusStart()
  assert.equal(layout.activate({ source: 'key' }), true)
  assert.deepEqual(calls.map((c) => [c.item, c.gesture, c.source, c.zone]), [['a', 'tap', 'key', 'bottom']])
  assert.equal(layout.exit(), true)
  assert.equal(layout.view().focus, null)
  assert.equal(layout.exit(), false)
})

test('the commands: keys only while navigating; Shift+Tab goes back; hand triggers reach them', () => {
  const { layout } = rig()
  const os = layout.commands
  // outside the navigation nothing is taken
  assert.equal(os.key(key('ArrowRight')), false)
  assert.equal(os.key(key('Escape')), false)
  assert.equal(os.trigger('hand:pinch'), false)
  assert.equal(os.trigger('hand:open'), false)
  assert.equal(os.trigger('hand:fistHold'), true)
  assert.equal(at(layout), 'bottom/a')
  assert.equal(os.key(key('ArrowRight')), true)
  assert.equal(at(layout), 'bottom/c')
  assert.equal(os.key(key('ArrowLeft')), true)
  assert.equal(at(layout), 'bottom/a')
  assert.equal(os.key(key('Tab')), true)
  assert.equal(at(layout), 'right/d')
  assert.equal(os.key(key('Tab', true)), true)
  assert.equal(at(layout), 'bottom/a')
  assert.equal(os.trigger('hand:moveRight'), true)
  assert.equal(at(layout), 'bottom/c')
  assert.equal(os.trigger('hand:flick'), true)
  assert.equal(at(layout), 'right/d')
  const seen: string[] = []
  layout.on('d:tap', (e) => { seen.push(e.source) })
  assert.equal(os.trigger('hand:pinch'), true)
  assert.deepEqual(seen, ['hand'])
  assert.equal(os.key(key('Enter')), true)
  assert.deepEqual(seen, ['hand', 'key'])
  assert.equal(os.key(key('Escape')), true)
  assert.equal(layout.navigating, false)
  assert.equal(os.key(key('Enter')), false)
})

test('layoutCommands on an app commands instance, and its unregister', () => {
  const os = createCommands({ mac: false })
  const fake = {
    log: [] as string[],
    focusStart(z?: string) { this.log.push(`focus:${z ?? ''}`); return true },
    next() { this.log.push('next'); return true }, prev() { this.log.push('prev'); return true },
    nextZone() { this.log.push('zone'); return true }, prevZone() { this.log.push('back'); return true },
    activate() { this.log.push('activate'); return true }, exit() { this.log.push('exit'); return true },
  }
  const off = layoutCommands(fake, os)
  os.run('layout:focus', { zone: 'right' })
  os.run('layout:next'); os.run('layout:prev'); os.run('layout:zone'); os.run('layout:zone', { back: true })
  os.run('layout:activate'); os.run('layout:exit')
  assert.deepEqual(fake.log, ['focus:right', 'next', 'prev', 'zone', 'back', 'activate', 'exit'])
  off()
  assert.equal(os.describe().some((c: { name: string }) => c.name.startsWith('layout:')), false)
})

test('the view marks the focused item and zone', () => {
  const { layout } = rig()
  layout.focusStart('right')
  const v: LayoutView = layout.view()
  assert.equal(v.zones.find((z) => z.id === 'right')!.focused, true)
  assert.equal(v.zones.find((z) => z.id === 'bottom')!.focused, false)
  assert.deepEqual(v.focus, { zone: 'right', item: 'd' })
})
