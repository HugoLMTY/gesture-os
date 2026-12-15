// The Node adapter of the relay: Server-Sent Events down, JSON POSTs up. Zero dependency: it works in a bare
// `node:http` server and as an Express / Connect middleware. The app authenticates every request; the relay never
// logs or keeps a body. Wire protocol: SPEC.md, "Relay (gesture-os/relay)".
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Envelope, Peer } from '../transport/types.ts'
import { createRelayCore, isValidMeta, isValidName } from './core.ts'
import type { Connection, RelayCore, SendFailure } from './core.ts'

/** What the app knows about the caller. Only `account` is required: it is what separates the screens of one person from another's. */
export interface Who {
  account: string
  /** Forces the device id (otherwise the client's, scoped by the account). */
  device?: string
  /** Default name of the screen when the client sends none. */
  name?: string
  /** Meta that is always announced (the client's own meta is added over it). */
  meta?: Record<string, unknown>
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
}
export interface Relay {
  readonly core: RelayCore
  /** Middleware for the URLs under `basePath`; the others go to `next` and it returns false. */
  http(basePath: string): (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => boolean
  /** Ends every stream of this relay (and the core when the relay created it). */
  close(): void
}

const STATUS: Record<SendFailure, number> = { closed: 409, invalid: 400, 'too-big': 413, unreachable: 404, rate: 429 }
const WRAPPER_BYTES = 1024
const MAX_BACKLOG = 8 * 1024 * 1024
const MAX_QUERY_META = 2000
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

export function createRelay(opts: RelayOptions): Relay {
  if (!opts || typeof opts.authenticate !== 'function') throw new TypeError('createRelay: `authenticate` is required')
  const ownCore = !opts.core
  const core = opts.core ?? createRelayCore({ maxBytes: opts.maxBytes })
  const heartbeatMs = opts.heartbeatMs ?? 15000
  const maxBytes = core.maxBytes
  const maxBody = maxBytes + WRAPPER_BYTES
  const streams = new Map<string, { conn: Connection; end(reason: string): void }>()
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
      conn = core.connect({ account: w.account, device, name, meta }, {
        peers: (peers: Peer[]) => event('peers', { peers }),
        message: (env: Envelope) => event('message', env),
        closed: (reason: string) => { event('closed', { reason }); end(reason, false) },
      })
    } catch (err) {
      const limit = (err as { code?: string }).code === 'limit'
      reply(res, limit ? 429 : 400, { ok: false, reason: limit ? 'limit' : 'invalid' })
      return
    }
    const key = keyOf(w.account, device)
    const entry = { conn, end: (reason: string) => { event('closed', { reason }); end(reason) } }
    streams.set(key, entry)
    function end(_reason: string, closeConn = true): void {
      if (ended) return
      ended = true
      if (timer) clearInterval(timer)
      if (streams.get(key) === entry) streams.delete(key)
      if (closeConn) conn.close()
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
    event('hello', { self: conn.self, peers: conn.peers(), maxBytes })
    if (heartbeatMs > 0) {
      timer = setInterval(() => write(': hb\n\n'), heartbeatMs)
      timer.unref()
    }
    res.once('close', () => end('gone'))
  }

  async function post(req: IncomingMessage, res: ServerResponse, kind: 'send' | 'update'): Promise<void> {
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
    const stream = streams.get(keyOf(w.account, device))
    if (!stream) { reply(res, 409, { ok: false, reason: 'no-stream' }); return }
    if (kind === 'send') {
      const r = stream.conn.send({ channel: body.channel, type: body.type, to: body.to, body: body.body })
      reply(res, r.ok ? 200 : STATUS[r.reason], r)
      return
    }
    if ((body.name !== undefined && !isValidName(body.name)) || (body.meta !== undefined && !isValidMeta(body.meta))) { reply(res, 400, { ok: false, reason: 'invalid' }); return }
    stream.conn.update({ name: body.name as string | undefined, meta: body.meta as Record<string, unknown> | undefined })
    reply(res, 200, { ok: true })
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
        const run = route === '/events' ? events(req, res, url) : route === '/send' ? post(req, res, 'send') : route === '/update' ? post(req, res, 'update') : null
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
      if (ownCore) core.close()
    },
  }
}
