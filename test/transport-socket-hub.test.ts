// The pure hub, driven by hand with fake sockets: rooms, a full room, bad input, the rate limit, departures, the sender's id.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSocketHub, SOCKET_CLOSE, SOCKET_PROTOCOL } from '../src/transport/index.ts'
import { FakeSocket, createWorld, settle } from './socket-fixtures.ts'

/** A raw screen: a server-side socket given to the hub, and what the hub sent to it, parsed. */
function raw(hub: ReturnType<typeof createSocketHub>, room?: string) {
  const server = new FakeSocket(), client = new FakeSocket()
  server.other = client; client.other = server
  server.readyState = 1; client.readyState = 1
  const remove = hub.accept(server, room === undefined ? undefined : { room })
  const got = () => client.sent
  const inbox: any[] = []
  client.addEventListener('message', (e) => inbox.push(JSON.parse(e.data)))
  const say = (m: unknown) => client.send(typeof m === 'string' ? m : JSON.stringify(m))
  const hello = (extra: Record<string, unknown> = {}) => say({ gos: 1, k: 'hello', name: 'n', ...extra })
  const kinds = () => inbox.map((m) => m.k)
  return { server, client, remove, inbox, say, hello, got, kinds, id: () => inbox.find((m) => m.k === 'welcome')?.self.id as string }
}
const env = (o: Record<string, unknown> = {}) => ({ gos: 1, k: 'env', env: { v: 1, channel: 'app:x', type: 't', from: 'forged', body: 1, t: 1, ...o } })

test('hub: a socket joins at its hello and gets a welcome with its id, the peers and the limit; nothing before', () => {
  const hub = createSocketHub({ maxBytes: 5000 })
  const a = raw(hub)
  assert.deepEqual(hub.rooms(), [])
  a.say(env())                                        // before hello: ignored
  assert.equal(a.inbox.length, 0)
  a.hello({ name: 'A', meta: { k: 1 } })
  assert.equal(a.inbox[0].k, 'welcome')
  assert.deepEqual(a.inbox[0].self, { id: a.id(), name: 'A', kind: 'own', meta: { k: 1 } })
  assert.equal(a.inbox[0].maxBytes, 5000)
  assert.equal(a.inbox[0].gos, SOCKET_PROTOCOL)
  const b = raw(hub); b.hello({ name: 'B' })
  assert.deepEqual(b.inbox[0].peers.map((p: any) => p.name).sort(), ['A', 'B'])
  assert.deepEqual(a.kinds(), ['welcome', 'peers'])
  assert.deepEqual(hub.rooms(), [{ room: 'default', peers: 2 }])
  a.hello({ name: 'again' })                          // a second hello changes nothing
  assert.deepEqual(a.kinds(), ['welcome', 'peers'])
})

test('hub: rooms are separate; the server\'s room beats the client\'s; a bad room name is refused', () => {
  const hub = createSocketHub()
  const a = raw(hub), b = raw(hub), c = raw(hub, 'kitchen'), d = raw(hub)
  a.hello({ room: 'salon' }); b.hello({ room: 'salon' }); c.hello({ room: 'salon' }); d.hello({ room: 'bad room!' })
  assert.deepEqual(hub.rooms(), [{ room: 'kitchen', peers: 1 }, { room: 'salon', peers: 2 }])
  assert.deepEqual(d.inbox, [{ gos: 1, k: 'refused', reason: 'bad-room' }])     // told, then closed: it is not left waiting for a welcome
  assert.equal(d.server.closedWith?.code, 1008)
  const e = raw(hub, 'kitchen'); e.hello({ room: 'bad room!' })                  // the server chose: the client's bad name is not read
  assert.deepEqual(hub.rooms(), [{ room: 'kitchen', peers: 2 }, { room: 'salon', peers: 2 }])
  a.say(env()); assert.equal(c.inbox.filter((m) => m.k === 'env').length, 0)
  assert.equal(b.inbox.filter((m) => m.k === 'env').length, 1)
  // a wrong room chosen by the server closes that socket, it does not fall back
  const s = new FakeSocket(); s.readyState = 1
  hub.accept(s, { room: 'no good' })
  assert.equal(s.closedWith?.code, 1008)
})

