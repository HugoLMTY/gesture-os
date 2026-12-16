// Tabs and windows of one browser, over BroadcastChannel. No server, no account: every tab is an `own` peer.
// On the channel travel two kinds of message: envelopes (`k: 'env'`, handed to `on()`) and control messages
// (hello, beat, bye) that only feed the peers list. Control messages never reach an `on()` handler.
import { createTransportBase } from './base.ts'
import { isPeer, newPeerId } from './types.ts'
import type { Peer, Transport, WireEnvelope } from './types.ts'

/** The part of the BroadcastChannel API that is used: a fake can be injected. */
export interface BroadcastChannelLike {
  onmessage: ((ev: { data: unknown }) => void) | null
  postMessage(data: unknown): void
  close(): void
}
export type BroadcastChannelCtor = new (name: string) => BroadcastChannelLike

export interface BroadcastTransportOptions {
  /** Shown to people (the chip of a target). */
  name: string
  /** Default: a random id. */
  id?: string
  meta?: Record<string, unknown>
  /** Name of the BroadcastChannel; tabs on different names do not see each other. Default `'gesture-os'`. */
  channel?: string
  /** Default `globalThis.BroadcastChannel`. Without one the transport is `closed` and sends nothing. */
  BroadcastChannel?: BroadcastChannelCtor
  now?: () => number
  /** Period of the "still here" message. Default 2000. */
  heartbeatMs?: number
  /** A peer silent for longer than this is gone (a crashed tab sends no bye). Default 3 × heartbeat. */
  timeoutMs?: number
  setInterval?: (fn: () => void, ms: number) => unknown
  clearInterval?: (handle: unknown) => void
  /** Where `pagehide` is listened to (so a closing tab says bye). Default `globalThis.window`, when there is one. */
  window?: { addEventListener(type: string, fn: () => void): void; removeEventListener(type: string, fn: () => void): void }
}

type Wire =
  | { gos: 1; k: 'env'; env: WireEnvelope }
  | { gos: 1; k: 'hello' | 'beat' | 'bye'; peer: Peer }

export function broadcastTransport(opts: BroadcastTransportOptions): Transport {
  const now = opts.now ?? (() => Date.now())
  const heartbeatMs = opts.heartbeatMs ?? 2000
  const timeoutMs = opts.timeoutMs ?? heartbeatMs * 3
  const Ctor = opts.BroadcastChannel ?? (globalThis as { BroadcastChannel?: BroadcastChannelCtor }).BroadcastChannel
  const self: Peer = { id: opts.id ?? newPeerId(), name: opts.name, kind: 'own' }
  if (opts.meta !== undefined) self.meta = opts.meta
  const seen = new Map<string, { peer: Peer; at: number }>()
  let channel: BroadcastChannelLike | null = null
  let timer: unknown
  const setIv = opts.setInterval ?? ((fn, ms) => setInterval(fn, ms))
  const clearIv = opts.clearInterval ?? ((h) => clearInterval(h as ReturnType<typeof setInterval>))
  const win = opts.window ?? (globalThis as { window?: BroadcastTransportOptions['window'] }).window

  const base = createTransportBase({
    self, now: opts.now, status: Ctor ? 'open' : 'closed',
    post: (env) => wire({ gos: 1, k: 'env', env }),
    announce: (p) => { wire({ gos: 1, k: 'hello', peer: p }) },
    leave: () => {
      wire({ gos: 1, k: 'bye', peer: base.transport.self })
      stop()
    },
  })
  const wire = (msg: Wire): boolean => {
    if (!channel) return false
    try { channel.postMessage(msg); return true } catch (err) { console.error(err); return false }
  }
  const publish = () => base.setPeers([...seen.values()].map((e) => e.peer))
  const sweep = () => {
    const t = now()
    let changed = false
    for (const [id, e] of seen) if (t - e.at > timeoutMs) { seen.delete(id); changed = true }
    if (changed) publish()
  }
  const stop = () => {
    if (timer !== undefined) clearIv(timer)
    timer = undefined
    win?.removeEventListener('pagehide', onHide)
    if (channel) { channel.onmessage = null; try { channel.close() } catch { /* already closed */ } }
    channel = null
  }
  const onHide = () => { base.transport.close() }

  // An envelope that lists several recipients is kept only by a listed tab, which gets it with `to` set to itself (the others are not disclosed to it).
  const addressedToMe = (env: unknown): unknown => {
    const to = (env as { to?: unknown } | null)?.to
    if (!Array.isArray(to)) return env
    return to.includes(base.transport.self.id) ? { ...(env as object), to: base.transport.self.id } : undefined
  }

  const onMessage = (data: unknown) => {
    if (typeof data !== 'object' || data === null) return
    const m = data as Partial<Wire> & { env?: unknown; peer?: unknown }
    if (m.gos !== 1) return                     // not ours (another library on the same channel name)
    if (m.k === 'env') { base.receive(addressedToMe(m.env)); return }
    if ((m.k !== 'hello' && m.k !== 'beat' && m.k !== 'bye') || !isPeer(m.peer) || m.peer.id === base.transport.self.id) return
    // Whatever the peer says, on a tab link it is an `own` screen.
    const peer: Peer = m.peer.meta === undefined ? { id: m.peer.id, name: m.peer.name, kind: 'own' } : { id: m.peer.id, name: m.peer.name, kind: 'own', meta: m.peer.meta }
    if (m.k === 'bye') { if (seen.delete(peer.id)) publish(); return }
    const fresh = !seen.has(peer.id)
    seen.set(peer.id, { peer, at: now() })
    // A tab we did not know has not heard of us either (it just opened): tell it once. Before `publish()`: what the listeners
    // of the peers send to the new tab at once (a presence hello) must reach it after it knows who is speaking, or it is dropped
    // as coming from a stranger and the new tab never lists this one.
    if (fresh) wire({ gos: 1, k: 'hello', peer: base.transport.self })
    publish()
  }

  if (Ctor) {
    try {
      channel = new Ctor(opts.channel ?? 'gesture-os')
      channel.onmessage = (ev) => onMessage(ev.data)
      wire({ gos: 1, k: 'hello', peer: self })
      timer = setIv(() => {
        sweep()
        wire({ gos: 1, k: 'beat', peer: base.transport.self })
      }, heartbeatMs)
      win?.addEventListener('pagehide', onHide)
    } catch (err) {
      console.error(err)
      stop()
      base.setStatus('closed')
    }
  }
  return base.transport
}
