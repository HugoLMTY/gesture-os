// The relay without its transport: who is connected, who reaches whom, and the routing of envelopes. Pure: no Node API,
// no timers (the clock is injectable; the grace period of a lost stream is a deadline applied by `sweep()` and on use). An HTTP adapter (`./http.ts`) and the tests drive it through `connect()`.
// The relay never reads a body and keeps nothing: an envelope lives only while it is being delivered, except for the short,
// bounded queue of a screen whose stream dropped and may come back (`detach()`, `resumeMs`).
import { cleanRecipients, DEFAULT_MAX_BYTES, MAX_RECIPIENTS, MAX_USER, newPeerId } from '../transport/types.ts'
import type { Envelope, Peer } from '../transport/types.ts'
import { BRIDGE_CODE_ALPHABET, BRIDGE_CODE_LENGTH, normalizeBridgeCode } from '../transport/bridge.ts'

export interface RelayWho {
  account: string
  /** Chosen by the client, scoped by the account: two accounts may use the same one. */
  device: string
  name: string
  meta?: Record<string, unknown>
  /** Where the screen connects from (the HTTP adapter sets it from the request, never from the client). Groups the screens that can be listed as "nearby". */
  address?: string
  /**
   * Who the account is, as the app's server vouches for it (a display name, for the people asked to accept a bridge). Set by the
   * adapter from the app's own authentication, never from the client. Cleaned by `cleanUser` (control characters removed, trimmed,
   * 80 characters at most): anything else is ignored, not an error. A resumed connection takes the one it brings now.
   */
  user?: string
  /**
   * The peer id this screen was last given. Only ever read for the entry of this very account and device, and only to
   * choose between "same screen, resume it" and "another screen, replace it" when that entry is still attached (the
   * relay has not noticed its stream is dead). It grants nothing by itself: the peer id is known to other screens.
   */
  resume?: string
}
/** What a screen is told about its bridges. `from` is all the asked side learns about the asker. */
export type BridgeEvent =
  | { type: 'request'; id: string; from: { name: string; meta?: Record<string, unknown>; user?: string } }
  | { type: 'opened'; peer: Peer }
  | { type: 'closed'; peer: Peer; reason: 'closed' | 'left' | 'idle' }
  | { type: 'declined'; id: string }
  /** A request ended without an answer (time ran out, or the other screen left). */
  | { type: 'expired'; id: string }
