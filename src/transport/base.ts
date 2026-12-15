// What every transport shares: listeners, the peers list, the status, stamping and checking of envelopes.
// A transport gives `post` (how an envelope leaves) and calls `receive`, `setPeers` and `setStatus` as things happen.
import { cleanRecipients, DEFAULT_MAX_BYTES, isEnvelope, isPeer, isUserLabel } from './types.ts'
import type { Envelope, Outgoing, Peer, Transport, TransportStatus, WireEnvelope } from './types.ts'

export interface TransportBaseOptions {
  self: Peer
  /**
   * Sends one stamped envelope. False: it could not be queued. Called only while not closed. `env.to` is absent (broadcast), one
   * id, or an array of two or more distinct ids (never this screen's, never empty): the transport delivers to each recipient an
   * envelope whose `to` is that recipient's own id.
   */
  post(env: WireEnvelope): boolean
  /** `self` changed (name, meta): tell the link. */
  announce?(self: Peer): void
  /** Called once by `close()`. */
  leave?(): void
  status?: TransportStatus
  now?: () => number
  maxBytes?: number
}

export interface TransportBase {
  readonly transport: Transport
  /** An envelope came in. Ignored when malformed, from this screen, or for another peer. */
  receive(env: unknown): void
  /** The reachable peers changed (this screen and malformed entries are left out). */
  setPeers(peers: readonly unknown[]): void
  setStatus(status: TransportStatus): void
  /** The link's own limit changed (a relay announces it): the new `maxBytes` of `send()`. Anything but an integer above 0 puts back the limit given at construction (`maxBytes`, else the default). */
  setMaxBytes(n: unknown): void
  /** The link gave this screen another id (a relay does at each connection). `self` becomes a new object. */
  setSelfId(id: string): void
}

const samePeer = (a: Peer, b: Peer): boolean =>
  a.id === b.id && a.name === b.name && a.kind === b.kind && a.user === b.user && JSON.stringify(a.meta ?? null) === JSON.stringify(b.meta ?? null)

export function createTransportBase(o: TransportBaseOptions): TransportBase {
  const now = o.now ?? (() => Date.now())
  const valid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0
  let maxBytes = valid(o.maxBytes) ? o.maxBytes : DEFAULT_MAX_BYTES
  let self: Peer = { ...o.self }
  let status: TransportStatus = o.status ?? 'open'
  let peers: readonly Peer[] = []
  const handlers = new Map<string, Set<(msg: Envelope) => void>>()
  const peerFns = new Set<(peers: readonly Peer[]) => void>()
  const statusFns = new Set<(s: TransportStatus) => void>()
  const safe = (fn: () => void) => { try { fn() } catch (err) { console.error(err) } }
  const add = <T>(set: Set<T>, fn: T): (() => void) => { set.add(fn); return () => { set.delete(fn) } }

  const transport: Transport = {
    get self() { return self },
    get status() { return status },
    peers: () => peers,
    get maxBytes() { return maxBytes },
    send(msg: Outgoing): boolean {
      if (status === 'closed' || !msg || typeof msg.channel !== 'string' || msg.channel === '' || typeof msg.type !== 'string' || msg.type === '') return false
      let to: string | string[] | undefined
      if (Array.isArray(msg.to)) {
        const ids = cleanRecipients(msg.to, self.id)
        if (!ids) return false                    // never a broadcast by default: an unusable list sends nothing
        to = ids.length === 1 ? ids[0] : ids
      } else if (msg.to !== undefined) {
        if (typeof msg.to !== 'string' || msg.to === '' || msg.to === self.id) return false
        to = msg.to
      }
      const env: WireEnvelope = { v: 1, channel: msg.channel, type: msg.type, from: self.id, body: msg.body ?? null, t: now() }
      if (to !== undefined) env.to = to
      let text: string
      try { text = JSON.stringify(env) } catch { return false }
      if (typeof text !== 'string' || text.length > maxBytes) return false
      try { return o.post(JSON.parse(text) as WireEnvelope) } catch (err) { console.error(err); return false }
    },
    on(channel, fn) {
      let set = handlers.get(channel)
      if (!set) handlers.set(channel, (set = new Set()))
      return add(set, fn)
    },
    onPeers: (fn) => add(peerFns, fn),
    onStatus: (fn) => add(statusFns, fn),
    update(patch) {
      if (status === 'closed' || !patch) return
      const next: Peer = { ...self }
      if (typeof patch.name === 'string') next.name = patch.name
      if (patch.meta !== undefined) next.meta = patch.meta
      if (samePeer(self, next)) return
      self = next
      if (o.announce) safe(() => o.announce?.(self))
    },
    close() {
      if (status === 'closed') return
      if (o.leave) safe(() => o.leave?.())
      api.setPeers([])
      api.setStatus('closed')
      handlers.clear(); peerFns.clear(); statusFns.clear()
    },
  }

  const api: TransportBase = {
    transport,
    receive(env) {
      if (status === 'closed' || !isEnvelope(env) || env.from === self.id) return
      if (env.to !== undefined && env.to !== self.id) return
      for (const key of [env.channel, '*']) for (const fn of [...(handlers.get(key) ?? [])]) safe(() => fn(env))
    },
    setPeers(list) {
      if (status === 'closed' && list.length > 0) return
      const seen = new Set<string>()
      const next: Peer[] = []
      for (const p of list) {
        if (!isPeer(p) || p.id === self.id || seen.has(p.id)) continue
        seen.add(p.id)
        const entry: Peer = { id: p.id, name: p.name, kind: p.kind }
        if (p.meta !== undefined) entry.meta = p.meta
        if (isUserLabel(p.user)) entry.user = p.user
        next.push(entry)
      }
      next.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      if (next.length === peers.length && next.every((p, i) => samePeer(p, peers[i]))) return
      peers = next
      for (const fn of [...peerFns]) safe(() => fn(peers))
    },
    setMaxBytes(n) { maxBytes = valid(n) ? n : (valid(o.maxBytes) ? o.maxBytes : DEFAULT_MAX_BYTES) },
    setSelfId(id) {
      if (typeof id === 'string' && id !== '' && id !== self.id) self = { ...self, id }
    },
    setStatus(s) {
      if (s === status) return
      status = s
      for (const fn of [...statusFns]) safe(() => fn(s))
    },
  }
  return api
}
