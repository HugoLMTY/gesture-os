// `user`: the display name of an account, vouched by the app's server through the relay. Stamped on peers and bridge
// requests, never taken from a client, never shown by `nearby()`, kept (and renewed) through a resume.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { cleanUser, createRelayCore } from '../src/relay/core.ts'
import type { BridgeEvent, Connection } from '../src/relay/core.ts'
import { createRelay } from '../src/relay/http.ts'
import type { Relay } from '../src/relay/http.ts'
import { relayTransport } from '../src/transport/relay.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import { createTransportBase } from '../src/transport/base.ts'
import { isPeer } from '../src/transport/types.ts'
import { fakeClient, helloOf, peer } from './relay-fake.ts'
import { TestEventSource, sources, until } from './relay-fixtures.ts'
import type { Peer } from '../src/transport/types.ts'

// ---- the core ----

function screen(core = createRelayCore(), account: string, name: string, user?: unknown, address?: string) {
  const events: BridgeEvent[] = []
  const lists: Peer[][] = []
  const conn: Connection = core.connect({ account, device: name, name, address, user: user as string | undefined }, { peers: (l) => lists.push(l), message: () => undefined, bridge: (e) => events.push(e) })
  return { conn, events, lists, core }
}
function bridged(core = createRelayCore(), userA?: unknown, userB?: unknown) {
  const a = screen(core, 'u1', 'Mac', userA)
  const b = screen(core, 'u2', 'Phone', userB)
  const offer = a.conn.bridge.offer()
  assert.ok(offer.ok)
  const asked = b.conn.bridge.join(offer.ok ? offer.code : '')
  assert.ok(asked.ok)
  return { a, b, id: asked.ok ? asked.id : '' }
}

test('cleanUser: trims, removes control characters, keeps up to 80 characters, ignores the rest', () => {
  assert.equal(cleanUser('Ann'), 'Ann')
  assert.equal(cleanUser('  Ann Lee \n'), 'Ann Lee')
  assert.equal(cleanUser('A\u0000n\u0007n‮'.replace('‮', '')), 'Ann')
  assert.equal(cleanUser('An\nn\r\t'), 'Ann')
  assert.equal(cleanUser('x'.repeat(80)), 'x'.repeat(80))
  assert.equal(cleanUser('x'.repeat(81)), undefined)          // too long: ignored, not cut
  for (const bad of ['', '   ', '\u0000\u0001', 5, null, undefined, {}, ['Ann'], true]) assert.equal(cleanUser(bad), undefined, JSON.stringify(bad))
})

test('core: the user is stamped on own-account peers, on bridge peers and in the request, and nothing else changes', () => {
  const core = createRelayCore()
  const a = screen(core, 'u1', 'Mac', 'Ann')
  const a2 = screen(core, 'u1', 'Tablet', 'Ann')
  assert.equal(a2.conn.peers()[0].user, 'Ann')
  assert.equal(a2.conn.self.user, 'Ann')
  const b = screen(core, 'u2', 'Phone', '  Bob\u0000 ')
  const offer = a.conn.bridge.offer()
  const asked = b.conn.bridge.join(offer.ok ? offer.code : '')
  const request = a.events.find((e) => e.type === 'request')
  assert.deepEqual(request?.type === 'request' ? request.from : null, { name: 'Phone', user: 'Bob' })
  assert.equal(a.conn.bridge.accept(asked.ok ? asked.id : ''), true)
  assert.deepEqual(a.conn.peers().filter((p) => p.kind === 'bridge').map((p) => [p.name, p.user]), [['Phone', 'Bob']])
  assert.deepEqual(b.conn.peers().map((p) => [p.name, p.kind, p.user]), [['Mac', 'bridge', 'Ann']])
  const opened = b.events.find((e) => e.type === 'opened')
  assert.equal(opened?.type === 'opened' ? opened.peer.user : null, 'Ann')
})

test('core: without a user, or with an invalid one, the field is absent everywhere', () => {
  for (const bad of [undefined, '', '   ', 7, 'x'.repeat(81), {}]) {
    const { a, b } = bridged(createRelayCore(), bad, bad)
    const request = a.events.find((e) => e.type === 'request')
    assert.deepEqual(request?.type === 'request' ? request.from : null, { name: 'Phone' })
    assert.equal('user' in a.conn.self, false)
    assert.equal(JSON.stringify(a.conn.peers()).includes('user'), false)
    assert.equal(JSON.stringify(b.conn.peers()).includes('user'), false)
  }
})

