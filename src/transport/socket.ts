// A WebSocket transport for fast local links (a controller sending 30 to 60 messages a second on the home network): the
// screens of one room connect to a hub (`createSocketHub`, in `socket-hub.ts`) that tells them who is there and relays their
// envelopes. No account, no token, no resume: see SPEC.md ("Socket link") and `docs/api.md` for what that means. No Node API here.
import { createTransportBase } from './base.ts'
import { isPeer, newPeerId } from './types.ts'
import type { Peer, Transport, WireEnvelope } from './types.ts'

/** The part of a WebSocket that is used: the browser's and `ws`'s fit, and a fake can be injected. */
export interface SocketLike {
  send(data: string): void
  close(code?: number, reason?: string): void
  addEventListener(type: 'open' | 'message' | 'close' | 'error', fn: (e: any) => void): void
  /** 1 once open (the WebSocket's `OPEN`). */
  readonly readyState: number
  /** Bytes queued and not yet sent, when the socket says (a browser's and `ws`'s do). The hub stops feeding a socket that is too far behind. */
  readonly bufferedAmount?: number
}

/** Version of the wire protocol: the `gos` field of every message. A hub refuses a `hello` of another one (`SOCKET_CLOSE.unsupported`). */
export const SOCKET_PROTOCOL = 1
/** Close codes the hub uses (the range 4000-4999 is for applications). */
export const SOCKET_CLOSE = {
  /** The room already holds `maxPeers` screens. The client tries again later. */
  roomFull: 4001,
  /** The hub was closed (`hub.close()`). The client tries again later. */
  hubClosed: 4002,
  /** The `hello` speaks another version of the protocol. The client stops: the transport becomes `closed`. */
  unsupported: 4003,
} as const
/** The room of a screen that names none. */
export const SOCKET_DEFAULT_ROOM = 'default'
/** Longest room name. */
export const SOCKET_MAX_ROOM = 64
/** Longest peer name kept by the hub (longer is cut). */
export const SOCKET_MAX_NAME = 80
/** Largest `meta` kept by the hub, as JSON text (a bigger one is dropped, the screen is kept). */
export const SOCKET_MAX_META = 2048
/** Room a hub leaves in a frame, above its `maxBytes`, for what wraps an envelope (`{"gos":1,"k":"env","env":…}`): an envelope `send()` accepts is never refused for its wrapper. */
export const SOCKET_WRAP = 64
export const SOCKET_RETRY_MS: readonly number[] = [500, 1000, 2000, 5000]

/** True for a usable room name: 1 to 64 of letters, digits, `_`, `-`, `.`, `:`. */
export const isSocketRoom = (v: unknown): v is string => typeof v === 'string' && v.length <= SOCKET_MAX_ROOM && /^[A-Za-z0-9_.:-]+$/.test(v)

const OPEN = 1

export interface SocketTransportOptions {
  /** What this screen says about itself. `id` and `kind` are ignored: the hub gives the id and every peer of a hub is `own`. Default name `'screen'`. */
  self?: Partial<Peer>
  /** Which room to join (see `isSocketRoom`; anything else throws). A hub that is told a room by the server (`accept(socket, { room })`) overrides it. Default `'default'`. */
  room?: string
  /** Opens a socket for `url`. Default `new WebSocket(url)`. */
  socket?: (url: string) => SocketLike
  /** Delays before each new attempt after a loss, the last one repeated. Default `[500, 1000, 2000, 5000]`. An empty list is the default. */
  retryMs?: readonly number[]
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
  /** A cap on one message (see `Transport.send`). The hub announces its own limit; the smaller of the two applies. */
  maxBytes?: number
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Joins the hub behind `url` (`ws://192.168.1.20:9400`). Status is `connecting` until the hub's `welcome` (which gives this screen
 * its id and the peers), then `open` (an `update()` made in between is sent then). When the socket closes or fails, the peers are emptied, the status goes back to
 * `connecting` and a new socket is opened after the next delay of `retryMs`; the screen comes back with a NEW id (there is no resume).
 * While not `open`, `send()` returns false: nothing is queued (a stale controller message is worse than a lost one).
 * `send()` also returns false for a string `to` that is not in `peers()`; ids of an array that are not there are left out.
 * A hub that refuses the protocol version closes the transport. `close()` says bye, closes the socket and leaves no timer.
 */
