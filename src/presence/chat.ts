// Cursor chat: a short message that a participant types next to their pointer, seen live by everyone in the session,
// like the cursor chat of a design tool. Nothing is kept: a message lives while it is being typed, then a few seconds
// once sent, and goes with its writer. On top of a presence (`extend`), so it reaches exactly the audience of the session.
//
// Wire: one presence message type, `x:chat`, body `{ t, k?, h? }`:
//   t  the text ('' = the message is gone)
//   k  1 while it is being typed (the others show it live), absent once sent
//   h  for a sent message: how many more ms it stays (the receiver keeps it that long, clamped)
import type { Presence, PresenceExtension, Role } from './core.ts'

/** Limits of what is sent and accepted. */
export const CHAT_LIMITS = {
  /** One message, in characters (code points). */
  text: 500,
  /** How long a sent message may stay, in ms. */
  hold: 60_000,
} as const

const TYPE = 'x:chat'
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
/** Control characters and line or paragraph separators: a cursor message is one line of text. */
const isControl = (cp: number) => cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || cp === 0x2028 || cp === 0x2029

export interface ChatMessage {
  /** The participant who writes it. */
  id: string
  text: string
  /** True while it is being typed; false once sent (it then goes after its hold). */
  typing: boolean
  /** This screen's clock when it last changed. */
  at: number
}

export interface ChatEvents {
  /** A message appeared, changed or went (`message` null), mine included. */
  message: { id: string; message: ChatMessage | null }
  /** A message dropped because the sender's role, as seen here, may not chat. */
  refused: { from: string }
}

export interface ChatOptions {
  presence: Presence
  /** Who may chat, for my own messages and for the ones received (with the sender's role as seen here). Default: every role. */
  canChat?: (role: Role) => boolean
  /** Longest message, in characters. Default 140, clamped to 1..`CHAT_LIMITS.text`. */
  maxLength?: number
  /** How long a sent message stays, in ms. Default 5000, clamped to 500..`CHAT_LIMITS.hold`. */
  holdMs?: number
  /**
   * A message being typed that gets no news for this long is dropped on the other screens (its writer stopped without
   * sending or clearing it, a tab left in the background); the writer repeats it every half of this. Default 30000.
   */
  staleMs?: number
  /** Updates a second while typing: the latest text wins; a send or a clear goes at once. Default 10. */
  hz?: number
}

export interface CursorChat {
  /** The text I am typing, shown live to the others ('' or only spaces: my message goes). False when my role may not chat. */
  type(text: string): boolean
  /** Sends my message (the given text, else what I typed): it stays `holdMs` everywhere, then goes. False when there is nothing to send or my role may not chat. */
  send(text?: string): boolean
  /** My message goes at once, everywhere (Escape). */
  clear(): void
  /** My message now, or null. */
  mine(): ChatMessage | null
  /** Everyone's message now, mine included, by participant id. A new Map at each change. */
  messages(): ReadonlyMap<string, ChatMessage>
  get(id: string): ChatMessage | undefined
  /** The longest message, in characters (the option, clamped). */
  readonly maxLength: number
  on<K extends keyof ChatEvents>(type: K, fn: (e: ChatEvents[K]) => void): () => void
  /** Clears my message and stops. Also done when the presence is destroyed. */
  destroy(): void
}

/**
 * One line of at most `max` characters: control characters become spaces, the text is cut by code points (never half
 * of an emoji), and '' when nothing but spaces is left. Spaces at the ends are kept: a space typed before the next word
 * is part of what is being typed.
 */
export function cleanChatText(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  let out = '', n = 0
  for (const ch of v) {
    if (n >= max) break
    out += isControl(ch.codePointAt(0) ?? 0) ? ' ' : ch
    n++
  }
  return out.trim() === '' ? '' : out
}

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)

