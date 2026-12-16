import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computed, createRenderer, defineComponent, h, nextTick } from 'vue'
import { createHome, type Home } from '../src/home/index.ts'
import { homeKey, provideHome, useHome, type UseHome } from '../src/home/vue.ts'
import { ids, rules, tile } from './home-fixtures.ts'

// A renderer with no DOM: elements are plain objects.
class El { tag: string; parentElement: El | null = null; constructor(tag = 'div') { this.tag = tag } }
const { createApp } = createRenderer<El, El>({
  createElement: (tag) => new El(tag),
  createText: () => new El('#text'),
  createComment: () => new El('#comment'),
  setText: () => undefined,
  setElementText: () => undefined,
  patchProp: () => undefined,
  insert: (child, parent) => { child.parentElement = parent },
  remove: (child) => { child.parentElement = null },
  parentNode: (n) => n.parentElement,
  nextSibling: () => null,
})

const doc = () => ({ pages: [{ id: 'a', tiles: [tile('x', 0, 0, 1, 2)] }, { id: 'b', tiles: [tile('y', 1, 1)] }, { id: 'h', on: false }] })

function mount(provide: () => Home) {
  const out: { home?: Home; view?: UseHome; renders: string[] } = { renders: [] }
  const Child = defineComponent({
    setup() {
      out.view = useHome()
      const shown = computed(() => out.view!.tiles().map((t) => t.id).join(','))
      return () => { out.renders.push(shown.value); return h('div') }
    },
  })
  const Parent = defineComponent({ setup() { out.home = provide(); return () => h(Child) } })
  const app = createApp(Parent)
  app.mount(new El('#app'))
  return { app, out: out as Required<typeof out> }
}

test('provideHome creates the controller from options and useHome follows it', async () => {
  const { app, out } = mount(() => provideHome({ doc: doc(), rules: rules() }))
  const { home, view } = out
  assert.equal(view.home, home)
  assert.equal(view.doc.value, home.doc)
  assert.deepEqual(view.list.value.map((p) => p.id), ['a', 'b'])
  assert.equal(view.current.value, 'a')
  assert.equal(view.landscape.value, false)
  assert.deepEqual(ids(view.tiles()), ['x'])
  assert.deepEqual(ids(view.tiles('b')), ['y'])

  home.pages.next()
  assert.equal(view.current.value, 'b')
  assert.deepEqual(ids(view.tiles()), ['y'])
  home.setLandscape(true)
  assert.equal(view.landscape.value, true)
  assert.deepEqual(view.tiles('b'), [tile('y', 1, 1)])
  assert.deepEqual(view.tiles('a'), [tile('x', 0, 0, 2, 1)])   // the portrait layout turned sideways

  home.setDoc({ pages: [{ id: 'z', tiles: [tile('n', 0, 0)] }, { id: 'b' }] })
  assert.equal(view.doc.value, home.doc)
  assert.deepEqual(view.list.value.map((p) => p.id), ['z', 'b'])
  assert.equal(view.current.value, 'b')
  assert.deepEqual(ids(view.tiles('z')), ['n'])

  // a computed that calls tiles() is re-evaluated by the changes it depends on
  await nextTick()
  const seen = out.renders.length
  home.setLandscape(false)
  home.pages.go('z')
  await nextTick()
  assert.ok(out.renders.length > seen)
  assert.equal(out.renders.at(-1), 'n')

  // the scope destroys a controller it made
  app.unmount()
  home.setDoc({ pages: [{ id: 'q' }] })
  assert.equal(home.doc.pages[0]!.id, 'z')
})

test('useHome follows the grid of the orientation, the registry and the embeds', async () => {
  const { createApps } = await import('../src/apps/index.ts')
  const apps = createApps()
  apps.register({ id: 'clock', name: 'Clock', mount: () => ({ unmount() {} }) })
  const out: { view?: UseHome; runs: string[] } = { runs: [] }
  const Child = defineComponent({
    setup() {
      out.view = useHome()
      const run = computed(() => out.view!.embedOf('p', 'page')?.run ?? '-')
      return () => { out.runs.push(run.value); return h('div') }
    },
  })
  const given = rules()
  const Parent = defineComponent({ setup() { provideHome({ doc: { pages: [{ id: 'a' }, { id: 'p', kind: 'app', app: 'clock' }] }, rules: given }); return () => h(Child) } })
  const app = createApp(Parent)
  app.mount(new El('#app'))
  const view = out.view!
  assert.equal(view.limits.value, given.limits)
  assert.equal(view.apps.value, null)
  assert.equal(view.embedOf('p', 'page'), null)
  view.home.setLandscape(true)
  assert.equal(view.limits.value.columns, 6)
  assert.equal(view.limits.value, view.home.limits)

  view.home.setApps(apps)
  assert.equal(view.apps.value, apps)
  assert.equal(view.embedOf('p', 'page')!.run, 'clock@page:p')
  await nextTick()
  assert.equal(out.runs.at(-1), 'clock@page:p')            // the computed followed the event
  view.home.setApps(null)
  assert.equal(view.apps.value, null)
  await nextTick()
  assert.equal(out.runs.at(-1), '-')
  app.unmount()
  apps.destroy()
})

test('provideHome with a Home you made provides it as is and does not destroy it', () => {
  const mine = createHome({ doc: doc(), rules: rules() })
  const { app, out } = mount(() => provideHome(mine))
  assert.equal(out.home, mine)
  assert.equal(out.view.home, mine)
  app.unmount()
  mine.setDoc({ pages: [{ id: 'q' }] })
  assert.equal(mine.doc.pages[0]!.id, 'q')
  mine.destroy()
})

test('the listeners of a view go with its scope', () => {
  const mine = createHome({ doc: doc(), rules: rules() })
  const { app, out } = mount(() => provideHome(mine))
  const was = out.view.current.value
  app.unmount()
  mine.pages.go('b')
  assert.equal(out.view.current.value, was)
  mine.destroy()
})

test('useHome without provideHome says what to do; homeKey is exported', () => {
  const Child = defineComponent({ setup() { useHome(); return () => h('div') } })
  const app = createApp(Child)
  assert.throws(() => app.mount(new El('#app')), /provideHome/)
  assert.equal(typeof homeKey, 'symbol')
})
