// The server side of `socketTransport`, without a server: it is given sockets (`SocketLike`) and opens no port, so it runs with
// `ws` on Node, any server whose sockets have that shape, or a test with fake sockets. It gives each socket an id, keeps rooms, announces who is there on every
// arrival and departure, and relays envelopes. No account, no token: whoever reaches your port is in. See SPEC.md ("Socket link").
import { cleanRecipients, DEFAULT_MAX_BYTES, newPeerId } from './types.ts'
import type { Peer } from './types.ts'
import { SOCKET_DEFAULT_ROOM, isSocketRoom, SOCKET_MAX_META, SOCKET_MAX_NAME, SOCKET_CLOSE, SOCKET_PROTOCOL, SOCKET_WRAP } from './socket.ts'
import type { SocketLike } from './socket.ts'

export interface SocketHubOptions {
  /** Most screens in one room; the next one is refused (`SOCKET_CLOSE.roomFull`). Default 16. */
  maxPeers?: number
  /** Largest envelope accepted from a socket, in characters of its JSON text: what a client's `send()` measures (announced in the `welcome`; a frame may be `SOCKET_WRAP` longer, for what wraps the envelope). Default 256 KiB. */
  maxBytes?: number
  /** Messages a socket may send: `messages` per `perMs` (a bucket that refills steadily; a burst of `messages` is allowed). What exceeds it is ignored. Default `null`: no limit. */
  rate?: { messages: number; perMs: number } | null
  /** A socket whose `bufferedAmount` is above this (a slow Wi-Fi client) gets no envelope until it catches up; the peer lists still reach it. Default 1 MiB. */
  maxBuffered?: number
  now?: () => number
  /** Makes a peer id; ids must be unpredictable enough not to be guessed by another screen only if you care (they are not secrets). Default `newPeerId`. */
  newId?: () => string
}

export interface SocketHub {
  /**
   * Hands the hub a socket that is open (the server's `connection`). The screen joins at its `hello`. `room` (what the server
   * decided, for instance from the URL) wins over the room the client asked for; neither: `'default'`. Returns the function that removes
   * it: the screen leaves, the others are told, the socket is closed (1000). A socket that closes or errors is removed by itself.
   */
  accept(socket: SocketLike, o?: { room?: string }): () => void
  /** The rooms that hold someone, by name. */
  rooms(): readonly { room: string; peers: number }[]
  /** Closes every socket (`SOCKET_CLOSE.hubClosed`) and refuses new ones. */
  close(): void
}

