// The client of `gesture-os/relay`: the screens of one account across networks. Server-Sent Events come down, JSON
// POSTs go up. Authentication rides on what the browser sends by itself: cookies, or a token the app puts in `url`
// (EventSource cannot set headers). No Node API here: this file runs in browsers.
import { createTransportBase } from './base.ts'
import { isPeer, isUserLabel, newPeerId } from './types.ts'
import type { Peer, Transport, WireEnvelope } from './types.ts'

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
  /** Tell the relay this screen is leaving when the page is hidden for good (`pagehide`), so that the others do not wait for the grace period. Default true; only where `addEventListener` exists on `globalThis`. */
  leaveOnPageHide?: boolean
  /**
   * A cap on the size of one message (see `Transport.send` for what is measured). The limit is the relay's own, announced in
   * its `hello` (`createRelay({ maxBytes })`, default 256 KiB), and this option can only lower it: the effective limit is the
   * smaller of the two. Before the first `hello` it is this value, else the default. An invalid value (not an integer above 0) is ignored.
   */
  maxBytes?: number
}

/** Why a bridge call failed. `unknown`: a wrong or expired code or handle, or nothing to answer; `rate`: too many attempts; `closed`: not connected; `own`: that code is of your own account; `already`: already bridged; `busy`: that screen has too many requests; `limit`: too many requests or bridges here; `offline`: the call did not reach the relay. */
export type BridgeReason = 'unknown' | 'rate' | 'closed' | 'own' | 'already' | 'busy' | 'limit' | 'offline' | 'invalid'
export type BridgeAsk = { ok: true; id: string } | { ok: false; reason: BridgeReason }
/** A request waiting for this screen's answer. `from` is all that is known of the asker. `t` is when it arrived (the transport's clock). */
export interface BridgeIncoming {
  id: string
  /** `user`: the display name of the asker's account, as the app's server vouches for it through the relay's `authenticate` (absent when it gave none). `name` and `meta` are what the asking screen says about itself. */
  from: { name: string; meta?: Record<string, unknown>; user?: string }
  t: number
}
export type BridgeClientEvent =
  | ({ type: 'request' } & BridgeIncoming)
  /** Whether "nearby" works for this connection changed (see `canNearby()`). */
  | { type: 'nearby'; available: boolean }
  | { type: 'opened'; peer: Peer }
  | { type: 'closed'; peer: Peer; reason: 'closed' | 'left' | 'idle' }
  | { type: 'declined'; id: string }
  | { type: 'expired'; id: string }
export interface RelayBridge {
  /** A short code to show (as text, or as a QR made with `bridgeLink`). One live code: a new call replaces it. Single use. */
  offer(): Promise<{ ok: true; code: string; expires: number } | { ok: false; reason: BridgeReason }>
  /** Types or scans a code: the screen that offered it is asked. Nothing is learned about it before it accepts (`opened`) or declines (`declined`). */
  join(code: string): Promise<BridgeAsk>
  /** The screens of other accounts that turned `setNearby(true)` and leave through the same public address. Only a hint to propose a bridge. */
  nearby(): Promise<{ handle: string; name: string }[]>
  /** Asks one of them (a `handle` of `nearby()`, single use). */
  ask(handle: string): Promise<BridgeAsk>
  accept(id: string): Promise<boolean>
  decline(id: string): Promise<boolean>
  /** Ends the bridge with this peer (an id of `open()`). */
  close(peerId: string): Promise<boolean>
  /** Lets other screens on the same address list this one. Off by default; kept across reconnections. Harmless when `canNearby()` is false (the relay cannot place this screen: it is listed by nobody and lists nobody). */
  setNearby(on: boolean): void
  /** False when the relay said, in its last `hello`, that "nearby" does not work for this connection (it has no usable address for it): hide the switch. True until a `hello` says otherwise, so a relay that does not say behaves as before. The `nearby` event tells when it changes. */
  canNearby(): boolean
  /** Waiting for this screen's answer. */
  requests(): BridgeIncoming[]
  /** The peers reached through a bridge now (kind `bridge`). */
  open(): Peer[]
  on<T extends BridgeClientEvent['type']>(type: T, fn: (ev: Extract<BridgeClientEvent, { type: T }>) => void): () => void
}
/** A transport plus the bridges to screens of other accounts. A bridge lives as long as the screen: it survives a lost stream that comes back within the relay's grace period (`resume`), and a reconnection that is not a resume ends it (`closed`, reason `left`, here and on the other side). */
export interface RelayTransport extends Transport { readonly bridge: RelayBridge }

