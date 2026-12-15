import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

interface Ev { event: string; data: any }
/** A bare stream reader: what the server writes, as it arrives. `cut()` kills the connection from the client side. */
async function stream(url: string) {
  const ctl = new AbortController()
  const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'text/event-stream' } })
  assert.equal(res.status, 200)
  const events: Ev[] = []
  void (async () => {
    try {
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += value
        let i: number
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2)
          let event = 'message'; let data = ''
          for (const line of block.split('\n')) { if (line.startsWith('event: ')) event = line.slice(7); else if (line.startsWith('data: ')) data += line.slice(6) }
          if (data) events.push({ event, data: JSON.parse(data) })
        }
      }
    } catch { /* cut */ }
  })()
  return { events, cut: () => ctl.abort() }
}
const post = (origin: string, route: string, body: unknown, query = 'account=u1', type = 'application/json') =>
  fetch(`${origin}/api/gos/${route}?${query}`, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) })

withCleanup('relay http resume: a cut stream, then the same device: same id, resumed, and what was sent in the gap comes after hello', async () => {
  const { join, origin, relay } = await setup()
  const b = join('u1', 'B', { device: 'b' })
  const url = `${origin}/api/gos/events?account=u1&device=a&name=A`
  const first = await stream(url)
  await until(() => first.events.length === 1 && b.peers().length === 1, 'hello and peers')
  assert.equal(first.events[0].event, 'hello')
  assert.equal(first.events[0].data.resumed, false)
  assert.equal(first.events[0].data.resume, 10000)
  const id = first.events[0].data.self.id
  first.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  assert.equal(b.peers().length, 1)                                    // b notices nothing
  const seen: number[] = []
  b.onPeers(() => seen.push(1))
  // Posted by hand: the answer says it was accepted for the detached screen (no sleep to wait for it).
  const sent = (body: number, to?: string) => post(origin, 'send', { device: 'b', channel: 'x', type: 'n', body, ...(to ? { to } : {}) }).then((r) => r.json())
  assert.deepEqual(await sent(1), { ok: true, delivered: 1 })
  assert.deepEqual(await sent(2, id), { ok: true, delivered: 1 })
  assert.equal(relay.core.stats().detached, 1)
  const second = await stream(url)
  await until(() => second.events.length >= 3, 'hello and two messages')
  assert.deepEqual(second.events.map((e) => e.event), ['hello', 'message', 'message'])
  assert.equal(second.events[0].data.self.id, id)
  assert.equal(second.events[0].data.resumed, true)
  assert.deepEqual(second.events.slice(1).map((e) => e.data.body), [1, 2])
  assert.deepEqual(seen, [])
  assert.equal(relay.core.stats().detached, 0)
  second.cut()
})

withCleanup('relay http resume: with resumeMs 0 a reconnection is a new screen', async () => {
  const { join, origin, relay } = await setup({ resumeMs: 0 })
  const b = join('u1', 'B', { device: 'b' })
  const url = `${origin}/api/gos/events?account=u1&device=a&name=A`
  const first = await stream(url)
  await until(() => first.events.length === 1 && b.peers().length === 1, 'hello')
  assert.equal(first.events[0].data.resume, 0)
  first.cut()
  await until(() => b.peers().length === 0, 'gone at once')
  assert.equal(relay.core.stats().detached, 0)
  const second = await stream(url)
  await until(() => second.events.length === 1, 'hello')
  assert.equal(second.events[0].data.resumed, false)
  assert.notEqual(second.events[0].data.self.id, first.events[0].data.self.id)
  second.cut()
})

withCleanup('relay http resume: after the grace period nobody is waited for: the others are told without a heartbeat', async () => {
  const { join, origin, relay } = await setup({ resumeMs: 120, heartbeatMs: 0 })
  const b = join('u1', 'B', { device: 'b' })
  const first = await stream(`${origin}/api/gos/events?account=u1&device=a&name=A`)
  await until(() => b.peers().length === 1, 'peers')
  first.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  assert.equal(b.peers().length, 1)
  await until(() => b.peers().length === 0, 'dropped after the grace period')
  assert.equal(relay.core.stats().devices, 1)
})