test('hub: a full room refuses the newcomer with the documented code, the others are not disturbed', () => {
  const hub = createSocketHub({ maxPeers: 2 })
  const a = raw(hub), b = raw(hub), c = raw(hub)
  a.hello(); b.hello()
  const before = a.inbox.length
  c.hello()
  assert.equal(c.server.closedWith?.code, SOCKET_CLOSE.roomFull)
  assert.equal(SOCKET_CLOSE.roomFull, 4001)
  assert.equal(c.inbox[0].k, 'refused')
  assert.equal(a.inbox.length, before)
  assert.deepEqual(hub.rooms(), [{ room: 'default', peers: 2 }])
  b.client.close()                                    // a place frees up
  const d = raw(hub); d.hello()
  assert.equal(d.inbox[0].k, 'welcome')
  // another room is not full
  const e = raw(hub); e.hello({ room: 'other' }); assert.equal(e.inbox[0].k, 'welcome')
})

test('hub: bad input is ignored, never thrown, never closes the socket', () => {
  const hub = createSocketHub({ maxBytes: 300 })
  const a = raw(hub), b = raw(hub); a.hello(); b.hello()
  const n = b.inbox.length
  const bad: unknown[] = [
    'not json', '[]', '"x"', 'null', '{}', { gos: 2, k: 'env' }, { gos: 1 }, { gos: 1, k: 'nope' },
    { gos: 1, k: 'env' }, { gos: 1, k: 'env', env: null }, { gos: 1, k: 'env', env: [] },
    env({ channel: '' }), env({ channel: 3 }), env({ type: '' }), env({ t: 'now' }), env({ t: null }),
    { gos: 1, k: 'env', env: { v: 1, channel: 'x', type: 'y', t: 1 } },              // no body
    env({ to: '' }), env({ to: 3 }), env({ to: [] }), env({ to: [a.id()] }), env({ to: a.id() }), env({ to: [3] }),
    env({ body: 'z'.repeat(400) }),                                                  // over maxBytes
  ]
  for (const m of bad) a.say(m as never)
  a.client.send(Buffer.from('binary') as unknown as string)
  a.client.other!.fire('message', { data: 42 })
  a.client.other!.fire('message', undefined)
  assert.equal(b.inbox.length, n)
  assert.equal(a.server.readyState, 1)
  a.say(env({ body: { ok: true } }))                   // still works
  assert.equal(b.inbox.length, n + 1)
})

test('hub: `from` is always the sender\'s id as the hub knows it, and `to` is the recipient\'s own', () => {
  const hub = createSocketHub()
  const a = raw(hub), b = raw(hub), c = raw(hub); a.hello(); b.hello(); c.hello()
  a.say(env({ from: b.id(), to: [b.id(), c.id(), 'ghost'], extra: 'x' }))
  const gb = b.inbox.find((m) => m.k === 'env').env, gc = c.inbox.find((m) => m.k === 'env').env
  assert.deepEqual(gb, { v: 1, channel: 'app:x', type: 't', from: a.id(), to: b.id(), body: 1, t: 1 })
  assert.equal(gc.to, c.id())
  assert.equal(gb.from, a.id())
  assert.equal(a.inbox.filter((m) => m.k === 'env').length, 0)
  // a target outside the room (even a real id of another room) gets nothing
  const o = raw(hub); o.hello({ room: 'other' })
  a.say(env({ to: o.id() }))
  assert.equal(o.inbox.filter((m) => m.k === 'env').length, 0)
})

