// The client of `gesture-os/relay`: the screens of one account across networks. Server-Sent Events come down, JSON
// POSTs go up. Authentication rides on what the browser sends by itself: cookies, or a token the app puts in `url`
// (EventSource cannot set headers). No Node API here: this file runs in browsers.
import { createTransportBase } from './base.ts'
import { newPeerId } from './types.ts'
import type { Envelope, Peer, Transport } from './types.ts'

export interface EventSourceLike {
  addEventListener(type: string, fn: (ev: { data?: string }) => void): void
  onerror: ((ev: unknown) => void) | null
  close(): void
}
export type EventSourceCtor = new (url: string, init?: { withCredentials?: boolean }) => EventSourceLike

export interface RelayTransportOptions {
  /** Shown to the other screens. Default `device`. */
  name?: string
  /** Default: random, kept in `sessionStorage` when there is one so that a reload keeps its id. */
  device?: string
  meta?: Record<string, unknown>
  fetch?: typeof fetch
  EventSource?: EventSourceCtor
  /** Added to the POSTs (not to the stream). */
  headers?: Record<string, string> | (() => Record<string, string>)
  /** First delay before reconnecting; doubles up to 15 s. Default 1000. */
  retryMs?: number
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

const QUEUE_MAX = 64
const RETRY_MAX = 15000
const STORAGE_PREFIX = 'gesture-os:relay:device:'

const storage = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } | undefined => {
  try { return (globalThis as { sessionStorage?: ReturnType<typeof storage> }).sessionStorage } catch { return undefined }
}

/**
 * Joins the relay mounted at `url` (for example `/api/gos`). `url` may carry a query string (a token): it is sent
 * on the stream and on every POST. Status is `connecting` until the server's `hello`, and again after a stream error,
 * with the peers emptied and a reconnection with backoff. Messages sent while connecting wait (64 at most).
 */
