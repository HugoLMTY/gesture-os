import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createRelay } from '../src/relay/http.ts'
import { createRelayCore } from '../src/relay/core.ts'
import type { Relay } from '../src/relay/http.ts'
import { relayTransport } from '../src/transport/relay.ts'
import type { EventSourceLike } from '../src/transport/relay.ts'
import type { Transport } from '../src/transport/types.ts'

// A minimal EventSource on top of fetch streaming (Node 22 has none without a flag). No reconnection of its own:
// the transport owns it. `drop()` simulates a network cut.
const sources: TestEventSource[] = []
class TestEventSource implements EventSourceLike {
  onerror: ((ev: unknown) => void) | null = null
  status = 0
  private fns = new Map<string, ((ev: { data?: string }) => void)[]>()
  private abort = new AbortController()
  private done = false
  constructor(url: string) {
    sources.push(this)
    void this.run(url)
  }
  addEventListener(type: string, fn: (ev: { data?: string }) => void): void { this.fns.set(type, [...(this.fns.get(type) ?? []), fn]) }
  close(): void { this.done = true; this.abort.abort() }
  drop(): void { this.abort.abort(); this.fail() }
  private fail(): void { if (!this.done) { this.done = true; this.onerror?.({}) } }
  private async run(url: string): Promise<void> {
    try {
      const res = await fetch(url, { signal: this.abort.signal, headers: { Accept: 'text/event-stream' } })
      this.status = res.status
      if (res.status !== 200 || !res.body) { await res.body?.cancel(); this.fail(); return }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += value
        let i: number
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i)
          buf = buf.slice(i + 2)
          let type = 'message'
          const data: string[] = []
          for (const line of block.split('\n')) {
            if (line.startsWith('event: ')) type = line.slice(7)
            else if (line.startsWith('data: ')) data.push(line.slice(6))
          }
          if (data.length === 0 || this.done) continue
          for (const fn of this.fns.get(type) ?? []) fn({ data: data.join('\n') })
        }
      }
      this.fail()
    } catch { this.fail() }
  }
}

const Who = (req: IncomingMessage) => {
  const u = new URL(req.url ?? '/', 'http://x')
  const account = u.searchParams.get('account') ?? req.headers['x-account']
  return typeof account === 'string' && account !== '' ? { account } : null
}

const open: { server: Server; relay: Relay; transports: Transport[] }[] = []
async function setup(opts: { maxBytes?: number; rate?: { messages: number; perMs: number }; heartbeatMs?: number } = {}) {
  const core = opts.rate ? createRelayCore({ rate: opts.rate, maxBytes: opts.maxBytes }) : undefined
  const relay = createRelay({ authenticate: Who, core, maxBytes: opts.maxBytes, heartbeatMs: opts.heartbeatMs })
  const mount = relay.http('/api/gos')
  const server = createServer((req, res) => { if (!mount(req, res)) { res.statusCode = 404; res.end('other') } })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const ctx = { server, relay, transports: [] as Transport[] }
  open.push(ctx)
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const join = (account: string, name: string, extra: Record<string, unknown> = {}): Transport => {
    const t = relayTransport(`${origin}/api/gos?account=${account}`, { name, EventSource: TestEventSource, retryMs: 10, ...extra })
    ctx.transports.push(t)
    return t
  }
  return { ...ctx, origin, join }
}
async function teardown() {
  for (const c of open.splice(0)) {
    for (const t of c.transports) t.close()
    c.relay.close()
    c.server.closeAllConnections()
    await new Promise((r) => c.server.close(r))
  }
  sources.length = 0
}
const until = async (cond: () => boolean, what: string, ms = 3000) => {
  const end = Date.now() + ms
  while (!cond()) {
    if (Date.now() > end) assert.fail(`timeout: ${what}`)
    await new Promise((r) => setTimeout(r, 4))
  }
}
const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

