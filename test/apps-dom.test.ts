import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps, type AppBox } from '../src/apps/index.ts'
import { createAppStage, elementBox } from '../src/apps/dom.ts'
import { probeApp, tick } from './apps-fixtures.ts'

class FakeEl {
  attrs = new Map<string, string>()
  children: FakeEl[] = []
  parentNode: FakeEl | null = null
  ownerDocument: any
  rect = { width: 300, height: 200 }
  tag: string
  constructor(tag = 'div', doc?: unknown) { this.tag = tag; this.ownerDocument = doc }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  removeAttribute(n: string) { this.attrs.delete(n) }
  appendChild(c: FakeEl) { c.parentNode = this; this.children.push(c); return c }
  removeChild(c: FakeEl) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c }
  getBoundingClientRect() { return this.rect }
}

class FakeObserver {
  static all: FakeObserver[] = []
  watched = new Set<unknown>()
  disconnected = false
  cb: (entries: { target: unknown }[]) => void
  constructor(cb: (entries: { target: unknown }[]) => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.watched.add(el) }
  unobserve(el: unknown) { this.watched.delete(el) }
  disconnect() { this.disconnected = true; this.watched.clear() }
  fire(el: unknown) { this.cb([{ target: el }]) }
}

function rig() {
  FakeObserver.all = []
  const doc = { createElement: (tag: string) => new FakeEl(tag, doc) }
  const host = new FakeEl('div', doc)
  const win: any = { document: doc, ResizeObserver: FakeObserver }
  const sizes = new Map<string, AppBox>()
  const apps = createApps({ box: (run, el) => (el ? (sizes.get(run) ?? elementBox(run, el as never)) : { width: 0, height: 0, landscape: false }) })
  return { doc, host, win, apps, sizes }
}

test('a run gets a child with its state, inert unless active, and the core is told (attach)', async () => {
  const { host, win, apps } = rig()
  const a = probeApp('a')
  const b = probeApp('b')
  apps.register(a.def); apps.register(b.def)
  const off = createAppStage(host as never, apps, { window: win })
  assert.equal(host.children.length, 0)
  const opened = apps.open('a')
  assert.equal(host.children.length, 1)
  assert.equal(await opened, true)
  const [ea] = host.children
  assert.equal(ea!.getAttribute('data-gos-app'), 'a')
  assert.equal(ea!.getAttribute('data-gos-state'), 'active')
  assert.equal(ea!.attrs.has('inert'), false)
  assert.deepEqual(a.probe.calls, ['mount'])
  await apps.open('b')
  assert.equal(host.children.length, 2)
  assert.deepEqual(host.children.map((c) => c.getAttribute('data-gos-app')), ['a', 'b'], 'children are never reordered')
  assert.equal(ea!.getAttribute('data-gos-state'), 'paused')
  assert.equal(ea!.attrs.has('inert'), true)
  assert.equal(host.children[1]!.attrs.has('inert'), false)
  apps.open('a')
  assert.equal(ea!.getAttribute('data-gos-state'), 'active')
  assert.equal(ea!.attrs.has('inert'), false)
  off()
})

test('a closed run loses its child, a suspended one too (the state is kept), and a reopened one gets a new child', async () => {
  const { host, win, apps } = rig()
  const a = probeApp('a')
  const b = probeApp('b')
  apps.register(a.def); apps.register(b.def)
  createAppStage(host as never, apps, { window: win })
  await apps.open('a')
  await apps.open('b')
  assert.equal(await apps.suspend('a'), true)
  assert.deepEqual(host.children.map((c) => c.getAttribute('data-gos-app')), ['b'])
  assert.equal(a.probe.calls.includes('unmount'), true)
  const again = apps.open('a')
  assert.deepEqual(host.children.map((c) => c.getAttribute('data-gos-app')), ['b', 'a'])
  assert.equal(await again, true)
  assert.equal(a.probe.calls.filter((c) => c === 'mount').length, 2)
  await apps.close('b')
  assert.deepEqual(host.children.map((c) => c.getAttribute('data-gos-app')), ['a'])
})

