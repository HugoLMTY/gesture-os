import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layeredStore, localStorageStore, type PanelStore, type StoreResult } from '../src/panels/stores.ts'
import { defaultLayout, type PanelLayout } from '../src/panels/layout.ts'

class FakeStorage {
  data = new Map<string, string>()
  fail = false
  getItem(k: string) { return this.data.get(k) ?? null }
  setItem(k: string, v: string) { if (this.fail) throw new Error('quota'); this.data.set(k, v) }
}
const asStorage = (s: FakeStorage) => s as unknown as Storage
const lay = (o: Partial<PanelLayout> = {}): PanelLayout => ({ ...defaultLayout(), ...o })

function fakeTimers() {
  let now = 0
  let id = 0
  const jobs = new Map<number, { at: number; fn: () => void }>()
  return {
    setTimeout: (fn: () => void, ms: number) => { jobs.set(++id, { at: now + ms, fn }); return id },
    clearTimeout: (h: number) => { jobs.delete(h) },
    tick(ms: number) {
      now += ms
      for (const [k, j] of [...jobs]) if (j.at <= now) { jobs.delete(k); j.fn() }
    },
    get count() { return jobs.size },
    get delays() { return [...jobs.values()].map((j) => j.at - now) },
  }
}
const flush = () => new Promise((r) => setImmediate(r))

test('localStorageStore: round trip per scope under one key', async () => {
  const s = new FakeStorage()
  const store = localStorageStore('k', asStorage(s))
  assert.deepEqual(store.load('default'), {})
  assert.equal(await store.save('default', { a: lay({ x: 1, y: 2 }) }), 'saved')
  assert.equal(await store.save('game:1', { a: lay({ pinned: true }) }), 'saved')
  assert.equal(await store.save('default', { b: lay({ collapsed: true }) }), 'saved')
  assert.deepEqual(Object.keys(store.load('default') as object).sort(), ['a', 'b'])
  assert.deepEqual((store.load('game:1') as any).a.pinned, true)
  assert.deepEqual(JSON.parse(s.data.get('k')!).default.a, lay({ x: 1, y: 2 }))
})

test('localStorageStore: corrupted JSON or non-object data loads as {}', () => {
  const s = new FakeStorage()
  const store = localStorageStore('k', asStorage(s))
  s.data.set('k', '{nope')
  assert.deepEqual(store.load('default'), {})
  s.data.set('k', '[1,2]')
  assert.deepEqual(store.load('default'), {})
  s.data.set('k', JSON.stringify({ default: 5 }))
  assert.deepEqual(store.load('default'), {})
  s.data.set('k', JSON.stringify({ other: { a: {} } }))
  assert.deepEqual(store.load('default'), {})
})

test('localStorageStore: write failure answers offline; save drops foreign fields', async () => {
  const s = new FakeStorage()
  const store = localStorageStore('k', asStorage(s))
  s.fail = true
  assert.equal(await store.save('default', { a: lay() }), 'offline')
  s.fail = false
  await store.save('default', { a: { ...lay(), order: 9 } as PanelLayout })
  assert.equal('order' in (store.load('default') as any).a, false)
})

test('localStorageStore: no storage available (no global localStorage) does not throw', async () => {
  const store = localStorageStore('k')
  assert.deepEqual(store.load('default'), {})
  assert.equal(await store.save('default', { a: lay() }), 'offline')
})

function remoteStore(initial: Record<string, unknown> = {}) {
  const calls: Record<string, PanelLayout>[] = []
  let result: StoreResult | 'throw' = 'saved'
  let loadFails = false
  const store: PanelStore & { calls: typeof calls; setResult(r: StoreResult | 'throw'): void; failLoad(v: boolean): void; data: Record<string, unknown> } = {
    calls,
    data: initial,
    setResult(r) { result = r },
    failLoad(v) { loadFails = v },
    load: async () => { if (loadFails) throw new Error('down'); return store.data },
    async save(_s, changed) {
      calls.push(changed)
      if (result === 'throw') throw new Error('down')
      return result
    },
  }
  return store
}