test('hub: the rate limit ignores what is over it and recovers with time, without closing', () => {
  const w = createWorld({ rate: { messages: 5, perMs: 1000 } })
  const hub = w.hub
  const a = raw(hub), b = raw(hub)
  a.hello(); b.hello()                                 // 1 token each
  const sent = () => b.inbox.filter((m) => m.k === 'env').length
  for (let i = 0; i < 20; i++) a.say(env({ body: i }))
  assert.equal(sent(), 4)                              // 5 tokens, one spent on the hello
  assert.equal(a.server.readyState, 1)
  w.clock.advance(200)                                 // 1 token comes back
  a.say(env()); a.say(env())
  assert.equal(sent(), 5)
  w.clock.advance(10_000)                              // never above the burst
  for (let i = 0; i < 20; i++) a.say(env())
  assert.equal(sent(), 10)
  // without a limit nothing is dropped
  const free = createSocketHub()
  const x = raw(free), y = raw(free); x.hello(); y.hello()
  for (let i = 0; i < 500; i++) x.say(env())
  assert.equal(y.inbox.filter((m) => m.k === 'env').length, 500)
})

test('hub: a departure is announced, by close, error, bye, the returned function and update', () => {
  const hub = createSocketHub()
  const a = raw(hub), b = raw(hub), c = raw(hub), d = raw(hub), e = raw(hub)
  for (const r of [a, b, c, d, e]) r.hello({ name: 'p' })
  const names = () => a.inbox.filter((m) => m.k === 'peers').at(-1).peers.length
  assert.equal(names(), 5)
  b.client.close(); assert.equal(names(), 4)
  c.server.fire('error'); assert.equal(names(), 3)
  d.say({ gos: 1, k: 'bye' }); assert.equal(names(), 2); assert.equal(d.server.closedWith?.code, 1000)
  e.remove(); assert.equal(names(), 1); assert.equal(e.server.closedWith?.code, 1000)
  assert.deepEqual(hub.rooms(), [{ room: 'default', peers: 1 }])
  const f = raw(hub); f.hello({ name: 'F' })
  f.say({ gos: 1, k: 'update', name: 'G', meta: { x: 1 } })
  assert.deepEqual(a.inbox.filter((m) => m.k === 'peers').at(-1).peers.find((p: any) => p.id === f.id()), { id: f.id(), name: 'G', kind: 'own', meta: { x: 1 } })
  const count = a.inbox.length
  f.say({ gos: 1, k: 'update', name: 'G', meta: { x: 1 } })           // no change: nobody is told
  assert.equal(a.inbox.length, count)
  a.client.close()
  assert.deepEqual(hub.rooms(), [{ room: 'default', peers: 1 }])
  f.client.close()
  assert.deepEqual(hub.rooms(), [])
})

test('hub: a name is cut, an oversize meta dropped, a client cannot claim kind or id', () => {
  const hub = createSocketHub()
  const a = raw(hub)
  a.hello({ name: 'x'.repeat(500), meta: { big: 'y'.repeat(5000) }, id: 'mine', kind: 'bridge' })
  const self = a.inbox[0].self
  assert.equal(self.name.length, 80); assert.equal(self.meta, undefined); assert.equal(self.kind, 'own'); assert.notEqual(self.id, 'mine')
})

test('hub: a hello of another protocol version is refused with the documented code', () => {
  const hub = createSocketHub()
  const a = raw(hub)
  a.say({ gos: 2, k: 'hello' })
  assert.equal(a.server.closedWith?.code, SOCKET_CLOSE.unsupported)
  assert.equal(SOCKET_CLOSE.unsupported, 4003)
  assert.deepEqual(hub.rooms(), [])
})

