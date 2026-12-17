import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp, effectScope, nextTick, ref, toRaw } from 'vue'
import { createPanels } from '../src/panels/index.ts'
import { panelsKey, usePanel, usePanels } from '../src/panels/vue.ts'

// Minimal element stand-in (listeners, attributes, style): enough for mount().
class El {
  listeners = new Map<string, Set<unknown>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  parentElement: El | null = null
  offsetWidth = 200
  offsetHeight = 100
  clientWidth = 800
  clientHeight = 600
  child(c: El) { c.parentElement = this; return c }
  addEventListener(t: string, f: unknown) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)!).add(f) }
  removeEventListener(t: string, f: unknown) { this.listeners.get(t)?.delete(f) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) { return n === this }
  closest() { return null }
  querySelectorAll() { return [] }
}

function setup() {
  const panels = createPanels({ autosave: false, window: new El() as never, gestures: undefined })
  const app = createApp({})
  app.provide(panelsKey, panels)
  const scope = effectScope()
  const run = <T,>(fn: () => T): T => scope.run(() => app.runWithContext(fn))!
  return { panels, scope, run }
}

test('usePanel mounts when the root appears, unmounts when it goes away, remounts, and cleans up on dispose', async () => {
  const { panels, scope, run } = setup()
  const host = new El()
  const root = ref<El | null>(null)
  const bar = ref<El | null>(null)
  const { panel, state } = run(() => usePanel({ id: 'p', width: 200 }, { root: root as never, bar: bar as never }))
  assert.equal(panels.get('p'), panel)
  assert.equal(state.value.ready, false)

  const r1 = host.child(new El())
  const b1 = r1.child(new El())
  root.value = r1
  bar.value = b1
  await nextTick()
  assert.equal(state.value.ready, true)
  assert.ok(r1.count() > 0 && b1.count() > 0)
  assert.equal(r1.attrs.has('data-gos-ready'), true)

  root.value = null // v-if false
  await nextTick()
  assert.equal(r1.count(), 0)
  assert.equal(b1.count(), 0)
  assert.equal(state.value.ready, false)

  const r2 = host.child(new El())
  root.value = r2
  await nextTick()
  assert.equal(state.value.ready, true)
  assert.ok(r2.count() > 0)
  assert.ok(b1.count() > 0) // the bar ref kept its element: the new mount attaches it again
  scope.stop()
  assert.equal(b1.count(), 0)
  assert.equal(r2.count(), 0)
  assert.equal(panel.state.ready, false)
})

test('usePanel follows bar refs that come and go without remounting the root', async () => {
  const { scope, run } = setup()
  const host = new El()
  const root = ref<El | null>(host.child(new El()))
  const bar = ref<El | null>(null)
  run(() => usePanel({ id: 'q' }, { root: root as never, bar: bar as never }))
  await nextTick()
  const rootListeners = root.value!.count()
  const b = root.value!.child(new El())
  bar.value = b
  await nextTick()
  assert.ok(b.count() > 0)
  assert.equal(root.value!.count(), rootListeners)
  bar.value = null
  await nextTick()
  assert.equal(b.count(), 0)
  scope.stop()
})

test('usePanel applies a changed definition (same id) and a reactive getter works', async () => {
  const { panels, scope, run } = setup()
  const width = ref(200)
  const root = ref<El | null>(null)
  run(() => usePanel(() => ({ id: 'w', width: width.value }), { root: root as never }))
  assert.equal(panels.get('w')!.def.width, 200)
  width.value = 320
  await nextTick()
  assert.equal(panels.get('w')!.def.width, 320)
  scope.stop()
})

