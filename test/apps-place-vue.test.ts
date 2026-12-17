import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, defineComponent, h } from 'vue'
import { createApps } from '../src/apps/index.ts'
import { provideAppRun, provideApps, useAppPlace, type UseAppPlace } from '../src/apps/vue.ts'
import { el } from './apps-fixtures.ts'

class El { tag: string; parentElement: El | null = null; constructor(tag = 'div') { this.tag = tag } }
const { createApp: createFakeApp } = createRenderer<El, El>({
  createElement: (tag) => new El(tag), createText: () => new El('#text'), createComment: () => new El('#comment'),
  setText: () => undefined, setElementText: () => undefined, patchProp: () => undefined,
  insert: (child, parent) => { child.parentElement = parent }, remove: (child) => { child.parentElement = null },
  parentNode: (n) => n.parentElement, nextSibling: () => null,
})

test('useAppPlace follows the host, and is released with the scope', () => {
  const apps = createApps()
  apps.register({ id: 'host', name: 'host' })
  const embed = apps.embed('host', 'k', { role: 'window' })
  const out: { place?: UseAppPlace } = {}
  const Child = defineComponent({ setup() { out.place = useAppPlace('dock'); return () => h('div') } })
  const Parent = defineComponent({ setup() { provideApps(apps); provideAppRun('host@k'); return () => h(Child) } })
  const app = createFakeApp(Parent)
  app.mount(new El('#app'))
  const place = out.place!
  assert.deepEqual([place.el.value, place.out.value, place.can.value], [null, false, false])
  const e = el('slot')
  embed.setPlacer({ can: () => true, grab: () => null, home: () => true })
  assert.equal(place.can.value, true)
  embed.place('dock', e)
  assert.deepEqual([place.el.value, place.out.value], [e, true])
  assert.equal(place.home(), true)
  assert.equal(place.grab({ at: { x: 0, y: 0 }, rect: { x: 0, y: 0, width: 1, height: 1 } }), null)
  app.unmount()
  embed.place('dock', null)
  assert.equal(place.el.value, e, 'no longer followed after the scope')
})

test('useAppPlace outside an application does nothing', () => {
  const out: { place?: UseAppPlace } = {}
  const Parent = defineComponent({ setup() { out.place = useAppPlace('dock'); return () => h('div') } })
  createFakeApp(Parent).mount(new El('#app'))
  const p = out.place!
  assert.deepEqual([p.el.value, p.out.value, p.can.value, p.home(), p.grab({ at: { x: 0, y: 0 }, rect: { x: 0, y: 0, width: 1, height: 1 } })], [null, false, false, false, null])
})