export interface RelaySink {
  /** The reachable peers changed (or one of them was renamed). Never lists the connection itself. */
  peers(list: Peer[]): void
  message(env: Envelope): void
  /** Something happened to a bridge of this connection. */
  bridge?(event: BridgeEvent): void
  /** The relay ended this connection (`replaced`, `resumed`, `shutdown`, `overflow`); not called after a `close()` of the connection itself, nor for a detached one. */
  closed?(reason: string): void
}
export type SendFailure = 'closed' | 'invalid' | 'too-big' | 'unreachable' | 'rate'
export type SendResult = { ok: true; delivered: number } | { ok: false; reason: SendFailure }
export type BridgeFailure = 'closed' | 'unknown' | 'rate' | 'own' | 'already' | 'busy' | 'limit'
export type BridgeRequest = { ok: true; id: string } | { ok: false; reason: BridgeFailure }
/** Bridges between two screens that do not share an account. Nothing travels between them before `accept`. */
export interface BridgeApi {
  /** A new short code for this connection (it replaces the previous one). Single use: it dies when someone joins with it. */
  offer(): { ok: true; code: string; expires: number } | { ok: false; reason: 'closed' }
  /** Asks the connection that offered `code` (any case, spaces and dashes ignored). A wrong or expired code is only ever `unknown`. The offerer is told `request`. */
  join(code: string): BridgeRequest
  /** The screens of other accounts that turned `nearby` on and connect from the same address. A hint to propose a bridge, never a proof. `handle` is opaque, single use and short lived. */
  nearby(): { ok: true; list: { handle: string; name: string }[] } | { ok: false; reason: 'closed' | 'rate' }
  /** Asks the screen behind a handle given by `nearby()`. */
  ask(handle: string): BridgeRequest
  /** The asked side opens the bridge (both are told `opened`). False when the request is unknown, expired or not for this connection. */
  accept(id: string): boolean
  /** The asked side declines; the asker is told `declined`, with no reason. */
  decline(id: string): boolean
  /** Either side ends the bridge with this peer (both are told `closed`). False when there is none. */
  close(peerId: string): boolean
}
export interface Connection {
  /** This connection as its peers see it (`kind` is `own`). The id is opaque and new at each connection, unless this one `resumed`. */
  readonly self: Peer
  /** True when this connection took over a detached one, or an attached one it was named for (`who.resume`): same id, same bridges. What was queued for a detached one comes with `ready()`; nothing is queued for an attached one. */
  readonly resumed: boolean
  readonly account: string
  readonly device: string
  /** False when this connection has no address: "nearby" cannot place it (`nearby()` lists nothing, `setNearby` has no effect). The HTTP adapter announces it in `hello`. */
  readonly nearbyAvailable: boolean
  /** The peers reachable now (the list `sink.peers` was last given, or would be given). */
  peers(): Peer[]
  /** `from` and `t` are stamped here, whatever `msg` carries. */
  send(msg: unknown): SendResult
  update(patch: { name?: string; meta?: Record<string, unknown>; nearby?: boolean }): void
  readonly bridge: BridgeApi
  /**
   * Resumed connections only (a no-op otherwise): hands over what was queued while the stream was down, in order, then
   * the peer list again if it changed since `peers()`. Call it once the client has been given its first list (`hello`):
   * until then nothing is delivered, so the client never sees an item before it knows who it is.
   */
  ready(): void
  /**
   * The stream ended and the client did not say it was leaving: the screen stays known for `resumeMs` (same id, same
   * bridges, still listed by the others, nothing reaches the sink and what would have is queued). A `connect()` of the
   * same account and device in that time resumes it; otherwise it goes as with `close()`. With `resumeMs: 0` it is `close()`.
   */
  detach(): void
  /** The deliberate leave: immediate, whatever the grace period. */
  close(): void
}
export interface BridgeOptions {
  /** Life of a code. Default 5 minutes. */
  codeMs?: number
  /** Life of a request nobody answered. Default 60 s. */
  requestMs?: number
  /** Life of a `nearby` handle. Default 5 minutes. */
  handleMs?: number
  /** A bridge with no envelope through it for this long closes. Default 10 minutes. Not applied to bridges opened with `core.bridge()`. */
  idleMs?: number
  /** `join` and `ask` per device (kept across reconnections). Default 5 per minute. */
  attempts?: { max: number; perMs: number }
  /** `nearby()` per device. Default 20 per minute. */
  listings?: { max: number; perMs: number }
  /** Requests waiting for one connection's answer. Default 8. */
  maxRequests?: number
  /** Requests one connection may have waiting. Default 4. */
  maxOutgoing?: number
  /** Open bridges per connection. Default 8. */
  maxBridges?: number
  /** Names given by one `nearby()`. Default 20. */
  maxNearby?: number
}
export interface RelayCoreOptions {
  now?: () => number
  maxBytes?: number
  maxDevicesPerAccount?: number
  /** Per device: more than `messages` in `perMs` and the message is refused. */
  rate?: { messages: number; perMs: number }
  bridge?: BridgeOptions
  /** How long a screen whose stream ended (`detach()`) can come back with the same id, bridges and queue. 0 turns resuming off. Default 10 s. */
  resumeMs?: number
  /** What is kept for a detached screen: more than this and it is dropped for real (it missed something, it cannot resume consistently). Default 256 items and 4 times `maxBytes`. */
  resumeQueue?: { messages?: number; bytes?: number }
}
export interface RelayCore {
  /** The largest message (JSON bytes) it routes. */
  readonly maxBytes: number
  /** The grace period of a detached screen (0: none). The HTTP adapter announces it to the clients. */
  readonly resumeMs: number
  /** Throws when `who` is malformed, or when the account already has `maxDevicesPerAccount` devices (`err.code === 'limit'`). A detached screen of the same account and device is resumed (`resumed`); an attached one is replaced, unless `who.resume` is its peer id: the screen noticed the loss first and is resumed in place (the old sink gets `closed('resumed')`; what was written to the dead stream is lost). */
  connect(who: RelayWho, sink: RelaySink): Connection
  /** Opens (default) or closes a bridge between two connections of different accounts (peer ids). False when not applied. */
  bridge(a: string, b: string, open?: boolean): boolean
  bridges(): { a: string; b: string }[]
  /** Applies every expiry (codes, requests, handles, idle bridges, detached screens past their grace period). The core has no timer: call it now and then (the HTTP adapter does, on its heartbeat). Also applied lazily on use. */
  sweep(at?: number): void
  stats(): { accounts: number; devices: number; detached: number; bridges: number; codes: number; requests: number }
  /** Ends every connection (`closed('shutdown')`). */
  close(): void
}

