import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, defineComponent, h, nextTick } from 'vue'
import { createPages, type Pages } from '../src/pages/index.ts'
import { providePages, usePages, pagesKey, type UsePages } from '../src/pages/vue.ts'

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

function mount(provide: (self: { pages?: Pages }) => Pages) {
  const out: { pages?: Pages; view?: UsePages } = {}
  const Child = defineComponent({ setup() { out.view = usePages(); return () => h('div') } })
  const Parent = defineComponent({ setup() { out.pages = provide(out); return () => h(Child) } })
  const app = createApp(Parent)
  app.mount(new El('#app'))
  return { app, out }
}

test('providePages creates the controller from options and usePages follows it', async () => {
  const { app, out } = mount(() => providePages({ pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }))
  const { pages, view } = out as Required<typeof out>
  assert.equal(view.pages, pages)
  assert.equal(view.current.value, 'a')
  assert.equal(view.index.value, 0)
  assert.deepEqual(view.list.value.map((p) => p.id), ['a', 'b', 'c'])
  assert.deepEqual(view.drag.value, { active: false, offset: 0 })

  pages.next()
  assert.equal(view.current.value, 'b')
  assert.equal(view.index.value, 1)
  pages.beginDrag(); pages.dragTo(0.4)
  assert.deepEqual(view.drag.value, { active: true, offset: 0.4 })
  pages.endDrag({ cancel: true })
  assert.equal(view.drag.value.active, false)

  pages.setPages([{ id: 'x' }, { id: 'b' }])
  assert.deepEqual(view.list.value.map((p) => p.id), ['x', 'b'])
  assert.equal(view.index.value, 1)
  pages.setPages([{ id: 'x' }])
  assert.equal(view.current.value, 'x')
  await nextTick()

  // The scope goes away: the controller made here is destroyed.
  app.unmount()
  assert.equal(pages.go('x'), false)
  pages.setPages([{ id: 'late' }])
  assert.deepEqual(pages.list.map((p) => p.id), ['x'], 'destroyed: setPages does nothing')
})

test('providePages with a controller of your own leaves it alive', () => {
  const own = createPages({ pages: [{ id: 'a' }, { id: 'b' }] })
  const { app, out } = mount(() => providePages(own))
  assert.equal(out.pages, own)
  own.go('b')
  assert.equal(out.view!.current.value, 'b')
  app.unmount()
  assert.equal(own.go('a'), true, 'not destroyed with the scope')
  own.destroy()
})

test('listeners are removed with the component', () => {
  const own = createPages({ pages: [{ id: 'a' }, { id: 'b' }] })
  const { app, out } = mount(() => providePages(own))
  app.unmount()
  const view = out.view!
  own.go('b')
  assert.equal(view.current.value, 'a', 'no longer following')
  own.destroy()
})

test('usePages without providePages throws a clear error; pagesKey is the injection key', () => {
  const Child = defineComponent({ setup() { usePages(); return () => h('div') } })
  const app = createApp(Child)
  let thrown: unknown
  app.config.errorHandler = (e) => { thrown = e }
  app.mount(new El('#app'))
  assert.match(String((thrown as Error)?.message), /providePages/)
  assert.equal(typeof pagesKey, 'symbol')
})
