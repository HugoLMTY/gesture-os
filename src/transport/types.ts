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
  /**
   * Who the account of this screen is, as the app's server vouches for it (the relay's `authenticate` returns it): a display
   * name such as "Ann", for a bridge request or a label. Stamped by the relay, never taken from what a screen sends, and
   * absent on every other transport and whenever the server gave none. A hint to show people, not an identity to trust
   * in the browser.
   */
  user?: string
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
  /**
   * Peer id of the one receiver (always the receiving screen's own id, even when the sender addressed several: the other
   * recipients are not disclosed); absent: every peer the sender reaches.
   */
  to?: string
  body: B
  /** The sender's clock (ms). */
  t: number
}

export interface Outgoing<B = unknown> {
  channel: string
  type: string
  /**
   * One peer id, several (`readonly string[]`: exactly these peers, as ONE message for the size limit and the relay's rate
   * limits), or absent (every reachable peer). In an array duplicates and this screen's own id are dropped, every id must be a
   * non-empty string, and there are at most `MAX_RECIPIENTS`; an array that is empty once cleaned sends nothing and `send()`
   * returns false: it never turns into a broadcast. A one-element array is the string form. Each recipient sees `to` as its own id.
   */
  to?: string | readonly string[]
  body?: B
}

/**
 * An envelope as a transport's `post` and the relay's wire carry it before delivery: `to` may list several recipients.
 * Whoever delivers it hands each recipient a plain `Envelope` whose `to` is that recipient's own id.
 */
export type WireEnvelope<B = unknown> = Omit<Envelope<B>, 'to'> & { to?: string | string[] }

/** Most recipients one `Outgoing.to` array may name. */
export const MAX_RECIPIENTS = 64

/**
 * The recipients of an `Outgoing.to` array as a clean list: duplicates and `selfId` dropped, order kept. `null` when the
 * array is not usable: too long (more than `MAX_RECIPIENTS` entries as given), an entry that is not a non-empty string, or
 * nothing left once cleaned. Callers must then send nothing (never a broadcast).
 */
export function cleanRecipients(to: readonly unknown[], selfId?: string): string[] | null {
  if (!Array.isArray(to) || to.length > MAX_RECIPIENTS) return null
  const out: string[] = []
  for (const id of to) {
    if (typeof id !== 'string' || id === '') return null
    if (id !== selfId && !out.includes(id)) out.push(id)
  }
  return out.length > 0 ? out : null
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
   * The largest message `send()` accepts, in the length of the serialized envelope (see `send`). The built-in transports
   * provide it; the relay's follows the relay's own limit once connected. Optional so that a custom transport keeps compiling.
   */
  readonly maxBytes?: number
  /**
   * Sends to `to`, or to every reachable peer. Never throws. False when the message could not even be queued (closed,
   * not JSON, too big, unknown `to`). Delivery is not guaranteed: a protocol that needs it acknowledges.
   *
   * "Too big" is measured on the whole envelope as JSON text, `JSON.stringify({ v, channel, type, from, to?, body, t })`,
   * counted in UTF-16 code units (`.length`) against `maxBytes`: not on `body` alone. The envelope around the body costs
   * about 100 characters plus the channel and type names (two 36-character ids when addressed), and the body's own JSON
   * escapes count. A relay counts UTF-8 bytes, so for non-ASCII text keep a margin (up to 3 times the characters). An app
   * that wants to refuse an oversize content before sending compares `JSON.stringify(body).length + 1024` with `maxBytes`.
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

/** Longest `Peer.user` kept (the relay cuts at the same length). */
export const MAX_USER = 80
/** True for a `Peer.user` worth keeping: a non-empty string of at most `MAX_USER` characters. A peer with any other `user` is still a peer: the field is dropped, not the peer. */
export const isUserLabel = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= MAX_USER

/** A random peer id (not a secret). */
export function newPeerId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`
}
