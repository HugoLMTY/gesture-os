import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryHub } from '../src/transport/memory.ts'
import { isEnvelope, isPeer, newPeerId } from '../src/transport/types.ts'
import type { Envelope, Peer } from '../src/transport/types.ts'

test('memory hub: screens of one account see each other, and a message reaches the others only', () => {
  const hub = createMemoryHub({ now: () => 42 })
  const a = hub.join({ name: 'Mac', id: 'a' })
  const b = hub.join({ name: 'Tablet', id: 'b', meta: { width: 800 } })
  const c = hub.join({ name: 'Phone', id: 'c' })
  assert.deepEqual(a.peers().map((p) => p.id), ['b', 'c'])
  assert.deepEqual(b.peers().find((p) => p.id === 'a'), { id: 'a', name: 'Mac', kind: 'own' })
  assert.deepEqual(a.peers().find((p) => p.id === 'b'), { id: 'b', name: 'Tablet', kind: 'own', meta: { width: 800 } })

  const got: Record<string, Envelope[]> = { a: [], b: [], c: [] }
  a.on('handoff', (m) => got.a.push(m))
  b.on('handoff', (m) => got.b.push(m))
  c.on('*', (m) => got.c.push(m))
  assert.equal(a.send({ channel: 'handoff', type: 'offer', body: { n: 1 } }), true)
  assert.equal(got.a.length, 0)
  assert.deepEqual(got.b, [{ v: 1, channel: 'handoff', type: 'offer', from: 'a', body: { n: 1 }, t: 42 }])
  assert.equal(got.c.length, 1)
  assert.ok(isEnvelope(got.b[0]))

  assert.equal(a.send({ channel: 'handoff', type: 'ack', to: 'c' }), true)
  assert.equal(got.b.length, 1)
  assert.deepEqual(got.c[1], { v: 1, channel: 'handoff', type: 'ack', from: 'a', to: 'c', body: null, t: 42 })
  assert.equal(a.send({ channel: 'presence', type: 'x' }), true)
  assert.equal(got.b.length, 1)             // another channel
  assert.equal(got.c.length, 3)             // '*' takes all
})

test('memory hub: what cannot be queued returns false and never throws', () => {
  const hub = createMemoryHub({ maxBytes: 200 })
  const a = hub.join({ name: 'A', id: 'a' })
  hub.join({ name: 'B', id: 'b' })
  const loop: Record<string, unknown> = {}
  loop.self = loop
  assert.equal(a.send({ channel: 'x', type: 'y', body: loop }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', body: 'z'.repeat(500) }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'nobody' }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'a' }), false)
  assert.equal(a.send({ channel: '', type: 'y' }), false)
  assert.equal(a.send({ channel: 'x', type: 'y', to: 'b' }), true)
})

test('memory hub: peers follow joins, leaves and updates; the array is stable until it changes', () => {
  const hub = createMemoryHub()
  const a = hub.join({ name: 'A', id: 'a' })
  const seen: string[][] = []
  a.onPeers((p) => seen.push(p.map((x) => `${x.id}:${x.name}`)))
  const b = hub.join({ name: 'B', id: 'b' })
  const before = a.peers()
  assert.equal(a.peers(), before)
  b.update({ name: 'B2' })
  assert.notEqual(a.peers(), before)
  b.update({ name: 'B2' })                  // nothing changed: nobody is told
  const statuses: string[] = []
  b.onStatus((s) => statuses.push(s))
  b.close()
  assert.deepEqual(seen, [['b:B'], ['b:B2'], []])
  assert.deepEqual(statuses, ['closed'])
  assert.equal(b.status, 'closed')
  assert.equal(b.send({ channel: 'x', type: 'y' }), false)
  assert.equal(hub.size, 1)
  assert.throws(() => { hub.join({ name: 'again', id: 'a' }) })
})

test('memory hub: two accounts meet only through a bridge', () => {
  const hub = createMemoryHub()
  const mine = hub.join({ name: 'Mine', id: 'm', account: 'one' })
  const other = hub.join({ name: 'Other', id: 'o', account: 'two' })
  const got: Envelope[] = []
  other.on('handoff', (m) => got.push(m))
  assert.deepEqual(mine.peers(), [])
  assert.equal(mine.send({ channel: 'handoff', type: 'offer', to: 'o' }), false)
  hub.bridge('m', 'o')
  assert.deepEqual(mine.peers().map((p: Peer) => [p.id, p.kind]), [['o', 'bridge']])
  assert.equal(mine.send({ channel: 'handoff', type: 'offer', to: 'o' }), true)
  assert.equal(got.length, 1)
  hub.bridge('m', 'o', false)
  assert.deepEqual(other.peers(), [])
  assert.equal(mine.send({ channel: 'handoff', type: 'offer' }), true)   // to everybody reachable: nobody
  assert.equal(got.length, 1)
})

test('memory hub: manual delivery, loss, and a throwing handler does not stop the others', () => {
  let lose = false
  const hub = createMemoryHub({ manual: true, drop: () => lose })
  const a = hub.join({ name: 'A', id: 'a' })
  const b = hub.join({ name: 'B', id: 'b' })
  const got: string[] = []
  const err = console.error
  console.error = () => {}
  try {
    b.on('x', () => { throw new Error('boom') })
    b.on('x', (m) => got.push(m.type))
    a.send({ channel: 'x', type: 'one' })
    a.send({ channel: 'x', type: 'two' })
    assert.equal(hub.pending, 2)
    assert.deepEqual(got, [])
    assert.equal(hub.flush(), 2)
    assert.deepEqual(got, ['one', 'two'])
    lose = true
    a.send({ channel: 'x', type: 'three' })
    hub.flush()
    assert.deepEqual(got, ['one', 'two'])
  } finally { console.error = err }
})

test('envelope and peer checks, peer ids', () => {
  assert.equal(isEnvelope({ v: 1, channel: 'a', type: 'b', from: 'c', body: null, t: 1 }), true)
  assert.equal(isEnvelope({ v: 2, channel: 'a', type: 'b', from: 'c', body: null, t: 1 }), false)
  assert.equal(isEnvelope({ v: 1, channel: 'a', type: 'b', from: 'c', t: 1 }), false)
  assert.equal(isEnvelope({ v: 1, channel: 'a', type: 'b', from: 'c', to: '', body: 1, t: 1 }), false)
  assert.equal(isEnvelope(null), false)
  assert.equal(isPeer({ id: 'a', name: 'A', kind: 'own' }), true)
  assert.equal(isPeer({ id: 'a', name: 'A', kind: 'friend' }), false)
  assert.equal(isPeer({ id: '', name: 'A', kind: 'own' }), false)
  assert.notEqual(newPeerId(), newPeerId())
})
