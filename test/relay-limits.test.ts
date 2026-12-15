// The message size limit of the relay client: it follows the relay's `hello`, an option can only lower it, `send()` refuses
// what is over it, and it holds end to end against the real HTTP relay.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryHub } from '../src/transport/memory.ts'
import { directTransport } from '../src/transport/direct.ts'
import { DEFAULT_MAX_BYTES } from '../src/transport/types.ts'
import { fakeClient, helloOf, lastSource } from './relay-fake.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })
/** The length of the envelope `send` would build, to place a body just under or over the limit. */
const envelopeLength = (body: string): number => JSON.stringify({ v: 1, channel: 'app:x', type: 'big', from: 'S1', body, t: 1700000000000 }).length
const bodyFor = (total: number): string => 'x'.repeat(total - envelopeLength(''))

test('maxBytes: the default before any hello, then the relay\'s value, bigger or smaller', () => {
  const { t, es } = fakeClient()
  assert.equal(t.maxBytes, DEFAULT_MAX_BYTES)
  helloOf(es, { maxBytes: 1024 * 1024 })
  assert.equal(t.maxBytes, 1024 * 1024)
  helloOf(es, { maxBytes: 4096 })
  assert.equal(t.maxBytes, 4096)
})

test('maxBytes: an invalid value in a hello is ignored (default), as is a hello without one', () => {
  for (const bad of [0, -5, 1.5, NaN, Infinity, '9000', null, {}]) {
    const { t, es } = fakeClient()
    helloOf(es, { maxBytes: bad })
    assert.equal(t.maxBytes, DEFAULT_MAX_BYTES, String(bad))
  }
  const { t, es } = fakeClient()
  helloOf(es)
  assert.equal(t.maxBytes, DEFAULT_MAX_BYTES)
})

test('maxBytes: the option caps the relay\'s value; it is the value before the first hello', () => {
  const { t, es } = fakeClient({ maxBytes: 8192 })
  assert.equal(t.maxBytes, 8192)
  helloOf(es, { maxBytes: 1024 * 1024 })
  assert.equal(t.maxBytes, 8192)                 // the smaller of the two
  helloOf(es, { maxBytes: 2048 })
  assert.equal(t.maxBytes, 2048)
  helloOf(es)                                    // a relay that does not say: the option
  assert.equal(t.maxBytes, 8192)
  const big = fakeClient({ maxBytes: 1024 * 1024 })
  assert.equal(big.t.maxBytes, 1024 * 1024)      // an option above the default is allowed before the hello
  const bad = fakeClient({ maxBytes: -1 })
  assert.equal(bad.t.maxBytes, DEFAULT_MAX_BYTES)
})

test('maxBytes: send() succeeds just under the limit and fails just over it, whatever the relay says', async () => {
  const { t, es, calls } = fakeClient()
  helloOf(es, { maxBytes: 5000 })
  assert.equal(t.send({ channel: 'app:x', type: 'big', body: bodyFor(5000) }), true)
  await new Promise((r) => setImmediate(r))
  assert.equal(calls.filter((c) => c.url.includes('/send')).length, 1)
  assert.equal(t.send({ channel: 'app:x', type: 'big', body: bodyFor(5001) }), false)
  await new Promise((r) => setImmediate(r))
  assert.equal(calls.filter((c) => c.url.includes('/send')).length, 1)
  helloOf(es, { maxBytes: 20000 })               // raised: the same content now goes
  assert.equal(t.send({ channel: 'app:x', type: 'big', body: bodyFor(5001) }), true)
})

test('maxBytes: a reconnection to a relay with another value takes that value', async () => {
  const { t, es } = fakeClient({ setTimer: (fn) => { queueMicrotask(fn); return 1 } })
  helloOf(es, { maxBytes: 4096 })
  assert.equal(t.maxBytes, 4096)
  es.fail()
  await new Promise((r) => setImmediate(r))
  const next = lastSource()
  assert.notEqual(next, es)
  helloOf(next, { maxBytes: 1_000_000 })
  assert.equal(t.maxBytes, 1_000_000)
})

test('maxBytes: the memory hub exposes its option (default otherwise)', () => {
  const a = createMemoryHub({ maxBytes: 3000 }).join({ name: 'a' })
  assert.equal(a.maxBytes, 3000)
  assert.equal(createMemoryHub().join({ name: 'b' }).maxBytes, DEFAULT_MAX_BYTES)
})

test('maxBytes: directTransport reports its base\'s limit and refuses what is over it, whatever the route', () => {
  const hub = createMemoryHub({ maxBytes: 2000 })
  const inner = hub.join({ name: 'a' })
  const d = directTransport(inner)
  assert.equal(d.maxBytes, 2000)
  assert.equal(d.send({ channel: 'app:x', type: 'big', body: 'y'.repeat(3000) }), false)
  assert.equal(d.send({ channel: 'app:x', type: 'ok', body: 'y' }), true)
  // A base without a limit of its own: the default.
  const plain = directTransport({ ...inner, maxBytes: undefined })
  assert.equal(plain.maxBytes, DEFAULT_MAX_BYTES)
  d.close()
  plain.close()
})

// ---- end to end, with the real HTTP relay ----

withCleanup('maxBytes over http: a relay raised to 512 KiB carries a 300 KiB message, which the default would refuse', async () => {
  const { join } = await setup({ maxBytes: 512 * 1024 })
  const a = join('u1', 'A')
  const b = join('u1', 'B')
  await until(() => a.status === 'open' && b.status === 'open', 'open')
  assert.equal(a.maxBytes, 512 * 1024)
  assert.equal(b.maxBytes, 512 * 1024)
  const body = 'z'.repeat(300 * 1024)
  assert.ok(300 * 1024 > DEFAULT_MAX_BYTES)
  let got = 0
  b.on('app:x', (m) => { got = (m.body as string).length })
  assert.equal(a.send({ channel: 'app:x', type: 'big', to: b.self.id, body }), true)
  await until(() => got === body.length, 'delivered')
  // Over the raised limit: refused on the client, nothing reaches the relay.
  assert.equal(a.send({ channel: 'app:x', type: 'big', body: 'z'.repeat(513 * 1024) }), false)
})

withCleanup('maxBytes over http: a relay with a small limit makes send() return false on the client', async () => {
  const { join } = await setup({ maxBytes: 2048 })
  const a = join('u1', 'A')
  const b = join('u1', 'B')
  await until(() => a.status === 'open' && b.status === 'open', 'open')
  assert.equal(a.maxBytes, 2048)
  assert.equal(a.send({ channel: 'app:x', type: 'big', body: 'z'.repeat(4000) }), false)     // under the default, over the relay's
  const got: string[] = []
  b.on('app:x', (m) => got.push(String(m.body)))
  assert.equal(a.send({ channel: 'app:x', type: 'small', body: 'ok' }), true)
  await until(() => got.length === 1, 'small one delivered')
  assert.deepEqual(got, ['ok'])
})

withCleanup('maxBytes over http: the client option lowers what the relay allows', async () => {
  const { join } = await setup({ maxBytes: 512 * 1024 })
  const a = join('u1', 'A', { maxBytes: 4096 })
  await until(() => a.status === 'open', 'open')
  assert.equal(a.maxBytes, 4096)
})