/** Largest name and meta (JSON bytes) a screen may announce. */
export const MAX_NAME = 200
export const MAX_META_BYTES = 4096

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
/** The display name of an account as the relay will stamp it: control characters removed, trimmed, 1 to 80 characters. Anything else (not a string, empty, too long) is `undefined`. */
export function cleanUser(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 4 * MAX_USER) return undefined
  const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim()
  return s !== '' && s.length <= MAX_USER ? s : undefined
}
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v !== '' && v.length <= max

/** True for a name that can be announced. */
export const isValidName = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_NAME
/** True for a meta that can be announced: a JSON object that is small enough. */
export function isValidMeta(v: unknown): v is Record<string, unknown> {
  if (!isRecord(v)) return false
  try { const s = JSON.stringify(v); return typeof s === 'string' && s.length <= MAX_META_BYTES } catch { return false }
}

interface Entry {
  id: string
  account: string
  device: string
  name: string
  meta?: Record<string, unknown>
  sink: RelaySink
  open: boolean
  address?: string
  user?: string
  nearby: boolean
  /** The live code (normalised), if any. */
  code?: string
  /** What `sink.peers` last got (JSON): a change of it is what triggers a call. */
  sig: string
  /** Bumped at each resume: a connection object of an earlier one is inert. */
  gen: number
  /** The stream is gone and the screen waits for its comeback until `until`. */
  detached: boolean
  until: number
  /** Resumed, `ready()` not called yet: still queueing, so that nothing comes before the client's first list. */
  holding: boolean
  queue: Queued[]
  queueBytes: number
}
type Item = { kind: 'message'; json: string } | { kind: 'bridge'; ev: BridgeEvent }
type Queued = Item & { size: number }

const safe = (fn: () => void) => { try { fn() } catch (err) { console.error(err) } }

interface Request { id: string; asker: string; asked: string; expires: number }
interface Link { a: string; b: string; last: number; /** False for `core.bridge()`: the app opened it, the app closes it. */ idle: boolean }

function newCode(): string {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto
  if (!c || typeof c.getRandomValues !== 'function') throw new Error('relay: no crypto.getRandomValues for bridge codes')
  const n = BRIDGE_CODE_ALPHABET.length
  const limit = 256 - (256 % n)               // no modulo bias
  const buf = new Uint8Array(16)
  let out = ''
  while (out.length < BRIDGE_CODE_LENGTH) {
    c.getRandomValues(buf)
    for (const b of buf) if (b < limit && out.length < BRIDGE_CODE_LENGTH) out += BRIDGE_CODE_ALPHABET[b % n]
  }
  return out
}