withCleanup('relay http: two devices of one account see each other and exchange messages', async () => {
  const { join } = await setup()
  const a = join('u1', 'Mac', { meta: { w: 1 } })
  const b = join('u1', 'Phone')
  assert.equal(a.status, 'connecting')
  await until(() => a.status === 'open' && b.status === 'open' && a.peers().length === 1 && b.peers().length === 1, 'peers')
  assert.deepEqual(a.peers().map((p) => [p.name, p.kind]), [['Phone', 'own']])
  assert.equal(a.peers()[0].id, b.self.id)
  assert.deepEqual(b.peers()[0].meta, { w: 1 })
  const got: unknown[] = []
  b.on('handoff', (m) => got.push(m))
  assert.equal(a.send({ channel: 'handoff', type: 'offer', body: { n: 1 } }), true)
  await until(() => got.length === 1, 'message')
  assert.deepEqual({ ...(got[0] as object) }, { v: 1, channel: 'handoff', type: 'offer', body: { n: 1 }, from: a.self.id, t: (got[0] as { t: number }).t })
  const back: unknown[] = []
  a.on('*', (m) => back.push(m))
  b.send({ channel: 'app:x', type: 'hi', to: a.self.id })
  await until(() => back.length === 1, 'directed message')
})

withCleanup('relay http: two accounts do not see each other', async () => {
  const { join } = await setup()
  const a = join('u1', 'A')
  const b = join('u2', 'B')
  const a2 = join('u1', 'A2')
  await until(() => a.peers().length === 1 && a2.status === 'open' && b.status === 'open', 'open')
  const got: unknown[] = []
  b.on('*', (m) => got.push(m))
  a.send({ channel: 'x', type: 'y' })
  await new Promise((r) => setTimeout(r, 60))
  assert.equal(got.length, 0)
  assert.deepEqual(b.peers(), [])
})

withCleanup('relay http: the stream drops, the transport reconnects, and peers come back', async () => {
  const { join } = await setup()
  const a = join('u1', 'A')
  const b = join('u1', 'B')
  await until(() => a.peers().length === 1, 'peers')
  const statuses: string[] = []
  a.onStatus((s) => statuses.push(s))
  const oldId = a.self.id
  sources[0].drop()
  assert.equal(a.status, 'connecting')
  assert.deepEqual(a.peers(), [])
  await until(() => a.status === 'open' && a.peers().length === 1 && b.peers().length === 1, 'reconnected')
  assert.deepEqual(statuses, ['connecting', 'open'])
  assert.notEqual(a.self.id, oldId)                                   // a new connection, a new opaque id
  assert.equal(b.peers()[0].id, a.self.id)
  const got: unknown[] = []
  b.on('x', (m) => got.push(m))
  a.send({ channel: 'x', type: 'y' })
  await until(() => got.length === 1, 'message after reconnection')
})

withCleanup('relay http: messages sent while connecting are queued, in order, and bounded', async () => {
  const { join } = await setup()
  const b = join('u1', 'B')
  await until(() => b.status === 'open', 'b open')
  const got: number[] = []
  b.on('q', (m) => got.push((m.body as { n: number }).n))
  const a = join('u1', 'A')
  assert.equal(a.status, 'connecting')
  const results = Array.from({ length: 66 }, (_, n) => a.send({ channel: 'q', type: 'n', body: { n } }))
  assert.equal(results.filter(Boolean).length, 64)
  assert.deepEqual(results.slice(64), [false, false])
  await until(() => got.length === 64, 'flushed')
  assert.deepEqual(got, Array.from({ length: 64 }, (_, n) => n))
})