test('core: a client cannot set the user through update() or through meta', () => {
  const core = createRelayCore()
  const a = screen(core, 'u1', 'Mac', 'Ann')
  const a2 = screen(core, 'u1', 'Tablet')
  a2.lists.length = 0
  a.conn.update({ user: 'Mallory', name: 'Mac2' } as unknown as { name: string })
  assert.equal(a2.conn.peers()[0].user, 'Ann')
  assert.equal(a2.conn.peers()[0].name, 'Mac2')
  const c = core.connect({ account: 'u3', device: 'd', name: 'C', meta: { user: 'Mallory' } }, { peers: () => undefined, message: () => undefined })
  assert.equal('user' in c.self, false)
  assert.deepEqual(c.self.meta, { user: 'Mallory' })           // meta stays meta: it is nothing the relay vouches for
})

test('core: nearby() lists { handle, name } only, with no user', () => {
  const core = createRelayCore()
  const a = screen(core, 'u1', 'Mac', 'Ann', 'home')
  const b = screen(core, 'u2', 'Phone', 'Bob', 'home')
  b.conn.update({ nearby: true })
  const r = a.conn.bridge.nearby()
  assert.ok(r.ok)
  assert.equal(r.ok ? r.list.length : 0, 1)
  assert.deepEqual(Object.keys(r.ok ? r.list[0] : {}).sort(), ['handle', 'name'])
  assert.equal(JSON.stringify(r).includes('Bob'), false)
  // The request that follows, once asked, is the first place the asked side learns the user.
  const asked = a.conn.bridge.ask(r.ok ? r.list[0].handle : '')
  assert.ok(asked.ok)
  const req = b.events.find((e) => e.type === 'request')
  assert.deepEqual(req?.type === 'request' ? req.from : null, { name: 'Mac', user: 'Ann' })
})

test('core: a resume takes the label of the new connect() call, and the others are told', () => {
  const core = createRelayCore()
  const a = screen(core, 'u1', 'Mac', 'Ann')
  const b = screen(core, 'u1', 'Tablet', 'Ann')
  a.conn.detach()
  b.lists.length = 0
  const back = core.connect({ account: 'u1', device: 'Mac', name: 'Mac', user: 'Ann Lee' }, { peers: () => undefined, message: () => undefined })
  assert.equal(back.resumed, true)
  assert.equal(back.self.user, 'Ann Lee')
  assert.equal(b.conn.peers()[0].user, 'Ann Lee')
  assert.equal(b.lists.length, 1)
  // Kept when the new call brings the same one, dropped when it brings none (the session ended).
  back.detach()
  const again = core.connect({ account: 'u1', device: 'Mac', name: 'Mac' }, { peers: () => undefined, message: () => undefined })
  assert.equal(again.resumed, true)
  assert.equal('user' in again.self, false)
  assert.equal('user' in b.conn.peers()[0], false)
})

test('core: the peers event comes before the bridge event when a bridge ends, as it does when one opens', () => {
  const order: string[] = []
  const core = createRelayCore()
  const sink = (tag: string) => ({ peers: (l: Peer[]) => order.push(`${tag}:peers:${l.length}`), message: () => undefined, bridge: (e: BridgeEvent) => order.push(`${tag}:${e.type}`) })
  const a = core.connect({ account: 'u1', device: 'a', name: 'A' }, sink('a'))
  const b = core.connect({ account: 'u2', device: 'b', name: 'B' }, sink('b'))
  const offer = a.bridge.offer()
  const asked = b.bridge.join(offer.ok ? offer.code : '')
  a.bridge.accept(asked.ok ? asked.id : '')
  assert.deepEqual(order.filter((x) => x.includes('peers') || x.includes('opened')), ['a:peers:1', 'b:peers:1', 'b:opened', 'a:opened'])
  order.length = 0
  a.bridge.close(b.self.id)
  assert.deepEqual([order.slice(0, 2), order.slice(2).sort()], [['a:peers:0', 'b:peers:0'], ['a:closed', 'b:closed']])
  order.length = 0
  const offer2 = a.bridge.offer()
  const asked2 = b.bridge.join(offer2.ok ? offer2.code : '')
  a.bridge.accept(asked2.ok ? asked2.id : '')
  order.length = 0
  b.close()
  assert.deepEqual(order, ['a:peers:0', 'a:closed'])
})

// ---- the peer and the client ----

