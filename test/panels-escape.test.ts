import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick, ref } from 'vue'
import { createGestures } from '../src/gestures.ts'
import { createPanelsCore, type PanelsDismissal } from '../src/panels/store.ts'
import { createPanels, hasOpener, markOpener, type PanelsOptions } from '../src/panels/dom.ts'
import { resolvePanelsConfig, checkPanelsConfig } from '../src/panels/config.ts'
import { usePanelOpener, vPanelOpener } from '../src/panels/vue.ts'
import type { PressConfig } from '../src/types.ts'

// ---- a fake DOM: just enough for the controller and the window's keydown ----

type Fn = (ev: any) => void

class El {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  children: El[] = []
  parentElement: El | null = null
  clientWidth = 0
  clientHeight = 0
  offsetWidth = 0
  offsetHeight = 0
  tagName: string
  isConnected = true
  constructor(tag = 'DIV', size: Partial<Record<'clientWidth' | 'clientHeight' | 'offsetWidth' | 'offsetHeight', number>> = {}) {
    this.tagName = tag
    Object.assign(this, size)
  }
  append(c: El) { c.parentElement = this; this.children.push(c); return c }
  addEventListener(type: string, fn: Fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) {
    for (let x = n as El | null; x; x = x.parentElement) if (x === this) return true
    return false
  }
  closest() { return null }
  querySelector() { return null }
  querySelectorAll() { return [] as El[] }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: this.offsetWidth, height: this.offsetHeight } }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    let stopped = false
    const ev: any = {
      type, target: this, prevented: false, repeat: false, isComposing: false,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
      stopPropagation() { stopped = true },
      preventDefault() { ev.prevented = true },
      ...props,
    }
    for (let x: El | null = this; x && !stopped; x = x.parentElement) {
      ev.currentTarget = x
      for (const fn of [...(x.listeners.get(type) ?? [])]) fn(ev)
    }
    return ev
  }
}

const press: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}

/** Three panels a, b, c mounted in an 800 × 600 host; `t` is the time of the next Escape (ms). */
function rig(opts: Partial<PanelsOptions> = {}, defs: Record<string, Record<string, unknown>> = {}) {
  let now = 0
  const g = createGestures({ config: press, now: () => now, setTimer: () => 0, clearTimer: () => undefined, ticker: () => () => undefined })
  const win = new El()
  const host = new El('DIV', { clientWidth: 800, clientHeight: 600 })
  const panels = createPanels({ gestures: g, window: win as never, frame: () => () => undefined, autosave: false, ...opts })
  const parts: Record<string, { root: El; bar: El }> = {}
  for (const id of ['a', 'b', 'c']) {
    const root = host.append(new El('SECTION', { offsetWidth: 200, offsetHeight: 100 }))
    const bar = root.append(new El('HEADER'))
    panels.define({ id, width: 200, ...defs[id] }).mount({ root: root as never, bar: bar as never })
    parts[id] = { root, bar }
  }
  const dismissed: PanelsDismissal[] = []
  panels.on('dismissed', (d) => dismissed.push(d))
  let t = 1000
  /** An Escape on the window, `gap` ms after the previous one. */
  const esc = (gap = 100, props: Record<string, unknown> = {}, target: El = win) => {
    t += gap
    return target.dispatch('keydown', { key: 'Escape', timeStamp: t, ...props })
  }
  const state = (id: string) => panels.get(id)!.state
  const shown = () => ['a', 'b', 'c'].filter((id) => state(id).visible)
  const expanded = () => ['a', 'b', 'c'].filter((id) => state(id).visible && !state(id).collapsed)
  return { panels, win, host, parts, dismissed, esc, state, shown, expanded, advance: (ms: number) => { now += ms } }
}

// ---- the ladder ----

test('one Escape leaves the panels; a second one within escapeMs collapses every expanded panel', () => {
  const r = rig()
  r.esc()
  assert.deepEqual(r.expanded(), ['a', 'b', 'c'])
  assert.equal(r.dismissed.length, 0)
  r.esc(399)
  assert.deepEqual(r.expanded(), [])
  assert.deepEqual(r.shown(), ['a', 'b', 'c'])
  assert.deepEqual(r.dismissed, [{ action: 'collapse', ids: ['c', 'b', 'a'], source: 'escape' }])
  r.panels.destroy()
})