interface Member {
  socket: SocketLike
  forced?: string
  room?: string
  peer?: Peer
  gone: boolean
  tokens: number
  last: number
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const posInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0
const OPEN = 1

export function createSocketHub(o: SocketHubOptions = {}): SocketHub {
  const now = o.now ?? (() => Date.now())
  const maxPeers = posInt(o.maxPeers) ? o.maxPeers : 16
  const maxBytes = posInt(o.maxBytes) ? o.maxBytes : DEFAULT_MAX_BYTES
  const maxBuffered = posInt(o.maxBuffered) ? o.maxBuffered : 1024 * 1024
  const newId = o.newId ?? newPeerId
  const rate = o.rate && posInt(o.rate.messages) && typeof o.rate.perMs === 'number' && o.rate.perMs > 0 ? o.rate : null
  const rooms = new Map<string, Map<string, Member>>()
  const members = new Set<Member>()
  let closed = false

  const closeSocket = (s: SocketLike, code: number, reason: string) => { try { if (s.readyState <= OPEN) s.close(code, reason) } catch { /* already gone */ } }
  // `control`: a welcome, a peer list or a refusal. A socket that is behind misses envelopes, never who is there.
  const deliver = (m: Member, text: string, control = false) => {
    const s = m.socket
    if (m.gone || s.readyState !== OPEN) return
    if (!control && typeof s.bufferedAmount === 'number' && s.bufferedAmount > maxBuffered) return
    try { s.send(text) } catch (err) { console.error(err) }
  }
  const peersOf = (room: string): Peer[] => [...(rooms.get(room)?.values() ?? [])].map((m) => m.peer as Peer)
  const announce = (room: string, except?: Member) => {
    const text = JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'peers', peers: peersOf(room) })
    for (const m of rooms.get(room)?.values() ?? []) if (m !== except) deliver(m, text, true)
  }

  const drop = (m: Member, closeIt: boolean) => {
    if (m.gone) return
    m.gone = true
    members.delete(m)
    if (closeIt) closeSocket(m.socket, 1000, 'bye')
    if (m.room && m.peer) {
      const r = rooms.get(m.room)
      if (r) {
        r.delete(m.peer.id)
        if (r.size === 0) rooms.delete(m.room)
        else announce(m.room)
      }
    }
  }

  // What a screen says about itself, cleaned. A field that is absent or not usable (a name that is not text, a meta that is not an
  // object or is too big) leaves `was`: the default name and no meta at a hello, the current ones at an update.
  const sanitize = (msg: Record<string, unknown>, was?: Peer): { name: string; meta?: Record<string, unknown> } => {
    const out: { name: string; meta?: Record<string, unknown> } = { name: typeof msg.name === 'string' ? msg.name.slice(0, SOCKET_MAX_NAME) : was?.name ?? 'screen' }
    const meta = isRecord(msg.meta) && JSON.stringify(msg.meta).length <= SOCKET_MAX_META ? msg.meta : was?.meta
    if (meta !== undefined) out.meta = meta
    return out
  }

  const join = (m: Member, msg: Record<string, unknown>) => {
    const room = m.forced ?? (msg.room === undefined ? SOCKET_DEFAULT_ROOM : msg.room)
    if (!isSocketRoom(room)) {                              // the client waits for a welcome: tell it, do not leave it hanging
      deliver(m, JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'refused', reason: 'bad-room' }), true)
      closeSocket(m.socket, 1008, 'bad room')
      drop(m, false)
      return
    }
    let members_ = rooms.get(room)
    if (members_ && members_.size >= maxPeers) {
      deliver(m, JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'refused', reason: 'room-full' }), true)
      closeSocket(m.socket, SOCKET_CLOSE.roomFull, 'room full')
      drop(m, false)
      return
    }
    let id = newId()
    while (rooms.get(room)?.has(id)) id = newId()
    const { name, meta } = sanitize(msg)
    m.peer = meta === undefined ? { id, name, kind: 'own' } : { id, name, kind: 'own', meta }
    m.room = room
    if (!members_) rooms.set(room, (members_ = new Map()))
    members_.set(id, m)
    deliver(m, JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'welcome', self: m.peer, peers: peersOf(room), maxBytes }), true)
    announce(room, m)                                     // the newcomer has the list in its welcome
  }

  const relay = (m: Member, e: unknown) => {
    if (!m.room || !m.peer || !isRecord(e)) return
    const { channel, type, t } = e
    if (typeof channel !== 'string' || channel === '' || typeof type !== 'string' || type === '' || typeof t !== 'number' || !Number.isFinite(t) || !('body' in e)) return
    let ids: string[] | undefined
    if (e.to !== undefined) {
      if (typeof e.to === 'string') { if (e.to === '' || e.to === m.peer.id) return; ids = [e.to] }
      else if (Array.isArray(e.to)) { const clean = cleanRecipients(e.to, m.peer.id); if (!clean) return; ids = clean }
      else return
    }
    const room = rooms.get(m.room)
    if (!room) return
    // `from` is always the hub's own idea of the sender, whatever the client wrote.
    const env = { v: 1, channel, type, from: m.peer.id, body: e.body, t }
    if (ids) {
      for (const id of ids) {
        const to = room.get(id)
        if (to) deliver(to, JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'env', env: { ...env, to: id } }))
      }
      return
    }
    const text = JSON.stringify({ gos: SOCKET_PROTOCOL, k: 'env', env })
    for (const other of room.values()) if (other !== m) deliver(other, text)
  }

  const onMessage = (m: Member, data: unknown) => {
    if (m.gone || closed || typeof data !== 'string' || data.length > maxBytes + SOCKET_WRAP) return
    if (rate) {
      const t = now()
      m.tokens = Math.min(rate.messages, m.tokens + Math.max(0, t - m.last) * rate.messages / rate.perMs)
      m.last = t
      if (m.tokens < 1) return
      m.tokens -= 1
    }
    let msg: unknown
    try { msg = JSON.parse(data) } catch { return }
    if (!isRecord(msg)) return
    if (msg.k === 'hello' && typeof msg.gos === 'number' && msg.gos !== SOCKET_PROTOCOL) {
      closeSocket(m.socket, SOCKET_CLOSE.unsupported, 'unsupported protocol')
      drop(m, false)
      return
    }
    if (msg.gos !== SOCKET_PROTOCOL) return
    if (msg.k === 'hello') { if (!m.peer) join(m, msg) }
    else if (!m.peer || !m.room) return
    else if (msg.k === 'env') relay(m, msg.env)
    else if (msg.k === 'update') {
      const { name, meta } = sanitize(msg, m.peer)
      const next: Peer = meta === undefined ? { id: m.peer.id, name, kind: 'own' } : { id: m.peer.id, name, kind: 'own', meta }
      if (JSON.stringify(next) !== JSON.stringify(m.peer)) { m.peer = next; rooms.get(m.room)?.set(next.id, m); announce(m.room) }
    } else if (msg.k === 'bye') drop(m, true)
  }

  return {
    accept(socket, opts) {
      const m: Member = { socket, gone: false, tokens: rate ? rate.messages : 0, last: now() }
      if (opts && opts.room !== undefined) {
        if (!isSocketRoom(opts.room)) { closeSocket(socket, 1008, 'bad room'); m.gone = true; return () => {} }   // the server's own choice is wrong: never fall back to the client's
        m.forced = opts.room
      }
      if (closed) { closeSocket(socket, SOCKET_CLOSE.hubClosed, 'hub closed'); m.gone = true; return () => {} }
      try {
        members.add(m)
        socket.addEventListener('message', (e) => onMessage(m, e?.data))
        socket.addEventListener('close', () => drop(m, false))
        socket.addEventListener('error', () => drop(m, false))
      } catch (err) {
        console.error(err)
        drop(m, false)
        closeSocket(socket, 1011, 'error')
        return () => {}
      }
      return () => drop(m, true)
    },
    rooms: () => [...rooms].map(([room, r]) => ({ room, peers: r.size })).sort((a, b) => (a.room < b.room ? -1 : a.room > b.room ? 1 : 0)),
    close() {
      if (closed) return
      closed = true
      for (const m of [...members]) { closeSocket(m.socket, SOCKET_CLOSE.hubClosed, 'hub closed'); drop(m, false) }
    },
  }
}
