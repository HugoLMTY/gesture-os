// The Node adapter of the relay: Server-Sent Events down, JSON POSTs up. Zero dependency: it works in a bare
// `node:http` server and as an Express / Connect middleware. The app authenticates every request; the relay never
// logs or keeps a body. Wire protocol: SPEC.md, "Relay (gesture-os/relay)".
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Envelope, Peer } from '../transport/types.ts'
import { cleanUser, createRelayCore, isValidMeta, isValidName } from './core.ts'
import type { BridgeEvent, BridgeFailure, Connection, RelayCore, SendFailure } from './core.ts'

/** What the app knows about the caller. Only `account` is required: it is what separates the screens of one person from another's. */
export interface Who {
  account: string
  /** Forces the device id (otherwise the client's, scoped by the account). */
  device?: string
  /** Default name of the screen when the client sends none. */
  name?: string
  /** Meta that is always announced (the client's own meta is added over it). */
  meta?: Record<string, unknown>
  /**
   * The display name of the account's holder ("Ann"), as your own server vouches for it. Optional. The relay stamps it as `Peer.user`
   * on every peer it describes and as `from.user` on a bridge request, so that the person asked to accept a bridge sees who asks. It
   * comes only from here, never from the query string, a body or `meta`. Control characters are removed and it is trimmed; empty, longer than 80
   * characters or not a string, it is ignored (no error). Not shown by `nearby()`. Read again at each connection, resumes included.
   */
  user?: string
}
export interface RelayOptions {
  /** Called for every request. Return the caller, or `null` for a 401. May be async. Never trust anything but your own session. */
  authenticate(req: IncomingMessage): Who | null | Promise<Who | null>
  /** Share a core (with bridges, stats) or let the relay create one. */
  core?: RelayCore
  /** Comment line every so often, so that proxies and browsers keep the stream open. Default 15000. */
  heartbeatMs?: number
  /** Largest message (JSON bytes). Default 256 KiB. Used only when the relay creates its core (otherwise the core's). */
  maxBytes?: number
  /** How long a screen whose stream was cut can come back and resume (same id, bridges, queued messages). Default 10000; 0 switches it off. Used only when the relay creates its core (otherwise the core's). */
  resumeMs?: number
  /**
   * The network address of the caller, which groups the screens that can see each other as "nearby". Default
   * `req.socket.remoteAddress`. BEHIND A REVERSE PROXY that is the proxy's address, and everyone would be "nearby":
   * pass a function that reads the header your proxy sets and that you trust (and only that one), or return
   * `undefined` to switch nearby off for that connection (its `hello` then says `nearby: false`, which the client reads with `bridge.canNearby()`). IPv4-mapped IPv6 becomes IPv4; an IPv6 address is reduced to its /64.
   */
  address?: (req: IncomingMessage) => string | undefined
}
export interface Relay {
  readonly core: RelayCore
  /** Middleware for the URLs under `basePath`; the others go to `next` and it returns false. */
  http(basePath: string): (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => boolean
  /** Ends every stream of this relay (and the core when the relay created it). */
  close(): void
}

const STATUS: Record<SendFailure, number> = { closed: 409, invalid: 400, 'too-big': 413, unreachable: 404, rate: 429 }
const BRIDGE_STATUS: Record<BridgeFailure, number> = { closed: 409, unknown: 404, rate: 429, own: 409, already: 409, busy: 409, limit: 429 }
const WRAPPER_BYTES = 1024
const MAX_BACKLOG = 8 * 1024 * 1024
const MAX_QUERY_META = 2000
const MAX_RESUME = 128
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function reply(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  if (res.headersSent) { res.end(); return }
  const json = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(json), ...headers })
  res.end(json)
}

/** Reads a JSON body, refusing more than `limit` bytes while reading. Resolves a status code on failure. */
function readJson(req: IncomingMessage, limit: number): Promise<{ value: unknown } | { status: number }> {
  return new Promise((resolve) => {
    const parsed = (req as { body?: unknown }).body       // already read by a body parser upstream
    if (parsed !== undefined && parsed !== null && (typeof parsed !== 'string' || parsed !== '')) {
      try { resolve(JSON.stringify(parsed).length > limit ? { status: 413 } : { value: parsed }) } catch { resolve({ status: 400 }) }
      return
    }
    const declared = Number(req.headers['content-length'])
    if (Number.isFinite(declared) && declared > limit) { resolve({ status: 413 }); return }
    const chunks: Buffer[] = []
    let size = 0
    let done = false
    const finish = (r: { value: unknown } | { status: number }) => {
      if (done) return
      done = true
      req.removeListener('data', onData)
      resolve(r)
    }
    const onData = (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) { finish({ status: 413 }); return }
      chunks.push(chunk)
    }
    req.on('data', onData)
    req.once('end', () => {
      try { finish({ value: JSON.parse(Buffer.concat(chunks).toString('utf8')) }) } catch { finish({ status: 400 }) }
    })
    req.once('error', () => finish({ status: 400 }))
    req.once('aborted', () => finish({ status: 400 }))
  })
}

