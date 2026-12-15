// The invariant of the bridge events: inside an `opened` listener the peer IS in `bridge.open()` and `peers()`, inside a
// `closed` listener it is NOT, and an `onPeers` listener has been told first and once, whatever the order in which the relay
// sent its `bridge` and `peers` events. Against fakes (both orders, every path) and against the real HTTP relay.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { RelayTransport } from '../src/transport/relay.ts'
import { FakeSource, fakeClient, helloOf, peer } from './relay-fake.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })
const ids = (list: readonly { id: string }[]) => list.map((p) => p.id)

/** What a listener sees when it is called: the content of `open()` and `peers()` at that moment, in order with the `onPeers` calls. */
function watch(t: RelayTransport) {
  const log: string[] = []
  t.onPeers((list) => log.push(`peers:${ids(list).join(',')}`))
  for (const type of ['opened', 'closed'] as const) {
    t.bridge.on(type, (e) => log.push(`${type}${'reason' in e ? ':' + e.reason : ''} open=${ids(t.bridge.open()).join(',')} peers=${ids(t.peers()).join(',')}`))
  }
  return log
}
const base = [peer('P1')]
const bridged = [peer('B1', 'bridge', { name: 'Stranger' }), peer('P1')]

test('opened, the relay\'s bridge event first: the peer is in open() and peers() inside the listener, onPeers once', () => {
  const { t, es } = fakeClient()
  helloOf(es, { peers: base })
  const log = watch(t)
  es.emit('bridge', { type: 'opened', peer: peer('B1', 'bridge', { name: 'Stranger' }) })
  es.emit('peers', { peers: bridged })                         // the relay's own list, later: nothing new
  assert.deepEqual(log, ['peers:B1,P1', 'opened open=B1 peers=B1,P1'])
})

test('opened, the relay\'s peers event first (the order of this version\'s server): same result, onPeers once', () => {
  const { t, es } = fakeClient()
  helloOf(es, { peers: base })
  const log = watch(t)
  es.emit('peers', { peers: bridged })
  es.emit('bridge', { type: 'opened', peer: peer('B1', 'bridge', { name: 'Stranger' }) })
  assert.deepEqual(log, ['peers:B1,P1', 'opened open=B1 peers=B1,P1'])
})

for (const reason of ['closed', 'left', 'idle'] as const) {
  test(`closed (${reason}), the relay's bridge event first: the peer is gone from open() and peers() inside the listener, onPeers once`, () => {
    const { t, es } = fakeClient()
    helloOf(es, { peers: bridged })
    const log = watch(t)
    es.emit('bridge', { type: 'closed', peer: peer('B1', 'bridge', { name: 'Stranger' }), reason })
    es.emit('peers', { peers: base })
    assert.deepEqual(log, ['peers:P1', `closed:${reason} open= peers=P1`])
  })
  test(`closed (${reason}), the relay's peers event first: same result, onPeers once`, () => {
    const { t, es } = fakeClient()
    helloOf(es, { peers: bridged })
    const log = watch(t)
    es.emit('peers', { peers: base })
    es.emit('bridge', { type: 'closed', peer: peer('B1', 'bridge', { name: 'Stranger' }), reason })
    assert.deepEqual(log, ['peers:P1', `closed:${reason} open= peers=P1`])
  })
}

test('closed: an own-account peer that happens to share nothing with the bridge is left alone', () => {
  const { t, es } = fakeClient()
  helloOf(es, { peers: bridged })
  es.emit('bridge', { type: 'closed', peer: peer('P1', 'bridge'), reason: 'closed' })      // a peer id that is listed as `own`
  assert.deepEqual(ids(t.peers()), ['B1', 'P1'])
})

test('bridge.close(peerId): once it resolves true the peer is not in open() any more, even if the relay\'s events come later; the closed event still sees it gone', async () => {
  const { t, es } = fakeClient()
  helloOf(es, { peers: bridged })
  const log = watch(t)
  assert.equal(await t.bridge.close('B1'), true)
  assert.deepEqual(ids(t.bridge.open()), [])
  assert.deepEqual(ids(t.peers()), ['P1'])
  es.emit('bridge', { type: 'closed', peer: peer('B1', 'bridge'), reason: 'closed' })
  es.emit('peers', { peers: base })
  assert.deepEqual(log, ['peers:P1', 'closed:closed open= peers=P1'])
})

test('bridge.close(peerId): a refused close (false) leaves the peer where it is', async () => {
  const { t, es } = fakeClient({}, () => ({ ok: false }))
  helloOf(es, { peers: bridged })
  assert.equal(await t.bridge.close('B1'), false)
  assert.deepEqual(ids(t.bridge.open()), ['B1'])
})