withCleanup('relay http leave: it ends the screen at once, attached or detached, and is idempotent', async () => {
  const { join, origin, relay } = await setup()
  const b = join('u1', 'B', { device: 'b' })
  const url = `${origin}/api/gos/events?account=u1&device=a&name=A`
  const first = await stream(url)
  await until(() => first.events.length === 1 && b.peers().length === 1, 'hello')
  const r = await post(origin, 'leave', { device: 'a' })
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { ok: true })
  await until(() => b.peers().length === 0, 'gone at once')
  assert.equal(relay.core.stats().devices, 1)
  assert.equal(relay.core.stats().detached, 0)
  assert.equal((await post(origin, 'leave', { device: 'a' })).status, 200)         // again: nothing to do
  assert.equal((await post(origin, 'leave', { device: 'never-there' })).status, 200)
  // A detached one too.
  const second = await stream(url)
  await until(() => second.events.length === 1 && b.peers().length === 1, 'hello again')
  second.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  await post(origin, 'leave', { device: 'a' })
  assert.equal(relay.core.stats().detached, 0)
  await until(() => b.peers().length === 0, 'gone')
})

withCleanup('relay http leave: it is authenticated, shaped like the other posts, and a stale one is ignored', async () => {
  const { origin, relay } = await setup()
  const url = `${origin}/api/gos/events?account=u1&device=a&name=A`
  const s = await stream(url)
  await until(() => s.events.length === 1, 'hello')
  const id = s.events[0].data.self.id
  assert.equal((await fetch(`${origin}/api/gos/leave`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"device":"a"}' })).status, 401)
  assert.equal((await fetch(`${origin}/api/gos/leave?account=u1`)).status, 405)
  assert.equal((await post(origin, 'leave', { device: 'a' }, 'account=u1', 'text/plain')).status, 415)
  assert.equal((await post(origin, 'leave', {}, 'account=u1')).status, 400)
  assert.equal((await post(origin, 'leave', { device: 'a' }, 'account=u2')).status, 200)      // another account: another device, nothing there
  assert.equal(relay.core.stats().devices, 1)
  assert.equal((await post(origin, 'leave', { device: 'a', id: 'an-earlier-page' })).status, 200)
  assert.equal(relay.core.stats().devices, 1)                                                 // a late leave of an earlier page: ignored
  await post(origin, 'leave', { device: 'a', id })
  assert.equal(relay.core.stats().devices, 0)
  s.cut()
})

withCleanup('relay http resume: a second stream with `resume=<id>` takes over one the relay still holds: same id, old response ended', async () => {
  const { join, origin, relay } = await setup()
  const b = join('u1', 'B', { device: 'b' })
  const x = join('u2', 'X')
  const url = `${origin}/api/gos/events?account=u1&device=a&name=A`
  const first = await stream(url)
  await until(() => first.events.length === 1 && b.peers().length === 1 && x.status === 'open', 'hello')
  const id = first.events[0].data.self.id
  const o = await post(origin, 'bridge/offer', { device: 'a' }).then((r) => r.json())
  assert.equal((await x.bridge.join(o.code)).ok, true)
  await until(() => first.events.some((e) => e.event === 'bridge' && e.data.type === 'request'), 'request')
  const reqId = first.events.find((e) => e.event === 'bridge' && e.data.type === 'request')!.data.id
  assert.equal((await post(origin, 'bridge/accept', { device: 'a', id: reqId }).then((r) => r.json())).ok, true)
  await until(() => x.bridge.open().length === 1, 'bridged')
  const lists = b.peers()
  // The old stream is NOT cut: the relay believes it attached.
  const second = await stream(`${url}&resume=${id}`)
  await until(() => second.events.length >= 1, 'second hello')
  assert.equal(second.events[0].data.resumed, true)
  assert.equal(second.events[0].data.self.id, id)
  assert.deepEqual(second.events[0].data.peers.map((p: { id: string }) => p.id).sort(), [b.self.id, x.self.id].sort())
  await until(() => first.events.some((e) => e.event === 'closed'), 'old response told')
  assert.equal(first.events.at(-1)?.data.reason, 'resumed')
  assert.equal(relay.core.stats().devices, 3)
  assert.equal(b.peers(), lists)                                                   // b noticed nothing
  // A message and the bridge reach the new stream (and only it).
  const n = first.events.length
  assert.equal((await post(origin, 'send', { device: 'b', channel: 'x', type: 'n', body: 7 }).then((r) => r.json())).ok, true)
  assert.equal(x.send({ channel: 'x', type: 'n', to: id, body: 8 }), true)
  await until(() => second.events.filter((e) => e.event === 'message').length === 2, 'messages on the new stream')
  assert.deepEqual(second.events.filter((e) => e.event === 'message').map((e) => e.data.body).sort(), [7, 8])
  assert.equal(first.events.length, n)
  second.cut()
  first.cut()
})

withCleanup('relay http resume: no `resume`, a wrong one, or an overlong or malformed one on an attached stream is a replace', async () => {
  const { origin, relay } = await setup()
  const url = `${origin}/api/gos/events?account=u1&device=a&name=A`
  let current = await stream(url)
  await until(() => current.events.length === 1, 'hello')
  const all = [current]
  for (const bad of ['', 'nope', 'a'.repeat(5000), '%00%ff', '../../x', `${current.events[0].data.self.id}%20x`, 'a&resume=b']) {
    const prev = current
    const prevId = prev.events[0].data.self.id
    current = await stream(`${url}&resume=${bad}`)
    all.push(current)
    await until(() => current.events.length === 1 && prev.events.some((e) => e.event === 'closed'), `hello after resume=${bad.slice(0, 20)}`)
    assert.equal(prev.events.at(-1)?.data.reason, 'replaced')
    assert.equal(current.events[0].data.resumed, false)
    assert.notEqual(current.events[0].data.self.id, prevId)
  }
  // The right id of a stream that is gone is no longer one either.
  const stale = all[0].events[0].data.self.id
  const again = await stream(`${url}&resume=${stale}`)
  await until(() => again.events.length === 1, 'hello')
  assert.equal(again.events[0].data.resumed, false)
  assert.equal(relay.core.stats().devices, 1)
  for (const s of [...all, again]) s.cut()
})

withCleanup('relay http resume: the peer id of another account or device changes nothing; resumeMs 0 ignores it', async () => {
  const { origin, relay } = await setup()
  const a = await stream(`${origin}/api/gos/events?account=u1&device=a&name=A`)
  await until(() => a.events.length === 1, 'hello')
  const id = a.events[0].data.self.id
  const other = await stream(`${origin}/api/gos/events?account=u2&device=a&name=A&resume=${id}`)
  const sibling = await stream(`${origin}/api/gos/events?account=u1&device=z&name=Z&resume=${id}`)
  await until(() => other.events.length === 1 && sibling.events.length === 1, 'hellos')
  assert.equal(other.events[0].data.resumed, false)
  assert.equal(sibling.events[0].data.resumed, false)
  assert.ok(!a.events.some((e) => e.event === 'closed'))
  assert.equal(relay.core.stats().devices, 3)
  for (const s of [a, other, sibling]) s.cut()
  await teardown()
  const { origin: o2 } = await setup({ resumeMs: 0 })
  const first = await stream(`${o2}/api/gos/events?account=u1&device=a&name=A`)
  await until(() => first.events.length === 1, 'hello')
  const second = await stream(`${o2}/api/gos/events?account=u1&device=a&name=A&resume=${first.events[0].data.self.id}`)
  await until(() => second.events.length === 1, 'hello 2')
  assert.equal(second.events[0].data.resumed, false)
  assert.equal(first.events.at(-1)?.data.reason, 'replaced')
  first.cut(); second.cut()
})