withCleanup('relay http: no authentication is a 401, on the stream and on the posts', async () => {
  const { join, origin, transports } = await setup()
  const res = await fetch(`${origin}/api/gos/events?device=d`)
  assert.equal(res.status, 401)
  assert.deepEqual(await res.json(), { ok: false, reason: 'unauthorized' })
  const post = await fetch(`${origin}/api/gos/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  assert.equal(post.status, 401)
  const t = relayTransport(`${origin}/api/gos`, { EventSource: TestEventSource, retryMs: 5 })
  transports.push(t)
  await until(() => sources.length >= 2 && sources[0].status === 401, 'refused')
  assert.equal(t.status, 'connecting')
  join('u1', 'ok')
})

withCleanup('relay http: other URLs go to next, wrong methods are 405, unknown routes 404', async () => {
  const { relay, origin } = await setup()
  let nexted = 0
  const mount = relay.http('/api/gos')
  assert.equal(mount({ url: '/elsewhere' } as IncomingMessage, {} as never, () => { nexted++ }), false)
  assert.equal(mount({ url: '/api/gosx/events' } as IncomingMessage, {} as never, () => { nexted++ }), false)
  assert.equal(nexted, 2)
  assert.equal((await fetch(`${origin}/other`)).status, 404)
  assert.equal((await fetch(`${origin}/api/gos/events?account=u&device=d`, { method: 'POST' })).status, 405)
  assert.equal((await fetch(`${origin}/api/gos/send?account=u`)).status, 405)
  assert.equal((await fetch(`${origin}/api/gos/nothing?account=u`)).status, 404)
})

withCleanup('relay http: a send needs an open stream, a JSON body and a JSON content type', async () => {
  const { join, origin } = await setup()
  const post = (body: string, type = 'application/json', query = 'account=u1') =>
    fetch(`${origin}/api/gos/send?${query}`, { method: 'POST', headers: { 'Content-Type': type }, body })
  const noStream = await post(JSON.stringify({ device: 'ghost', channel: 'x', type: 'y' }))
  assert.equal(noStream.status, 409)
  assert.equal((await post('{nope')).status, 400)
  assert.equal((await post('[]')).status, 400)
  assert.equal((await post('{}', 'text/plain')).status, 415)
  const t = join('u1', 'A', { device: 'dev' })
  await until(() => t.status === 'open', 'open')
  const ok = await post(JSON.stringify({ device: 'dev', channel: 'x', type: 'y' }))
  assert.deepEqual(await ok.json(), { ok: true, delivered: 0 })
  const bad = await post(JSON.stringify({ device: 'dev', channel: '', type: 'y' }))
  assert.equal(bad.status, 400)
  assert.deepEqual(await bad.json(), { ok: false, reason: 'invalid' })
  const lost = await post(JSON.stringify({ device: 'dev', channel: 'x', type: 'y', to: 'nobody' }))
  assert.equal(lost.status, 404)
  // The same device id under another account is another device, with no stream.
  assert.equal((await post(JSON.stringify({ device: 'dev', channel: 'x', type: 'y' }), 'application/json', 'account=u2')).status, 409)
})

withCleanup('relay http: an oversize body is refused while it is read (413)', async () => {
  const { join, origin } = await setup({ maxBytes: 1000 })
  const t = join('u1', 'A', { device: 'dev' })
  await until(() => t.status === 'open', 'open')
  const big = await fetch(`${origin}/api/gos/send?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: 'dev', channel: 'x', type: 'y', body: 'z'.repeat(20000) }) })
  assert.equal(big.status, 413)
  // Just over the message size, under the read limit: the core refuses it.
  const medium = await fetch(`${origin}/api/gos/send?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: 'dev', channel: 'x', type: 'y', body: 'z'.repeat(1100) }) })
  assert.equal(medium.status, 413)
  assert.deepEqual(await medium.json(), { ok: false, reason: 'too-big' })
  // Chunked, without a declared length: still stopped while reading.
  const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"device":"dev","body":"' + 'z'.repeat(20000))); c.enqueue(new TextEncoder().encode('"}')); c.close() } })
  const chunked = await fetch(`${origin}/api/gos/send?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: stream, duplex: 'half' } as RequestInit)
  assert.equal(chunked.status, 413)
  assert.equal(t.send({ channel: 'x', type: 'y' }), true)             // the stream is unharmed
})