/** Groups addresses the way a network is shared: IPv4-mapped IPv6 is IPv4, other IPv6 is cut to its /64 (a home gives each device its own /128), a zone id is dropped. Undefined for anything else. */
export function normalizeAddress(raw: string | undefined | null): string | undefined {
  if (typeof raw !== 'string') return undefined
  let a = raw.trim().toLowerCase().replace(/%.*$/, '')
  if (a === '') return undefined
  const mapped = /^(?:::ffff:|0:0:0:0:0:ffff:)(\d+\.\d+\.\d+\.\d+)$/.exec(a)
  if (mapped) a = mapped[1]
  if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) return a
  if (!a.includes(':')) return a
  const [head, tail, extra] = a.split('::')
  if (extra !== undefined) return undefined
  const h = head === '' ? [] : head.split(':')
  const t = tail === undefined || tail === '' ? [] : tail.split(':')
  if (tail === undefined ? h.length !== 8 : h.length + t.length > 7) return undefined
  const groups = tail === undefined ? h : [...h, ...Array<string>(8 - h.length - t.length).fill('0'), ...t]
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return undefined
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64'
}

export function createRelay(opts: RelayOptions): Relay {
  if (!opts || typeof opts.authenticate !== 'function') throw new TypeError('createRelay: `authenticate` is required')
  const ownCore = !opts.core
  const core = opts.core ?? createRelayCore({ maxBytes: opts.maxBytes, resumeMs: opts.resumeMs })
  const heartbeatMs = opts.heartbeatMs ?? 15000
  const maxBytes = core.maxBytes
  const maxBody = maxBytes + WRAPPER_BYTES
  const addressOf = opts.address ?? ((req: IncomingMessage) => req.socket.remoteAddress)
  let sweeper: ReturnType<typeof setInterval> | undefined
  const streams = new Map<string, { conn: Connection; end(reason: string): void }>()
  // Streams that were cut and wait for their comeback: `POST /leave` must still reach them. Forgotten after the grace period.
  const detached = new Map<string, { conn: Connection; timer: ReturnType<typeof setTimeout> }>()
  const forgetDetached = (key: string) => { const d = detached.get(key); if (d) { clearTimeout(d.timer); detached.delete(key) } }
  const keyOf = (account: string, device: string) => `${account}\u0000${device}`

  async function who(req: IncomingMessage, res: ServerResponse): Promise<Who | null> {
    let w: Who | null
    try { w = await opts.authenticate(req) } catch (err) {
      console.error('relay: authenticate threw', err instanceof Error ? err.message : 'error')
      reply(res, 500, { ok: false, reason: 'error' })
      return null
    }
    if (!w || typeof w.account !== 'string' || w.account === '') { reply(res, 401, { ok: false, reason: 'unauthorized' }); return null }
    return w
  }

  async function events(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (req.method !== 'GET') { reply(res, 405, { ok: false, reason: 'method' }, { Allow: 'GET' }); return }
    const w = await who(req, res)
    if (!w) return
    const device = w.device ?? url.searchParams.get('device') ?? ''
    if (device === '' || device.length > 128) { reply(res, 400, { ok: false, reason: 'invalid' }); return }
    const name = url.searchParams.get('name') ?? w.name ?? 'device'
    let meta: Record<string, unknown> | undefined = w.meta
    const rawMeta = url.searchParams.get('meta')
    if (rawMeta && rawMeta.length <= MAX_QUERY_META) {
      try { const m: unknown = JSON.parse(rawMeta); if (isRecord(m)) meta = { ...meta, ...m } } catch { /* ignored: meta is optional */ }
    }
    // The peer id the screen was last given: a plain bounded string, else ignored (it only ever picks resume over replace).
    const rawResume = url.searchParams.get('resume')
    const resume = rawResume !== null && rawResume.length > 0 && rawResume.length <= MAX_RESUME && /^[\w-]+$/.test(rawResume) ? rawResume : undefined
    if (!isValidName(name) || (meta !== undefined && !isValidMeta(meta))) { reply(res, 400, { ok: false, reason: 'invalid' }); return }

    let timer: ReturnType<typeof setInterval> | undefined
    let ended = false
    const write = (chunk: string): void => {
      if (ended) return
      res.write(chunk)
      if (res.writableLength > MAX_BACKLOG) end('slow')      // a reader that does not read is cut off
    }
    const event = (name: string, data: unknown) => write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)
    let conn: Connection
    try {
      let address: string | undefined
      try { address = normalizeAddress(addressOf(req)) } catch (err) { console.error('relay: address threw', err instanceof Error ? err.message : 'error') }
      conn = core.connect({ account: w.account, device, name, meta, address, user: cleanUser(w.user), ...(resume !== undefined ? { resume } : {}) }, {
        peers: (peers: Peer[]) => event('peers', { peers }),
        message: (env: Envelope) => event('message', env),
        bridge: (ev: BridgeEvent) => event('bridge', ev),
        closed: (reason: string) => { event('closed', { reason }); end(reason, 'keep') },
      })
    } catch (err) {
      const limit = (err as { code?: string }).code === 'limit'
      reply(res, limit ? 429 : 400, { ok: false, reason: limit ? 'limit' : 'invalid' })
      return
    }
    const key = keyOf(w.account, device)
    forgetDetached(key)                         // resumed, replaced or new: the earlier handle is of no use
    const entry = { conn, end: (reason: string) => { event('closed', { reason }); end(reason) } }
    streams.set(key, entry)
    // `close`: the stream is over for good. `detach`: it was cut from outside, the screen may come back. `keep`: the core ended it.
    function end(_reason: string, how: 'close' | 'detach' | 'keep' = 'close'): void {
      if (ended) return
      ended = true
      if (timer) clearInterval(timer)
      if (streams.get(key) === entry) streams.delete(key)
      if (streams.size === 0 && sweeper) { clearInterval(sweeper); sweeper = undefined }
      if (how === 'detach' && core.resumeMs > 0) {
        conn.detach()
        // The core has no timer: one sweep at the deadline drops it for real (the others are told then).
        forgetDetached(key)
        const t = setTimeout(() => { if (detached.get(key)?.conn === conn) detached.delete(key); core.sweep() }, core.resumeMs + 25)
        t.unref()
        detached.set(key, { conn, timer: t })
      } else if (how !== 'keep') conn.close()
      res.end()
    }
    req.socket.setTimeout(0)
    req.socket.setNoDelay(true)
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders()
    // The client gets its `hello` first; what was queued during the gap follows, in order (`ready()`).
    event('hello', { self: conn.self, peers: conn.peers(), maxBytes, resumed: conn.resumed, resume: core.resumeMs, nearby: conn.nearbyAvailable })
    conn.ready()
    if (heartbeatMs > 0) {
      timer = setInterval(() => write(': hb\n\n'), heartbeatMs)
      timer.unref()
      // One sweep for the relay, on the same beat: expired codes, requests and idle bridges end and their screens are told.
      if (!sweeper) { sweeper = setInterval(() => core.sweep(), heartbeatMs); sweeper.unref() }
    }
    res.once('close', () => end('gone', 'detach'))
  }

  async function post(req: IncomingMessage, res: ServerResponse, kind: 'send' | 'update' | 'leave' | `bridge/${string}`): Promise<void> {
    if (req.method !== 'POST') { reply(res, 405, { ok: false, reason: 'method' }, { Allow: 'POST' }); return }
    const w = await who(req, res)
    if (!w) return
    // A JSON content type forces a CORS preflight on other origins: a page elsewhere cannot post with the user's cookies.
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) { reply(res, 415, { ok: false, reason: 'content-type' }); return }
    const read = await readJson(req, maxBody)
    if ('status' in read) {
      reply(res, read.status, { ok: false, reason: read.status === 413 ? 'too-big' : 'invalid' }, { Connection: 'close' })
      return
    }
    const body = read.value
    if (!isRecord(body)) { reply(res, 400, { ok: false, reason: 'invalid' }); return }
    const device = w.device ?? body.device
    if (typeof device !== 'string' || device === '') { reply(res, 400, { ok: false, reason: 'invalid' }); return }
    if (kind === 'leave') {
      // The deliberate leave: at once, whatever the grace period. Idempotent: leaving what is not there is done.
      // `id` (the peer id the client was given) keeps a late leave of an earlier page from ending the screen that replaced it.
      const key = keyOf(w.account, device)
      const id = typeof body.id === 'string' ? body.id : undefined
      const d = detached.get(key)
      if (d && (id === undefined || d.conn.self.id === id)) { forgetDetached(key); d.conn.close() }
      const s = streams.get(key)
      if (s && (id === undefined || s.conn.self.id === id)) s.end('left')
      reply(res, 200, { ok: true })
      return
    }
    const stream = streams.get(keyOf(w.account, device))
    if (!stream) { reply(res, 409, { ok: false, reason: 'no-stream' }); return }
    if (kind === 'send') {
      const r = stream.conn.send({ channel: body.channel, type: body.type, to: body.to, body: body.body })
      reply(res, r.ok ? 200 : STATUS[r.reason], r)
      return
    }
    if (kind.startsWith('bridge/')) { bridgeCall(res, stream.conn, kind.slice(7), body); return }
    if ((body.name !== undefined && !isValidName(body.name)) || (body.meta !== undefined && !isValidMeta(body.meta)) || (body.nearby !== undefined && typeof body.nearby !== 'boolean')) { reply(res, 400, { ok: false, reason: 'invalid' }); return }
    stream.conn.update({ name: body.name as string | undefined, meta: body.meta as Record<string, unknown> | undefined, nearby: body.nearby as boolean | undefined })
    reply(res, 200, { ok: true })
  }

  function bridgeCall(res: ServerResponse, conn: Connection, op: string, body: Record<string, unknown>): void {
    const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' && v.length <= 200 ? v : undefined)
    const answer = (r: { ok: true } | { ok: false; reason: BridgeFailure }) => reply(res, r.ok ? 200 : BRIDGE_STATUS[r.reason], r)
    const flag = (done: boolean) => (done ? reply(res, 200, { ok: true }) : reply(res, 404, { ok: false, reason: 'unknown' }))
    const need = (v: unknown): string | undefined => { const s = str(v); if (s === undefined) reply(res, 400, { ok: false, reason: 'invalid' }); return s }
    switch (op) {
      case 'offer': return answer(conn.bridge.offer())
      case 'nearby': return answer(conn.bridge.nearby())
      case 'join': { const v = need(body.code); if (v !== undefined) answer(conn.bridge.join(v)); return }
      case 'ask': { const v = need(body.handle); if (v !== undefined) answer(conn.bridge.ask(v)); return }
      case 'accept': { const v = need(body.id); if (v !== undefined) flag(conn.bridge.accept(v)); return }
      case 'decline': { const v = need(body.id); if (v !== undefined) flag(conn.bridge.decline(v)); return }
      case 'close': { const v = need(body.peer); if (v !== undefined) flag(conn.bridge.close(v)); return }
      default: reply(res, 404, { ok: false, reason: 'not-found' })
    }
  }

  return {
    core,
    http(basePath) {
      const base = ('/' + basePath.replace(/^\/+|\/+$/g, '')).replace(/^\/$/, '')
      return (req, res, next) => {
        let url: URL
        try { url = new URL(String((req as { originalUrl?: string }).originalUrl ?? req.url ?? '/'), 'http://relay.invalid') } catch { next?.(); return false }
        const path = url.pathname
        if (path !== base && !path.startsWith(base + '/')) { next?.(); return false }
        const route = path.slice(base.length)
        const run = route === '/events' ? events(req, res, url) : route === '/send' ? post(req, res, 'send') : route === '/update' ? post(req, res, 'update') : route === '/leave' ? post(req, res, 'leave')
          : /^\/bridge\/(offer|join|nearby|ask|accept|decline|close)$/.test(route) ? post(req, res, route.slice(1) as `bridge/${string}`) : null
        if (!run) { reply(res, 404, { ok: false, reason: 'not-found' }); return true }
        run.catch((err) => {
          console.error('relay: request failed', err instanceof Error ? err.message : 'error')
          if (!res.headersSent) reply(res, 500, { ok: false, reason: 'error' }); else res.end()
        })
        return true
      }
    },
    close() {
      for (const s of [...streams.values()]) s.end('shutdown')
      streams.clear()
      for (const [k, d] of [...detached]) { forgetDetached(k); d.conn.close() }
      if (sweeper) { clearInterval(sweeper); sweeper = undefined }
      if (ownCore) core.close()
    },
  }
}
