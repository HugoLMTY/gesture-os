import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPresence } from '../src/presence/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import type { Envelope, Transport } from '../src/transport/types.ts'

/** A transport whose status and peers a test drives, as a relay client does around a lost stream. */
function drivable() {
  const hub = createMemoryHub()
  const inner = hub.join({ name: 'a', id: 'a' })
  hub.join({ name: 'b', id: 'b' })
  let status: Transport['status'] = 'open'
  let listed = true
  const fns = new Set<(s: Transport['status']) => void>()
  const sent: Envelope[] = []
  const t: Transport = {
    ...inner, get self() { return inner.self }, get status() { return status }, peers: () => (listed ? inner.peers() : []),
    onStatus: (f) => { fns.add(f); return () => { fns.delete(f) } },
    send: (m) => { if (m.channel === 'presence') sent.push({ v: 1, channel: m.channel, type: m.type, from: 'a', body: m.body, t: 0 }); return inner.send(m) },
    on: (c, f) => inner.on(c, f), onPeers: (f) => inner.onPeers(f), update: (p) => inner.update(p), close: () => inner.close(),
  }
  const set = (s: Transport['status'], peers = true) => { status = s; listed = peers; for (const f of fns) f(s) }
  return { t, set, sent }
}

test('presence: a resumed connection (connecting with the peers listed, then open on the same id) sends no second hello', () => {
  const { t, set, sent } = drivable()
  const p = createPresence({ transport: t })
  const hellos = () => sent.filter((e) => e.type === 'hello').length
  const before = hellos()
  set('connecting', true)
  set('open', true)
  assert.equal(hellos(), before)
  p.destroy()
})

test('presence: a connection that lost its peers says hello again when it is open', () => {
  const { t, set, sent } = drivable()
  const p = createPresence({ transport: t })
  const before = sent.filter((e) => e.type === 'hello').length
  set('connecting', false)
  set('open', true)
  assert.equal(sent.filter((e) => e.type === 'hello').length, before + 1)
  p.destroy()
})
