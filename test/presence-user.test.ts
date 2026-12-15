// `Participant.user`: the account's display name as the transport's peer carries it (the relay's `authenticate` vouches for
// it), never read from a presence message, stable like the rest of the list.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createPresence } from '../src/presence/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import { createTransportBase } from '../src/transport/base.ts'
import { createRelay } from '../src/relay/http.ts'
import { relayTransport } from '../src/transport/relay.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import { TestEventSource, sources, until } from './relay-fixtures.ts'

const users: Record<string, string | undefined> = {}
const open: { server: ReturnType<typeof createServer>; relay: ReturnType<typeof createRelay>; transports: RelayTransport[] }[] = []
async function serve() {
  const relay = createRelay({
    authenticate: (req: IncomingMessage) => {
      const account = new URL(req.url ?? '/', 'http://x').searchParams.get('account')
      return account ? { account, user: users[account] } : null
    },
    address: () => undefined,
    heartbeatMs: 0,
  })
  const mount = relay.http('/api/gos')
  const server = createServer((req, res) => { if (!mount(req, res)) { res.statusCode = 404; res.end() } })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const ctx = { server, relay, transports: [] as RelayTransport[] }
  open.push(ctx)
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const join = (account: string, name: string) => {
    const t = relayTransport(`${origin}/api/gos?account=${account}`, { name, EventSource: TestEventSource, retryMs: 10 })
    ctx.transports.push(t)
    return t
  }
  return { join }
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
const options = { cursorHz: 1000 } as const

withCleanup('user: another screen of the account is shown with the relay\'s user', async () => {
  users.u1 = 'Ann'
  const { join } = await serve()
  const a = join('u1', 'Mac'), b = join('u1', 'Tablet'), c = join('u2', 'Other')
  const pa = createPresence({ transport: a, ...options })
  const pc = createPresence({ transport: c, ...options })
  const pb = createPresence({ transport: b, ...options })
  await until(() => pa.participants().length === 2 && pb.participants().length === 2, 'seen')
  const other = pa.participants().find((p) => !p.self)
  assert.equal(other?.name, 'Tablet')
  assert.equal(other?.user, 'Ann')
  assert.equal(pa.get(b.self.id)?.user, 'Ann')
  assert.equal('user' in pa.self, false)                       // the client's own self carries none (see the self test)
  assert.equal('user' in pc.self, false)
  assert.equal(pc.participants().length, 1)                    // other account: not in the audience
})

withCleanup('user: a bridged guest is shown with its account\'s user once both sides let each other in', async () => {
  users.u1 = 'Ann'; users.u2 = 'Bob'
  const { join } = await serve()
  const host = join('u1', 'Mac'), guest = join('u2', 'Phone')
  const ph = createPresence({ transport: host, audience: (p) => p.kind === 'own' || p.name === 'Phone', ...options })
  const pg = createPresence({ transport: guest, owner: false, trust: (p) => p.name === 'Mac', audience: (p) => p.kind === 'own' || p.name === 'Mac', ...options })
  await until(() => host.status === 'open' && guest.status === 'open', 'open')
  const offer = await host.bridge.offer()
  assert.ok(offer.ok)
  assert.equal((await guest.bridge.join(offer.ok ? offer.code : '')).ok, true)
  await until(() => host.bridge.requests().length === 1, 'request')
  assert.equal(await host.bridge.accept(host.bridge.requests()[0].id), true)
  await until(() => ph.participants().length === 2 && pg.participants().length === 2, 'bridged')
  const bob = ph.participants()[1]
  assert.deepEqual([bob.name, bob.kind, bob.user], ['Phone', 'bridge', 'Bob'])
  const ann = pg.participants()[1]
  assert.deepEqual([ann.name, ann.kind, ann.user], ['Mac', 'bridge', 'Ann'])
})

test('user: self takes transport.self.user; none without it', () => {
  const base = createTransportBase({ self: { id: 's', name: 'Self', kind: 'own', user: 'Ann' }, post: () => true })
  assert.equal(createPresence({ transport: base.transport }).self.user, 'Ann')
  const plain = createTransportBase({ self: { id: 's', name: 'Self', kind: 'own' }, post: () => true })
  assert.equal('user' in createPresence({ transport: plain.transport }).self, false)
})

test('user: absent on the in-memory transport', () => {
  const hub = createMemoryHub()
  const a = createPresence({ transport: hub.join({ id: 'a', name: 'A' }) })
  const b = createPresence({ transport: hub.join({ id: 'b', name: 'B' }) })
  assert.equal(a.participants().length, 2)
  for (const p of [...a.participants(), ...b.participants()]) assert.equal('user' in p, false, p.id)
})

const hello = (from: string, body: Record<string, unknown>) => ({ v: 1, channel: 'presence', type: 'hello', from, body: { session: 'default', name: 'Peer', ...body }, t: 1 })

test('user: a claim in a presence message is ignored (the transport\'s value or none)', () => {
  const base = createTransportBase({ self: { id: 's', name: 'Self', kind: 'own' }, post: () => true })
  const p = createPresence({ transport: base.transport })
  base.setPeers([{ id: 'p1', name: 'P1', kind: 'own', user: 'Ann' }, { id: 'p2', name: 'P2', kind: 'own' }])
  base.receive(hello('p1', { user: 'Mallory' }))
  base.receive(hello('p2', { user: 'Mallory' }))
  base.receive({ v: 1, channel: 'presence', type: 'cursor', from: 'p2', body: { c: { x: 0, y: 0 }, user: 'Mallory' }, t: 2 })
  assert.equal(p.get('p1')?.user, 'Ann')
  assert.equal('user' in (p.get('p2') ?? {}), false)
  assert.equal(p.get('p1')?.name, 'Peer')                       // the name is the screen's own word, the user is not
})

test('user: change fires when the peer\'s user appears, changes or goes; otherwise the array is the same', () => {
  const base = createTransportBase({ self: { id: 's', name: 'Self', kind: 'own' }, post: () => true })
  const p = createPresence({ transport: base.transport })
  let changes = 0
  p.on('participants', () => { changes++ })
  const peers = (user?: string) => [{ id: 'p1', name: 'P1', kind: 'own', ...(user === undefined ? {} : { user }) }]
  base.setPeers(peers())
  base.receive(hello('p1', {}))
  const first = p.participants()
  assert.equal('user' in first[1], false)
  const n = changes
  base.setPeers(peers())                                          // the same list again
  base.receive({ v: 1, channel: 'presence', type: 'cursor', from: 'p1', body: { c: { x: 1, y: 1 } }, t: 3 })
  assert.equal(p.participants(), first)
  assert.equal(changes, n)
  base.setPeers(peers('Ann'))                                     // appears
  const second = p.participants()
  assert.notEqual(second, first)
  assert.equal(second[1].user, 'Ann')
  assert.equal(changes, n + 1)
  base.setPeers(peers('Ann'))
  assert.equal(p.participants(), second)
  base.setPeers(peers('Ann Lee'))                                 // changes (a resume renewed it)
  const third = p.participants()
  assert.notEqual(third, second)
  assert.equal(third[1].user, 'Ann Lee')
  assert.equal(changes, n + 2)
  base.setPeers(peers())                                          // goes
  assert.equal('user' in p.participants()[1], false)
  assert.equal(changes, n + 3)
})