export function socketTransport(url: string, opts: SocketTransportOptions = {}): Transport {
  const room = opts.room ?? SOCKET_DEFAULT_ROOM
  if (!isSocketRoom(room)) throw new Error('socketTransport: `room` must be 1 to 64 of letters, digits, _ - . :')
  const MaybeSocket = (globalThis as { WebSocket?: new (u: string) => SocketLike }).WebSocket
  const open: (u: string) => SocketLike = opts.socket ?? ((u) => {
    if (!MaybeSocket) throw new Error('socketTransport: no WebSocket here; pass `socket` in the options')
    return new MaybeSocket(u)
  })
  if (!opts.socket && !MaybeSocket) throw new Error('socketTransport: no WebSocket here; pass `socket` in the options')
  const delays = opts.retryMs && opts.retryMs.length > 0 ? opts.retryMs : SOCKET_RETRY_MS
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const cap = typeof opts.maxBytes === 'number' && Number.isInteger(opts.maxBytes) && opts.maxBytes > 0 ? opts.maxBytes : undefined
  const self: Peer = { id: newPeerId(), name: typeof opts.self?.name === 'string' ? opts.self.name : 'screen', kind: 'own' }
  if (opts.self?.meta !== undefined) self.meta = opts.self.meta

  let socket: SocketLike | null = null
  let generation = 0
  let attempt = 0
  let timer: unknown
  let hasTimer = false
  let welcomed = false
  let said = ''                                   // what the last hello told the hub about this screen
  const about = (p: Peer): string => JSON.stringify([p.name, p.meta ?? null])

  const text = (msg: unknown): string | undefined => { try { return JSON.stringify(msg) } catch { return undefined } }
  const wire = (msg: unknown): boolean => {
    const s = socket
    if (!s || !welcomed || s.readyState !== OPEN) return false
    const t = text(msg)
    if (t === undefined) return false
    try { s.send(t); return true } catch (err) { console.error(err); return false }
  }
  const know = (id: string): boolean => base.transport.peers().some((p) => p.id === id)

  const base = createTransportBase({
    self, now: opts.now, status: 'connecting', maxBytes: cap,
    post: (env: WireEnvelope) => {
      let out = env
      if (typeof env.to === 'string') { if (!know(env.to)) return false }
      else if (Array.isArray(env.to)) {
        const ids = env.to.filter(know)
        if (ids.length === 0) return false
        out = { ...env, to: ids.length === 1 ? ids[0] : ids }
      }
      return wire({ gos: SOCKET_PROTOCOL, k: 'env', env: out })
    },
    announce: (p) => { wire({ gos: SOCKET_PROTOCOL, k: 'update', name: p.name, meta: p.meta }) },
    leave: () => {
      wire({ gos: SOCKET_PROTOCOL, k: 'bye' })
      stop()
    },
  })

  const stop = () => {
    generation++                                  // every listener of the old socket is now deaf
    if (hasTimer) { clearTimer(timer); hasTimer = false }
    const s = socket
    socket = null
    if (s) { try { s.close(1000, 'bye') } catch { /* already closed */ } }
  }

  const lost = (gen: number, code?: unknown) => {
    if (gen !== generation) return
    generation++
    const s = socket
    socket = null
    welcomed = false
    if (s && s.readyState <= OPEN) { try { s.close() } catch { /* already gone */ } }
    if (code === SOCKET_CLOSE.unsupported) { base.transport.close(); return }
    base.setPeers([])
    base.setStatus('connecting')
    const ms = delays[Math.min(attempt, delays.length - 1)]
    attempt++
    hasTimer = true
    timer = setTimer(() => { hasTimer = false; connect() }, ms)
  }

  const onMessage = (gen: number, data: unknown) => {
    if (gen !== generation || typeof data !== 'string') return
    let m: unknown
    try { m = JSON.parse(data) } catch { return }
    if (!isRecord(m) || m.gos !== SOCKET_PROTOCOL) return
    if (m.k === 'welcome') {
      if (!isRecord(m.self) || typeof m.self.id !== 'string' || m.self.id === '' || !Array.isArray(m.peers)) return
      welcomed = true
      attempt = 0
      base.setSelfId(m.self.id)
      base.setMaxBytes(typeof m.maxBytes === 'number' && Number.isInteger(m.maxBytes) && m.maxBytes > 0 ? (cap ? Math.min(cap, m.maxBytes) : m.maxBytes) : cap)
      base.setPeers(m.peers.filter(isPeer))
      const me = base.transport.self              // renamed between the hello and the welcome: the hub has the old name
      if (about(me) !== said) wire({ gos: SOCKET_PROTOCOL, k: 'update', name: me.name, meta: me.meta })
      base.setStatus('open')
    } else if (!welcomed) {
      return
    } else if (m.k === 'peers' && Array.isArray(m.peers)) {
      base.setPeers(m.peers.filter(isPeer))
    } else if (m.k === 'env') {
      base.receive(m.env)
    }
  }

  const connect = () => {
    const gen = ++generation
    let s: SocketLike
    try {
      s = open(url)
      socket = s
      s.addEventListener('open', () => {
        if (gen !== generation) return
        const me = base.transport.self
        said = about(me)
        try { s.send(JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'hello', room, name: me.name, meta: me.meta })) } catch (err) { console.error(err) }
      })
      s.addEventListener('message', (e) => onMessage(gen, e?.data))
      s.addEventListener('close', (e) => lost(gen, e?.code))
      s.addEventListener('error', () => lost(gen))
    } catch (err) {
      console.error(err)
      lost(gen)
    }
  }

  connect()
  return base.transport
}