test('presses further apart than escapeMs start the count again', () => {
  const r = rig()
  r.esc()
  r.esc(401)
  r.esc(401)
  assert.deepEqual(r.expanded(), ['a', 'b', 'c'])
  r.esc(50)
  assert.deepEqual(r.expanded(), [])
  r.panels.destroy()
})

test('a third quick press closes the panels the app can open again, and a fourth does nothing more', () => {
  const r = rig({}, { a: { reopenable: true } })
  const button = new El('BUTTON')
  const unmark = markOpener(button as never, 'b')
  r.esc()
  r.esc()
  r.esc()
  assert.deepEqual(r.shown(), ['c'])
  assert.equal(r.state('c').collapsed, true)
  assert.deepEqual(r.dismissed.map((d) => [d.action, d.ids]), [['collapse', ['c', 'b', 'a']], ['hide', ['b', 'a']]])
  r.panels.get('a')!.show()
  r.esc()
  assert.deepEqual(r.shown(), ['a', 'c'])
  assert.equal(r.dismissed.length, 2)
  unmark()
  r.panels.destroy()
})

test('the third press closes a reopenable panel already collapsed by hand, and one that cannot collapse', () => {
  const r = rig({}, { a: { reopenable: true, collapsible: false }, b: { reopenable: true } })
  r.panels.get('b')!.collapse(true)
  r.esc()
  r.esc()
  assert.equal(r.state('a').collapsed, false, 'collapsible: false stays open')
  assert.deepEqual(r.dismissed.map((d) => d.ids), [['c']])
  r.esc()
  assert.deepEqual(r.shown(), ['c'])
  r.panels.destroy()
})

test('pinned panels collapse too; nothing to do emits nothing', () => {
  const r = rig()
  r.panels.get('a')!.pin(true)
  for (const id of ['b', 'c']) r.panels.get(id)!.hide()
  r.esc()
  r.esc()
  assert.equal(r.state('a').collapsed, true)
  r.esc()
  assert.deepEqual(r.dismissed.map((d) => d.action), ['collapse'])
  r.panels.destroy()
})

test('only bare presses count: no modifier, no auto-repeat, no composition, not typed in a field', () => {
  const r = rig()
  const input = r.host.append(new El('INPUT'))
  const editor = r.host.append(new El('DIV'))
  ;(editor as unknown as { isContentEditable: boolean }).isContentEditable = true
  r.esc()
  for (const props of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }, { isComposing: true }]) {
    r.esc(10, props)
  }
  r.esc(10, {}, input)
  r.esc(10, {}, editor)
  r.win.dispatch('keydown', { key: 'Enter', timeStamp: 1200 })
  assert.deepEqual(r.expanded(), ['a', 'b', 'c'])
  // The first press still counts: the next bare one is the second.
  r.esc(10)
  assert.deepEqual(r.expanded(), [])
  r.panels.destroy()
})

test('a held Escape (auto-repeat) never climbs the ladder', () => {
  const r = rig()
  r.esc()
  for (let i = 0; i < 10; i++) r.esc(30, { repeat: true })
  assert.deepEqual(r.expanded(), ['a', 'b', 'c'])
  r.panels.destroy()
})

test('escape: false turns it off, a function filters the presses, escapeMs: null turns it off everywhere', () => {
  const off = rig({ escape: false })
  off.esc(); off.esc(); off.esc()
  assert.deepEqual(off.expanded(), ['a', 'b', 'c'])
  const on = rig()
  assert.equal(off.win.listeners.get('keydown')!.size, on.win.listeners.get('keydown')!.size - 1, 'no ladder listener')
  off.panels.destroy()
  on.panels.destroy()

  let dialog = true
  const filtered = rig({ escape: () => !dialog })
  filtered.esc(); filtered.esc()
  assert.deepEqual(filtered.expanded(), ['a', 'b', 'c'])
  dialog = false
  filtered.esc(); filtered.esc()
  assert.deepEqual(filtered.expanded(), [])
  filtered.panels.destroy()

  const never = rig({ config: { ...resolvePanelsConfig(), escapeMs: null } })
  never.esc(); never.esc(); never.esc()
  assert.deepEqual(never.expanded(), ['a', 'b', 'c'])
  never.panels.destroy()

  const slow = rig({ config: { ...resolvePanelsConfig(), escapeMs: 1000 } })
  slow.esc(); slow.esc(900)
  assert.deepEqual(slow.expanded(), [])
  slow.panels.destroy()
})