const QUEUE_MAX = 64
const RETRY_MAX = 15000
const STORAGE_PREFIX = 'gesture-os:relay:device:'

const storage = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } | undefined => {
  try { return (globalThis as { sessionStorage?: ReturnType<typeof storage> }).sessionStorage } catch { return undefined }
}

/**
 * Joins the relay mounted at `url` (for example `/api/gos`). `url` may carry a query string (a token): it is sent
 * on the stream and on every POST. Status is `connecting` until the server's `hello`, and again after a stream error.
 * When the relay's `hello` announced a grace period (`resume`), the lost stream is a pause: the peers, the bridges and the
 * incoming requests stay as they are, the first reconnection is made at once, and a `hello` with `resumed` (same id) puts
 * the status back to `open` with nothing else to tell. A `hello` that is not a resume, or the end of the grace period,
 * does what a lost stream always did: peers emptied, bridges `closed` (`left`), requests `expired`. Reconnections then
 * back off. Every reconnection offers the peer id it was last given (`resume=<id>` on `/events`, until the state is forgotten)
 * so that the relay can resume a stream it still holds as attached (the screen noticed the loss first); the id is no credential.
 * Messages sent while connecting wait (64 at most). `close()` tells the relay first (`POST /leave`, also on `pagehide`).
 */