test('layeredStore: save writes the cache first and then the remote', async () => {
  const cacheS = new FakeStorage()
  const cache = localStorageStore('k', asStorage(cacheS))
  const remote = remoteStore()
  const t = fakeTimers()
  const store = layeredStore(cache, remote, { setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  assert.equal(await store.save('default', { a: lay({ x: 1, y: 1 }) }), 'saved')
  assert.equal(remote.calls.length, 1)
  assert.equal((cache.load('default') as any).a.x, 1)
  assert.equal(t.count, 0)
})

test('layeredStore: offline remote -> retry every retryMs (default 10 s) until it answers', async () => {
  const cache = localStorageStore('k', asStorage(new FakeStorage()))
  const remote = remoteStore()
  remote.setResult('offline')
  const t = fakeTimers()
  const store = layeredStore(cache, remote, { setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  const synced: string[][] = []
  store.onSynced!((_s, ids) => synced.push(ids))
  assert.equal(await store.save('default', { a: lay({ pinned: true }) }), 'offline')
  assert.deepEqual(t.delays, [10_000])
  assert.equal((cache.load('default') as any).a.pinned, true) // kept locally
  t.tick(9_999)
  await flush()
  assert.equal(remote.calls.length, 1)
  t.tick(1)
  await flush()
  assert.equal(remote.calls.length, 2) // retried, still offline
  assert.deepEqual(t.delays, [10_000]) // rescheduled
  remote.setResult('throw')
  t.tick(10_000)
  await flush()
  assert.equal(remote.calls.length, 3)
  remote.setResult('saved')
  t.tick(10_000)
  await flush()
  assert.equal(remote.calls.length, 4)
  assert.deepEqual(remote.calls[3]!.a!.pinned, true)
  assert.deepEqual(synced, [['a']])
  assert.equal(t.count, 0) // no more retry
  t.tick(100_000)
  await flush()
  assert.equal(remote.calls.length, 4)
})

test('layeredStore: custom retryMs; a manual successful save cancels the retry and sends everything pending', async () => {
  const cache = localStorageStore('k', asStorage(new FakeStorage()))
  const remote = remoteStore()
  remote.setResult('offline')
  const t = fakeTimers()
  const store = layeredStore(cache, remote, { retryMs: 500, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  await store.save('default', { a: lay({ pinned: true }) })
  assert.deepEqual(t.delays, [500])
  remote.setResult('saved')
  assert.equal(await store.save('default', { b: lay({ collapsed: true }) }), 'saved')
  assert.deepEqual(Object.keys(remote.calls.at(-1)!).sort(), ['a', 'b'])
  assert.equal(t.count, 0)
})

test('layeredStore: a newer layout saved while one is pending replaces it', async () => {
  const cache = localStorageStore('k', asStorage(new FakeStorage()))
  const remote = remoteStore()
  remote.setResult('offline')
  const t = fakeTimers()
  const store = layeredStore(cache, remote, { setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  await store.save('default', { a: lay({ x: 1, y: 1 }) })
  await store.save('default', { a: lay({ x: 2, y: 2 }) })
  remote.setResult('saved')
  t.tick(10_000)
  await flush()
  assert.equal(remote.calls.at(-1)!.a!.x, 2)
})

test('layeredStore: loadCached is the cache; load refreshes the cache from the remote', async () => {
  const cacheS = new FakeStorage()
  const cache = localStorageStore('k', asStorage(cacheS))
  await cache.save('default', { a: lay({ pinned: true }) })
  const remote = remoteStore({ a: { pinned: false }, b: { collapsed: true } })
  const store = layeredStore(cache, remote)
  assert.equal((store.loadCached!('default') as any).a.pinned, true)
  const out = (await store.load('default')) as any
  assert.equal(out.a.pinned, false)
  assert.equal(out.b.collapsed, true)
  assert.equal((cache.load('default') as any).b.collapsed, true)
})

test('layeredStore: remote down on load -> the cache answers', async () => {
  const cache = localStorageStore('k', asStorage(new FakeStorage()))
  await cache.save('default', { a: lay({ pinned: true }) })
  const remote = remoteStore()
  remote.failLoad(true)
  const store = layeredStore(cache, remote)
  assert.equal(((await store.load('default')) as any).a.pinned, true)
})

test('layeredStore: an unconfirmed local save wins over the remote answer', async () => {
  const cache = localStorageStore('k', asStorage(new FakeStorage()))
  const remote = remoteStore({ a: { pinned: false }, b: { collapsed: true } })
  remote.setResult('offline')
  const t = fakeTimers()
  const store = layeredStore(cache, remote, { setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  await store.save('default', { a: lay({ pinned: true }) })
  const out = (await store.load('default')) as any
  assert.equal(out.a.pinned, true)
  assert.equal(out.b.collapsed, true)
  assert.equal((cache.load('default') as any).a.pinned, true)
})

test('localStorageStore flat: reads and writes { [id]: layout } under the key (Connect-compatible)', async () => {
  const s = new FakeStorage()
  s.data.set('k', JSON.stringify({ a: { x: 5, y: 6 } }))
  const store = localStorageStore('k', asStorage(s), { layout: 'flat' })
  assert.deepEqual(store.load('whatever'), { a: { x: 5, y: 6 } })
  assert.equal(await store.save('other-scope', { b: lay({ x: 1, y: 2 }) }), 'saved')
  const raw = JSON.parse(s.data.get('k')!)
  assert.deepEqual(Object.keys(raw).sort(), ['a', 'b'])
  assert.equal(raw.b.x, 1)
  assert.deepEqual(raw.a, { x: 5, y: 6 })
})

test('localStorageStore flat: options may be the second argument; no storage -> offline', async () => {
  const s = new FakeStorage()
  const store = localStorageStore('k', { layout: 'flat' })
  assert.deepEqual(store.load('x'), {}) // no global localStorage in Node
  assert.equal(await store.save('x', { a: lay() }), 'offline')
  const withStorage = localStorageStore('k', asStorage(s), { layout: 'scoped' })
  await withStorage.save('s', { a: lay({ x: 3 }) })
  assert.equal(JSON.parse(s.data.get('k')!).s.a.x, 3)
})