test('forgetState: a stream lost without a grace period ends the bridges with the peers already emptied inside the listener', () => {
  const { t, es } = fakeClient()
  helloOf(es, { peers: bridged })
  const log = watch(t)
  es.fail()
  assert.deepEqual(log, ['peers:', 'closed:left open= peers='])
  assert.equal(t.status, 'connecting')
})

test('forgetState: the end of a grace period does the same', () => {
  const timers: (() => void)[] = []
  const { t, es } = fakeClient({ setTimer: (fn) => { timers.push(fn); return timers.length } })
  helloOf(es, { peers: bridged, resume: 5000 })
  const log = watch(t)
  es.fail()
  assert.deepEqual(log, [])                                   // a pause: nothing is told yet
  assert.deepEqual(ids(t.bridge.open()), ['B1'])
  timers[0]()                                                  // the grace timer (set before the immediate reconnection)
  assert.deepEqual(log, ['peers:', 'closed:left open= peers='])
})

test('forgetState: a hello that is not a resume ends the kept bridges with the peers already emptied, then lists the new ones', () => {
  const timers: (() => void)[] = []
  const { t, es } = fakeClient({ setTimer: (fn) => { timers.push(fn); return timers.length } })
  helloOf(es, { peers: bridged, resume: 5000 })
  const log = watch(t)
  es.fail()
  timers[1]()                                                  // the immediate reconnection
  const next = FakeSource.all[FakeSource.all.length - 1]
  assert.notEqual(next, es)
  helloOf(next, { peers: base, resume: 5000, resumed: false })
  assert.deepEqual(log, ['peers:', 'closed:left open= peers=', 'peers:P1'])
})

// ---- the real HTTP relay ----

async function bridgedPair(opts: Parameters<typeof setup>[0] = {}) {
  const ctx = await setup(opts)
  const a = ctx.join('u1', 'Mac')
  const b = ctx.join('u2', 'Phone')
  await until(() => a.status === 'open' && b.status === 'open', 'open')
  const offer = await a.bridge.offer()
  assert.ok(offer.ok)
  // Listeners go in before the bridge exists: they must see `opened` with the peer already listed.
  const la = watch(a)
  const lb = watch(b)
  const asked = await b.bridge.join(offer.ok ? offer.code : '')
  assert.ok(asked.ok)
  await until(() => a.bridge.requests().length === 1, 'request')
  assert.equal(await a.bridge.accept(a.bridge.requests()[0].id), true)
  await until(() => a.bridge.open().length === 1 && b.bridge.open().length === 1, 'bridged')
  return { ...ctx, a, b, la, lb }
}

withCleanup('http: opened on both sides shows the peer in open() and peers() inside the listener, onPeers once', async () => {
  const { a, b, la, lb } = await bridgedPair()
  assert.deepEqual(la, [`peers:${b.self.id}`, `opened open=${b.self.id} peers=${b.self.id}`])
  assert.deepEqual(lb, [`peers:${a.self.id}`, `opened open=${a.self.id} peers=${a.self.id}`])
})

withCleanup('http: closed by me - the promise resolves true with the peer gone, and both sides see it gone inside their closed listener', async () => {
  const { a, b, la, lb } = await bridgedPair()
  la.length = 0; lb.length = 0
  assert.equal(await a.bridge.close(b.self.id), true)
  assert.deepEqual(a.bridge.open(), [])
  await until(() => lb.some((l) => l.startsWith('closed')) && la.some((l) => l.startsWith('closed')), 'closed on both')
  assert.deepEqual(la, ['peers:', 'closed:closed open= peers='])
  assert.deepEqual(lb, ['peers:', 'closed:closed open= peers='])
})

withCleanup('http: closed by the other side', async () => {
  const { a, b, la, lb } = await bridgedPair()
  la.length = 0; lb.length = 0
  assert.equal(await b.bridge.close(a.self.id), true)
  await until(() => la.some((l) => l.startsWith('closed')), 'closed on a')
  assert.deepEqual(la, ['peers:', 'closed:closed open= peers='])
  assert.deepEqual(lb, ['peers:', 'closed:closed open= peers='])
})

withCleanup('http: the other side left - the one that stays sees the peer gone inside the closed listener', async () => {
  const { a, b, la } = await bridgedPair()
  la.length = 0
  b.close()
  await until(() => la.some((l) => l.startsWith('closed')), 'closed on a')
  assert.deepEqual(la, ['peers:', 'closed:left open= peers='])
})

withCleanup('http: idle timeout - both sides see the peer gone inside the closed listener', async () => {
  const { la, lb } = await bridgedPair({ heartbeatMs: 20, bridge: { idleMs: 150 } })
  la.length = 0; lb.length = 0
  await until(() => la.some((l) => l.startsWith('closed')) && lb.some((l) => l.startsWith('closed')), 'idle close on both', 5000)
  assert.deepEqual(la, ['peers:', 'closed:idle open= peers='])
  assert.deepEqual(lb, ['peers:', 'closed:idle open= peers='])
})