test('isPeer and the base: a malformed user drops the field, not the peer; a change of user is a change', () => {
  assert.equal(isPeer({ id: 'p', name: 'P', kind: 'own', user: 42 }), true)
  const base = createTransportBase({ self: { id: 's', name: 'S', kind: 'own' }, post: () => true })
  const calls: number[] = []
  base.transport.onPeers(() => calls.push(1))
  base.setPeers([{ id: 'a', name: 'A', kind: 'own', user: 'Ann' }, { id: 'b', name: 'B', kind: 'own', user: 42 }, { id: 'c', name: 'C', kind: 'own', user: '' }, { id: 'd', name: 'D', kind: 'own', user: 'x'.repeat(81) }])
  assert.deepEqual(base.transport.peers().map((p) => [p.id, p.user]), [['a', 'Ann'], ['b', undefined], ['c', undefined], ['d', undefined]])
  assert.equal('user' in base.transport.peers()[1], false)
  base.setPeers([{ id: 'a', name: 'A', kind: 'own', user: 'Ann' }, { id: 'b', name: 'B', kind: 'own' }, { id: 'c', name: 'C', kind: 'own' }, { id: 'd', name: 'D', kind: 'own' }])
  assert.equal(calls.length, 1)                                // nothing changed
  base.setPeers([{ id: 'a', name: 'A', kind: 'own', user: 'Ann Lee' }, { id: 'b', name: 'B', kind: 'own' }, { id: 'c', name: 'C', kind: 'own' }, { id: 'd', name: 'D', kind: 'own' }])
  assert.equal(calls.length, 2)
  assert.equal(base.transport.peers()[0].user, 'Ann Lee')
})

test('client: the user reaches peers(), bridge.open(), a request and the opened event; a malformed one is dropped', () => {
  const { t, es } = fakeClient()
  helloOf(es, { peers: [peer('P1', 'own', { user: 'Ann' }), peer('B1', 'bridge', { user: 'Bob' })] })
  assert.deepEqual(t.peers().map((p) => p.user), ['Bob', 'Ann'])
  assert.deepEqual(t.bridge.open().map((p) => p.user), ['Bob'])
  const heard: unknown[] = []
  t.bridge.on('request', (e) => heard.push(e.from))
  t.bridge.on('opened', (e) => heard.push(e.peer.user))
  es.emit('bridge', { type: 'request', id: 'R1', from: { name: 'Stranger', user: 'Carol' } })
  es.emit('bridge', { type: 'request', id: 'R2', from: { name: 'Other', user: 99 } })
  es.emit('bridge', { type: 'opened', peer: peer('B2', 'bridge', { user: 'Dan' }) })
  es.emit('bridge', { type: 'opened', peer: { id: 'B3', name: 'B3', kind: 'bridge', user: 7 } })
  assert.deepEqual(heard, [{ name: 'Stranger', user: 'Carol' }, { name: 'Other' }, 'Dan', undefined])
  assert.deepEqual(t.bridge.requests().map((r) => r.from.user), ['Carol', undefined])
})

// ---- the real HTTP relay ----

const users: Record<string, string | undefined> = {}
const open: { server: Server; relay: Relay; transports: RelayTransport[] }[] = []
async function serve(authenticate?: (req: IncomingMessage) => { account: string; user?: string } | null) {
  const relay = createRelay({
    authenticate: authenticate ?? ((req) => {
      const account = new URL(req.url ?? '/', 'http://x').searchParams.get('account')
      return account ? { account, user: users[account] } : null
    }),
    address: (req) => new URL(req.url ?? '/', 'http://x').searchParams.get('addr') ?? undefined,
    heartbeatMs: 0,
  })
  const mount = relay.http('/api/gos')
  const server = createServer((req, res) => { if (!mount(req, res)) { res.statusCode = 404; res.end() } })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const ctx = { server, relay, transports: [] as RelayTransport[] }
  open.push(ctx)
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const join = (account: string, name: string, query = '', extra: Record<string, unknown> = {}) => {
    const t = relayTransport(`${origin}/api/gos?account=${account}${query}`, { name, EventSource: TestEventSource, retryMs: 10, ...extra })
    ctx.transports.push(t)
    return t
  }
  return { ...ctx, origin, join }
}
async function cleanup() {
  for (const c of open.splice(0)) {
    for (const t of c.transports) t.close()
    c.relay.close()
    c.server.closeAllConnections()
    await new Promise((r) => c.server.close(r))
  }
  sources.length = 0
  for (const k of Object.keys(users)) delete users[k]
}
const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await cleanup() } })
const ready = (...ts: RelayTransport[]) => until(() => ts.every((t) => t.status === 'open'), 'open')

withCleanup('http: authenticate gives the user; own peers and bridge peers carry it and the request shows it', async () => {
  users.u1 = 'Ann'; users.u2 = ' Bob '
  const { join } = await serve()
  const a = join('u1', 'Mac')
  const a2 = join('u1', 'Tablet')
  const b = join('u2', 'Phone')
  await ready(a, a2, b)
  await until(() => a.peers().length === 1, 'own peer listed')
  assert.equal(a.peers()[0].user, 'Ann')
  assert.equal(a.self.user, undefined)                          // the client's own object is what it declared; peers carry the stamp
  const offer = await a.bridge.offer()
  const asked = await b.bridge.join(offer.ok ? offer.code : '')
  assert.ok(asked.ok)
  await until(() => a.bridge.requests().length === 1, 'request')
  assert.deepEqual(a.bridge.requests()[0].from, { name: 'Phone', user: 'Bob' })
  assert.equal(await a.bridge.accept(a.bridge.requests()[0].id), true)
  await until(() => a.bridge.open().length === 1 && b.bridge.open().length === 1, 'bridged')
  assert.equal(a.bridge.open()[0].user, 'Bob')
  assert.equal(b.bridge.open()[0].user, 'Ann')
})