export function relayTransport(url: string, opts: RelayTransportOptions = {}): RelayTransport {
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
  const capBytes = typeof opts.maxBytes === 'number' && Number.isInteger(opts.maxBytes) && opts.maxBytes > 0 ? opts.maxBytes : undefined
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const MaybeSource = opts.EventSource ?? (globalThis as { EventSource?: EventSourceCtor }).EventSource
  const doFetch = opts.fetch ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined)
  if (!MaybeSource) throw new Error('relayTransport: no EventSource here; pass `EventSource` in the options')
  if (!doFetch) throw new Error('relayTransport: no fetch here; pass `fetch` in the options')
  const Source: EventSourceCtor = MaybeSource
  const fetcher: typeof fetch = doFetch

  let source: EventSourceLike | null = null
  let generation = 0
  let attempt = 0
  let retryHandle: unknown
  let closed = false
  let graceMs = 0                 // the relay's resume window, as of the last `hello` (0: none)
  let graceActive = false         // the stream is lost and the state is kept, waiting for a resume
  let graceHandle: unknown
  let lastId: string | undefined  // the peer id the relay last gave, offered back as `resume` until the state is forgotten
  let chain: Promise<void> = Promise.resolve()
  const queue: WireEnvelope[] = []
  let nearbyOn = false
  let nearbyAvailable = true      // until a `hello` says otherwise
  let incoming: BridgeIncoming[] = []
  const listeners = new Map<string, Set<(ev: never) => void>>()
  const fire = (ev: BridgeClientEvent) => { for (const fn of [...(listeners.get(ev.type) ?? [])]) { try { (fn as (e: BridgeClientEvent) => void)(ev) } catch (err) { console.error(err) } } }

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
        if (res.status === 409 && !closed && base.transport.status === 'open') restart()      // the server does not know this stream (it restarted): rejoin
      } catch { /* offline: a lost message; the stream error brings the reconnection */ }
    })
    return true
  }
  const sendNow = (env: WireEnvelope): boolean =>
    postJson('/send', env.to === undefined ? { device, channel: env.channel, type: env.type, body: env.body } : { device, channel: env.channel, type: env.type, to: env.to, body: env.body })

  const base = createTransportBase({
    self: { id: newPeerId(), name: opts.name ?? 'device', kind: 'own', ...(opts.meta ? { meta: opts.meta } : {}) },
    status: 'connecting',
    now: opts.now,
    maxBytes: capBytes,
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
      sendLeave()
      stopHideListener()
      if (graceHandle !== undefined) clearTimer(graceHandle)
      graceHandle = undefined
      graceActive = false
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
  /** Best effort: tells the relay this screen is leaving for good, so that its grace period is not waited for. */
  const sendLeave = () => {
    try {
      void Promise.resolve(fetcher(withQuery('/leave'), { method: 'POST', headers: headers(), body: JSON.stringify({ device, id: base.transport.self.id }), credentials: 'include', keepalive: true })).catch(() => { /* offline: the grace period ends it */ })
    } catch { /* idem */ }
  }
  const hideTarget = (globalThis as { addEventListener?: (t: string, fn: () => void) => void; removeEventListener?: (t: string, fn: () => void) => void })
  const onHide = () => { if (!closed) sendLeave() }
  const hideOn = opts.leaveOnPageHide !== false && typeof hideTarget.addEventListener === 'function'
  const stopHideListener = () => { if (hideOn) hideTarget.removeEventListener?.('pagehide', onHide) }
  if (hideOn) hideTarget.addEventListener?.('pagehide', onHide)

  const setNearbyAvailable = (available: boolean) => {
    if (available === nearbyAvailable) return
    nearbyAvailable = available
    fire({ type: 'nearby', available })
  }
  /** Takes a bridge peer out of (or puts it into) the peers list, so that `open()` and `peers()` are right when its event fires, whatever the order the relay sent them in. An `onPeers` listener is called only if the list really changed. */
  const dropBridgePeer = (id: string) => {
    const list = base.transport.peers()
    if (list.some((p) => p.id === id && p.kind === 'bridge')) base.setPeers(list.filter((p) => !(p.id === id && p.kind === 'bridge')))
  }
  /** A peer as a bridge event describes it, checked like the list entries: a malformed `user` is dropped, not the peer. */
  const cleanPeer = (v: unknown): Peer | undefined => {
    if (!isPeer(v)) return undefined
    const p: Peer = { id: v.id, name: v.name, kind: 'bridge' }
    if (v.meta !== undefined) p.meta = v.meta
    if (isUserLabel(v.user)) p.user = v.user
    return p
  }
  const addBridgePeer = (peer: Peer) => base.setPeers([...base.transport.peers().filter((p) => p.id !== peer.id), peer])

  /** What a lost stream always did: the peers are gone, the status is `connecting`, the bridges and the requests end. */
  const forgetState = () => {
    const gone = base.transport.peers().filter((p) => p.kind === 'bridge')
    const waiting = incoming
    incoming = []
    base.setPeers([])
    base.setStatus('connecting')
    lastId = undefined              // that id is not ours to claim any more: a stale one is never sent
    for (const peer of gone) fire({ type: 'closed', peer, reason: 'left' })      // a bridge survives a resume, not a new connection
    for (const r of waiting) fire({ type: 'expired', id: r.id })
  }
  const endGrace = () => {
    if (graceHandle !== undefined) clearTimer(graceHandle)
    graceHandle = undefined
    if (!graceActive) return
    graceActive = false
    forgetState()
  }
  /**
   * The stream is lost: `connecting`, try again. `soft`: the relay may still hold this screen, so the state is kept for
   * its grace period and the first attempt is made at once. Not soft (the relay ended the stream itself, or the id
   * changes): the state goes now, and the attempts back off.
   */
  const lost = (soft = true) => {
    if (closed) return
    generation++
    source?.close()
    source = null
    if (graceActive && !soft) endGrace()
    if (!graceActive && soft && graceMs > 0 && base.transport.status === 'open') {
      graceActive = true
      graceHandle = setTimer(() => { graceHandle = undefined; endGrace() }, graceMs)
      base.setStatus('connecting')
      schedule(0)                      // the first attempt is at once; the next ones back off
      return
    }
    if (!graceActive) forgetState()
    schedule(Math.min(retryMs * 2 ** attempt, RETRY_MAX))
    attempt++
  }
  const restart = (soft = true) => { lost(soft); attempt = 0; if (!graceActive) schedule(0) }

  function connect(): void {
    if (closed) return
    const mine = generation
    const self = base.transport.self
    const resumeId = lastId !== undefined && graceMs > 0 ? `&resume=${encodeURIComponent(lastId)}` : ''
    const extra = `device=${encodeURIComponent(device)}&name=${encodeURIComponent(self.name)}${self.meta ? `&meta=${encodeURIComponent(JSON.stringify(self.meta))}` : ''}${resumeId}`
    let es: EventSourceLike
    try { es = new Source(withQuery('/events', extra), { withCredentials: true }) } catch (err) { console.error(err); lost(); return }
    source = es
    const alive = () => !closed && mine === generation
    const parse = (ev: { data?: string }): unknown => { try { return JSON.parse(ev.data ?? '') } catch { return undefined } }
    es.addEventListener('hello', (ev) => {
      if (!alive()) return
      const d = parse(ev) as { self?: Peer; peers?: unknown[]; resumed?: boolean; resume?: number; maxBytes?: unknown; nearby?: unknown } | undefined
      if (!d || !d.self || typeof d.self.id !== 'string') return
      attempt = 0
      graceMs = typeof d.resume === 'number' && d.resume > 0 && Number.isFinite(d.resume) ? d.resume : 0      // the server's value, not ours
      const resumed = d.resumed === true && d.self.id === base.transport.self.id
      if (graceActive && !resumed) endGrace()          // not the same screen to the relay: what was kept is gone
      else if (graceActive) { clearTimer(graceHandle); graceHandle = undefined; graceActive = false }
      // The relay's limit, capped by ours; a hello without a valid one (an older relay) leaves the option, else the default.
      base.setMaxBytes(typeof d.maxBytes === 'number' && Number.isInteger(d.maxBytes) && d.maxBytes > 0 ? Math.min(d.maxBytes, capBytes ?? d.maxBytes) : undefined)
      setNearbyAvailable(d.nearby !== false)       // only an explicit false switches it off: an older relay that says nothing is nearby as it was
      base.setSelfId(d.self.id)
      lastId = d.self.id
      base.setPeers(Array.isArray(d.peers) ? d.peers : [])
      base.setStatus('open')
      const mineNow = base.transport.self
      if (d.self.name !== mineNow.name || JSON.stringify(d.self.meta ?? null) !== JSON.stringify(mineNow.meta ?? null)) {
        postJson('/update', { device, name: mineNow.name, ...(mineNow.meta ? { meta: mineNow.meta } : {}) })
      }
      if (nearbyOn && !resumed) postJson('/update', { device, nearby: true })      // a resumed screen kept its flag
      for (const env of queue.splice(0)) sendNow(env)
    })
    es.addEventListener('bridge', (ev) => {
      if (!alive()) return
      const d = parse(ev) as { type?: string; id?: string; from?: BridgeIncoming['from']; peer?: Peer; reason?: string } | undefined
      if (!d || typeof d.type !== 'string') return
      if (d.type === 'request' && typeof d.id === 'string' && d.from && typeof d.from.name === 'string') {
        if (incoming.some((r) => r.id === d.id)) return
        const from: BridgeIncoming['from'] = { name: d.from.name }
        if (d.from.meta !== undefined) from.meta = d.from.meta
        if (isUserLabel(d.from.user)) from.user = d.from.user
        const r: BridgeIncoming = { id: d.id, from, t: (opts.now ?? Date.now)() }
        incoming.push(r)
        fire({ type: 'request', ...r })
      } else if ((d.type === 'declined' || d.type === 'expired') && typeof d.id === 'string') {
        incoming = incoming.filter((r) => r.id !== d.id)
        fire({ type: d.type, id: d.id })
      } else if (d.type === 'opened' && cleanPeer(d.peer)) {
        const peer = cleanPeer(d.peer) as Peer
        addBridgePeer(peer)                                    // in `open()` and `peers()` before anybody is told
        fire({ type: 'opened', peer })
      } else if (d.type === 'closed' && cleanPeer(d.peer) && (d.reason === 'closed' || d.reason === 'left' || d.reason === 'idle')) {
        const peer = cleanPeer(d.peer) as Peer
        dropBridgePeer(peer.id)                                // gone from `open()` and `peers()` before anybody is told
        fire({ type: 'closed', peer, reason: d.reason })
      }
    })
    es.addEventListener('peers', (ev) => { if (!alive()) return; const d = parse(ev) as { peers?: unknown[] } | undefined; if (d && Array.isArray(d.peers)) base.setPeers(d.peers) })
    es.addEventListener('message', (ev) => { if (alive()) base.receive(parse(ev)) })
    es.addEventListener('closed', (ev) => {
      if (!alive()) return
      const d = parse(ev) as { reason?: string } | undefined
      // `resumed` here would mean another connection took this id over in place: it is not ours any more, so no resume either.
      if (d?.reason !== 'replaced') return lost(false)     // the relay let this screen go (no resume possible); the stream ends next
      // Another screen took this device id. A device id we chose ourselves is not worth a fight: stop. Else take a new one.
      if (!autoDevice) { base.transport.close(); return }
      device = fresh()
      restart(false)
    })
    es.onerror = () => { if (alive()) lost() }
  }

  /** One bridge call. Not chained with the messages: it needs the answer. */
  async function call(route: string, payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
    const fail = (reason: BridgeReason) => ({ ok: false, status: 0, body: { ok: false, reason } })
    if (closed || base.transport.status !== 'open') return fail('closed')
    const mine = generation
    try {
      const res = await fetcher(withQuery(`/bridge/${route}`), { method: 'POST', headers: headers(), body: JSON.stringify({ device, ...payload }), credentials: 'include' })
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (res.status === 409 && body.reason === 'no-stream' && !closed) restart()
      if (mine !== generation) return fail('closed')           // the connection changed while waiting: the answer is about a gone one
      return { ok: res.ok && body.ok === true, status: res.status, body }
    } catch { return fail('offline') }
  }
  const reasonOf = (r: { status: number; body: Record<string, unknown> }): BridgeReason => {
    const x = r.body.reason
    return x === 'unknown' || x === 'rate' || x === 'closed' || x === 'own' || x === 'already' || x === 'busy' || x === 'limit' || x === 'offline' || x === 'invalid' ? x
      : r.status === 404 ? 'unknown' : r.status === 429 ? 'rate' : r.status === 400 ? 'invalid' : r.status === 409 ? 'closed' : 'offline'
  }
  const asked = async (route: string, payload: Record<string, unknown>): Promise<BridgeAsk> => {
    const r = await call(route, payload)
    return r.ok && typeof r.body.id === 'string' ? { ok: true, id: r.body.id } : { ok: false, reason: reasonOf(r) }
  }
  const answered = async (route: 'accept' | 'decline', id: string): Promise<boolean> => {
    const r = await call(route, { id })
    if (r.ok || r.status === 404) incoming = incoming.filter((x) => x.id !== id)       // answered, or no longer there
    return r.ok
  }
  const bridge: RelayBridge = {
    async offer() {
      const r = await call('offer', {})
      return r.ok && typeof r.body.code === 'string' && typeof r.body.expires === 'number' ? { ok: true, code: r.body.code, expires: r.body.expires } : { ok: false, reason: reasonOf(r) }
    },
    join: (code) => asked('join', { code }),
    async nearby() {
      const r = await call('nearby', {})
      const list = r.ok && Array.isArray(r.body.list) ? r.body.list : []
      return list.filter((x): x is { handle: string; name: string } => typeof x?.handle === 'string' && typeof x.name === 'string').map((x) => ({ handle: x.handle, name: x.name }))
    },
    ask: (handle) => asked('ask', { handle }),
    accept: (id) => answered('accept', id),
    decline: (id) => answered('decline', id),
    async close(peerId) {
      const r = await call('close', { peer: peerId })
      if (r.ok) dropBridgePeer(peerId)              // the answer may come before the relay's events: it is gone from `open()` once this resolves
      return r.ok
    },
    setNearby(on) {
      nearbyOn = !!on
      if (base.transport.status === 'open') postJson('/update', { device, nearby: nearbyOn })
    },
    canNearby: () => nearbyAvailable,
    requests: () => incoming.map((r) => ({ ...r })),
    open: () => base.transport.peers().filter((p) => p.kind === 'bridge'),
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (ev: never) => void)
      return () => { set.delete(fn as (ev: never) => void) }
    },
  }

  connect()
  return Object.assign(base.transport, { bridge })
}
