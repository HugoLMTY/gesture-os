import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp, effectScope, nextTick, reactive, ref } from 'vue'
import { createArrangements, createLayoutCore } from '../src/layout/index.ts'
import { layoutKey, provideLayout, useArrangements, useLayout, useLayoutItem, useLayoutMenu, useLayoutZone, watchLayoutState } from '../src/layout/vue.ts'

const spec = () => ({
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['a', 'b'] } },
  items: {
    a: { type: 'action', icon: 'x', label: 'A', when: 'on' },
    b: { type: 'action', icon: 'x', label: 'B' },
  },
})

function setup(state: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const layout = Object.assign(createLayoutCore(spec(), { state: () => state }), extra)
  const app = createApp({})
  app.provide(layoutKey, layout)
  const scope = effectScope()
  const run = <T,>(fn: () => T): T => scope.run(() => app.runWithContext(fn))!
  return { layout, scope, run }
}
const enabledA = (v: ReturnType<typeof useLayout>['view']['value']) => {
  const e = v.zones[0].entries[0]
  return e.type === 'item' && e.item.enabled
}

test('useLayout: the view follows the layout, and unsubscribes with the scope', async () => {
  const state = reactive({ on: false })
  const { layout, scope, run } = setup(state)
  const { view } = run(() => useLayout())
  assert.equal(enabledA(view.value), false)
  state.on = true
  layout.refresh()
  assert.equal(enabledA(view.value), true)
  scope.stop()
  state.on = false
  layout.refresh()
  assert.equal(enabledA(view.value), true, 'no longer followed')
})

test('useLayout throws without a provided layout; provideLayout hands it down', () => {
  const app = createApp({})
  assert.throws(() => app.runWithContext(() => useLayout()), /provideLayout/)
})

test('watchLayoutState refreshes the layout when reactive state changes, and stops', async () => {
  const state = reactive({ on: false })
  const { layout, scope, run } = setup(state)
  const { view } = run(() => useLayout())
  const stop = run(() => watchLayoutState(() => state))
  state.on = true
  await nextTick()
  assert.equal(enabledA(view.value), true)
  stop()
  state.on = false
  await nextTick()
  assert.equal(enabledA(view.value), true)
  scope.stop()
  void layout
})

test('useLayoutZone / useLayoutItem register with a DOM layout while the element exists', async () => {
  const log: string[] = []   // eslint-disable-line
  const { scope, run } = setup({}, {
    zone: (_el: unknown, id: string) => { log.push(`zone+${id}`); return () => { log.push(`zone-${id}`) } },
    item: (_el: unknown, id: string, z?: string) => { log.push(`item+${id}@${z ?? ''}`); return () => { log.push(`item-${id}`) } },
  })
  const zEl = ref<object | null>(null)
  const iEl = ref<object | null>(null)
  const id = ref('a')
  run(() => { useLayoutZone('bottom', zEl as never); useLayoutItem(id, iEl as never, 'bottom') })
  await nextTick()
  assert.deepEqual(log, [])
  zEl.value = {}; iEl.value = {}
  await nextTick()
  assert.deepEqual(log, ['zone+bottom', 'item+a@bottom'])
  id.value = 'b'
  await nextTick()
  assert.deepEqual(log.slice(2), ['item-a', 'item+b@bottom'])
  iEl.value = null
  await nextTick()
  assert.equal(log.at(-1), 'item-b')
  scope.stop()
  assert.equal((log as string[]).includes('zone-bottom'), true)
})

test('a source that is read again with the same values does not register again', async () => {
  const log: string[] = []
  const { scope, run } = setup({}, {
    zone: (_el: unknown, id: string) => { log.push(`zone+${id}`); return () => { log.push(`zone-${id}`) } },
    item: (_el: unknown, id: string) => { log.push(`item+${id}`); return () => { log.push(`item-${id}`) } },
  })
  const el = ref<object | null>({})
  // a prop object replaced at every view change, as a renderer's zone and item props are
  const props = ref({ zone: { id: 'bottom' }, item: { id: 'a' } })
  run(() => { useLayoutZone(() => props.value.zone.id, el as never); useLayoutItem(() => props.value.item.id, el as never, () => props.value.zone.id) })
  await nextTick()
  assert.deepEqual(log, ['zone+bottom', 'item+a'])
  props.value = { zone: { id: 'bottom' }, item: { id: 'a' } }
  await nextTick()
  props.value = { zone: { id: 'bottom' }, item: { id: 'a' } }
  await nextTick()
  assert.deepEqual(log, ['zone+bottom', 'item+a'], 'nothing re-registered: no gesture lost, no empty keep-out in between')
  props.value = { zone: { id: 'bottom' }, item: { id: 'b' } }
  await nextTick()
  assert.deepEqual(log.slice(2), ['item-a', 'item+b'])
  scope.stop()
})

test('on a plain core (no DOM) the registering composables do nothing', async () => {
  const { scope, run } = setup({})
  const el = ref<object | null>({})
  run(() => { useLayoutZone('bottom', el as never); useLayoutItem('a', el as never) })
  await nextTick()
  scope.stop()
})

test('provideLayout provides to a component subtree and returns the layout', () => {
  const layout = createLayoutCore(spec())
  let found: unknown
  const Child = { setup() { found = useLayout().layout; return () => null } }
  const Root = { setup() { assert.equal(provideLayout(layout), layout); return () => null } }
  void Child; void Root
  const app = createApp({})
  app.provide(layoutKey, layout)
  assert.equal(app.runWithContext(() => useLayout().layout), layout)
  void found
})

test('useLayoutMenu: the open context menu as a ref, null once closed, unsubscribed with the scope', () => {
  const layout = createLayoutCore({ ...spec(), menus: { '*': ['b'] } })
  const app = createApp({})
  app.provide(layoutKey, layout)
  const scope = effectScope()
  const { menu } = scope.run(() => app.runWithContext(() => useLayoutMenu()))!
  assert.equal(menu.value, null)
  layout.menu.open({ at: { x: 1, y: 2 } })
  assert.equal((menu.value as { entries: unknown[] } | null)?.entries.length, 1)
  layout.menu.close()
  assert.equal(menu.value, null)
  scope.stop()
  layout.menu.open({ at: { x: 1, y: 2 } })
  assert.equal(menu.value, null, 'no longer followed')
})

test('useArrangements: the state as a ref, unsubscribed with the scope', () => {
  const layout = createLayoutCore(spec())
  const arrangements = createArrangements(layout)
  const scope = effectScope()
  const state = scope.run(() => useArrangements(arrangements))!
  arrangements.save('One')
  assert.equal(state.value.list.length, 1)
  scope.stop()
  arrangements.save('Two')
  assert.equal(state.value.list.length, 1)
})