withCleanup('http: an app that gives no user (or an invalid one) shows none', async () => {
  users.u1 = 'x'.repeat(200)
  const { join } = await serve()
  const a = join('u1', 'Mac')
  const b = join('u2', 'Phone')
  await ready(a, b)
  const offer = await a.bridge.offer()
  await b.bridge.join(offer.ok ? offer.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  assert.deepEqual(a.bridge.requests()[0].from, { name: 'Phone' })
  await b.bridge.join('nonsense')
  const offerB = await b.bridge.offer()
  await a.bridge.join(offerB.ok ? offerB.code : '')
  await until(() => b.bridge.requests().length === 1, 'request on b')
  assert.deepEqual(b.bridge.requests()[0].from, { name: 'Mac' })
})

withCleanup('http: a client cannot set or change the user (query string, meta, /update body)', async () => {
  users.u1 = 'Ann'
  const { join, origin } = await serve()
  const a = join('u1', 'Mac')
  const mallory = join('u1', 'Evil', '&user=Mallory&device=evil', { meta: { user: 'Mallory' }, device: 'evil' })
  const other = join('u2', 'Phone', '&user=Mallory', { meta: { user: 'Mallory' } })
  await ready(a, mallory, other)
  await until(() => a.peers().length === 1, 'listed')
  assert.equal(a.peers()[0].user, 'Ann')                        // the vouched one, not the query string's
  assert.deepEqual(a.peers()[0].meta, { user: 'Mallory' })      // meta stays the screen's own words
  // The update route: a raw POST with `user` in the body changes nothing.
  const res = await fetch(`${origin}/api/gos/update?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: 'evil', user: 'Mallory', name: 'Evil2' }) })
  assert.equal(res.status, 200)
  await until(() => a.peers()[0].name === 'Evil2', 'rename seen')
  assert.equal(a.peers()[0].user, 'Ann')
  // Through a bridge: the asked side sees the account's vouched user (none for u2) and not what u2 put in its query.
  const offer = await a.bridge.offer()
  await other.bridge.join(offer.ok ? offer.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  assert.deepEqual(a.bridge.requests()[0].from, { name: 'Phone', meta: { user: 'Mallory' } })
})

withCleanup('http: nearby() does not disclose the user', async () => {
  users.u1 = 'Ann'; users.u2 = 'Bob'
  const { join } = await serve()
  const a = join('u1', 'Mac', '&addr=home')
  const b = join('u2', 'Phone', '&addr=home')
  await ready(a, b)
  b.bridge.setNearby(true)
  let list: { handle: string; name: string }[] = []
  await until(() => { void a.bridge.nearby().then((l) => { list = l }); return list.length === 1 }, 'listed nearby')
  assert.deepEqual(Object.keys(list[0]).sort(), ['handle', 'name'])
  assert.equal(JSON.stringify(list).includes('Bob'), false)
})

withCleanup('http: a resume keeps the user, and takes the label of the new authenticate call', async () => {
  users.u1 = 'Ann'
  const { join } = await serve()
  const a = join('u1', 'Mac')
  const b = join('u1', 'Tablet')
  await ready(a, b)
  await until(() => b.peers().length === 1, 'listed')
  assert.equal(b.peers()[0].user, 'Ann')
  const id = a.self.id
  // Same session: the label survives the resume.
  sources[0].drop()
  await until(() => sources.length === 3 && a.status === 'open', 'resumed')
  assert.equal(a.self.id, id)
  assert.equal(b.peers()[0].id, id)
  assert.equal(b.peers()[0].user, 'Ann')
  // The session changed meanwhile: the resumed connection takes the new label.
  users.u1 = 'Ann Lee'
  sources[2].drop()
  await until(() => sources.length === 4 && a.status === 'open', 'resumed again')
  assert.equal(a.self.id, id)
  await until(() => b.peers()[0].user === 'Ann Lee', 'new label seen')
  assert.equal(b.peers()[0].id, id)
  // And the session ended: no label.
  users.u1 = undefined
  sources[3].drop()
  await until(() => sources.length === 5 && a.status === 'open', 'resumed a third time')
  await until(() => b.peers()[0].user === undefined, 'label gone')
})
