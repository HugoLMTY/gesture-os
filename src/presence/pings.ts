// Pings: a participant marks a point of the shared view for a few seconds; everyone in the session sees it, and each screen
// may bring its own view to it. Nothing is kept: a ping lives its hold, then goes, and goes with its author. On top of a
// presence (`extend`), like the cursor chat, so it reaches exactly the audience of the session.
//
// Wire: one presence message type, `x:ping`, body `{ n, x, y, z?, s?, v?, h }` (a ping) or `{ n, g: 1 }` (it goes):
//   n  the ping's name, unique for its author (the ping's id is `<author>#<n>`)
//   x, y, z, s  the point, as a cursor gives it (`s` is its `space`)
//   v  the author's view when it was made (numbers whose meaning is the app's: a camera pose), or absent
//   h  how many more ms it stays (the receiver keeps it that long, clamped)
import type { Presence, PresenceExtension, Role } from './core.ts'

/** Limits of what is sent and accepted. */
export const PING_LIMITS = {
  /** How long a ping may stay, in ms. */
  hold: 60_000,
  /** Most live pings of one author on a screen: a newer one replaces the oldest. */
  live: 10,
  /** Longest `space` and ping name, in characters. */
  name: 200,
  /** Most numbers in a ping's `view`. */
  view: 16,
} as const

const TYPE = 'x:ping'
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)
const nameOf = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,32}$/.test(v)

/** A point of the shared view, as a cursor gives it: `x`, `y` in the app's unit; `z` when it is a point in space; `space` names the frame. */
export interface PingPoint {
  x: number
  y: number
  z?: number
  space?: string
}

export interface Ping {
  /** `<author>#<name>`: unique on every screen. */
  id: string
  /** The participant who made it. */
  from: string
  at: PingPoint
  /**
   * The author's view when the ping was made, as the app gave it (`PingOptions.view` or `ping(at, view)`): finite numbers whose
   * meaning is the app's, a camera pose for instance, so that a screen may take the author's angle when it goes to the ping.
   * Absent when the author's app gave none.
   */
  view?: readonly number[]
  /** This screen's clock when it appeared (or was last given again). */
  time: number
  /** This screen's clock when it goes. */
  until: number
}

export interface PingEvents {
  /** A ping appeared, mine included, or was given again (a new point or a new hold under the same id). */
  ping: { ping: Ping }
  /** A ping went: its hold ran out, its author removed it or left, or a newer one of the same author took its place. */
  gone: { ping: Ping }
  /** A ping dropped because the sender's role, as seen here, may not ping. */
  refused: { from: string }
}

export interface PingOptions {
  presence: Presence
  /** Who may ping, for my own pings and the ones received (with the sender's role as seen here). Default: every role. */
  canPing?: (role: Role) => boolean
  /** How long a ping stays, in ms. Default 8000, clamped to 500..`PING_LIMITS.hold`. */
  holdMs?: number
  /** Most live pings of one author, the oldest going first. Default 3, clamped to 1..`PING_LIMITS.live`. */
  perAuthor?: number
  /** Shortest time between two of my pings, in ms: a ping sooner than that is not made. Default 250. */
  gapMs?: number
  /**
   * My view when I ping, sent with it (`Ping.view`): up to `PING_LIMITS.view` finite numbers whose meaning is the app's, such as
   * a camera's position and target. Called at each `ping()` that is given no view; null or undefined sends none.
   */
  view?: () => readonly number[] | null | undefined
}

export interface Pings {
  /**
   * Pings `at`, else where my cursor is now, with `view`, else what `PingOptions.view` gives. Null when there is no point, my role
   * may not ping, or it is sooner than `gapMs` after my last one. A view that is not one (`readPingView`) is left out, not the ping.
   */
  ping(at?: PingPoint, view?: readonly number[]): Ping | null
  /** Removes one of my pings, everywhere. False when it is not mine or not there. */
  remove(id: string): boolean
  /** Every live ping, mine included, oldest first. A new array at each change. */
  list(): readonly Ping[]
  get(id: string): Ping | undefined
  /** How long a ping stays (the option, clamped). */
  readonly holdMs: number
  on<K extends keyof PingEvents>(type: K, fn: (e: PingEvents[K]) => void): () => void
  /** Removes my pings everywhere and stops. Also done when the presence is destroyed. */
  destroy(): void
}

