// A direct path between two screens, when one exists. Two browsers can only talk without the server through WebRTC,
// and WebRTC needs a third party to introduce them: the `base` transport (the relay) carries the introduction, in the
// reserved channel `signal`. When a data channel opens, the messages between those two screens go direct; otherwise
// everything stays on `base`, with no difference for the layers above. No TURN: the relay is the fallback.
// No DOM types here: the few WebRTC members used are declared structurally, as `relay.ts` does for EventSource.
import { cleanRecipients, DEFAULT_MAX_BYTES, isEnvelope } from './types.ts'
import type { Envelope, Outgoing, Peer, Transport } from './types.ts'

/** Reserved: offers, answers and ICE candidates travel in it on `base`. Never delivered to `on()`, even `'*'`, and refused by `send`. */
export const CHANNEL_SIGNAL = 'signal'

export interface RTCDataChannelLike {
  readonly readyState: string
  readonly bufferedAmount?: number
  // Handler parameters are `any` so that the DOM classes are assignable under `strictFunctionTypes`.
  onopen: ((ev: any) => void) | null
  onclose: ((ev: any) => void) | null
  onerror: ((ev: any) => void) | null
  onmessage: ((ev: any) => void) | null
  send(data: string): void
  close(): void
}
export interface RTCPeerConnectionLike {
  readonly connectionState?: string
  onicecandidate: ((ev: any) => void) | null
  ondatachannel: ((ev: any) => void) | null
  onconnectionstatechange: ((ev: any) => void) | null
  createOffer(): Promise<{ type: any; sdp?: string }>
  createAnswer(): Promise<{ type: any; sdp?: string }>
  setLocalDescription(desc: any): Promise<void>
  setRemoteDescription(desc: any): Promise<void>
  addIceCandidate(candidate: any): Promise<void>
  createDataChannel(label: string, init?: { ordered?: boolean }): RTCDataChannelLike
  close(): void
}
export type RTCPeerConnectionCtor = new (config?: { iceServers?: { urls: string | string[] }[] }) => RTCPeerConnectionLike

export type Route = 'direct' | 'relay'

