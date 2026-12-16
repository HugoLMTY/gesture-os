import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps, PROFILES, type Apps } from '../src/apps/index.ts'
import { createHome } from '../src/home/index.ts'
import { rules, tile } from './home-fixtures.ts'
import { el, tick } from './apps-fixtures.ts'

const doc = () => ({
  pages: [
    { id: 'g', backdrop: 'sun', tiles: [tile('open', 0, 0, 1, 1, { type: 'app', ref: 'clock' })] },
    { id: 'p', kind: 'app', app: 'clock' },
    { id: 'q', kind: 'app', app: 'sun' },
    { id: 'off', kind: 'app', app: 'clock', on: false },
  ],
})

function rig(o: { register?: boolean; profile?: any } = {}) {
  const log: string[] = []
  const apps = createApps({ ...(o.profile ? { profile: o.profile } : {}) })
  const def = (id: string) => ({
    id, name: id,
    mount: (_el: HTMLElement, ctx: any) => {
      log.push(`mount ${ctx.run}`)
      return { pause: () => void log.push(`pause ${ctx.run}`), resume: () => void log.push(`resume ${ctx.run}`), unmount: () => void log.push(`unmount ${ctx.run}`) }
    },
  })
  if (o.register !== false) { apps.register(def('clock')); apps.register(def('sun')) }
  return { apps, log, def }
}
const state = (apps: Apps<any>, run: string) => apps.embeds().find((r) => r.run === run)?.state ?? null
const attachAll = (home: ReturnType<typeof createHome>) => {
  for (const [page, role] of [['p', 'page'], ['q', 'page'], ['g', 'backdrop']] as const) home.embedOf(page, role)?.attach(el(`${page}-${role}`))
}

test('an embed per app page shown and per backdrop, with their roles; none for hidden pages', async () => {
  const { apps } = rig()
  const home = createHome({ doc: doc(), rules: rules(), apps })
  assert.deepEqual(apps.embeds().map((r) => [r.run, r.role]), [['sun@backdrop:g', 'backdrop'], ['clock@page:p', 'page'], ['sun@page:q', 'page']])
  assert.equal(home.embedOf('p', 'page')!.run, 'clock@page:p')
  assert.equal(home.embedOf('g', 'backdrop')!.run, 'sun@backdrop:g')
  assert.equal(home.embedOf('g', 'page'), null)
  assert.equal(home.embedOf('off', 'page'), null)
  assert.equal(home.embedOf('nope', 'page'), null)
  home.destroy()
})

test('active only on the current page, and only while no application is in front', async () => {
  const { apps, log } = rig()
  const home = createHome({ doc: doc(), rules: rules(), apps })
  attachAll(home)
  await tick()
  // the current page is 'g': its backdrop is active, the app pages are paused
  assert.equal(state(apps, 'sun@backdrop:g'), 'active')
  assert.equal(state(apps, 'clock@page:p'), 'paused')
  assert.equal(state(apps, 'sun@page:q'), 'paused')
  home.pages.go('p')
  assert.equal(state(apps, 'sun@backdrop:g'), 'paused')
  assert.equal(state(apps, 'clock@page:p'), 'active')
  assert.equal(state(apps, 'sun@page:q'), 'paused')
  // an application in front pauses the page's embed, and the home brings it back
  assert.equal(home.activate('g', 'open'), true)
  apps.attach('clock', el('front'))
  await tick()
  assert.equal(apps.front(), 'clock')
  assert.equal(state(apps, 'clock@page:p'), 'paused')
  assert.equal(state(apps, 'clock'), null)         // the front run is not an embed
  assert.equal(apps.runs().find((r) => r.run === 'clock')!.state, 'active')
  home.pages.go('q')
  assert.equal(state(apps, 'sun@page:q'), 'paused')   // still behind the front application
  assert.ok(apps.home())
  assert.equal(state(apps, 'sun@page:q'), 'active')
  assert.equal(state(apps, 'clock@page:p'), 'paused')
  assert.ok(log.includes('pause clock@page:p'))
  home.destroy()
})