/** A point from the network or the caller, or null when it is not one. Not finite `z`: the coordinate is dropped, not the point. */
export function readPingPoint(v: unknown): PingPoint | null {
  if (!isRecord(v) || !num(v.x) || !num(v.y)) return null
  const p: PingPoint = { x: v.x, y: v.y }
  if (num(v.z)) p.z = v.z
  const space = v.space ?? v.s
  if (typeof space === 'string' && space.length <= PING_LIMITS.name) p.space = space
  return p
}

/** A view from the network or the caller (1..`PING_LIMITS.view` finite numbers, |v| <= 1e9), or undefined when it is not one. */
export function readPingView(v: unknown): readonly number[] | undefined {
  if (!Array.isArray(v) || v.length === 0 || v.length > PING_LIMITS.view || !v.every(num)) return undefined
  return Object.freeze([...v] as number[])
}

export function createPings(o: PingOptions): Pings {
  const presence = o.presence
  const canPing = o.canPing ?? (() => true)
  const holdMs = clamp(o.holdMs, 500, PING_LIMITS.hold, 8000)
  const perAuthor = clamp(o.perAuthor, 1, PING_LIMITS.live, 3)
  const gapMs = clamp(o.gapMs, 0, 10_000, 250)
  const allowed = (role: Role): boolean => { try { return canPing(role) === true } catch (err) { console.error(err); return false } }

  const listeners = new Map<keyof PingEvents, Set<(e: never) => void>>()
  const emit = <K extends keyof PingEvents>(type: K, e: PingEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: PingEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }

  let all: readonly Ping[] = []
  const expiry = new Map<string, unknown>()                 // id -> the timer that removes it
  let destroyed = false
  const unsubs: (() => void)[] = []
  let x: PresenceExtension | null = null

  const now = () => (x ? x.now() : Date.now())
  const setTimer = (fn: () => void, ms: number): unknown => (x ? x.setTimer(fn, ms) : setTimeout(fn, ms))
  const clearTimer = (h: unknown) => { if (h === undefined) return; if (x) x.clearTimer(h); else clearTimeout(h as ReturnType<typeof setTimeout>) }
  const selfId = () => presence.self.id
  const idOf = (from: string, n: string) => `${from}#${n}`
  /** The name of one of my pings, from its id. */
  const mineName = (id: string) => (id.startsWith(`${selfId()}#`) ? id.slice(selfId().length + 1) : null)

  function drop(id: string): Ping | null {
    clearTimer(expiry.get(id)); expiry.delete(id)
    const p = all.find((q) => q.id === id)
    if (!p) return null
    all = all.filter((q) => q.id !== id)
    emit('gone', { ping: p })
    return p
  }
  /** Adds or replaces one ping, which goes by itself after `lifeMs`; the author's oldest go beyond `perAuthor`. */
  function put(p: Ping, lifeMs: number) {
    clearTimer(expiry.get(p.id)); expiry.delete(p.id)
    const had = all.some((q) => q.id === p.id)
    all = had ? all.map((q) => (q.id === p.id ? p : q)) : [...all, p]
    expiry.set(p.id, setTimer(() => { expiry.delete(p.id); drop(p.id) }, lifeMs))
    emit('ping', { ping: p })
    const theirs = all.filter((q) => q.from === p.from)
    for (const old of theirs.slice(0, Math.max(0, theirs.length - perAuthor))) drop(old.id)
  }

  const bodyOf = (n: string, at: PingPoint, h: number, view?: readonly number[]): Record<string, unknown> => {
    const b: Record<string, unknown> = { n, x: at.x, y: at.y, h }
    if (at.z !== undefined) b.z = at.z
    if (at.space !== undefined) b.s = at.space
    if (view !== undefined) b.v = view
    return b
  }
  /** My view for a ping: the one given, else the app's, read safely. */
  const myView = (given: readonly number[] | undefined): readonly number[] | undefined => {
    if (given !== undefined) return readPingView(given)
    if (!o.view) return undefined
    try { return readPingView(o.view()) } catch (err) { console.error(err); return undefined }
  }
  /** My live pings, to one participant (a newcomer) or everyone, with what is left of their hold. */
  const sendMine = (to?: string) => {
    if (!x || destroyed) return
    const t = now()
    for (const p of all) {
      const n = mineName(p.id)
      if (n !== null && p.until > t) x.send(bodyOf(n, p.at, p.until - t, p.view), to)
    }
  }

  let lastMine = -Infinity
  let seq = 0
  const nextName = () => `${Math.floor(now()).toString(36)}-${(seq++).toString(36)}`.slice(-32)

  const api: Pings = {
    holdMs,
    ping(at, given) {
      if (destroyed || !allowed(presence.self.role)) return null
      const point = readPingPoint(at === undefined ? presence.self.cursor : at)
      if (!point) return null
      const t = now()
      if (t - lastMine < gapMs) return null
      lastMine = t
      const n = nextName()
      const view = myView(given)
      const p: Ping = { id: idOf(selfId(), n), from: selfId(), at: point, time: t, until: t + holdMs }
      if (view) p.view = view
      put(p, holdMs)
      x?.send(bodyOf(n, point, holdMs, view))
      return p
    },
    remove(id) {
      if (destroyed) return false
      const n = mineName(id)
      if (n === null || !drop(id)) return false
      x?.send({ n, g: 1 })
      return true
    },
    list: () => all,
    get: (id) => all.find((p) => p.id === id),
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      removeAllMine()
      stop()
    },
  }

  function removeAllMine() {
    for (const p of [...all]) if (p.from === selfId()) api.remove(p.id)
  }

  function stop() {
    destroyed = true
    for (const h of expiry.values()) clearTimer(h)
    expiry.clear()
    for (const u of unsubs.splice(0)) { try { u() } catch (err) { console.error(err) } }
    x?.off()
    all = []
    listeners.clear()
  }

  // ---- theirs ----
  x = presence.extend(TYPE, (m) => {
    if (destroyed || m.from === selfId() || !isRecord(m.body) || !nameOf(m.body.n)) return
    const id = idOf(m.from, m.body.n)
    if (m.body.g === 1) { drop(id); return }                // taking a ping away is always allowed
    if (!allowed(m.role)) { emit('refused', { from: m.from }); return }
    const point = readPingPoint(m.body)
    const h = m.body.h
    if (!point || typeof h !== 'number' || !Number.isFinite(h) || h <= 0) return
    const life = clamp(h, 1, PING_LIMITS.hold, holdMs)
    const t = now()
    const p: Ping = { id, from: m.from, at: point, time: t, until: t + life }
    const view = readPingView(m.body.v)
    if (view) p.view = view
    put(p, life)
  }, () => { if (!destroyed) stop() })

  // Somebody arrives: they get my live pings. Somebody leaves: their pings go.
  let known = new Set(presence.participants().map((p) => p.id))
  unsubs.push(presence.on('participants', (list) => {
    const ids = new Set(list.map((p) => p.id))
    for (const p of [...all]) if (p.from !== selfId() && !ids.has(p.from)) drop(p.id)
    for (const id of ids) if (!known.has(id) && id !== selfId()) sendMine(id)
    known = ids
  }))
  // My role may change (an owner made me an observer): pings I may no longer make go.
  unsubs.push(presence.on('role', ({ role }) => { if (!allowed(role)) removeAllMine() }))

  return api
}