export interface DirectTransportOptions {
  /** Default `globalThis.RTCPeerConnection`. Absent: a pure pass-through of `base` (everything stays `relay`). */
  RTCPeerConnection?: RTCPeerConnectionCtor
  /** Default `[]`: host candidates only, so two screens on the same network. Add a STUN server to cross simple NATs. */
  iceServers?: { urls: string | string[] }[]
  /** Which peers to try a direct path with. Default `['own']`. */
  kinds?: ('own' | 'bridge')[]
  /** What may go direct: a list of channels or a test. Default: every channel. Everything else uses `base`. */
  channels?: string[] | ((channel: string) => boolean)
  /** A message whose JSON is longer goes through `base`. Default 60 KiB (stays under the 64 KiB every browser takes). */
  maxDirectBytes?: number
  /** Give up on a peer for now when its channel is not open after this long. Default 8000. */
  connectTimeoutMs?: number
  /** Before trying that peer again. Default 30000. */
  retryMs?: number
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

export interface DirectTransport extends Transport {
  /** `direct` when a data channel to this peer is open, else `relay` (also for an unknown peer). */
  route(peerId: string): Route
  /** The route of every peer of `peers()`. */
  routes(): Record<string, Route>
  /** Called when a peer's route changes (also when a peer with a direct path leaves: `relay`). Returns unsubscribe. */
  onRoute(fn: (peerId: string, route: Route) => void): () => void
}

interface Link {
  peerId: string
  sid: string
  initiator: boolean
  pc: RTCPeerConnectionLike
  dc: RTCDataChannelLike | null
  open: boolean
  remoteSet: boolean
  pending: unknown[]
  /** Our candidates wait here until our description has gone out: the peer must see the offer or answer first. */
  outbox: unknown[] | null
  timer: unknown
  dead: boolean
}

const BUFFER_MAX = 256 * 1024
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Wraps `base` (normally a `relayTransport`) and opens a WebRTC data channel to each peer of an allowed kind. It is a
 * `Transport` with the contract of `types.ts`; `self`, `status`, `peers()`, `onPeers`, `onStatus` and `update` are
 * `base`'s, and `close()` closes every channel and then `base`.
 *
 * Signalling: the peer with the smaller id offers, so two screens never both do; an offer that meets one of ours in
 * flight is settled by the same rule (the smaller id wins), and every attempt carries a session id so that a late
 * answer or candidate of an abandoned attempt is ignored. One connection, one ordered reliable channel per peer.
 *
 * Sending: an addressed message goes direct when that peer's channel is open, the channel is allowed and the message
 * fits `maxDirectBytes`; else through `base`. A broadcast goes through `base` as ONE message while no peer has an open
 * channel; as soon as one has, it is split: direct to each peer with an open channel, and through `base` addressed
 * (`to`) to each of the others. Each peer gets it exactly once, and none is skipped, because `base` reaches exactly
 * `base.peers()`. Cost: with a mix, the others cost one `base` message each (they count against the relay's rate).
 * A message to several chosen peers (`to` an array) is split the same way: direct to each listed peer whose channel is open,
 * and the rest in ONE `base` message addressed to the remaining ids (a single one when none has a channel). An array that is
 * unusable (see `Outgoing.to`) is refused here, as `base` would, never turned into a broadcast.
 *
 * Ordering: each route keeps its order (data channel ordered, `base` ordered), but while a route changes, two messages
 * sent one after the other may arrive in the other order. Protocols that acknowledge tolerate it.
 *
 * Receiving direct: the envelope is rebuilt here. `from` is the peer the channel belongs to, never the payload's; `t` is
 * the payload's if it is a finite number, else the local clock; `to` is this screen when the payload was addressed, and
 * absent when it was a broadcast (so a handler cannot tell the route). Malformed or too big (over `maxBytes`, which is `base`'s: 256 KiB when it has none) is dropped.
 */
export function directTransport(base: Transport, opts: DirectTransportOptions = {}): DirectTransport {
  const Ctor = opts.RTCPeerConnection ?? (globalThis as { RTCPeerConnection?: RTCPeerConnectionCtor }).RTCPeerConnection
  const iceServers = opts.iceServers ?? []
  const kinds = new Set(opts.kinds ?? ['own'])
  const allow = opts.channels
  const maxDirect = opts.maxDirectBytes ?? 60 * 1024
  const connectMs = opts.connectTimeoutMs ?? 8000
  const retryMs = opts.retryMs ?? 30000
  const now = opts.now ?? (() => Date.now())
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))

  const links = new Map<string, Link>()
  const retries = new Map<string, unknown>()
  const direct = new Set<string>()
  const handlers = new Map<string, Set<(msg: Envelope) => void>>()
  const routeFns = new Set<(peerId: string, route: Route) => void>()
  const unsubs: (() => void)[] = []
  let closed = false
  let counter = 0
  let lastSelf = base.self.id

  // One limit for both routes: the wrapped transport's (a relay's follows the server), so that a message is accepted or refused the same whatever path it takes.
  const limit = (): number => (typeof base.maxBytes === 'number' && base.maxBytes > 0 ? base.maxBytes : DEFAULT_MAX_BYTES)
  const safe = (fn: () => void) => { try { fn() } catch (err) { console.error(err) } }
  const channelAllowed = (channel: string): boolean => {
    if (allow === undefined) return true
    try { return Array.isArray(allow) ? allow.includes(channel) : allow(channel) === true } catch { return false }
  }
  const eligible = (p: Peer | undefined): p is Peer => p !== undefined && kinds.has(p.kind)
  const peerOf = (id: string): Peer | undefined => base.peers().find((p) => p.id === id)
  const initiates = (peerId: string): boolean => base.self.id < peerId

  const setRoute = (peerId: string, on: boolean) => {
    if (on === direct.has(peerId)) return
    if (on) direct.add(peerId); else direct.delete(peerId)
    for (const fn of [...routeFns]) safe(() => fn(peerId, on ? 'direct' : 'relay'))
  }
  const signal = (peerId: string, type: string, body: Record<string, unknown>) => { base.send({ channel: CHANNEL_SIGNAL, type, to: peerId, body }) }

  // Closes one attempt and everything it holds. Idempotent. Handlers are detached first so that closing cannot re-enter.
  const teardown = (link: Link) => {
    if (link.dead) return
    link.dead = true
    if (link.timer !== undefined) clearTimer(link.timer)
    link.timer = undefined
    if (links.get(link.peerId) === link) links.delete(link.peerId)
    const { dc, pc } = link
    if (dc) { dc.onopen = dc.onclose = dc.onerror = dc.onmessage = null; try { dc.close() } catch { /* already closed */ } }
    pc.onicecandidate = pc.ondatachannel = pc.onconnectionstatechange = null
    try { pc.close() } catch { /* already closed */ }
    setRoute(link.peerId, false)
  }
  const cancelRetry = (peerId: string) => {
    const h = retries.get(peerId)
    if (h !== undefined) { clearTimer(h); retries.delete(peerId) }
  }
  // An attempt ended without a working channel (or the channel died): stay on the relay, and the initiator tries again later.
  const fail = (link: Link) => {
    const peerId = link.peerId
    const wasCurrent = links.get(peerId) === link
    teardown(link)
    if (!wasCurrent || closed || !link.initiator) return
    cancelRetry(peerId)
    retries.set(peerId, setTimer(() => { retries.delete(peerId); reconcile() }, retryMs))
  }

  const receiveDirect = (link: Link, data: unknown) => {
    if (link.dead || closed || typeof data !== 'string' || data.length > limit()) return
    let p: unknown
    try { p = JSON.parse(data) } catch { return }
    if (!isRecord(p) || p.channel === CHANNEL_SIGNAL) return
    const t = typeof p.t === 'number' && Number.isFinite(p.t) ? p.t : now()
    const env: Record<string, unknown> = { v: p.v, channel: p.channel, type: p.type, from: link.peerId, body: p.body, t }
    if (p.to !== undefined) env.to = base.self.id
    if (!('body' in p) || !isEnvelope(env)) return
    dispatch(env)
  }
  const dispatch = (env: Envelope) => {
    if (closed) return
    for (const key of [env.channel, '*']) for (const fn of [...(handlers.get(key) ?? [])]) safe(() => fn(env))
  }

  const wireChannel = (link: Link, dc: RTCDataChannelLike) => {
    link.dc = dc
    dc.onopen = () => {
      if (link.dead || closed) return
      link.open = true
      if (link.timer !== undefined) { clearTimer(link.timer); link.timer = undefined }
      cancelRetry(link.peerId)
      setRoute(link.peerId, true)
    }
    dc.onclose = () => fail(link)
    dc.onerror = () => { if (!link.open) fail(link) }
    dc.onmessage = (ev) => receiveDirect(link, (ev as { data?: unknown } | null)?.data)
    if (dc.readyState === 'open') dc.onopen(undefined)
  }

  const newLink = (peerId: string, initiator: boolean, sid: string): Link | null => {
    if (!Ctor) return null
    let pc: RTCPeerConnectionLike
    try { pc = new Ctor({ iceServers }) } catch (err) { console.error(err); return null }
    const link: Link = { peerId, sid, initiator, pc, dc: null, open: false, remoteSet: false, pending: [], outbox: [], timer: undefined, dead: false }
    links.set(peerId, link)
    link.timer = setTimer(() => { link.timer = undefined; fail(link) }, connectMs)
    pc.onicecandidate = (ev) => {
      const c = (ev as { candidate?: unknown } | null)?.candidate
      if (link.dead || !c) return
      if (link.outbox) link.outbox.push(c); else signal(peerId, 'candidate', { sid, candidate: c })
    }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') fail(link) }
    return link
  }

  const start = async (peerId: string) => {
    const sid = `${base.self.id}.${++counter}`
    const link = newLink(peerId, true, sid)
    if (!link) return
    try {
      wireChannel(link, link.pc.createDataChannel('gos', { ordered: true }))
      const offer = await link.pc.createOffer()
      if (link.dead) return
      await link.pc.setLocalDescription(offer)
      if (link.dead) return
      signal(peerId, 'offer', { sid, sdp: { type: offer.type, sdp: offer.sdp } })
      released(link)
    } catch (err) { if (!link.dead) { console.error(err); fail(link) } }
  }

  const answer = async (peerId: string, sid: string, sdp: { type: string; sdp: string }) => {
    const old = links.get(peerId)
    if (old) teardown(old)
    cancelRetry(peerId)
    const link = newLink(peerId, false, sid)
    if (!link) return
    try {
      link.pc.ondatachannel = (ev) => {
        const dc = (ev as { channel?: RTCDataChannelLike } | null)?.channel
        if (dc && !link.dead && !link.dc) wireChannel(link, dc)
      }
      await link.pc.setRemoteDescription(sdp)
      if (link.dead) return
      link.remoteSet = true
      await flushCandidates(link)
      const reply = await link.pc.createAnswer()
      if (link.dead) return
      await link.pc.setLocalDescription(reply)
      if (link.dead) return
      signal(peerId, 'answer', { sid, sdp: { type: reply.type, sdp: reply.sdp } })
      released(link)
    } catch (err) { if (!link.dead) { console.error(err); fail(link) } }
  }
  const released = (link: Link) => {
    const out = link.outbox ?? []
    link.outbox = null
    for (const c of out) signal(link.peerId, 'candidate', { sid: link.sid, candidate: c })
  }
  const flushCandidates = async (link: Link) => {
    const list = link.pending.splice(0)
    for (const c of list) { if (link.dead) return; try { await link.pc.addIceCandidate(c) } catch { /* a stale candidate is harmless */ } }
  }

  const sdpOf = (v: unknown, type: 'offer' | 'answer'): { type: string; sdp: string } | null =>
    isRecord(v) && v.type === type && typeof v.sdp === 'string' ? { type, sdp: v.sdp } : null

  const onSignal = (env: Envelope) => {
    if (closed || !Ctor || base.status !== 'open') return
    const peer = peerOf(env.from)
    if (!eligible(peer) || !isRecord(env.body) || typeof env.body.sid !== 'string' || env.body.sid === '') return
    const sid = env.body.sid
    const link = links.get(env.from)
    if (env.type === 'offer') {
      const sdp = sdpOf(env.body.sdp, 'offer')
      if (!sdp) return
      // Glare: both sides offered. The smaller id wins, so an offer from the larger id meets our own attempt and loses.
      if (initiates(env.from) && link) return
      void answer(env.from, sid, sdp)
    } else if (env.type === 'answer') {
      const sdp = sdpOf(env.body.sdp, 'answer')
      if (!link || !link.initiator || link.sid !== sid || link.remoteSet || !sdp) return
      link.remoteSet = true
      void (async () => {
        try { await link.pc.setRemoteDescription(sdp); await flushCandidates(link) } catch (err) { if (!link.dead) { console.error(err); fail(link) } }
      })()
    } else if (env.type === 'candidate') {
      const c = env.body.candidate
      if (!link || link.sid !== sid || !isRecord(c) || typeof c.candidate !== 'string') return
      const init = { candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null, usernameFragment: c.usernameFragment ?? null }
      if (!link.remoteSet) link.pending.push(init)
      else void link.pc.addIceCandidate(init).catch(() => { /* stale */ })
    }
  }

  // Makes the links match the peers: drops those of peers that left, are no longer of an allowed kind, or after a new
  // connection of `base` (new ids); starts the ones we must offer (smaller id) that are not running or cooling down.
  function reconcile() {
    if (closed) return
    const open = base.status === 'open'
    // `connecting` with peers still listed is a resume attempt: the channels of unchanged peers stay up (new ones wait for `open`).
    const keep = open || (base.status === 'connecting' && base.peers().length > 0)
    if (base.self.id !== lastSelf) { lastSelf = base.self.id; for (const l of [...links.values()]) teardown(l); for (const id of [...retries.keys()]) cancelRetry(id) }
    const wanted = new Set<string>()
    if (keep) for (const p of base.peers()) if (eligible(p)) wanted.add(p.id)
    for (const l of [...links.values()]) if (!wanted.has(l.peerId)) teardown(l)
    for (const id of [...retries.keys()]) if (!wanted.has(id)) cancelRetry(id)
    for (const id of [...direct]) if (!wanted.has(id)) setRoute(id, false)
    if (!Ctor || !open) return
    for (const id of wanted) if (initiates(id) && !links.has(id) && !retries.has(id)) void start(id)
  }

  unsubs.push(base.onPeers(reconcile), base.onStatus(reconcile))
  unsubs.push(base.on(CHANNEL_SIGNAL, onSignal))
  unsubs.push(base.on('*', (env) => { if (env.channel !== CHANNEL_SIGNAL) dispatch(env) }))

  reconcile()                                            // peers that are already there

  const sendDirect = (peerId: string, text: string, channel: string): boolean => {
    const link = links.get(peerId)
    const dc = link?.open && !link.dead ? link.dc : null
    if (!dc || dc.readyState !== 'open' || !channelAllowed(channel) || text.length > maxDirect || (dc.bufferedAmount ?? 0) > BUFFER_MAX) return false
    try { dc.send(text); return true } catch { return false }
  }

  return {
    get self() { return base.self },
    get status() { return base.status },
    peers: () => base.peers(),
    get maxBytes() { return limit() },
    send(msg: Outgoing): boolean {
      if (closed || base.status === 'closed' || !isRecord(msg) || msg.channel === CHANNEL_SIGNAL) return false
      if (direct.size === 0 || typeof msg.channel !== 'string' || msg.channel === '' || typeof msg.type !== 'string' || msg.type === '') return base.send(msg)
      let ids: string[] | null = null
      if (Array.isArray(msg.to)) {
        ids = cleanRecipients(msg.to, base.self.id)
        if (!ids) return false
      }
      const env: Record<string, unknown> = { v: 1, channel: msg.channel, type: msg.type, from: base.self.id, body: msg.body ?? null, t: now() }
      if (ids) env.to = ids.length === 1 ? ids[0] : ids
      else if (msg.to !== undefined) env.to = msg.to
      let text: string
      try { text = JSON.stringify(env) } catch { return base.send(msg) }
      if (typeof text !== 'string') return base.send(msg)
      if (text.length > limit()) return false              // too big for `base`: refused here too, not sent direct past the limit the relay would apply
      if (ids) {
        // Chosen peers: direct to those with an open channel (each is told `to` its own id), the rest in one `base` message.
        let ok = false
        const rest: string[] = []
        for (const id of ids) {
          if (sendDirect(id, JSON.stringify({ ...env, to: id }), msg.channel)) ok = true; else rest.push(id)
        }
        if (rest.length > 0) ok = base.send({ ...msg, to: rest }) || ok
        return ok
      }
      if (msg.to !== undefined) return (typeof msg.to === 'string' && sendDirect(msg.to, text, msg.channel)) || base.send(msg)
      // Broadcast: split by route (see the header).
      const open = base.peers().filter((p) => direct.has(p.id))
      if (open.length === 0) return base.send(msg)
      let ok = false
      for (const p of base.peers()) ok = (sendDirect(p.id, text, msg.channel) || base.send({ ...msg, to: p.id })) || ok
      return ok
    },
    on(channel, fn) {
      let set = handlers.get(channel)
      if (!set) handlers.set(channel, (set = new Set()))
      set.add(fn)
      return () => { set.delete(fn) }
    },
    onPeers: (fn) => base.onPeers(fn),
    onStatus: (fn) => base.onStatus(fn),
    update: (patch) => base.update(patch),
    close() {
      if (closed) return
      closed = true
      for (const l of [...links.values()]) teardown(l)
      for (const id of [...retries.keys()]) cancelRetry(id)
      for (const u of unsubs.splice(0)) u()
      handlers.clear()
      base.close()
      routeFns.clear()
    },
    route: (peerId) => (direct.has(peerId) ? 'direct' : 'relay'),
    routes() {
      const out: Record<string, Route> = {}
      for (const p of base.peers()) out[p.id] = direct.has(p.id) ? 'direct' : 'relay'
      return out
    },
    onRoute(fn) { routeFns.add(fn); return () => { routeFns.delete(fn) } },
  }
}
