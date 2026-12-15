// The link between screens: who is there (peers) and what travels (envelopes). No DOM, no network here: a transport
// is injected, and every protocol of the library (handoff, presence, an app's own channel) talks through this one
// interface. GestureOS does not do networking on its own: `gesture-os/relay` and the transports are opt-in.

/** `own`: a screen of the same account (or of the same browser, for tabs). `bridge`: reached through an accepted bridge. */
export type PeerKind = 'own' | 'bridge'

/** A screen on a link: a browser tab, an app window, a device. Plain JSON. */
export interface Peer {
  /** Unique on the link for the life of the page. */
  id: string
  /** Shown to people: the chip of a target, the label of a cursor. */
  name: string
  kind: PeerKind
  /** What the screen says about itself (size, app version...). JSON only; never trusted for access control. */
  meta?: Record<string, unknown>
}

/** What travels. JSON only. `from` and `t` are stamped by the transport, never taken from the caller. */
export interface Envelope<B = unknown> {
  v: 1
  /** `handoff`, `presence`, or an app's own `app:<name>`. */
  channel: string
  /** The message type inside the channel. */
  type: string
  /** Peer id of the sender. */
  from: string
  /** Peer id of the one receiver; absent: every peer the sender reaches. */
  to?: string
  body: B
  /** The sender's clock (ms). */
  t: number
}

export interface Outgoing<B = unknown> {
  channel: string
  type: string
  to?: string
  body?: B
}

/**
 * `connecting`: no live link yet, or lost. A transport whose link can resume (the relay's) goes `connecting` with
 * `peers()` still listed while it tries to come back as the same screen: `self.id` and the peers are then those of
 * before, and `open` follows with nothing else to tell; if it cannot resume, the peers are emptied first. So `connecting`
 * does not mean "nobody is there".
 */
export type TransportStatus = 'connecting' | 'open' | 'closed'

export interface Transport {
  /** This screen. The same object until `update()` changes it. */
  readonly self: Peer
  /** See `TransportStatus`: `connecting` can come with peers still listed (a resume attempt). */
  readonly status: TransportStatus
  /** The other screens this one reaches now (never itself). The same array until it changes. */
  peers(): readonly Peer[]
  /**
   * Sends to `to`, or to every reachable peer. Never throws. False when the message could not even be queued (closed,
   * not JSON, too big, unknown `to`). Delivery is not guaranteed: a protocol that needs it acknowledges.
   */
  send(msg: Outgoing): boolean
  /** Messages of one channel (`'*'`: all of them), never the sender's own. Returns unsubscribe. */
  on(channel: string, fn: (msg: Envelope) => void): () => void
  /** Called after any change of `peers()`. Returns unsubscribe. */
  onPeers(fn: (peers: readonly Peer[]) => void): () => void
  onStatus(fn: (status: TransportStatus) => void): () => void
  /** Changes what this screen announces; the peers are told. */
  update(patch: { name?: string; meta?: Record<string, unknown> }): void
  /** Leaves the link: peers see it go, nothing is received or sent after. */
  close(): void
}

export const CHANNEL_HANDOFF = 'handoff'
export const CHANNEL_PRESENCE = 'presence'
/** Prefix of the channels an app opens for itself: `app:<name>`. The library never reads them. */
export const APP_CHANNEL_PREFIX = 'app:'
/** Default cap of one envelope once serialized (bytes of its JSON text). */
export const DEFAULT_MAX_BYTES = 256 * 1024

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** True for a well-formed envelope (as received from a network: nothing is assumed). */
export function isEnvelope(v: unknown): v is Envelope {
  return isRecord(v) && v.v === 1 && typeof v.channel === 'string' && v.channel !== '' && typeof v.type === 'string' && v.type !== ''
    && typeof v.from === 'string' && v.from !== '' && (v.to === undefined || (typeof v.to === 'string' && v.to !== ''))
    && typeof v.t === 'number' && Number.isFinite(v.t) && 'body' in v
}

/** True for a well-formed peer. */
export function isPeer(v: unknown): v is Peer {
  return isRecord(v) && typeof v.id === 'string' && v.id !== '' && typeof v.name === 'string'
    && (v.kind === 'own' || v.kind === 'bridge') && (v.meta === undefined || isRecord(v.meta))
}

/** A random peer id (not a secret). */
export function newPeerId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`
}