test('the box of an application is its own element, and a resize of that element reaches only it', async () => {
  const { host, win, apps, sizes } = rig()
  const a = probeApp('a')
  const b = probeApp('b')
  apps.register(a.def); apps.register(b.def)
  createAppStage(host as never, apps, { window: win })
  sizes.set('a', { width: 100, height: 50, landscape: true })
  sizes.set('b', { width: 40, height: 90, landscape: false })
  await apps.open('a')
  await apps.open('b')
  const [ea, eb] = host.children
  const ro = FakeObserver.all[0]!
  assert.deepEqual([...ro.watched], [ea, eb])
  sizes.set('b', { width: 60, height: 90, landscape: false })
  ro.fire(eb)
  assert.deepEqual(b.probe.calls.filter((c) => c.startsWith('resize')), ['resize 60x90'])
  assert.deepEqual(a.probe.calls.filter((c) => c.startsWith('resize')), [])
  assert.deepEqual(apps.context('a')!.box(), { width: 100, height: 50, landscape: true })
})

test('elementBox measures the element: landscape when at least as wide as high; nothing throws', () => {
  const e = new FakeEl()
  assert.deepEqual(elementBox('a', e as never), { width: 300, height: 200, landscape: true })
  e.rect = { width: 200, height: 200 }
  assert.equal(elementBox('a', e as never).landscape, true)
  e.rect = { width: 100, height: 200 }
  assert.equal(elementBox('a', e as never).landscape, false)
  assert.deepEqual(elementBox('a', null), { width: 0, height: 0, landscape: false })
  assert.deepEqual(elementBox('a', {} as never), { width: 0, height: 0, landscape: false })
  assert.deepEqual(elementBox('a', { getBoundingClientRect() { throw new Error('x') } } as never), { width: 0, height: 0, landscape: false })
  e.rect = { width: Number.NaN, height: -3 }
  assert.deepEqual(elementBox('a', e as never), { width: 0, height: 0, landscape: true })
})

test('the undo removes every child, detaches the runs, stops observing and listening', async () => {
  const { host, win, apps } = rig()
  const a = probeApp('a')
  apps.register(a.def)
  const off = createAppStage(host as never, apps, { window: win })
  await apps.open('a')
  off()
  off()
  assert.equal(host.children.length, 0)
  assert.equal(FakeObserver.all[0]!.disconnected, true)
  assert.equal(apps.runs()[0]!.state, 'starting', 'the instance was taken away with its element')
  assert.equal(a.probe.calls.at(-1), 'unmount')
  apps.home()
  assert.equal(host.children.length, 0, 'no longer listening')
})

test('a stage of another role shows the embeds of that role only', async () => {
  const { host, win, apps } = rig()
  const a = probeApp('a')
  const w = probeApp('w')
  apps.register(a.def); apps.register(w.def)
  createAppStage(host as never, apps, { window: win, role: 'backdrop' })
  void apps.open('a')
  assert.equal(host.children.length, 0, 'a front run is not on a backdrop stage')
  const e1 = apps.embed('w', 'x', { role: 'backdrop' })
  apps.embed('w', 'y', { role: 'page' })
  assert.deepEqual(host.children.map((c) => c.getAttribute('data-gos-app')), ['w@x'])
  assert.equal(host.children[0]!.getAttribute('data-gos-state'), 'starting')
  e1.setActive(true)
  await tick()
  assert.equal(host.children[0]!.getAttribute('data-gos-state'), 'active')
  e1.stop()
  assert.equal(host.children.length, 0)
})

test('a failed mount removes the child; without a ResizeObserver or a document nothing throws', async () => {
  const { host, win, apps } = rig()
  apps.register({ id: 'bad', name: 'bad', mount() { throw new Error('no') } })
  createAppStage(host as never, apps, { window: win })
  assert.equal(await apps.open('bad'), false)
  assert.equal(host.children.length, 0)
  const bare = new FakeEl('div')
  assert.doesNotThrow(() => createAppStage(bare as never, apps, { window: {} as never })())
  const noRo = rig()
  noRo.win.ResizeObserver = undefined
  const prev = (globalThis as any).ResizeObserver
  delete (globalThis as any).ResizeObserver
  try {
    noRo.apps.register(probeApp('a').def)
    createAppStage(noRo.host as never, noRo.apps, { window: noRo.win })
    assert.equal(await noRo.apps.open('a'), true)
  } finally { if (prev) (globalThis as any).ResizeObserver = prev }
})