test('stopped when their page goes away, when the application changes, when the page is hidden', async () => {
  const { apps } = rig()
  const home = createHome({ doc: doc(), rules: rules(), apps })
  attachAll(home)
  await tick()
  const first = home.embedOf('p', 'page')!
  // an unrelated change keeps the very same embed
  home.setDoc({ pages: [...doc().pages, { id: 'extra' }] })
  assert.equal(home.embedOf('p', 'page'), first)
  // the backdrop is dropped, a page is hidden, another one changes its application
  const next = doc()
  delete (next.pages[0] as any).backdrop
  next.pages[1] = { id: 'p', kind: 'app', app: 'sun' } as any
  next.pages[2] = { id: 'q', kind: 'app', app: 'sun', on: false } as any
  home.setDoc(next)
  assert.deepEqual(apps.embeds().map((r) => r.run), ['sun@page:p'])
  assert.equal(home.embedOf('g', 'backdrop'), null)
  assert.equal(home.embedOf('q', 'page'), null)
  assert.notEqual(home.embedOf('p', 'page'), first)
  // a page that comes back is a fresh embed
  home.setDoc(doc())
  assert.deepEqual(apps.embeds().map((r) => r.run).sort(), ['clock@page:p', 'sun@backdrop:g', 'sun@page:q'])
  home.setDoc({ pages: [] })
  assert.deepEqual(apps.embeds(), [])
  home.destroy()
})

test('destroy stops every embed and leaves the registry alone', async () => {
  const { apps, log } = rig()
  const home = createHome({ doc: doc(), rules: rules(), apps })
  attachAll(home)
  await tick()
  home.destroy()
  assert.deepEqual(apps.embeds(), [])
  assert.ok(log.includes('unmount sun@backdrop:g'))
  assert.equal(apps.list().length, 2)
  assert.equal(home.embedOf('p', 'page'), null)
  home.pages.go('p')
  assert.deepEqual(apps.embeds(), [])
  // a Pages that was given is left, and its changes no longer reach the destroyed home
  apps.destroy()
})

test('setApps plugs and unplugs the registry after the fact; tiles work with or without it', async () => {
  const { apps } = rig()
  const home = createHome({ doc: doc(), rules: rules() })
  assert.equal(home.embedOf('p', 'page'), null)
  assert.equal(home.apps, null)
  home.setApps(apps)
  assert.equal(home.apps, apps)
  assert.equal(apps.embeds().length, 3)
  home.setApps(null)
  assert.deepEqual(apps.embeds(), [])
  assert.equal(home.apps, null)
  const other = rig().apps
  home.setApps(other)
  assert.equal(other.embeds().length, 3)
  home.setApps(apps)
  assert.deepEqual(other.embeds(), [])
  assert.equal(apps.embeds().length, 3)
  home.setApps('nope' as any)
  assert.deepEqual(apps.embeds(), [])
  home.destroy()
})

test('an application registered after the home gets its embeds when it arrives; one removed is made again', async () => {
  const { apps, def } = rig({ register: false })
  const home = createHome({ doc: doc(), rules: rules(), apps })
  assert.deepEqual(apps.embeds(), [])
  apps.register(def('sun'))
  assert.deepEqual(apps.embeds().map((r) => r.run).sort(), ['sun@backdrop:g', 'sun@page:q'])
  const removeClock = apps.register(def('clock'))
  assert.equal(apps.embeds().length, 3)
  const was = home.embedOf('p', 'page')!
  removeClock()
  assert.equal(apps.embeds().some((r) => r.run === 'clock@page:p'), false)
  apps.register(def('clock'))
  assert.notEqual(home.embedOf('p', 'page'), was)
  assert.equal(apps.embeds().some((r) => r.run === 'clock@page:p'), true)
  home.destroy()
})

test('an embed closed from outside is made again, since its page is still shown', async () => {
  const { apps } = rig()
  const home = createHome({ doc: doc(), rules: rules(), apps })
  const was = home.embedOf('p', 'page')!
  await apps.close('clock@page:p')
  assert.equal(apps.embeds().some((r) => r.run === 'clock@page:p'), true)
  assert.notEqual(home.embedOf('p', 'page'), was)
  home.destroy()
})

test('a page application mounts in the element the host gives, is suspended without one and wanted again on its page', async () => {
  const { apps, log } = rig()
  const home = createHome({ doc: doc(), rules: rules(), apps })
  home.pages.go('p')
  home.embedOf('p', 'page')!.attach(el('page-p'))
  await tick()
  assert.equal(state(apps, 'clock@page:p'), 'active')
  assert.ok(log.includes('mount clock@page:p'))
  home.embedOf('p', 'page')!.attach(null)
  assert.equal(state(apps, 'clock@page:p'), 'starting')   // wanted and waiting for an element again
  home.embedOf('p', 'page')!.attach(el('again'))
  await tick()
  assert.equal(state(apps, 'clock@page:p'), 'active')
  home.pages.go('g')
  assert.equal(state(apps, 'clock@page:p'), 'paused')
  home.embedOf('p', 'page')!.attach(null)
  assert.equal(state(apps, 'clock@page:p'), 'suspended')
  home.pages.go('p')
  assert.equal(state(apps, 'clock@page:p'), 'starting')
  home.destroy()
})