test('the ladder listens on the window in the capture phase (a component that stops its Escape still counts), until destroy', () => {
  const r = rig()
  const win = r.win as El & { captures?: boolean[] }
  const add = win.addEventListener.bind(win)
  const seen: [string, unknown][] = []
  win.addEventListener = (type: string, fn: Fn, capture?: unknown) => { seen.push([type, capture]); add(type, fn) }
  const g = createGestures({ config: press })
  const other = createPanels({ gestures: g, window: win as never, autosave: false, frame: () => () => undefined })
  assert.deepEqual(seen, [], 'nothing mounted: no listener')
  const root = r.host.append(new El('SECTION', { offsetWidth: 200, offsetHeight: 100 }))
  const unmount = other.define({ id: 'o' }).mount({ root: root as never })
  assert.deepEqual(seen, [['keydown', true]])
  const before = win.listeners.get('keydown')!.size
  unmount()
  assert.equal(win.listeners.get('keydown')!.size, before - 1, 'the last unmount removes it')
  other.define({ id: 'o' }).mount({ root: root as never })
  assert.equal(win.listeners.get('keydown')!.size, before)
  other.destroy()
  assert.equal(win.listeners.get('keydown')!.size, before - 1, 'destroy removes it')
  r.panels.destroy()
  assert.equal(win.listeners.get('keydown')?.size ?? 0, 0)
})

test('a panel defined but not mounted (its page does not show it) is left as it is', () => {
  const r = rig({}, { c: { reopenable: true } })
  const d = r.panels.define({ id: 'd', reopenable: true }) // never mounted: shown in the store, not on screen
  assert.equal(d.state.visible, true)
  r.esc(); r.esc(); r.esc()
  assert.equal(d.state.collapsed, false)
  assert.equal(d.state.visible, true)
  assert.deepEqual(r.dismissed.map((x) => x.ids), [['c', 'b', 'a'], ['c']])
  // The calls of the DOM controller too; `only` narrows further.
  r.panels.get('a')!.collapse(false)
  r.panels.get('b')!.collapse(false)
  assert.deepEqual(r.panels.collapseAll({ only: (id) => id !== 'b' }), ['a'])
  r.panels.destroy()
})

test('destroy: the ladder stops', () => {
  const r = rig()
  r.panels.destroy()
  r.esc(); r.esc()
  assert.deepEqual(r.dismissed, [])
})

// ---- collapsible: false ----

test('collapsible: false: a double tap and Enter on the title bar leave it, collapse() still works', () => {
  const r = rig({}, { a: { collapsible: false } })
  const { bar } = r.parts.a
  const tap = () => {
    bar.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 })
    r.advance(30)
    bar.dispatch('pointerup', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 })
    r.advance(30)
  }
  tap(); tap()
  assert.equal(r.state('a').collapsed, false)
  const ev = bar.dispatch('keydown', { key: 'Enter' })
  assert.equal(r.state('a').collapsed, false)
  assert.equal(ev.prevented, false, 'Enter is left to the page')
  r.panels.get('a')!.collapse(true)
  assert.equal(r.state('a').collapsed, true)
  // The others still collapse on a double tap.
  const b = r.parts.b.bar
  for (let i = 0; i < 2; i++) {
    b.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 })
    r.advance(30)
    b.dispatch('pointerup', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 })
    r.advance(30)
  }
  assert.equal(r.state('b').collapsed, true)
  r.panels.destroy()
})

// ---- the calls ----

