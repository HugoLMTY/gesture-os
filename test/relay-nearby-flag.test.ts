// "Nearby" may be off for a connection (the relay has no usable address for it): the relay says so in `hello`, the client
// shows it with `bridge.canNearby()` and the `nearby` bridge event.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { BridgeClientEvent } from '../src/transport/relay.ts'
import { fakeClient, helloOf, lastSource } from './relay-fake.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })
const flags = (t: { bridge: { on: (type: 'nearby', fn: (e: Extract<BridgeClientEvent, { type: 'nearby' }>) => void) => () => void } }) => {
  const seen: boolean[] = []
  t.bridge.on('nearby', (e) => seen.push(e.available))
  return seen
}

test('canNearby: true until a hello says otherwise, and a hello without the field changes nothing (an older relay)', () => {
  const { t, es } = fakeClient()
  const seen = flags(t)
  assert.equal(t.bridge.canNearby(), true)
  helloOf(es)
  assert.equal(t.bridge.canNearby(), true)
  assert.deepEqual(seen, [])
})

test('canNearby: hello nearby false switches it off and fires the event once; true switches it back; a repeat is silent', () => {
  const { t, es } = fakeClient()
  const seen = flags(t)
  helloOf(es, { nearby: false })
  assert.equal(t.bridge.canNearby(), false)
  helloOf(es, { nearby: false })
  assert.deepEqual(seen, [false])
  helloOf(es, { nearby: true })
  assert.equal(t.bridge.canNearby(), true)
  assert.deepEqual(seen, [false, true])
})

test('canNearby: a later relay that does not say (or says something odd) puts it back to true', () => {
  const { t, es } = fakeClient()
  const seen = flags(t)
  helloOf(es, { nearby: false })
  helloOf(es, { nearby: 'no' })
  assert.equal(t.bridge.canNearby(), true)
  assert.deepEqual(seen, [false, true])
})

test('canNearby: the value is known when the status is open, and a reconnection to a relay that changed its mind fires the event', async () => {
  const { t, es } = fakeClient({ setTimer: (fn) => { queueMicrotask(fn); return 1 } })
  const seen = flags(t)
  let at: boolean | undefined
  t.onStatus((s) => { if (s === 'open') at = t.bridge.canNearby() })
  helloOf(es, { nearby: false })
  assert.equal(at, false)
  es.fail()
  await new Promise((r) => setImmediate(r))
  helloOf(lastSource(), { nearby: true })
  assert.deepEqual(seen, [false, true])
})

test('setNearby(true) while unavailable is harmless: no throw, the flag is still sent (the relay ignores it), canNearby stays false', async () => {
  const { t, es, calls } = fakeClient()
  helloOf(es, { nearby: false })
  t.bridge.setNearby(true)
  await new Promise((r) => setImmediate(r))
  assert.equal(t.bridge.canNearby(), false)
  assert.deepEqual(calls.filter((c) => c.url.includes('/update')).map((c) => (c.body as { nearby?: boolean }).nearby), [true])
})

withCleanup('http: address () => undefined switches nearby off: hello says so, nearby() finds nothing, setNearby has no effect', async () => {
  const { join } = await setup({ address: () => undefined })
  const a = join('u1', 'Mac', { addr: 'home' })
  const seen = flags(a)
  const b = join('u2', 'Phone', { addr: 'home' })
  await until(() => a.status === 'open' && b.status === 'open', 'open')
  assert.equal(a.bridge.canNearby(), false)
  assert.equal(b.bridge.canNearby(), false)
  assert.deepEqual(seen, [false])
  b.bridge.setNearby(true)
  a.bridge.setNearby(true)
  await new Promise((r) => setTimeout(r, 60))
  assert.deepEqual(await a.bridge.nearby(), [])
  assert.deepEqual(await b.bridge.nearby(), [])
})

withCleanup('http: an address that cannot be normalised, or a function that throws, is "no nearby" too', async () => {
  const bad = await setup({ address: () => 'a::b::c' })
  const x = bad.join('u1', 'X')
  await until(() => x.status === 'open', 'open')
  assert.equal(x.bridge.canNearby(), false)
  const boom = await setup({ address: () => { throw new Error('no header') } })
  const y = boom.join('u1', 'Y')
  await until(() => y.status === 'open', 'open')
  assert.equal(y.bridge.canNearby(), false)
})

withCleanup('http: a usable address says nearby true (and the event never fires), and screens on it list each other', async () => {
  const { join } = await setup()
  const a = join('u1', 'Mac', { addr: 'home' })
  const b = join('u2', 'Phone', { addr: 'home' })
  const seen = flags(a)
  await until(() => a.status === 'open' && b.status === 'open', 'open')
  assert.equal(a.bridge.canNearby(), true)
  assert.deepEqual(seen, [])
  b.bridge.setNearby(true)
  let list: { handle: string; name: string }[] = []
  await until(() => { void a.bridge.nearby().then((l) => { list = l }); return list.length === 1 }, 'listed')
})

withCleanup('http: a mixed relay - one connection with an address, one without - tells each its own', async () => {
  const { join } = await setup()           // the test address is the `addr` query parameter; none: undefined
  const withAddr = join('u1', 'Mac', { addr: 'home' })
  const without = join('u2', 'Phone')
  await until(() => withAddr.status === 'open' && without.status === 'open', 'open')
  assert.equal(withAddr.bridge.canNearby(), true)
  assert.equal(without.bridge.canNearby(), false)
})

withCleanup('http: the default address (the socket\'s) is usable', async () => {
  const { join } = await setup({ defaultAddress: true })
  const a = join('u1', 'Mac')
  await until(() => a.status === 'open', 'open')
  assert.equal(a.bridge.canNearby(), true)
})