export function relayTransport(url: string, opts: RelayTransportOptions = {}): Transport {
  const [rawPath, ...qs] = url.split('#')[0].split('?')
  const path = rawPath.replace(/\/+$/, '')
  const query = qs.join('?')
  const storeKey = STORAGE_PREFIX + path
  const autoDevice = opts.device === undefined
  const fresh = (): string => {
    const id = newPeerId()
    try { storage()?.setItem(storeKey, id) } catch { /* private mode: the id lives for this page only */ }
    return id
  }
  let device: string = opts.device ?? ((): string => { try { return storage()?.getItem(storeKey) || fresh() } catch { return newPeerId() } })()
  const retryMs = opts.retryMs ?? 1000
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const MaybeSource = opts.EventSource ?? (globalThis as { EventSource?: EventSourceCtor }).EventSource
  const doFetch = opts.fetch ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined)
  if (!MaybeSource) throw new Error('relayTransport: no EventSource here; pass `EventSource` in the options')
  if (!doFetch) throw new Error('relayTransport: no fetch here; pass `fetch` in the options')
  const Source: EventSourceCtor = MaybeSource

  let source: EventSourceLike | null = null
  let generation = 0
  let attempt = 0
  let retryHandle: unknown
  let closed = false
  let chain: Promise<void> = Promise.resolve()
  const queue: Envelope[] = []

  const withQuery = (suffix: string, extra = '') => `${path}${suffix}?${[query, extra].filter(Boolean).join('&')}`.replace(/\?$/, '')
  const headers = (): Record<string, string> => {
    let extra: Record<string, string> = {}
    try { extra = (typeof opts.headers === 'function' ? opts.headers() : opts.headers) ?? {} } catch (err) { console.error(err) }
    return { ...extra, 'Content-Type': 'application/json' }
  }
  // Posts are chained: the order of the messages is the order of the calls.
  const postJson = (suffix: string, payload: unknown): boolean => {
    let json: string
    try { json = JSON.stringify(payload) } catch { return false }
    chain = chain.then(async () => {
      if (closed) return
      try {
        const res = await doFetch(withQuery(suffix), { method: 'POST', headers: headers(), body: json, credentials: 'include' })
        if (res.status === 409 && !closed) restart()      // the server does not know this stream (it restarted): rejoin
      } catch { /* offline: a lost message; the stream error brings the reconnection */ }
    })
    return true
  }
  const sendNow = (env: Envelope): boolean =>
    postJson('/send', env.to === undefined ? { device, channel: env.channel, type: env.type, body: env.body } : { device, channel: env.channel, type: env.type, to: env.to, body: env.body })

  const base = createTransportBase({
    self: { id: newPeerId(), name: opts.name ?? 'device', kind: 'own', ...(opts.meta ? { meta: opts.meta } : {}) },
    status: 'connecting',
    now: opts.now,
    post(env) {
      if (base.transport.status === 'open') return sendNow(env)
      if (queue.length >= QUEUE_MAX) return false
      queue.push(env)
      return true
    },
    announce(self) {
      if (base.transport.status === 'open') postJson('/update', { device, name: self.name, ...(self.meta ? { meta: self.meta } : {}) })
    },
    leave() {
      generation++
      if (retryHandle !== undefined) clearTimer(retryHandle)
      retryHandle = undefined
      closed = true
      queue.length = 0
      source?.close()
      source = null
    },
  })

  const schedule = (ms: number) => {
    if (closed) return
    if (retryHandle !== undefined) clearTimer(retryHandle)
    retryHandle = setTimer(() => { retryHandle = undefined; connect() }, ms)
  }
  /** The stream is lost: peers gone, `connecting`, try again later. */
  const lost = () => {
    if (closed) return
    generation++
    source?.close()
    source = null
    base.setPeers([])
    base.setStatus('connecting')
    schedule(Math.min(retryMs * 2 ** attempt, RETRY_MAX))
    attempt++
  }
  const restart = () => { lost(); attempt = 0; schedule(0) }

  function connect(): void {
    if (closed) return
    const mine = generation
    const self = base.transport.self
    const extra = `device=${encodeURIComponent(device)}&name=${encodeURIComponent(self.name)}${self.meta ? `&meta=${encodeURIComponent(JSON.stringify(self.meta))}` : ''}`
    let es: EventSourceLike
    try { es = new Source(withQuery('/events', extra), { withCredentials: true }) } catch (err) { console.error(err); lost(); return }
    source = es
    const alive = () => !closed && mine === generation
    const parse = (ev: { data?: string }): unknown => { try { return JSON.parse(ev.data ?? '') } catch { return undefined } }
    es.addEventListener('hello', (ev) => {
      if (!alive()) return
      const d = parse(ev) as { self?: Peer; peers?: unknown[] } | undefined
      if (!d || !d.self || typeof d.self.id !== 'string') return
      attempt = 0
      base.setSelfId(d.self.id)
      base.setPeers(Array.isArray(d.peers) ? d.peers : [])
      base.setStatus('open')
      const mineNow = base.transport.self
      if (d.self.name !== mineNow.name || JSON.stringify(d.self.meta ?? null) !== JSON.stringify(mineNow.meta ?? null)) {
        postJson('/update', { device, name: mineNow.name, ...(mineNow.meta ? { meta: mineNow.meta } : {}) })
      }
      for (const env of queue.splice(0)) sendNow(env)
    })
    es.addEventListener('peers', (ev) => { if (!alive()) return; const d = parse(ev) as { peers?: unknown[] } | undefined; if (d && Array.isArray(d.peers)) base.setPeers(d.peers) })
    es.addEventListener('message', (ev) => { if (alive()) base.receive(parse(ev)) })
    es.addEventListener('closed', (ev) => {
      if (!alive()) return
      const d = parse(ev) as { reason?: string } | undefined
      if (d?.reason !== 'replaced') return lost()          // the stream ends next: same path as an error
      // Another screen took this device id. A device id we chose ourselves is not worth a fight: stop. Else take a new one.
      if (!autoDevice) { base.transport.close(); return }
      device = fresh()
      restart()
    })
    es.onerror = () => { if (alive()) lost() }
  }

  connect()
  return base.transport
}
