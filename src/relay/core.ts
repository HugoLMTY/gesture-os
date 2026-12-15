// The relay without its transport: who is connected, who reaches whom, and the routing of envelopes. Pure: no Node API,
// no timers (the clock is injectable). An HTTP adapter (`./http.ts`) and the tests drive it through `connect()`.
// The relay never reads a body and keeps nothing: an envelope lives only while it is being delivered.
import { DEFAULT_MAX_BYTES, newPeerId } from '../transport/types.ts'
import type { Envelope, Peer } from '../transport/types.ts'

export interface RelayWho {
  account: string
  /** Chosen by the client, scoped by the account: two accounts may use the same one. */
  device: string
  name: string
  meta?: Record<string, unknown>
}
export interface RelaySink {
  /** The reachable peers changed (or one of them was renamed). Never lists the connection itself. */
  peers(list: Peer[]): void
  message(env: Envelope): void
  /** The relay ended this connection (`replaced`, `shutdown`); not called after a `close()` of the connection itself. */
  closed?(reason: string): void
}
export type SendFailure = 'closed' | 'invalid' | 'too-big' | 'unreachable' | 'rate'
export type SendResult = { ok: true; delivered: number } | { ok: false; reason: SendFailure }
export interface Connection {
  /** This connection as its peers see it (`kind` is `own`). The id is opaque and new at each connection. */
  readonly self: Peer
  readonly account: string
  readonly device: string
  /** The peers reachable now (the list `sink.peers` was last given, or would be given). */
  peers(): Peer[]
  /** `from` and `t` are stamped here, whatever `msg` carries. */
  send(msg: unknown): SendResult
  update(patch: { name?: string; meta?: Record<string, unknown> }): void
  close(): void
}
export interface RelayCoreOptions {
  now?: () => number
  maxBytes?: number
  maxDevicesPerAccount?: number
  /** Per device: more than `messages` in `perMs` and the message is refused. */
  rate?: { messages: number; perMs: number }
}
export interface RelayCore {
  /** The largest message (JSON bytes) it routes. */
  readonly maxBytes: number
  /** Throws when `who` is malformed, or when the account already has `maxDevicesPerAccount` devices (`err.code === 'limit'`). */
  connect(who: RelayWho, sink: RelaySink): Connection
  /** Opens (default) or closes a bridge between two connections of different accounts (peer ids). False when not applied. */
  bridge(a: string, b: string, open?: boolean): boolean
  bridges(): { a: string; b: string }[]
  stats(): { accounts: number; devices: number; bridges: number }
  /** Ends every connection (`closed('shutdown')`). */
  close(): void
}

/** Largest name and meta (JSON bytes) a screen may announce. */
export const MAX_NAME = 200
export const MAX_META_BYTES = 4096

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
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
  /** What `sink.peers` last got (JSON): a change of it is what triggers a call. */
  sig: string
}

const safe = (fn: () => void) => { try { fn() } catch (err) { console.error(err) } }