withCleanup('relay http: the rate limit refuses with 429', async () => {
  const { join, origin } = await setup({ rate: { messages: 3, perMs: 60000 } })
  const t = join('u1', 'A', { device: 'dev' })
  await until(() => t.status === 'open', 'open')
  const codes: number[] = []
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${origin}/api/gos/send?account=u1`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: 'dev', channel: 'x', type: 'y' }) })
    codes.push(r.status)
    if (i === 4) assert.deepEqual(await r.json(), { ok: false, reason: 'rate' })
  }
  assert.deepEqual(codes, [200, 200, 200, 429, 429])
})

withCleanup('relay http: a device that connects again replaces the first, which stops (fixed id)', async () => {
  const { join, relay } = await setup()
  const first = join('u1', 'Phone', { device: 'phone' })
  await until(() => first.status === 'open', 'first open')
  const second = join('u1', 'Phone', { device: 'phone' })
  await until(() => first.status === 'closed' && second.status === 'open', 'replaced')
  assert.equal(relay.core.stats().devices, 1)
  assert.equal(first.send({ channel: 'x', type: 'y' }), false)
})

withCleanup('relay http: a replaced device with a generated id takes a new one and both live', async () => {
  const { join, relay, origin } = await setup()
  const mk = () => relayTransport(`${origin}/api/gos?account=u1`, { name: 'Tab', EventSource: TestEventSource, retryMs: 10, device: undefined })
  const store = new Map<string, string>()
  ;(globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
  try {
    const first = mk()
    const second = mk()                                                // a duplicated tab: same stored id
    await until(() => first.status === 'open' && second.status === 'open' && relay.core.stats().devices === 2, 'both live')
    assert.equal(first.peers().length, 1)
    first.close(); second.close()
  } finally { delete (globalThis as { sessionStorage?: unknown }).sessionStorage }
})

withCleanup('relay http: a new name reaches the peers', async () => {
  const { join } = await setup()
  const a = join('u1', 'A')
  const b = join('u1', 'B')
  await until(() => a.peers().length === 1 && b.peers().length === 1, 'peers')
  const seen: string[] = []
  a.onPeers((p) => seen.push(p.map((x) => x.name).join()))
  b.update({ name: 'Bee', meta: { k: 1 } })
  await until(() => a.peers()[0].name === 'Bee', 'renamed')
  assert.deepEqual(a.peers()[0].meta, { k: 1 })
  assert.equal(b.self.name, 'Bee')
  assert.ok(seen.includes('Bee'))
})

withCleanup('relay http: authenticate can force the device and the same device id of two accounts does not clash', async () => {
  const relay = createRelay({ authenticate: (req) => { const a = new URL(req.url ?? '/', 'http://x').searchParams.get('account'); return a ? { account: a, device: 'forced' } : null } })
  const mount = relay.http('/gos')
  const server = createServer((req, res) => { mount(req, res) })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  open.push({ server, relay, transports: [] })
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const a = relayTransport(`${origin}/gos?account=u1`, { device: 'mine', EventSource: TestEventSource, retryMs: 10 })
  const b = relayTransport(`${origin}/gos?account=u2`, { device: 'mine', EventSource: TestEventSource, retryMs: 10 })
  open[0].transports.push(a, b)
  await until(() => a.status === 'open' && b.status === 'open', 'both open')
  assert.equal(relay.core.stats().devices, 2)
  assert.equal(relay.core.stats().accounts, 2)
  // A client cannot post for a device other than the forced one.
  assert.equal(a.send({ channel: 'x', type: 'y' }), true)
})

withCleanup('relay http: close() ends every stream, and the transports go back to connecting', async () => {
  const { join, relay } = await setup({ heartbeatMs: 5 })
  const a = join('u1', 'A')
  await until(() => a.status === 'open', 'open')
  await new Promise((r) => setTimeout(r, 30))                        // heartbeat comments are ignored by the client
  assert.equal(a.status, 'open')
  relay.close()
  await until(() => a.status === 'connecting', 'stream ended')
  assert.equal(relay.core.stats().devices, 0)
})
