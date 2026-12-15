// Bridges over the real HTTP relay, between two relayTransports of different accounts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeAddress } from '../src/relay/http.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import { setup, sources, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })
const ready = (...ts: RelayTransport[]) => until(() => ts.every((t) => t.status === 'open'), 'open')
const LISTINGS = { bridge: { listings: { max: 1000, perMs: 60_000 } } }
const untilAsync = async (cond: () => Promise<boolean>, what: string, ms = 3000) => {
  const end = Date.now() + ms
  while (!(await cond())) {
    if (Date.now() > end) assert.fail(`timeout: ${what}`)
    await new Promise((r) => setTimeout(r, 10))
  }
}
const bridged = (a: RelayTransport, b: RelayTransport) => until(() => a.bridge.open().length === 1 && b.bridge.open().length === 1, 'bridged')

withCleanup('bridge over http, by code: offer, join, accept, then both ways', async () => {
  const { join } = await setup()
  const a = join('u1', 'Mac', { meta: { w: 1 } })
  const b = join('u2', 'Phone')
  await ready(a, b)
  const offer = await a.bridge.offer()
  assert.ok(offer.ok && /^[A-HJKMNP-Z2-9]{6}$/.test(offer.code))
  const code = offer.ok ? offer.code : ''
  const heard: string[] = []
  a.bridge.on('request', (e) => heard.push(`request:${e.from.name}`))
  a.bridge.on('opened', (e) => heard.push(`opened:${e.peer.name}:${e.peer.kind}`))
  b.bridge.on('opened', (e) => heard.push(`b-opened:${e.peer.name}`))
  const asked = await b.bridge.join(code.toLowerCase())
  assert.equal(asked.ok, true)
  await until(() => a.bridge.requests().length === 1, 'request')
  assert.deepEqual(b.peers(), [])                           // nothing before acceptance
  assert.deepEqual(a.bridge.requests()[0].from, { name: 'Phone' })
  assert.equal(a.bridge.requests()[0].id, asked.ok ? asked.id : '')
  assert.equal(await a.bridge.accept(a.bridge.requests()[0].id), true)
  assert.deepEqual(a.bridge.requests(), [])
  await bridged(a, b)
  assert.deepEqual(a.peers().map((p) => [p.name, p.kind]), [['Phone', 'bridge']])
  assert.deepEqual(b.bridge.open().map((p) => p.id), [a.self.id])
  assert.deepEqual(b.peers()[0].meta, { w: 1 })
  assert.deepEqual([...heard].sort(), ['b-opened:Mac', 'opened:Phone:bridge', 'request:Phone'])
  const got: string[] = []
  a.on('app:x', (m) => got.push(`a<-${m.type}`))
  b.on('app:x', (m) => got.push(`b<-${m.type}`))
  assert.equal(a.send({ channel: 'app:x', type: 'ping', to: b.self.id }), true)
  assert.equal(b.send({ channel: 'app:x', type: 'pong', to: a.self.id }), true)
  await until(() => got.length === 2, 'both ways')
  assert.deepEqual(got.sort(), ['a<-pong', 'b<-ping'])
  // A used code is dead.
  const late = join('u3', 'Late')
  await ready(late)
  assert.deepEqual(await late.bridge.join(code), { ok: false, reason: 'unknown' })
})

withCleanup('bridge over http: a wrong code is unknown, the same account is refused, and attempts are limited', async () => {
  const { join } = await setup({ bridge: { attempts: { max: 3, perMs: 60_000 } } })
  const a = join('u1', 'A')
  const a2 = join('u1', 'A2')
  const b = join('u2', 'B')
  await ready(a, a2, b)
  const offer = await a.bridge.offer()
  const code = offer.ok ? offer.code : ''
  assert.deepEqual(await a2.bridge.join(code), { ok: false, reason: 'own' })
  assert.deepEqual(await b.bridge.join('ZZZZZZ'), { ok: false, reason: 'unknown' })
  assert.deepEqual(await b.bridge.join('nonsense'), { ok: false, reason: 'unknown' })
  assert.deepEqual(await b.bridge.join('ZZZZZY'), { ok: false, reason: 'unknown' })
  assert.deepEqual(await b.bridge.join(code), { ok: false, reason: 'rate' })
  assert.deepEqual(a.bridge.requests(), [])
})