test('under a kiosk profile an application is always in front: the embeds never become active', async () => {
  const { apps } = rig({ profile: { ...PROFILES.kiosk, kiosk: 'clock' } })
  const home = createHome({ doc: doc(), rules: rules(), apps })
  attachAll(home)
  await tick()
  assert.equal(apps.front(), 'clock')
  assert.equal(state(apps, 'sun@backdrop:g'), 'paused')
  home.destroy()
})

test('embeds: told once per change, after the embeds are in place; not for a change that touches none', async () => {
  const { apps, def } = rig({ register: false })
  const home = createHome({ doc: doc(), rules: rules() })
  const seen: { apps: unknown; runs: string[] }[] = []
  const runs = () => [['g', 'backdrop'], ['p', 'page'], ['q', 'page']].map(([page, role]) => home.embedOf(page!, role!)?.run ?? '-')
  home.on('embeds', (e) => { seen.push({ apps: e.apps, runs: runs() }) })

  // the registry is plugged in: told, although it knows no application yet
  home.setApps(apps)
  assert.deepEqual(seen, [{ apps, runs: ['-', '-', '-'] }])
  home.setApps(apps)                                       // the same registry, no embed: nothing to tell
  assert.equal(seen.length, 1)

  // one registration that makes two embeds is one event, and both are there when it is told
  apps.register(def('sun'))
  assert.deepEqual(seen.slice(1), [{ apps, runs: ['sun@backdrop:g', '-', 'sun@page:q'] }])
  apps.register(def('clock'))
  assert.deepEqual(seen.slice(2), [{ apps, runs: ['sun@backdrop:g', 'clock@page:p', 'sun@page:q'] }])

  // a page change, an application in front, an orientation: the embeds are the same, nothing is told
  attachAll(home)
  await tick()
  home.pages.go('p')
  home.setLandscape(true)
  void apps.open('sun')
  apps.attach('sun', el('front'))
  await tick()
  assert.equal(apps.front(), 'sun')
  assert.ok(apps.home())
  home.setDoc({ pages: [...doc().pages, { id: 'extra' }] })
  assert.equal(seen.length, 3)

  // a document that stops two embeds and replaces a third: one event
  const next = doc()
  delete (next.pages[0] as any).backdrop
  next.pages[1] = { id: 'p', kind: 'app', app: 'sun' } as any
  next.pages[2] = { id: 'q', kind: 'app', app: 'sun', on: false } as any
  home.setDoc(next)
  assert.deepEqual(seen.slice(3), [{ apps, runs: ['-', 'sun@page:p', '-'] }])

  // an embed closed from outside is made again: told with the new one in place
  const was = home.embedOf('p', 'page')
  await apps.close('sun@page:p')
  assert.equal(seen.length, 5)
  assert.notEqual(home.embedOf('p', 'page'), was)
  assert.deepEqual(seen.at(-1), { apps, runs: ['-', 'sun@page:p', '-'] })

  // unplugged: told with no registry and no embed
  home.setApps(null)
  assert.deepEqual(seen.at(-1), { apps: null, runs: ['-', '-', '-'] })
  assert.equal(seen.length, 6)

  // destroy stops the embeds without telling anyone
  home.setApps(apps)
  const before = seen.length
  home.destroy()
  assert.equal(seen.length, before)
  apps.destroy()
})

test('embeds: a listener that changes the home again gets its own event, and a throwing listener breaks nothing', () => {
  const { apps } = rig()
  const home = createHome({ doc: doc(), rules: rules() })
  const seen: number[] = []
  home.on('embeds', () => { throw new Error('mine') })
  home.on('embeds', () => {
    seen.push(apps.embeds().length)
    if (seen.length === 1) home.setDoc({ pages: [{ id: 'p', kind: 'app', app: 'clock' }] })
  })
  home.setApps(apps)
  assert.deepEqual(seen, [3, 1])
  assert.equal(home.embedOf('p', 'page')!.run, 'clock@page:p')
  home.destroy()
  apps.destroy()
})
