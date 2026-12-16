import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps, type AppDefinition, type Apps } from '../src/apps/index.ts'
import { appView, type AppViewLike } from '../src/apps/handoff.ts'
import type { HandoffView } from '../src/handoff/core.ts'
import { el, tick } from './apps-fixtures.ts'

const counter = (log: unknown[], thumb: string | null = null): AppDefinition => ({
  id: 'counter',
  name: 'Counter',
  mount(_el, ctx) {
    let n = (ctx.state as { n: number } | undefined)?.n ?? 0
    log.push(`mount ${n}`)
    return { snapshot: () => ({ n: ++n }), thumbnail: () => thumb, unmount: () => void log.push('unmount') }
  },
})

async function screen(thumb: string | null = null) {
  const log: unknown[] = []
  const apps = createApps()
  apps.register(counter(log, thumb))
  const p = apps.open('counter')
  apps.attach('counter', el('counter'))
  await p
  return { apps, log }
}

test('a view per run: kind, null for an unknown run', async () => {
  const { apps } = await screen()
  assert.equal(appView(apps, 'counter')!.kind, 'app:counter')
  assert.equal(appView(apps, 'nope'), null)
  assert.equal(appView(apps, 'counter@x'), null)
  apps.register({ id: 'w', name: 'w' })
  apps.embed('w', 'k')
  assert.equal(appView(apps, 'w@k')!.kind, 'app:w')
})

test('serialize then hydrate between two controllers: the state travels, JSON in between', async () => {
  const a = await screen()
  const content = JSON.parse(JSON.stringify(appView(a.apps, 'counter')!.serialize()))
  assert.deepEqual(content, { app: 'counter', state: { n: 1 } })

  const log: unknown[] = []
  const b = createApps()
  b.register(counter(log))
  const view = appView(b, 'counter')!                                 // registered there, not running: this is what receives
  assert.equal(view.kind, 'app:counter')
  assert.deepEqual(view.serialize(), { app: 'counter' })
  assert.equal(view.preview(), null)
  assert.doesNotThrow(() => view.close())
  const done = view.hydrate(content)
  b.attach('counter', el('counter'))
  await done
  await tick()
  assert.deepEqual(log, ['mount 1'], 'the target started from the sent state')
  assert.equal(b.front(), 'counter')
})

test('serialize without a state, with a hostile content, and an embed has no state', async () => {
  const apps = createApps()
  apps.register({ id: 'plain', name: 'plain', mount: () => ({ unmount() {} }) })
  const p = apps.open('plain'); apps.attach('plain', el('plain')); await p
  const v = appView(apps, 'plain')!
  assert.deepEqual(v.serialize(), { app: 'plain' })
  for (const bad of [null, 3, 'x', [], { app: 3 }, { app: 'zz', state: 1 }]) await v.hydrate(bad)   // never rejects
  apps.register({ id: 'w', name: 'w', mount: () => ({ snapshot: () => 1, unmount() {} }) })
  const e = apps.embed('w', 'k')
  assert.deepEqual(appView(apps, 'w@k')!.serialize(), { app: 'w' })
  e.stop()
})

test('preview gives the kept thumbnail, close closes the run, the kiosk base stays', async () => {
  const thumb = 'data:image/png;base64,AAAA'
  const { apps } = await screen(thumb)
  apps.register({ id: 'other', name: 'o', mount: () => ({ unmount() {} }) })
  const view = appView(apps, 'counter')!
  assert.equal(view.preview(), null, 'no thumbnail while in front')
  const p = apps.open('other'); apps.attach('other', el('other')); await p
  assert.equal(view.preview(), thumb)
  view.close()
  assert.deepEqual(apps.runs().map((r) => r.run), ['other'])
  assert.equal(appView(apps, 'counter')!.preview(), null, 'still registered: a view to receive it, with no run behind')
  let refusals = 0
  apps.on('refused', () => { refusals++ })
  assert.doesNotThrow(() => view.close())
  assert.equal(refusals, 0, 'closing a run that is gone asks nothing of the core')

  const k = createApps({ profile: { ...createApps().profile, kiosk: 'base' } })
  k.register({ id: 'base', name: 'b', mount: () => ({ unmount() {} }) })
  k.attach('base', el('base')); await tick()
  appView(k, 'base')!.close()
  assert.equal(k.front(), 'base')
})

test('the view is accepted where a HandoffView is expected (structural, no import at run time)', async () => {
  const { apps } = await screen()
  const v: AppViewLike = appView(apps, 'counter')!
  const asHandoff: HandoffView = v
  assert.equal(asHandoff.kind, 'app:counter')
  const use = (_a: Apps) => undefined
  use(apps)
})

test('hydrate opens the view\'s own application, whatever the content names, and a mounted one keeps its state', async () => {
  const log: unknown[] = []
  const apps = createApps()
  apps.register(counter(log))
  apps.register({ id: 'other', name: 'o', mount: () => { log.push('other'); return { unmount() {} } } })
  const view = appView(apps, 'counter')!
  const done = view.hydrate({ app: 'other', state: { n: 7 } })
  apps.attach('counter', el('counter'))
  await done
  assert.deepEqual(log, ['mount 7'])
  assert.equal(apps.front(), 'counter')
  await view.hydrate({ app: 'counter', state: { n: 99 } })
  assert.deepEqual(log, ['mount 7'], 'already mounted: it keeps its own state')
})