test('collapseAll and hideReopenable: ids top of the stack first, `api` source, nothing emitted when nothing changes', () => {
  const core = createPanelsCore({ autosave: false })
  const events: PanelsDismissal[] = []
  core.on('dismissed', (d) => events.push(d))
  core.define({ id: 'x', reopenable: true })
  core.define({ id: 'y' })
  core.define({ id: 'z', collapsible: false, reopenable: true })
  core.get('x')!.bringToFront()
  assert.deepEqual(core.collapseAll(), ['x', 'y'])
  assert.deepEqual(core.collapseAll(), [])
  assert.deepEqual(core.hideReopenable(), ['x', 'z'])
  assert.deepEqual(core.hideReopenable({ reopenable: (id) => id === 'y', source: 'escape' }), ['y'])
  assert.deepEqual(core.hideReopenable(), [])
  assert.deepEqual(events, [
    { action: 'collapse', ids: ['x', 'y'], source: 'api' },
    { action: 'hide', ids: ['x', 'z'], source: 'api' },
    { action: 'hide', ids: ['y'], source: 'escape' },
  ])
  // A hidden panel is not collapsed by collapseAll.
  core.get('x')!.show()
  core.get('x')!.collapse(false)
  assert.deepEqual(core.collapseAll(), ['x'])
  assert.equal(core.get('y')!.state.collapsed, true)
  core.destroy()
  assert.deepEqual(core.collapseAll(), [])
})

test('the DOM controller counts the marked openers; an opener out of the document does not count', () => {
  const r = rig()
  const button = new El('BUTTON')
  assert.equal(r.panels.reopenable('b'), false)
  const unmark = markOpener(button as never, 'b')
  assert.equal(r.panels.reopenable('b'), true)
  assert.equal(hasOpener('b'), true)
  button.isConnected = false
  assert.equal(r.panels.reopenable('b'), false)
  button.isConnected = true
  // Marked again for another panel: it opens that one only.
  const unmarkC = markOpener(button as never, 'c')
  assert.equal(r.panels.reopenable('b'), false)
  assert.equal(r.panels.reopenable('c'), true)
  unmark() // the old unmark does not touch the new mark
  assert.equal(r.panels.reopenable('c'), true)
  assert.deepEqual(r.panels.hideReopenable(), ['c'])
  unmarkC()
  assert.equal(hasOpener('c'), false)
  assert.equal(markOpener(button as never, '')(), undefined)
  r.panels.destroy()
})

// ---- Vue ----

test('v-panel-opener marks its element, follows its value and unmarks it with the element', () => {
  const el = new El('BUTTON') as unknown as HTMLElement
  type Hook = (el: HTMLElement, binding: { value: unknown }) => void
  const d = vPanelOpener as unknown as { mounted: Hook; updated: Hook; beforeUnmount: (el: HTMLElement) => void }
  d.mounted(el, { value: 'layers' })
  assert.equal(hasOpener('layers'), true)
  d.updated(el, { value: 'details' })
  assert.equal(hasOpener('layers'), false)
  assert.equal(hasOpener('details'), true)
  d.updated(el, { value: false })
  assert.equal(hasOpener('details'), false)
  d.updated(el, { value: 'details' })
  assert.equal(hasOpener('details'), true)
  d.beforeUnmount(el)
  assert.equal(hasOpener('details'), false)
})

test('usePanelOpener marks the element while the ref and the id are set', async () => {
  const el = ref<El | null>(null)
  const id = ref<string | null>('layers')
  const scope = effectScope()
  scope.run(() => usePanelOpener(el as never, id))
  await nextTick()
  assert.equal(hasOpener('layers'), false)
  el.value = new El('BUTTON')
  await nextTick()
  assert.equal(hasOpener('layers'), true)
  id.value = null
  await nextTick()
  assert.equal(hasOpener('layers'), false)
  id.value = 'fit'
  await nextTick()
  assert.equal(hasOpener('fit'), true)
  scope.stop()
  assert.equal(hasOpener('fit'), false)
})

// ---- config ----

test('escapeMs: 400 by default, numbers and null accepted, anything else ignored with a warning', () => {
  assert.equal(resolvePanelsConfig().escapeMs, 400)
  assert.equal(resolvePanelsConfig({ panels: { escapeMs: 250 } }).escapeMs, 250)
  assert.equal(resolvePanelsConfig({ panels: { escapeMs: null } }).escapeMs, null)
  assert.equal(resolvePanelsConfig({ panels: { escapeMs: -1 } }).escapeMs, 400)
  assert.deepEqual(checkPanelsConfig({ panels: { escapeMs: null } }), [])
  assert.ok(checkPanelsConfig({ panels: { escapeMs: 'fast' } }).some((m) => m.includes('"panels.escapeMs"') && m.includes('or null')))
})