test('usePanels: dirty, canRearrange and list follow the panels', async () => {
  const { panels, scope, run } = setup()
  const a = panels.define({ id: 'a' })
  const view = run(() => usePanels())
  assert.equal(view.dirty.value, false)
  assert.equal(view.canRearrange.value, false)
  assert.deepEqual(view.list.value.map((p) => p.id), ['a'])
  a.moveTo(100, 100)
  assert.equal(view.dirty.value, true)
  assert.equal(view.canRearrange.value, true)
  assert.equal(view.list.value[0]!.state.x, 100)
  panels.define({ id: 'b' })
  assert.deepEqual(view.list.value.map((p) => p.id), ['a', 'b'])
  await panels.save()
  assert.equal(view.dirty.value, false)
  panels.rearrange()
  assert.equal(view.canRearrange.value, false)
  assert.equal(view.dirty.value, true) // the saved layout had a position, the draft has none
  panels.revert()
  assert.equal(view.dirty.value, false)
  scope.stop()
  a.moveTo(300, 300) // unsubscribed: no more updates
  assert.equal(panels.dirty, true)
  assert.equal(view.dirty.value, false)
  panels.destroy()
})

test('usePanels without providePanels throws a clear error', () => {
  const app = createApp({})
  assert.throws(() => app.runWithContext(() => usePanels()), /providePanels/)
})

test('a root that goes away keeps its place and look (a leave transition runs); a replaced root is cleaned', async () => {
  const { scope, run } = setup()
  const host = new El()
  const root = ref<El | null>(null)
  run(() => usePanel({ id: 'k', width: 200 }, { root: root as never }))
  const r1 = host.child(new El())
  root.value = r1
  await nextTick()
  assert.equal(r1.style.transform, 'translate3d(8px, 8px, 0)')
  root.value = null // v-if false: the element may still be leaving
  await nextTick()
  assert.equal(r1.count(), 0)
  assert.equal(r1.style.transform, 'translate3d(8px, 8px, 0)')
  assert.ok(r1.style.zIndex)
  assert.equal(r1.attrs.has('data-gos-visible'), true)

  const r2 = host.child(new El())
  root.value = r2
  await nextTick()
  const r3 = host.child(new El())
  root.value = r3 // replaced while the panel lives: the old element is cleaned
  await nextTick()
  assert.equal(r2.style.transform, '')
  assert.equal(r2.attrs.has('data-gos-visible'), false)
  assert.equal(r3.style.transform, 'translate3d(8px, 8px, 0)')

  scope.stop() // component disposed: the element is on its way out, it is left alone
  assert.equal(r3.style.transform, 'translate3d(8px, 8px, 0)')
})

test('usePanel gives outEl and mounts with reparent: false: the root is left to a Teleport', async () => {
  const listeners = new Set<() => void>()
  const page = new El()
  const place = {
    zone: 'panel:p', el: null as El | null, get out() { return this.el !== null }, can: () => true, grab: () => null, home: () => true,
    on: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
  }
  const panels = createPanels({ autosave: false, window: new El() as never, gestures: undefined, place: () => place as never })
  const app = createApp({})
  app.provide(panelsKey, panels)
  const scope = effectScope()
  const run = <T,>(fn: () => T): T => scope.run(() => app.runWithContext(fn))!
  const host = new El()
  const root = ref<El | null>(host.child(new El()))
  const { state, outEl } = run(() => usePanel({ id: 'p', width: 200, place: 'page' }, { root: root as never }))
  await nextTick()
  assert.equal(outEl.value, null)
  assert.equal(state.value.out, false)
  place.el = page
  for (const fn of [...listeners]) fn()
  assert.equal(state.value.out, true)
  assert.equal(outEl.value, page)
  assert.equal(root.value!.attrs.has('data-gos-out'), true)
  assert.equal(toRaw(root.value!.parentElement), host, 'the controller did not move the root')
  place.el = null
  for (const fn of [...listeners]) fn()
  assert.equal(state.value.out, false)
  assert.equal(outEl.value, null)
  assert.equal(root.value!.attrs.has('data-gos-out'), false)
  scope.stop()
  panels.destroy()
})