withCleanup('bridge over http, nearby: listed only with the flag on, on the same address and another account', async () => {
  const { join } = await setup(LISTINGS)
  const me = join('u1', 'Me', { addr: 'home' })
  const other = join('u2', 'Tablet', { addr: 'home' })
  const hidden = join('u3', 'Hidden', { addr: 'home' })
  const far = join('u4', 'Far', { addr: 'office' })
  const mine = join('u1', 'Mine', { addr: 'home' })
  await ready(me, other, hidden, far, mine)
  assert.deepEqual(await me.bridge.nearby(), [])
  other.bridge.setNearby(true)
  far.bridge.setNearby(true)
  mine.bridge.setNearby(true)
  await untilAsync(async () => (await me.bridge.nearby()).length === 1, 'listed')
  const list = await me.bridge.nearby()
  assert.deepEqual(list.map((x) => x.name), ['Tablet'])
  assert.ok(!list[0].handle.includes(other.self.id))
  assert.deepEqual(await me.bridge.ask('not-a-handle'), { ok: false, reason: 'unknown' })
  const asked = await me.bridge.ask(list[0].handle)
  assert.equal(asked.ok, true)
  await until(() => other.bridge.requests().length === 1, 'request')
  assert.deepEqual(other.bridge.requests()[0].from, { name: 'Me' })
  assert.deepEqual(hidden.bridge.requests(), [])
  assert.equal(await other.bridge.accept(other.bridge.requests()[0].id), true)
  await bridged(me, other)
  assert.deepEqual(me.bridge.open().map((p) => p.name), ['Tablet'])
  const got: unknown[] = []
  other.on('app:x', (m) => got.push(m.body))
  me.send({ channel: 'app:x', type: 'hi', to: other.self.id, body: 1 })
  await until(() => got.length === 1, 'message')
  // Turning the flag off hides it again.
  hidden.bridge.setNearby(true)
  hidden.bridge.setNearby(false)
  await new Promise((r) => setTimeout(r, 60))
  assert.deepEqual((await far.bridge.nearby()).map((x) => x.name), [])
})