export function createRelayCore(opts: RelayCoreOptions = {}): RelayCore {
  const now = opts.now ?? (() => Date.now())
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES
  const maxDevices = opts.maxDevicesPerAccount ?? 32
  const rate = opts.rate ?? { messages: 120, perMs: 1000 }
  const byId = new Map<string, Entry>()
  const byKey = new Map<string, Entry>()
  const bridgeSet = new Set<string>()
  // Kept by device (not by connection) so that reconnecting does not reset the budget.
  const windows = new Map<string, { start: number; count: number }>()
  let closed = false
  const keyOf = (account: string, device: string) => `${account}\u0000${device}`
  const pair = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)
  const reach = (a: Entry, b: Entry): 'own' | 'bridge' | null =>
    a === b ? null : a.account === b.account ? 'own' : bridgeSet.has(pair(a.id, b.id)) ? 'bridge' : null
  const asPeer = (e: Entry, kind: 'own' | 'bridge'): Peer => (e.meta === undefined ? { id: e.id, name: e.name, kind } : { id: e.id, name: e.name, kind, meta: e.meta })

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
      if (!e.open) continue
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
    byId.delete(e.id)
    if (byKey.get(keyOf(e.account, e.device)) === e) byKey.delete(keyOf(e.account, e.device))
    for (const key of [...bridgeSet]) if (key.split('\u0000').includes(e.id)) bridgeSet.delete(key)
    if (reason !== undefined) safe(() => e.sink.closed?.(reason))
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
    if (!e.open) return { ok: false, reason: 'closed' }
    if (!withinBudget(e)) return { ok: false, reason: 'rate' }
    if (!isRecord(msg) || !text(msg.channel, 100) || !text(msg.type, 100)) return { ok: false, reason: 'invalid' }
    if (msg.to !== undefined && !text(msg.to, 200)) return { ok: false, reason: 'invalid' }
    const env: Envelope = { v: 1, channel: msg.channel, type: msg.type, from: e.id, body: msg.body === undefined ? null : msg.body, t: now() }
    if (msg.to !== undefined) env.to = msg.to
    let json: string
    try { json = JSON.stringify(env) } catch { return { ok: false, reason: 'invalid' } }
    if (typeof json !== 'string') return { ok: false, reason: 'invalid' }
    if (byteLength(json) > maxBytes) return { ok: false, reason: 'too-big' }
    const targets: Entry[] = []
    if (env.to !== undefined) {
      const t = byId.get(env.to)
      if (!t || !reach(e, t)) return { ok: false, reason: 'unreachable' }
      targets.push(t)
    } else for (const other of byId.values()) if (reach(e, other)) targets.push(other)
    for (const t of targets) safe(() => t.sink.message(JSON.parse(json) as Envelope))
    return { ok: true, delivered: targets.length }
  }

  return {
    maxBytes,
    connect(who, sink) {
      if (closed) throw new Error('relay: closed')
      if (!isRecord(who) || !text(who.account, 200) || !text(who.device, 200) || typeof who.name !== 'string' || who.name.length > MAX_NAME
        || (who.meta !== undefined && !isValidMeta(who.meta)) || !sink || typeof sink.peers !== 'function' || typeof sink.message !== 'function') {
        throw new TypeError('relay: invalid connection (account, device, name, meta)')
      }
      const key = keyOf(who.account, who.device)
      const previous = byKey.get(key)
      let count = 0
      for (const e of byId.values()) if (e.account === who.account && e !== previous) count++
      if (count >= maxDevices) throw Object.assign(new Error('relay: too many devices for this account'), { code: 'limit' })
      if (previous) drop(previous, 'replaced')
      const t = now()
      for (const [k, w] of windows) if (t - w.start >= rate.perMs || t < w.start) windows.delete(k)
      const e: Entry = { id: newPeerId(), account: who.account, device: who.device, name: who.name, sink, open: true, sig: '[]' }
      if (who.meta !== undefined) e.meta = JSON.parse(JSON.stringify(who.meta)) as Record<string, unknown>
      byId.set(e.id, e)
      byKey.set(key, e)
      // The new connection learns its peers from `peers()` (the first list is not pushed); the others are told now.
      e.sig = JSON.stringify(listFor(e))
      notify()
      const conn: Connection = {
        get self() { return asPeer(e, 'own') },
        account: e.account,
        device: e.device,
        peers: () => (e.open ? listFor(e) : []),
        send: (msg) => send(e, msg),
        update(patch) {
          if (!e.open || !isRecord(patch)) return
          let changed = false
          if (isValidName(patch.name) && patch.name !== e.name) { e.name = patch.name; changed = true }
          if (isValidMeta(patch.meta) && JSON.stringify(patch.meta) !== JSON.stringify(e.meta ?? null)) {
            e.meta = JSON.parse(JSON.stringify(patch.meta)) as Record<string, unknown>
            changed = true
          }
          if (changed) notify()
        },
        close() {
          if (!e.open) return
          drop(e)
          notify()
        },
      }
      return conn
    },
    bridge(a, b, open = true) {
      const x = byId.get(a)
      const y = byId.get(b)
      if (!x || !y || x.account === y.account) return false
      if (open) bridgeSet.add(pair(a, b)); else bridgeSet.delete(pair(a, b))
      notify()
      return true
    },
    bridges() {
      return [...bridgeSet].map((k) => { const [a, b] = k.split('\u0000'); return { a, b } })
    },
    stats() {
      return { accounts: new Set([...byId.values()].map((e) => e.account)).size, devices: byId.size, bridges: bridgeSet.size }
    },
    close() {
      closed = true
      for (const e of [...byId.values()]) drop(e, 'shutdown')
      windows.clear()
    },
  }
}
