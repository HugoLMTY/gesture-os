import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, defineComponent, h, nextTick, shallowRef } from 'vue'
import { createApps, PROFILES, resolveProfile, type Apps } from '../src/apps/index.ts'
import { appRunKey, appsKey, provideAppRun, provideApps, useAppRun, useAppRunOrNull, useApps, type UseAppRun, type UseApps } from '../src/apps/vue.ts'
import { tick } from './apps-fixtures.ts'

// A renderer with no DOM: elements are small objects (enough for template refs and mount).
class El {
  tag: string
  parentElement: El | null = null
  constructor(tag = 'div') { this.tag = tag }
}
const { createApp: createFakeApp } = createRenderer<El, El>({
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

test('provideApps creates the controller, useApps follows it, the scope destroys it', async () => {
  const out: { apps?: Apps; view?: UseApps } = {}
  const Child = defineComponent({ setup() { out.view = useApps(); return () => h('div') } })
  const Parent = defineComponent({
    setup() { out.apps = provideApps({ profile: PROFILES.wall }); return () => h(Child) },
  })
  const app = createFakeApp(Parent)
  app.mount(new El('#app'))
  const { apps, view } = out as Required<typeof out>
  assert.equal(view.apps, apps)
  assert.equal(String(view.profile.value.id), 'wall')
  assert.deepEqual(view.list.value, [])
  apps.register({ id: 'a', name: 'A', mount: () => ({ unmount() {} }) })
  const offB = apps.register({ id: 'b', name: 'B', mount: () => ({ unmount() {} }) })
  const late = apps.register({ id: 'late', name: 'Late' })
  // A registration alone is followed: nothing was opened yet.
  assert.deepEqual((view.list.value as readonly { id: string }[]).map((d) => d.id), ['a', 'b', 'late'])
  late()
  void apps.open('a')
  assert.deepEqual((view.list.value as readonly { id: string }[]).map((d) => d.id), ['a', 'b'])
  void offB
  assert.equal(view.front.value, 'a')
  assert.deepEqual(view.runs.value.map((r) => [r.run, r.state]), [['a', 'starting']])
  apps.attach('a', {} as never)
  await tick()
  assert.equal(view.runs.value[0]!.state, 'active')
  apps.register({ id: 'w', name: 'W', mount: () => ({ unmount() {} }) })
  apps.embed('w', 'k')
  assert.deepEqual(view.embeds.value.map((r) => r.run), ['w@k'])
  assert.equal(view.switcher.value, false)
  apps.setSwitcher(true)
  assert.equal(view.switcher.value, true)
  apps.setProfile(resolveProfile('kiosk'))
  assert.equal(String(view.profile.value.id), 'kiosk')
  assert.equal(view.switcher.value, false)
  apps.home()
  assert.equal(view.front.value, null)
  app.unmount()
  assert.equal(await apps.open('a'), false, 'destroyed with the scope')
})

test('a controller that is passed in is used as is and not destroyed', async () => {
  const mine = createApps()
  mine.register({ id: 'a', name: 'A', mount: () => ({ unmount() {} }) })
  let seen: Apps | undefined
  const Child = defineComponent({ setup() { seen = useApps().apps; return () => h('div') } })
  const app = createFakeApp(defineComponent({ setup() { provideApps(mine); return () => h(Child) } }))
  app.mount(new El('#app'))
  assert.equal(seen, mine)
  app.unmount()
  const p = mine.open('a')
  mine.attach('a', {} as never)
  assert.equal(await p, true)
  mine.destroy()
})

test('useApps and useAppRun say what is missing; the keys are exported', () => {
  assert.equal(typeof appsKey, 'symbol')
  assert.equal(typeof appRunKey, 'symbol')
  const errors: unknown[] = []
  const Bad = defineComponent({ setup() { try { useApps() } catch (e) { errors.push(e) } try { useAppRun() } catch (e) { errors.push(e) } return () => h('div') } })
  createFakeApp(Bad).mount(new El('#app'))
  assert.equal(errors.length, 2)
  assert.match(String((errors[0] as Error).message), /provideApps/)
  const Inner = defineComponent({ setup() { try { useAppRun() } catch (e) { errors.push(e) } return () => h('div') } })
  const NoRun = defineComponent({ setup() { provideApps(); return () => h(Inner) } })
  createFakeApp(NoRun).mount(new El('#app'))
  assert.match(String((errors[2] as Error).message), /provideAppRun/)
})

test('useAppRun: pause and resume reach the hooks, the element gives the box, the state follows the run', async () => {
  const calls: string[] = []
  const out: { run?: UseAppRun; root?: ReturnType<typeof shallowRef<El | null>> } = {}
  const apps = createApps({ box: (_run, el) => (el ? { width: 10, height: 20, landscape: false } : { width: 0, height: 0, landscape: false }) })
  apps.register({ id: 'counter', name: 'Counter' })     // no mount: the renderer draws it
  apps.register({ id: 'other', name: 'Other', mount: () => ({ unmount() {} }) })
  void apps.open('counter')
  const Leaf = defineComponent({
    setup() {
      const root = (out.root = shallowRef<El | null>(null))
      out.run = useAppRun({ pause: () => void calls.push('pause'), resume: () => void calls.push('resume'), snapshot: () => ({ n: 7 }) }, { el: root as never })
      return () => h('div', { ref: root as never })
    },
  })
  const Mid = defineComponent({ setup() { provideAppRun('counter'); return () => h(Leaf) } })
  const app = createFakeApp(defineComponent({ setup() { provideApps(apps); return () => h(Mid) } }))
  app.mount(new El('#app'))
  await nextTick()
  const run = out.run!
  assert.equal(run.run, 'counter')
  assert.equal(run.state.value, 'active')
  assert.equal(run.active.value, true)
  assert.equal(run.context.value!.run, 'counter')
  assert.deepEqual(run.context.value!.box(), { width: 10, height: 20, landscape: false }, 'the element was attached')
  void apps.open('other')
  assert.equal(run.state.value, 'paused')
  assert.equal(run.active.value, false)
  void apps.open('counter')
  assert.equal(run.state.value, 'active')
  assert.deepEqual(calls, ['pause', 'resume'])
  assert.deepEqual(apps.snapshot().runs.find((r) => r.app === 'counter')!.state, { n: 7 })
  app.unmount()
  assert.equal(run.state.value, 'starting', 'unbound and detached: it waits for its component again')
})

test('useAppRun binds for a run that already exists, at mount, and unbinds at unmount', async () => {
  const log: string[] = []
  const apps = createApps()
  apps.register({ id: 'counter', name: 'Counter' })
  void apps.open('counter')
  const out: { run?: UseAppRun } = {}
  const show = shallowRef(true)
  const Leaf = defineComponent({
    setup() { out.run = useAppRun({ unmount: () => void log.push('unmount') }); return () => h('div') },
  })
  const Mid = defineComponent({ setup() { provideAppRun('counter'); return () => h(Leaf) } })
  const app = createFakeApp(defineComponent({ setup() { provideApps(apps); return () => (show.value ? h(Mid) : h('div')) } }))
  app.mount(new El('#app'))
  assert.equal(apps.runs()[0]!.state, 'active', 'bound at mount')
  assert.equal(out.run!.state.value, 'active')
  show.value = false
  await nextTick()
  assert.equal(apps.runs()[0]!.state, 'starting', 'unbound: the run waits for its component again')
  assert.deepEqual(log, [], 'the host dropped it, the core does not unmount it')
  assert.equal(out.run!.active.value, false)
})

test('useAppRunOrNull is null outside an application and binds nothing; inside, it is useAppRun', async () => {
  const out: { none?: UseAppRun | null; noRun?: UseAppRun | null; inside?: UseAppRun | null } = { none: undefined, noRun: undefined }
  const Bare = defineComponent({ setup() { out.none = useAppRunOrNull({ unmount() {} }); return () => h('div') } })
  createFakeApp(Bare).mount(new El('#app'))
  assert.equal(out.none, null)
  const apps = createApps()
  apps.register({ id: 'drawn', name: 'Drawn' })
  void apps.open('drawn')
  const NoRun = defineComponent({ setup() { out.noRun = useAppRunOrNull(); return () => h('div') } })
  createFakeApp(defineComponent({ setup() { provideApps(apps); return () => h(NoRun) } })).mount(new El('#app'))
  assert.equal(out.noRun, null)
  assert.equal(apps.runs()[0].state, 'starting')                      // nothing was bound
  const Leaf = defineComponent({ setup() { out.inside = useAppRunOrNull({ unmount() {} }); return () => h('div') } })
  const Mid = defineComponent({ setup() { provideAppRun('drawn'); return () => h(Leaf) } })
  const app = createFakeApp(defineComponent({ setup() { provideApps(apps); return () => h(Mid) } }))
  app.mount(new El('#app'))
  await nextTick()
  assert.equal(out.inside?.run, 'drawn')
  assert.equal(out.inside?.state.value, 'active')
  app.unmount()
})