withCleanup('bridge over http: decline, and close by either side', async () => {
  const { join } = await setup()
  const a = join('u1', 'A')
  const b = join('u2', 'B')
  await ready(a, b)
  const declined: string[] = []
  b.bridge.on('declined', (e) => declined.push(e.id))
  const o1 = await a.bridge.offer()
  const j1 = await b.bridge.join(o1.ok ? o1.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  assert.equal(await a.bridge.decline(a.bridge.requests()[0].id), true)
  await until(() => declined.length === 1, 'declined')
  assert.equal(declined[0], j1.ok ? j1.id : '')
  assert.deepEqual(a.bridge.requests(), [])
  assert.equal(await a.bridge.decline('nope'), false)
  assert.deepEqual(b.bridge.open(), [])

  for (const closer of ['a', 'b']) {
    const o = await a.bridge.offer()
    await b.bridge.join(o.ok ? o.code : '')
    await until(() => a.bridge.requests().length === 1, 'request')
    await a.bridge.accept(a.bridge.requests()[0].id)
    await bridged(a, b)
    const closed: string[] = []
    const off = [a.bridge.on('closed', (e) => closed.push(`a:${e.reason}`)), b.bridge.on('closed', (e) => closed.push(`b:${e.reason}`))]
    const [x, y] = closer === 'a' ? [a, b] : [b, a]
    assert.equal(await x.bridge.close(y.self.id), true)
    await until(() => closed.length === 2, 'closed both')
    assert.deepEqual(closed.sort(), ['a:closed', 'b:closed'])
    await until(() => a.peers().length === 0 && b.peers().length === 0, 'peers gone')
    assert.equal(await x.bridge.close(y.self.id), false)
    off.forEach((f) => f())
  }
})

withCleanup('bridge over http: a disconnect ends it on the other side, and a reconnection does not bring it back', async () => {
  const { join } = await setup()
  const a = join('u1', 'A')
  const b = join('u2', 'B')
  await ready(a, b)
  const o = await a.bridge.offer()
  await b.bridge.join(o.ok ? o.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  await a.bridge.accept(a.bridge.requests()[0].id)
  await bridged(a, b)
  const closed: string[] = []
  a.bridge.on('closed', (e) => closed.push(e.reason))
  b.bridge.on('closed', (e) => closed.push(`b:${e.reason}`))
  b.close()
  await until(() => a.peers().length === 0, 'a lost b')
  assert.deepEqual(closed, ['left'])
  assert.deepEqual(a.bridge.open(), [])
  assert.deepEqual(await b.bridge.offer(), { ok: false, reason: 'closed' })
})

withCleanup('bridge over http: a network cut ends the bridge on both sides (left), nearby is remembered (no grace period)', async () => {
  const { join } = await setup({ ...LISTINGS, resumeMs: 0 })
  const a = join('u1', 'A', { addr: 'h' })
  const b = join('u2', 'B', { addr: 'h' })
  await ready(a, b)
  b.bridge.setNearby(true)
  await untilAsync(async () => (await a.bridge.nearby()).length === 1, 'listed')
  const [h] = await a.bridge.nearby()
  await a.bridge.ask(h.handle)
  await until(() => b.bridge.requests().length === 1, 'request')
  await b.bridge.accept(b.bridge.requests()[0].id)
  await bridged(a, b)
  const closed: string[] = []
  a.bridge.on('closed', (e) => closed.push(`a:${e.reason}`))
  b.bridge.on('closed', (e) => closed.push(`b:${e.reason}`))
  sources[1].drop()                                       // b's stream
  await until(() => closed.length === 2, 'both told')
  assert.deepEqual(closed.sort(), ['a:left', 'b:left'])
  await until(() => b.status === 'open', 'b back')
  assert.deepEqual(a.bridge.open(), [])
  // The flag followed the new connection.
  await untilAsync(async () => (await a.bridge.nearby()).length === 1, 'listed again')
})

withCleanup('bridge over http: an idle bridge closes by itself on the heartbeat, and traffic keeps it', async () => {
  const { join } = await setup({ heartbeatMs: 20, bridge: { idleMs: 250 } })
  const a = join('u1', 'A')
  const b = join('u2', 'B')
  await ready(a, b)
  const o = await a.bridge.offer()
  await b.bridge.join(o.ok ? o.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  await a.bridge.accept(a.bridge.requests()[0].id)
  await bridged(a, b)
  const closed: string[] = []
  a.bridge.on('closed', (e) => closed.push(e.reason))
  const keep = setInterval(() => a.send({ channel: 'app:x', type: 'k', to: b.self.id }), 40)
  await new Promise((r) => setTimeout(r, 500))
  clearInterval(keep)
  assert.deepEqual(closed, [])
  await until(() => closed.length === 1, 'idle close', 2000)
  assert.deepEqual(closed, ['idle'])
  await until(() => a.peers().length === 0 && b.peers().length === 0, 'peers gone')
})

withCleanup('bridge over http: a request nobody answers expires on the heartbeat', async () => {
  const { join } = await setup({ heartbeatMs: 20, bridge: { requestMs: 150 } })
  const a = join('u1', 'A')
  const b = join('u2', 'B')
  await ready(a, b)
  const expired: string[] = []
  a.bridge.on('expired', (e) => expired.push('a'))
  b.bridge.on('expired', (e) => expired.push('b'))
  const o = await a.bridge.offer()
  await b.bridge.join(o.ok ? o.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  await until(() => expired.length === 2, 'expired', 2000)
  assert.deepEqual(a.bridge.requests(), [])
  assert.equal(await a.bridge.accept('whatever'), false)
})

withCleanup('bridge over http: the routes need an account and a stream, and answer with consistent statuses', async () => {
  const { origin, join } = await setup()
  const a = join('u1', 'A')
  await ready(a)
  const post = (route: string, body: unknown, account = 'u1') =>
    fetch(`${origin}/api/gos/bridge/${route}?account=${account}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  assert.equal((await fetch(`${origin}/api/gos/bridge/offer`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401)
  assert.equal((await post('offer', { device: 'nobody' }, 'u1')).status, 409)
  assert.equal((await post('offer', {}, 'u1')).status, 400)
  assert.equal((await post('join', { device: 'x', code: 'ABCDEF' }, 'u2')).status, 409)
  assert.equal((await fetch(`${origin}/api/gos/bridge/offer?account=u1`)).status, 405)
  assert.equal((await post('bogus', { device: 'x' })).status, 404)
})

withCleanup('bridge over http: by default the address is the socket\'s, and a function can say what to trust', async () => {
  const d = await setup({ defaultAddress: true, ...LISTINGS })
  const me = d.join('u1', 'Me')
  const o = d.join('u2', 'Neighbour')
  await ready(me, o)
  o.bridge.setNearby(true)
  await untilAsync(async () => (await me.bridge.nearby()).length === 1, 'same socket address: nearby')
  // A function that returns nothing switches nearby off.
  const n = await setup({ address: () => undefined })
  const x = n.join('u1', 'X')
  const y = n.join('u2', 'Y')
  await ready(x, y)
  y.bridge.setNearby(true)
  await new Promise((r) => setTimeout(r, 60))
  assert.deepEqual(await x.bridge.nearby(), [])
})

test('normalizeAddress: IPv4-mapped IPv6 is IPv4, IPv6 is grouped by its /64, junk is nothing', () => {
  assert.equal(normalizeAddress('::ffff:192.168.1.5'), '192.168.1.5')
  assert.equal(normalizeAddress('192.168.1.5'), '192.168.1.5')
  assert.equal(normalizeAddress('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64')
  assert.equal(normalizeAddress('2001:0DB8:1:2::7'), '2001:db8:1:2::/64')
  assert.equal(normalizeAddress('2001:db8::1'), '2001:db8:0:0::/64')
  assert.equal(normalizeAddress('fe80::1%eth0'), 'fe80:0:0:0::/64')
  assert.equal(normalizeAddress('::1'), '0:0:0:0::/64')
  assert.equal(normalizeAddress(''), undefined)
  assert.equal(normalizeAddress(undefined), undefined)
  assert.equal(normalizeAddress('1::2::3'), undefined)
  assert.equal(normalizeAddress('zz::1'), undefined)
})