export function createCursorChat(o: ChatOptions): CursorChat {
  const presence = o.presence
  const canChat = o.canChat ?? (() => true)
  const maxLength = clamp(o.maxLength, 1, CHAT_LIMITS.text, 140)
  const holdMs = clamp(o.holdMs, 500, CHAT_LIMITS.hold, 5000)
  const staleMs = clamp(o.staleMs, 2000, 10 * 60_000, 30_000)
  const gap = typeof o.hz === 'number' ? (o.hz > 0 ? 1000 / o.hz : 0) : 100
  const allowed = (role: Role): boolean => { try { return canChat(role) === true } catch (err) { console.error(err); return false } }

  const listeners = new Map<keyof ChatEvents, Set<(e: never) => void>>()
  const emit = <K extends keyof ChatEvents>(type: K, e: ChatEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: ChatEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }

  let all: ReadonlyMap<string, ChatMessage> = new Map()
  const expiry = new Map<string, unknown>()                 // id -> the timer that removes its message
  let destroyed = false
  const unsubs: (() => void)[] = []
  let x: PresenceExtension | null = null

  const now = () => (x ? x.now() : Date.now())
  const setTimer = (fn: () => void, ms: number): unknown => (x ? x.setTimer(fn, ms) : setTimeout(fn, ms))
  const clearTimer = (h: unknown) => { if (h === undefined) return; if (x) x.clearTimer(h); else clearTimeout(h as ReturnType<typeof setTimeout>) }
  const selfId = () => presence.self.id

  /** Sets or removes one message; with `lifeMs`, it goes by itself after that long. */
  function put(id: string, m: ChatMessage | null, lifeMs?: number) {
    clearTimer(expiry.get(id)); expiry.delete(id)
    if (!m && !all.has(id)) return
    const next = new Map(all)
    if (m) next.set(id, m); else next.delete(id)
    all = next
    if (m && lifeMs !== undefined) expiry.set(id, setTimer(() => { expiry.delete(id); if (id === selfId()) dropMine(); else put(id, null) }, lifeMs))
    emit('message', { id, message: m })
  }

  // ---- mine ----
  let mine: ChatMessage | null = null
  let sentUntil = 0                                         // a sent message: when its hold ends (my clock)
  let last = -Infinity, waiting: unknown, keepAlive: unknown
  /** What my message is now, on the wire; null when there is nothing to say (a hold that just ended). */
  const body = (): Record<string, unknown> | null => {
    if (!mine) return { t: '' }
    if (mine.typing) return { t: mine.text, k: 1 }
    const left = sentUntil - now()
    return left > 0 ? { t: mine.text, h: left } : null
  }
  const out = (to?: string) => {
    const b = body()
    if (b && x && !destroyed) x.send(b, to)
  }
  const sendNow = () => { clearTimer(waiting); waiting = undefined; last = now(); out() }
  const sendSoon = () => {
    if (waiting !== undefined) return
    const wait = last + gap - now()
    if (wait <= 0) sendNow()
    else waiting = setTimer(() => { waiting = undefined; last = now(); out() }, Math.ceil(wait))
  }
  const armKeepAlive = () => {
    clearTimer(keepAlive); keepAlive = undefined
    if (mine?.typing) keepAlive = setTimer(() => { keepAlive = undefined; if (mine?.typing) { out(); armKeepAlive() } }, Math.floor(staleMs / 2))
  }
  function dropMine() {
    clearTimer(keepAlive); keepAlive = undefined
    mine = null; sentUntil = 0
    put(selfId(), null)
  }

  const api: CursorChat = {
    maxLength,
    type(text) {
      if (destroyed || !allowed(presence.self.role)) return false
      const t = cleanChatText(text, maxLength)
      if (t === '') { api.clear(); return true }
      if (mine && mine.typing && mine.text === t) return true
      mine = { id: selfId(), text: t, typing: true, at: now() }
      sentUntil = 0
      put(selfId(), mine)
      armKeepAlive()
      sendSoon()
      return true
    },
    send(text) {
      if (destroyed || !allowed(presence.self.role)) return false
      const t = (text === undefined ? (mine?.text ?? '') : cleanChatText(text, maxLength)).trim()
      if (t === '') return false
      mine = { id: selfId(), text: t, typing: false, at: now() }
      sentUntil = now() + holdMs
      clearTimer(keepAlive); keepAlive = undefined
      put(selfId(), mine, holdMs)
      sendNow()
      return true
    },
    clear() {
      if (destroyed) return
      const had = mine !== null
      clearTimer(waiting); waiting = undefined
      dropMine()
      if (had && x) { last = now(); x.send({ t: '' }) }
    },
    mine: () => mine,
    messages: () => all,
    get: (id) => all.get(id),
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      api.clear()
      stop()
    },
  }

  function stop() {
    destroyed = true
    clearTimer(waiting); clearTimer(keepAlive)
    for (const h of expiry.values()) clearTimer(h)
    expiry.clear()
    for (const u of unsubs.splice(0)) { try { u() } catch (err) { console.error(err) } }
    x?.off()
    all = new Map()
    mine = null
    listeners.clear()
  }

  // ---- theirs ----
  x = presence.extend(TYPE, (m) => {
    if (destroyed || m.from === selfId() || !isRecord(m.body)) return
    const text = cleanChatText(m.body.t, CHAT_LIMITS.text)
    if (text === '') { put(m.from, null); return }          // taking a message away is always allowed
    if (!allowed(m.role)) { emit('refused', { from: m.from }); return }
    const typing = m.body.k === 1
    if (typing) { put(m.from, { id: m.from, text, typing, at: now() }, staleMs); return }
    const h = m.body.h
    if (typeof h !== 'number' || !Number.isFinite(h) || h <= 0) return
    put(m.from, { id: m.from, text: text.trim(), typing: false, at: now() }, clamp(h, 1, CHAT_LIMITS.hold, holdMs))
  }, () => { if (!destroyed) stop() })

  // Somebody arrives: they get my message as it is now (being typed, or still held). Somebody leaves: their message goes.
  let known = new Set(presence.participants().map((p) => p.id))
  unsubs.push(presence.on('participants', (list) => {
    const ids = new Set(list.map((p) => p.id))
    for (const id of all.keys()) if (id !== selfId() && !ids.has(id)) put(id, null)
    if (mine) for (const id of ids) if (!known.has(id) && id !== selfId()) out(id)
    known = ids
  }))
  // My role may change (an owner made me an observer): a message I may no longer write goes.
  unsubs.push(presence.on('role', ({ role }) => { if (mine && !allowed(role)) api.clear() }))

  return api
}