export function createRelayCore(opts: RelayCoreOptions = {}): RelayCore {
  const now = opts.now ?? (() => Date.now())
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES
  const resumeMs = opts.resumeMs ?? 10_000
  if (typeof resumeMs !== 'number' || !Number.isFinite(resumeMs) || resumeMs < 0) throw new TypeError('relay: resumeMs must be a number of milliseconds, 0 or more')
  const queueMax = opts.resumeQueue?.messages ?? 256
  const queueBytes = opts.resumeQueue?.bytes ?? 4 * maxBytes
  const maxDevices = opts.maxDevicesPerAccount ?? 32
  const rate = opts.rate ?? { messages: 120, perMs: 1000 }
  const bo = opts.bridge ?? {}
  const codeMs = bo.codeMs ?? 5 * 60_000
  const requestMs = bo.requestMs ?? 60_000
  const handleMs = bo.handleMs ?? 5 * 60_000
  const idleMs = bo.idleMs ?? 10 * 60_000
  const attempts = bo.attempts ?? { max: 5, perMs: 60_000 }
  const listings = bo.listings ?? { max: 20, perMs: 60_000 }
  const maxRequests = bo.maxRequests ?? 8
  const maxOutgoing = bo.maxOutgoing ?? 4
  const maxBridges = bo.maxBridges ?? 8
  const maxNearby = bo.maxNearby ?? 20
  const byId = new Map<string, Entry>()
  const byKey = new Map<string, Entry>()
  const links = new Map<string, Link>()
  const codes = new Map<string, { owner: string; expires: number }>()
  const requests = new Map<string, Request>()
  const handles = new Map<string, { asker: string; target: string; expires: number }>()
  const attemptWindows = new Map<string, { start: number; count: number }>()
  const listingWindows = new Map<string, { start: number; count: number }>()
  // Kept by device (not by connection) so that reconnecting does not reset the budget.
  const windows = new Map<string, { start: number; count: number }>()
  let closed = false
  let nDetached = 0
  const keyOf = (account: string, device: string) => `${account}\u0000${device}`
  const pair = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)
  const reach = (a: Entry, b: Entry): 'own' | 'bridge' | null =>
    a === b ? null : a.account === b.account ? 'own' : links.has(pair(a.id, b.id)) ? 'bridge' : null
  const asPeer = (e: Entry, kind: 'own' | 'bridge'): Peer => {
    const p: Peer = { id: e.id, name: e.name, kind }
    if (e.meta !== undefined) p.meta = e.meta
    if (e.user !== undefined) p.user = e.user
    return p
  }

  const listFor = (e: Entry): Peer[] => {
    const list: Peer[] = []
    for (const other of byId.values()) {
      const kind = reach(e, other)
      if (kind) list.push(asPeer(other, kind))
    }
    return list
  }
  const notify = () => {
    for (const e of [...byId.values()]) {
      if (!e.open || e.detached || e.holding) continue      // a detached screen reads its list again when it resumes
      const list = listFor(e)
      const sig = JSON.stringify(list)
      if (sig === e.sig) continue
      e.sig = sig
      safe(() => e.sink.peers(list))
    }
  }
  const drop = (e: Entry, reason?: string) => {
    if (!e.open) return
    e.open = false
    const wasDetached = e.detached
    if (wasDetached) nDetached--
    e.detached = false; e.holding = false; e.queue = []; e.queueBytes = 0
    byId.delete(e.id)
    if (byKey.get(keyOf(e.account, e.device)) === e) byKey.delete(keyOf(e.account, e.device))
    forget(e)
    if (reason !== undefined && !wasDetached) safe(() => e.sink.closed?.(reason))     // a detached sink is not called any more
  }
  const queueing = (e: Entry) => e.detached || e.holding
  /** Keeps an item for a screen that cannot take it now. Past the limits the screen is dropped for real and false is returned. */
  const enqueue = (e: Entry, item: Item, size: number): boolean => {
    if (e.queue.length >= queueMax || e.queueBytes + size > queueBytes) {
      drop(e, 'overflow')
      notify()
      return false
    }
    e.queue.push({ ...item, size } as Queued)
    e.queueBytes += size
    return true
  }
  const sizeOf = (s: string): number => new TextEncoder().encode(s).length
  /** Drops the detached screens whose grace period is over: what `close()` does, as of their deadline. */
  const reap = (t: number): boolean => {
    if (nDetached === 0) return false
    let any = false
    for (const e of [...byId.values()]) if (e.detached && t >= e.until) { drop(e); any = true }
    if (any) notify()
    return any
  }
  const withinBudget = (e: Entry): boolean => {
    const key = keyOf(e.account, e.device)
    const t = now()
    let w = windows.get(key)
    if (!w || t - w.start >= rate.perMs || t < w.start) windows.set(key, (w = { start: t, count: 0 }))
    w.count++
    return w.count <= rate.messages
  }
  const byteLength = (s: string): number => {
    if (s.length > maxBytes) return s.length
    if (s.length * 3 <= maxBytes) return 0
    return new TextEncoder().encode(s).length
  }

  const send = (e: Entry, msg: unknown): SendResult => {
    if (!e.open || e.detached) return { ok: false, reason: 'closed' }
    reap(now())
    if (links.size > 0 && expireIdle(now())) notify()
    if (!withinBudget(e)) return { ok: false, reason: 'rate' }
    if (!isRecord(msg) || !text(msg.channel, 100) || !text(msg.type, 100)) return { ok: false, reason: 'invalid' }
    // `to`: one id, a list of ids (one message for the size and the rate, a copy for each reachable one), or absent (broadcast).
    let to: string | string[] | undefined
    if (Array.isArray(msg.to)) {
      if (msg.to.length > MAX_RECIPIENTS || !msg.to.every((id) => text(id, 200))) return { ok: false, reason: 'invalid' }
      const ids = cleanRecipients(msg.to, e.id)
      if (!ids) return { ok: false, reason: 'invalid' }          // empty once cleaned: never a broadcast
      to = ids
    } else if (msg.to !== undefined) {
      if (!text(msg.to, 200)) return { ok: false, reason: 'invalid' }
      to = msg.to
    }
    const env: Envelope = { v: 1, channel: msg.channel, type: msg.type, from: e.id, body: msg.body === undefined ? null : msg.body, t: now() }
    // Measured as sent (the whole list in `to`); each recipient is handed `to` as its own id, which is never longer than that.
    let json: string
    try { json = JSON.stringify(to === undefined ? env : { ...env, to }) } catch { return { ok: false, reason: 'invalid' } }
    if (typeof json !== 'string') return { ok: false, reason: 'invalid' }
    if (byteLength(json) > maxBytes) return { ok: false, reason: 'too-big' }
    const targets: Entry[] = []
    if (Array.isArray(to)) {
      for (const id of to) { const t = byId.get(id); if (t && reach(e, t)) targets.push(t) }       // unknown or unreachable ids are skipped
      if (targets.length === 0) return { ok: false, reason: 'unreachable' }
    } else if (to !== undefined) {
      const t = byId.get(to)
      if (!t || !reach(e, t)) return { ok: false, reason: 'unreachable' }
      targets.push(t)
    } else for (const other of byId.values()) if (reach(e, other)) targets.push(other)
    if (typeof to === 'string') env.to = to
    for (const t of targets) {
      const l = e.account === t.account ? undefined : linkOf(e.id, t.id)
      if (l) l.last = env.t              // traffic keeps a bridge alive
      const mine = Array.isArray(to) ? JSON.stringify({ ...env, to: t.id }) : json
      if (queueing(t)) enqueue(t, { kind: 'message', json: mine }, sizeOf(mine))
      else safe(() => t.sink.message(JSON.parse(mine) as Envelope))
    }
    return { ok: true, delivered: targets.length }
  }

  // ---- bridges ----
  const emit = (e: Entry | undefined, ev: BridgeEvent) => {
    if (!e || !e.open || closed) return
    if (queueing(e)) enqueue(e, { kind: 'bridge', ev }, sizeOf(JSON.stringify(ev)))
    else safe(() => e.sink.bridge?.(ev))
  }
  const asked = (e: Entry): { name: string; meta?: Record<string, unknown>; user?: string } => {
    const from: { name: string; meta?: Record<string, unknown>; user?: string } = { name: e.name }
    if (e.meta !== undefined) from.meta = e.meta
    if (e.user !== undefined) from.user = e.user
    return from
  }
  const linkOf = (a: string, b: string) => links.get(pair(a, b))
  const countLinks = (id: string) => { let n = 0; for (const l of links.values()) if (l.a === id || l.b === id) n++; return n }
  const within = (map: Map<string, { start: number; count: number }>, e: Entry, lim: { max: number; perMs: number }, t: number): boolean => {
    const key = keyOf(e.account, e.device)
    let w = map.get(key)
    if (!w || t - w.start >= lim.perMs || t < w.start) map.set(key, (w = { start: t, count: 0 }))
    return ++w.count <= lim.max
  }
  /** Ends a request: `declined` tells the asker only; `expired` tells both (or the one left, when the other is gone). */
  const endRequest = (r: Request, how: 'declined' | 'expired') => {
    requests.delete(r.id)
    if (how === 'declined') emit(byId.get(r.asker), { type: 'declined', id: r.id })
    else { emit(byId.get(r.asker), { type: 'expired', id: r.id }); emit(byId.get(r.asked), { type: 'expired', id: r.id }) }
  }
  /** Removes a bridge, tells the peer lists, then the sides (except `except`, which is gone): a screen gets its new list before the `closed` event, as with `opened`. */
  const endLink = (l: Link, reason: 'closed' | 'left' | 'idle', except?: Entry) => {
    links.delete(pair(l.a, l.b))
    notify()
    const a = except?.id === l.a ? except : byId.get(l.a), b = except?.id === l.b ? except : byId.get(l.b)
    if (a && b) {
      if (a !== except) emit(a, { type: 'closed', peer: asPeer(b, 'bridge'), reason })
      if (b !== except) emit(b, { type: 'closed', peer: asPeer(a, 'bridge'), reason })
    }
  }
  const expireIdle = (t: number): boolean => {
    let any = false
    for (const l of [...links.values()]) if (l.idle && t >= l.last && t - l.last >= idleMs) { endLink(l, 'idle'); any = true }
    return any
  }
  const expire = (t: number) => {
    reap(t)
    for (const [code, c] of [...codes]) if (c.expires <= t) { codes.delete(code); const o = byId.get(c.owner); if (o?.code === code) o.code = undefined }
    for (const [h, v] of [...handles]) if (v.expires <= t) handles.delete(h)
    for (const r of [...requests.values()]) if (r.expires <= t) endRequest(r, 'expired')
    if (expireIdle(t)) notify()
  }
  /** What goes when a connection goes: its code, its handles, its requests, its bridges (the other side is told `left`). */
  const forget = (e: Entry) => {
    if (e.code) codes.delete(e.code)
    for (const [h, v] of [...handles]) if (v.asker === e.id || v.target === e.id) handles.delete(h)
    for (const r of [...requests.values()]) if (r.asker === e.id || r.asked === e.id) endRequest(r, 'expired')
    for (const l of [...links.values()]) if (l.a === e.id || l.b === e.id) endLink(l, 'left', e)
  }
  const ask = (asker: Entry, target: Entry, t: number): BridgeRequest => {
    if (linkOf(asker.id, target.id)) return { ok: false, reason: 'already' }
    for (const r of requests.values()) if (r.asker === asker.id && r.asked === target.id) return { ok: true, id: r.id }
    let incoming = 0, outgoing = 0
    for (const r of requests.values()) { if (r.asked === target.id) incoming++; if (r.asker === asker.id) outgoing++ }
    if (incoming >= maxRequests) return { ok: false, reason: 'busy' }
    if (outgoing >= maxOutgoing || countLinks(asker.id) >= maxBridges || countLinks(target.id) >= maxBridges) return { ok: false, reason: 'limit' }
    const r: Request = { id: newPeerId(), asker: asker.id, asked: target.id, expires: t + requestMs }
    requests.set(r.id, r)
    emit(target, { type: 'request', id: r.id, from: asked(asker) })
    return { ok: true, id: r.id }
  }
  const bridgeApi = (e: Entry, live: () => boolean): BridgeApi => ({
    offer() {
      if (!live()) return { ok: false, reason: 'closed' }
      const t = now()
      expire(t)
      if (e.code) codes.delete(e.code)
      let code = newCode()
      while (codes.has(code)) code = newCode()
      e.code = code
      const expires = t + codeMs
      codes.set(code, { owner: e.id, expires })
      return { ok: true, code, expires }
    },
    join(raw) {
      if (!live()) return { ok: false, reason: 'closed' }
      const t = now()
      expire(t)
      if (!within(attemptWindows, e, attempts, t)) return { ok: false, reason: 'rate' }
      const code = normalizeBridgeCode(raw)
      const c = code === null ? undefined : codes.get(code)
      const owner = c && byId.get(c.owner)
      if (!code || !owner) return { ok: false, reason: 'unknown' }
      if (owner.account === e.account) return { ok: false, reason: 'own' }       // they already see each other
      const r = ask(e, owner, t)
      if (r.ok) { codes.delete(code); owner.code = undefined }                    // single use, and only once it worked
      return r
    },
    nearby() {
      if (!live()) return { ok: false, reason: 'closed' }
      const t = now()
      expire(t)
      if (!within(listingWindows, e, listings, t)) return { ok: false, reason: 'rate' }
      const list: { handle: string; name: string }[] = []
      if (e.address === undefined) return { ok: true, list }
      for (const o of byId.values()) {
        if (list.length >= maxNearby) break
        if (o === e || o.account === e.account || !o.nearby || o.address !== e.address || linkOf(e.id, o.id)) continue
        let handle: string | undefined
        for (const [h, v] of handles) if (v.asker === e.id && v.target === o.id) handle = h
        if (handle === undefined) { handle = newPeerId(); handles.set(handle, { asker: e.id, target: o.id, expires: t + handleMs }) }
        list.push({ handle, name: o.name })
      }
      return { ok: true, list }
    },
    ask(handle) {
      if (!live()) return { ok: false, reason: 'closed' }
      const t = now()
      expire(t)
      if (!within(attemptWindows, e, attempts, t)) return { ok: false, reason: 'rate' }
      const h = typeof handle === 'string' ? handles.get(handle) : undefined
      const target = h && h.asker === e.id ? byId.get(h.target) : undefined
      if (!h || !target || !target.nearby || target.account === e.account || target.address === undefined || target.address !== e.address) return { ok: false, reason: 'unknown' }
      const r = ask(e, target, t)
      if (r.ok) handles.delete(handle)
      return r
    },
    accept(id) {
      if (!live()) return false
      expire(now())
      const r = requests.get(id)
      if (!r || r.asked !== e.id) return false
      const other = byId.get(r.asker)
      if (!other) { endRequest(r, 'expired'); return false }
      if (countLinks(e.id) >= maxBridges || countLinks(other.id) >= maxBridges) { endRequest(r, 'declined'); return false }
      requests.delete(id)
      for (const x of [...requests.values()]) if ((x.asker === e.id && x.asked === other.id) || (x.asker === other.id && x.asked === e.id)) endRequest(x, 'expired')
      const [a, b] = e.id < other.id ? [e.id, other.id] : [other.id, e.id]
      links.set(pair(a, b), { a, b, last: now(), idle: true })
      notify()
      emit(other, { type: 'opened', peer: asPeer(e, 'bridge') })
      emit(e, { type: 'opened', peer: asPeer(other, 'bridge') })
      return true
    },
    decline(id) {
      if (!live()) return false
      expire(now())
      const r = requests.get(id)
      if (!r || r.asked !== e.id) return false
      endRequest(r, 'declined')
      return true
    },
    close(peerId) {
      if (!live() || typeof peerId !== 'string') return false
      const l = linkOf(e.id, peerId)
      if (!l) return false
      endLink(l, 'closed')
      notify()
      return true
    },
  })

  /** The handle of one connection to an entry. A later resume makes an earlier handle inert (`gen`). */
  const connection = (e: Entry, resumed: boolean): Connection => {
    const gen = e.gen
    const mine = () => e.open && e.gen === gen
    const live = () => mine() && !e.detached
    const close = () => {
      if (!mine()) return
      drop(e)
      notify()
    }
    return {
      bridge: bridgeApi(e, live),
      get self() { return asPeer(e, 'own') },
      account: e.account,
      device: e.device,
      get nearbyAvailable() { return e.address !== undefined },
      resumed,
      peers: () => (live() ? listFor(e) : []),
      send: (msg) => (live() ? send(e, msg) : { ok: false, reason: 'closed' }),
      update(patch) {
        if (!live() || !isRecord(patch)) return
        let changed = false
        if (isValidName(patch.name) && patch.name !== e.name) { e.name = patch.name; changed = true }
        if (isValidMeta(patch.meta) && JSON.stringify(patch.meta) !== JSON.stringify(e.meta ?? null)) {
          e.meta = JSON.parse(JSON.stringify(patch.meta)) as Record<string, unknown>
          changed = true
        }
        if (typeof patch.nearby === 'boolean') e.nearby = patch.nearby
        if (changed) notify()
      },
      ready() {
        if (!live() || !e.holding) return
        // Still holding while the queue is handed over: what a sink sends in reaction waits behind it, so the order holds.
        while (e.queue.length > 0 && live()) {
          const item = e.queue.shift() as Queued
          e.queueBytes -= item.size
          if (item.kind === 'message') safe(() => e.sink.message(JSON.parse(item.json) as Envelope))
          else safe(() => e.sink.bridge?.(item.ev))
        }
        if (!live()) return
        e.holding = false
        const list = listFor(e)
        const sig = JSON.stringify(list)
        if (sig !== e.sig) { e.sig = sig; safe(() => e.sink.peers(list)) }      // the list moved since `peers()` was read
      },
      detach() {
        if (!mine() || e.detached) return
        if (resumeMs <= 0) { close(); return }
        e.detached = true
        e.until = now() + resumeMs
        nDetached++
      },
      close,
    }
  }

  return {
    maxBytes,
    resumeMs,
    connect(who, sink) {
      if (closed) throw new Error('relay: closed')
      if (!isRecord(who) || !text(who.account, 200) || !text(who.device, 200) || typeof who.name !== 'string' || who.name.length > MAX_NAME
        || (who.meta !== undefined && !isValidMeta(who.meta)) || !sink || typeof sink.peers !== 'function' || typeof sink.message !== 'function') {
        throw new TypeError('relay: invalid connection (account, device, name, meta)')
      }
      reap(now())                                  // a screen past its grace period is gone: it is not resumed, nor counted
      const key = keyOf(who.account, who.device)
      const previous = byKey.get(key)
      let count = 0
      for (const e of byId.values()) if (e.account === who.account && e !== previous) count++     // a detached screen counts: it may come back
      if (count >= maxDevices) throw Object.assign(new Error('relay: too many devices for this account'), { code: 'limit' })
      const address = typeof who.address === 'string' && who.address !== '' ? who.address : undefined
      const user = cleanUser(who.user)
      const meta = who.meta === undefined ? undefined : (JSON.parse(JSON.stringify(who.meta)) as Record<string, unknown>)
      // The same device is back. A detached entry resumes whatever it presents (the device id identifies it). An attached one
      // (the relay has not noticed the loss yet) resumes only for the peer id it was given: a duplicated tab has none to show.
      if (previous && (previous.detached || (resumeMs > 0 && typeof who.resume === 'string' && who.resume === previous.id))) {
        // Same id, same bridges, same requests. What it announces now replaces what it announced.
        const e = previous
        const old = e.sink
        const wasDetached = e.detached
        if (wasDetached) nDetached--
        e.detached = false
        e.holding = true                           // the layer says when the client knows its list (`ready()`)
        e.gen++
        e.sink = sink
        e.address = address
        if (!wasDetached) { e.queue = []; e.queueBytes = 0 }       // nothing is replayed: what went to the dead stream is lost
        let changed = false
        if (e.name !== who.name) { e.name = who.name; changed = true }
        if (JSON.stringify(meta ?? null) !== JSON.stringify(e.meta ?? null)) { e.meta = meta; changed = true }
        if (user !== e.user) { e.user = user; changed = true }      // the session may have changed: the new call's label, not the old one
        e.sig = JSON.stringify(listFor(e))
        if (changed) notify()                      // the others hear of it only when something visible changed
        if (!wasDetached) safe(() => old.closed?.('resumed'))      // after the swap: the old sink is not called again
        return connection(e, true)
      }
      if (previous) drop(previous, 'replaced')
      const t = now()
      for (const [k, w] of windows) if (t - w.start >= rate.perMs || t < w.start) windows.delete(k)
      const e: Entry = {
        id: newPeerId(), account: who.account, device: who.device, name: who.name, sink, open: true, nearby: false, sig: '[]',
        gen: 0, detached: false, until: 0, holding: false, queue: [], queueBytes: 0,
      }
      if (address !== undefined) e.address = address
      if (user !== undefined) e.user = user
      if (meta !== undefined) e.meta = meta
      byId.set(e.id, e)
      byKey.set(key, e)
      // The new connection learns its peers from `peers()` (the first list is not pushed); the others are told now.
      e.sig = JSON.stringify(listFor(e))
      notify()
      return connection(e, false)
    },
    bridge(a, b, open = true) {
      const x = byId.get(a)
      const y = byId.get(b)
      if (!x || !y || x.account === y.account) return false
      const existing = linkOf(a, b)
      if (open && !existing) {
        const [p, q] = a < b ? [a, b] : [b, a]
        links.set(pair(a, b), { a: p, b: q, last: now(), idle: false })
        notify()
        emit(x, { type: 'opened', peer: asPeer(y, 'bridge') })
        emit(y, { type: 'opened', peer: asPeer(x, 'bridge') })
      } else if (!open && existing) { endLink(existing, 'closed'); notify() }
      return true
    },
    bridges() {
      return [...links.values()].map((l) => ({ a: l.a, b: l.b }))
    },
    sweep(at) { expire(at ?? now()) },
    stats() {
      return { accounts: new Set([...byId.values()].map((e) => e.account)).size, devices: byId.size, detached: nDetached, bridges: links.size, codes: codes.size, requests: requests.size }
    },
    close() {
      closed = true
      for (const e of [...byId.values()]) drop(e, 'shutdown')
      windows.clear()
      attemptWindows.clear()
      listingWindows.clear()
      codes.clear(); requests.clear(); handles.clear(); links.clear()
    },
  }
}
