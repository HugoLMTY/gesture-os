import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { makeApps, probeApp } from './apps-fixtures.ts'

test('register, get, list, unregister', () => {
  const { apps } = makeApps()
  const a = probeApp('alpha').def
  const off = apps.register(a)
  assert.equal(apps.get('alpha'), a)
  assert.deepEqual(apps.list().map((d) => d.id), ['alpha'])
  off()
  assert.equal(apps.get('alpha'), null)
  assert.deepEqual(apps.list(), [])
})

test('an invalid definition is refused and nothing throws', () => {
  const { apps, events } = makeApps()
  apps.register({ id: 'Bad Id', name: 'x' })
  apps.register({ id: 'ok', name: 3 as any })
  apps.register(null as any)
  assert.deepEqual(apps.list(), [])
  assert.equal(events.length, 3)
  assert.ok(events.every((e) => e.startsWith('refused register')))
})

test('an unknown id is refused, never thrown', async () => {
  const { apps, events } = makeApps()
  assert.equal(await apps.open('nope'), false)
  assert.equal(await apps.close('nope'), false)
  assert.equal(await apps.suspend('nope'), false)
  assert.equal(apps.embed('nope', 'k').run, 'nope@k')
  assert.deepEqual(events, ['refused open nope unknown', 'refused close nope unknown', 'refused suspend nope unknown', 'refused embed nope@k unknown'])
  assert.equal(apps.home(), false)
  assert.equal(apps.front(), null)
})

test('registering twice warns and the last one wins', () => {
  const { apps } = makeApps()
  const warned: string[] = []
  const old = console.warn
  console.warn = (m: string) => void warned.push(m)
  try {
    const first = probeApp('dup').def
    const second = probeApp('dup').def
    const off1 = apps.register(first)
    apps.register(second)
    assert.equal(warned.length, 1)
    assert.equal(apps.get('dup'), second)
    off1()                       // the stale unregister does not remove the new one
    assert.equal(apps.get('dup'), second)
  } finally { console.warn = old }
})

test('unregistering removes the runs of that application', async () => {
  const { apps } = makeApps()
  const { def, probe } = probeApp('alpha')
  const off = apps.register(def)
  const p = apps.open('alpha')
  apps.attach('alpha', {} as HTMLElement)
  await p
  off()
  assert.equal(apps.front(), null)
  assert.deepEqual(apps.runs(), [])
  assert.ok(probe.calls.includes('unmount'))
})

test('events: a throwing listener never breaks the core', async () => {
  const { apps } = makeApps()
  apps.register(probeApp('alpha').def)
  apps.on('front', () => { throw new Error('boom') })
  const seen: unknown[] = []
  apps.on('front', (e) => seen.push(e.front))
  const p = apps.open('alpha')
  apps.attach('alpha', {} as HTMLElement)
  assert.equal(await p, true)
  assert.deepEqual(seen, ['alpha'])
})

test('destroy unmounts everything and the instance answers nothing after', async () => {
  const { apps } = makeApps()
  const { def, probe } = probeApp('alpha')
  apps.register(def)
  const p = apps.open('alpha')
  apps.attach('alpha', {} as HTMLElement)
  await p
  apps.destroy()
  assert.ok(probe.calls.includes('unmount'))
  assert.equal(await apps.open('alpha'), false)
  assert.equal(apps.front(), null)
  assert.deepEqual(apps.list(), [])
})

test('claimed: the front application and active page embeds', async () => {
  const { apps } = makeApps()
  apps.register(probeApp('game', { claims: ['key:Space', 'hand:fist'] }).def)
  apps.register(probeApp('pager', { claims: ['key:ArrowLeft'] }).def)
  assert.equal(apps.claimed('key:Space'), false)
  const p = apps.open('game')
  apps.attach('game', {} as HTMLElement)
  await p
  assert.equal(apps.claimed('key:Space'), true)
  assert.equal(apps.claimed('key:ArrowLeft'), false)
  const e = apps.embed('pager', 'a')
  e.attach({} as HTMLElement)
  await new Promise((r) => setImmediate(r))
  assert.equal(apps.claimed('key:ArrowLeft'), false)     // paused until active
  e.setActive(true)
  assert.equal(apps.claimed('key:ArrowLeft'), true)
  apps.home()
  assert.equal(apps.claimed('key:Space'), false)         // paused: nothing is claimed
  e.setActive(false)
  assert.equal(apps.claimed('key:ArrowLeft'), false)
})

test('ctx.command answers false until the run is active and is removed at unmount', async () => {
  const registered: { name: string; handler: (e: any) => boolean | void; off: boolean }[] = []
  const commands = { command: (name: string, handler: (e: any) => boolean | void) => { const r = { name, handler, off: false }; registered.push(r); return () => { r.off = true } } }
  const { apps } = makeApps({ commands })
  let hits = 0
  apps.register({
    id: 'alpha', name: 'a',
    mount(_el, ctx) {
      ctx.command('a.go', () => { hits++; return true })
      return { unmount() {} }
    },
  })
  const p = apps.open('alpha')
  assert.equal(registered.length, 0)                       // not mounted yet
  apps.attach('alpha', {} as HTMLElement)
  await new Promise((r) => setImmediate(r))
  await p
  assert.equal(registered.length, 1)
  assert.equal(registered[0].handler({}), true)
  apps.home()
  assert.equal(registered[0].handler({}), false)           // paused
  assert.equal(hits, 1)
  await apps.close('alpha')
  assert.equal(registered[0].off, true)
  assert.equal(registered[0].handler({}), false)
})

test('the options default to a tablet profile and a real clock', () => {
  const apps = createApps()
  assert.equal(apps.profile.id, 'tablet')
  assert.deepEqual(apps.runs(), [])
})

test('the list event follows the registry: a registration, a replacement, a removal', () => {
  const apps = createApps()
  const seen: string[][] = []
  apps.on('list', (l) => seen.push(l.map((d) => d.id)))
  const offA = apps.register({ id: 'a', name: 'A' })
  const offB = apps.register({ id: 'b', name: 'B' })
  apps.register({ id: 'no id' } as never)          // refused: no event
  offA()
  offA()                                           // already removed: no event
  offB()
  assert.deepEqual(seen, [['a'], ['a', 'b'], ['b'], []])
})