test('hub: close() closes every socket, refuses new ones; accept() of a dead socket is harmless; a throwing send does not stop the others', () => {
  const hub = createSocketHub()
  const a = raw(hub), b = raw(hub), c = raw(hub); a.hello(); b.hello(); c.hello()
  b.server.send = () => { throw new Error('boom') }
  const err = console.error; console.error = () => {}
  try { a.say(env()) } finally { console.error = err }
  assert.equal(c.inbox.filter((m) => m.k === 'env').length, 1)
  hub.close()
  assert.equal(a.server.closedWith?.code, SOCKET_CLOSE.hubClosed)
  assert.equal(SOCKET_CLOSE.hubClosed, 4002)
  assert.deepEqual(hub.rooms(), [])
  const late = raw(hub); assert.equal(late.server.closedWith?.code, SOCKET_CLOSE.hubClosed)
  hub.close()
  const dead = new FakeSocket()                        // readyState 0: never opened
  assert.doesNotThrow(() => createSocketHub().accept(dead)())
})

test('hub: a socket too far behind (bufferedAmount) is skipped, the others are served', () => {
  const hub = createSocketHub({ maxBuffered: 1000 })
  const a = raw(hub), b = raw(hub), c = raw(hub); a.hello(); b.hello(); c.hello()
  b.server.bufferedAmount = 5000
  a.say(env()); assert.equal(b.inbox.filter((m) => m.k === 'env').length, 0); assert.equal(c.inbox.filter((m) => m.k === 'env').length, 1)
  const d = raw(hub); d.hello()                        // who is there still reaches the socket that is behind
  assert.equal(b.inbox.filter((m) => m.k === 'peers').pop().peers.length, 4)
  b.server.bufferedAmount = 0
  a.say(env()); assert.equal(b.inbox.filter((m) => m.k === 'env').length, 1)
})

test('hub: an update changes only what it gives; a field that is not usable leaves the current one', () => {
  const hub = createSocketHub()
  const a = raw(hub), b = raw(hub); a.hello({ name: 'A', meta: { w: 1 } }); b.hello()
  const seen = () => b.inbox.filter((m) => m.k === 'peers').pop().peers.find((p: any) => p.id === a.id())
  a.say({ gos: 1, k: 'update', meta: { w: 2 } })
  assert.deepEqual(seen(), { id: a.id(), name: 'A', kind: 'own', meta: { w: 2 } })
  a.say({ gos: 1, k: 'update', name: 'A2' })
  assert.deepEqual(seen(), { id: a.id(), name: 'A2', kind: 'own', meta: { w: 2 } })
  const before = b.inbox.length
  a.say({ gos: 1, k: 'update', name: 7, meta: { big: 'y'.repeat(5000) } })
  a.say({ gos: 1, k: 'update', meta: 'text', id: 'mine', kind: 'bridge' })
  assert.equal(b.inbox.length, before)                 // nothing changed: nobody is told
  assert.deepEqual(seen(), { id: a.id(), name: 'A2', kind: 'own', meta: { w: 2 } })
})

test('hub: the limit is the envelope\'s, as the client measures it: what send() accepts is relayed, what is longer is not', async () => {
  const w = createWorld({ maxBytes: 400 })
  const a = w.client(), b = w.client()
  await settle()
  assert.equal(a.maxBytes, 400)
  const got: number[] = []
  b.on('app:x', (m) => got.push((m.body as string).length))
  const room = (n: number) => JSON.stringify({ v: 1, channel: 'app:x', type: 't', from: a.self.id, body: 'z'.repeat(n), t: w.clock.now() }).length
  let n = 200
  while (room(n) < 400) n++                            // the longest body whose envelope is exactly 400 characters (the fake clock does not move)
  assert.equal(room(n), 400)
  assert.equal(a.send({ channel: 'app:x', type: 't', body: 'z'.repeat(n) }), true)
  assert.equal(a.send({ channel: 'app:x', type: 't', body: 'z'.repeat(n + 1) }), false)
  assert.deepEqual(got, [n])
  // a raw client that goes over the limit plus the wrapper is ignored, and stays
  const r = raw(w.hub); r.hello()
  r.say(env({ body: 'z'.repeat(500) }))
  assert.equal(b.status, 'open'); assert.deepEqual(got, [n])
  assert.equal(r.server.closedWith, undefined)
  a.close(); b.close()
})
