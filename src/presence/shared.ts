// A document that several screens edit live: keyed JSON values, last writer wins per key, on top of a presence.
// Every replica holds the same Map of entries `key -> { clock, value | tombstone }`; a write is a clock plus a value, and
// merging is "the greater clock wins", which is commutative, associative and idempotent: whatever the order, the
// duplication or the interleaving of delivery, replicas that have seen the same writes hold the same entries. What the
// relay may lose (it is at most once) is repaired by digests: a few numbers that say whether two replicas differ.
//
// Wire: one presence message type, `x:shared`, whose body carries `d` (the document name) and `m` (the kind):
//   w  write       { e: [[key, t, c, r, value?]] }          live writes; a missing value is a tombstone
//   h  digest      { g: [count, hashA, hashB], s, re?, a? } hello and repair; s: 1 synced, 0 asking, 2 gave up
//   q  sync ask    { id }                                   to ONE participant
//   t  sync chunk  { id, i, n, e }                          the answer to `q`, in chunks
//   p  push        { e }                                    repair: state offered after a digest that differed
import { newPeerId } from '../transport/types.ts'
import type { ExtensionMessage, Presence, PresenceExtension, Role } from './core.ts'

/** Limits of what is kept, sent and accepted (the same on send and on receive). */
export const SHARED_LIMITS = {
  /** Document name, in characters. */
  name: 200,
  /** One key, in characters. */
  key: 512,
  /** One value, in bytes of its JSON text. */
  value: 32 * 1024,
  /** Keys of one document, tombstones included. */
  keys: 10_000,
  /** Entries in one message. */
  entries: 200,
  /** Replica id, in characters. */
  replica: 100,
  /** Participants remembered as holding the document. */
  members: 256,
} as const
/** After a burst of activity: how many more digests are sent while a participant still seems to differ, and the longest wait between two. */
const EXTRA_LOOKS = 6
const EXTRA_LOOK_MAX = 60_000

const TYPE = 'x:shared'
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype'])

/** The default rule: `full` writes every key, `comment` only keys that start with `comment:`, `observer` none. */
export const canWriteKey = (role: Role, key: string): boolean => role === 'full' || (role === 'comment' && key.startsWith('comment:'))

export interface SharedChange {
  key: string
  /** The value now; undefined when the key was deleted. */
  value: unknown
  /** What was there before; undefined when nothing live. */
  previous: unknown
  /** The participant whose message changed it; null for this screen's own `set`, `seed` and `load`. */
  from: string | null
}
export interface SharedEvents {
  /** One event per write message, per `batch`, per chunk of state, per `seed` or `load`. */
  change: { changes: readonly SharedChange[]; local: boolean }
  /** The state of the others was received (or nobody else is there). Once at first, again after each re-sync. */
  synced: { from: string | null }
  /** Entries of a message dropped: the sender's role does not allow the key, or the clock is too far in the future. `key` is the first one, `count` how many. */
  refused: { from: string; reason: 'role' | 'drift'; key: string; count: number }
}

export interface SharedOptions {
  presence: Presence
  /** Participants of the session that pass the same name share the document (several documents can live on one presence). */
  name: string
  /** Replaces the default rule (`canWriteKey`). Called with the role as this screen sees it, for local writes and for received ones. */
  canWrite?: (role: Role, key: string) => boolean
  /** Unique among the live replicas of this document. Default: a random id. */
  replica?: string
  /** Target size of one message of state, in bytes of JSON. Default 48 KiB, clamped to 2 KiB..128 KiB. A transport with a smaller cap needs a smaller value. */
  chunkBytes?: number
  /**
   * How far ahead of this screen's clock a received write may be, in ms. Default 5 minutes. A write stamped further
   * ahead is dropped (`refused`, reason `drift`): an HLC jumps past every clock it accepts, so one write "from the
   * future" would otherwise make every later write of this key, from anybody, lose until that time came.
   */
  maxDriftMs?: number
  /** Minimum time between two digest broadcasts caused by activity, in ms. Default 2000. */
  repairMs?: number
  /** How long a sync request or the wait for an answer lasts before the next source is tried, in ms. Default 3000. */
  syncTimeoutMs?: number
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

export interface SharedSnapshot {
  v: 1
  /** `[key, t, c, r, value]`, or `[key, t, c, r]` for a tombstone; sorted by key. */
  entries: unknown[][]
}

export interface Shared {
  readonly name: string
  readonly replica: string
  /** Any JSON value. False when refused here (role, limits, invalid key or value, destroyed). A write always replaces, even with an equal value. */
  set(key: string, value: unknown): boolean
  /** Leaves a tombstone that replicates like a write. True when there is nothing to delete. */
  delete(key: string): boolean
  /** A value is shared with the document: treat it as immutable. */
  get(key: string): unknown
  has(key: string): boolean
  /** Live keys, sorted. */
  keys(prefix?: string): string[]
  entries(prefix?: string): [string, unknown][]
  /** Live keys. */
  readonly size: number
  /** Several writes: one message on the wire, one `change` event. Nesting joins the outer one. Returns what `fn` returns. */
  batch<T>(fn: () => T): T
  /**
   * The entries of a document saved at time `t` (ms), merged as writes made at `t` by nobody in particular: the same
   * saved copy seeded on two replicas gives the same entries, an older copy never undoes a later edit or a newer seed.
   * Not sent as writes (the others seed the same copy, or the digest repair brings it). Returns how many entries changed.
   */
  seed(entries: Record<string, unknown> | Iterable<readonly [string, unknown]>, t: number): number
  /** Everything with its clocks, tombstones included, as plain JSON. */
  snapshot(): SharedSnapshot
  /** Merges a snapshot (it never replaces: what is newer here stays). False when it is not a snapshot. */
  load(snapshot: unknown): boolean
  /** Forgets the tombstones older than `before` (ms). See the risk in docs/presence.md (Shared document): only when every replica is past it. Returns how many. */
  compact(before: number): number
  readonly synced: boolean
  on<K extends keyof SharedEvents>(type: K, fn: (e: SharedEvents[K]) => void): () => void
  /** Stops everything (the presence's destroy does it too). The entries stay readable. */
  destroy(): void
}

interface Entry { t: number; c: number; r: string; j: string | undefined; v?: unknown; p?: boolean }
type Wire = [string, number, number, string, unknown?]
type Digest = [number, number, number]

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const enc = typeof TextEncoder === 'function' ? new TextEncoder() : undefined
const bytes = (s: string): number => (enc && /[^\x00-\x7f]/.test(s) ? enc.encode(s).length : s.length)
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const cmpClock = (a: { t: number; c: number; r: string }, b: { t: number; c: number; r: string }) => a.t - b.t || a.c - b.c || cmp(a.r, b.r)
const validKey = (k: unknown): k is string => typeof k === 'string' && k !== '' && k.length <= SHARED_LIMITS.key && !FORBIDDEN.has(k)
const validT = (t: unknown): t is number => typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= 1e15
const validC = (c: unknown): c is number => typeof c === 'number' && Number.isInteger(c) && c >= 0 && c <= 1e9
const validR = (r: unknown): r is string => typeof r === 'string' && r.length <= SHARED_LIMITS.replica
/** A value as JSON text, or undefined when it is not (undefined, function, cycle...) or too big. */
const toJson = (v: unknown): string | undefined => {
  try { const s = JSON.stringify(v); return typeof s === 'string' && bytes(s) <= SHARED_LIMITS.value ? s : undefined } catch { return undefined }
}
/** FNV-1a over a string, from a seed: two seeds make 64 bits. Summed over the entries, so the order does not matter. */
const fnv = (s: string, seed: number): number => { let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } return h }
const entryHashes = (key: string, e: Entry): [number, number] => { const s = `${key}\0${e.t}\0${e.c}\0${e.r}`; return [fnv(s, 2166136261), fnv(s, 0x9747b28c)] }
const SEED_REPLICA = ''

export function createShared(o: SharedOptions): Shared {
  const presence = o.presence
  const name = typeof o.name === 'string' && o.name !== '' ? o.name.slice(0, SHARED_LIMITS.name) : 'default'
  const replica = typeof o.replica === 'string' && o.replica !== '' && o.replica.length <= SHARED_LIMITS.replica ? o.replica : newPeerId().slice(0, SHARED_LIMITS.replica)
  const canW = (role: Role, key: string): boolean => { try { return !!(o.canWrite ?? canWriteKey)(role, key) } catch (err) { console.error(err); return false } }
  const chunkBytes = Math.min(128 * 1024, Math.max(2048, typeof o.chunkBytes === 'number' && Number.isFinite(o.chunkBytes) ? o.chunkBytes : 48 * 1024))
  const maxDrift = typeof o.maxDriftMs === 'number' && o.maxDriftMs >= 0 ? o.maxDriftMs : 5 * 60_000
  const repairMs = typeof o.repairMs === 'number' && o.repairMs > 0 ? o.repairMs : 2000
  const syncTimeout = typeof o.syncTimeoutMs === 'number' && o.syncTimeoutMs > 0 ? o.syncTimeoutMs : 3000
  const serveGap = 250                                           // a participant gets state from me at most this often
  const gatherMs = 50                                            // wait for a better source when only unsynced ones answered
  const maxTries = 4                                             // requests for state before giving up (the digests go on)

  const doc = new Map<string, Entry>()
  const listeners = new Map<keyof SharedEvents, Set<(e: never) => void>>()
  const members = new Map<string, { s: number; g?: Digest }>()               // participants known to hold this document, and their status
  const known = new Set<string>()                                // participants seen in the list (to greet newcomers once)
  const lastServed = new Map<string, number>()
  let ext: PresenceExtension
  const now = o.now ?? (() => ext.now())
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => ext.setTimer(fn, ms))
  const clearTimer = o.clearTimer ?? ((h: unknown) => ext.clearTimer(h))

  let live = 0, hashA = 0, hashB = 0
  let clockT = 0, clockC = 0                                     // the last clock issued or seen: the HLC
  let destroyed = false
  let synced = false
  let resyncing = false                                          // after a new identity: alone is not yet "synced"
  let lastSelf = presence.self.id
  let ask: { src: string; id: string; got: Set<number>; n: number } | undefined
  let askSeq = 0
  const attempts = new Map<string, number>()
  let totalTries = 0
  let askTimer: unknown, gatherTimer: unknown, joinTimer: unknown, repairTimer: unknown
  let rounds = 0
  let extra = 0                    // looks beyond the two of a burst, made only while somebody still seems to differ
  let depth = 0
  let outbox: Wire[] = []
  let pending: SharedChange[] = []

  const emit = <K extends keyof SharedEvents>(type: K, e: SharedEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: SharedEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }
  const valueOf = (e: Entry): unknown => {
    if (e.j === undefined) return undefined
    if (!e.p) { e.v = JSON.parse(e.j); e.p = true }
    return e.v
  }
  const myRole = (): Role => presence.self.role
  const others = (): string[] => presence.participants().filter((p) => !p.self).map((p) => p.id)

  // ---- the clock: wall time, then a counter; never backwards, and past everything it saw ----
  const tick = () => {
    const wall = now()
    if (wall > clockT) { clockT = wall; clockC = 0 } else clockC++
    return { t: clockT, c: clockC }
  }
  const observe = (t: number, c: number) => { if (t > clockT || (t === clockT && c > clockC)) { clockT = t; clockC = c } }

  // ---- the entries ----
  const addHash = (key: string, e: Entry, sign: 1 | -1) => { const [a, b] = entryHashes(key, e); hashA = (hashA + sign * a) >>> 0; hashB = (hashB + sign * b) >>> 0 }
  /** The merge rule. True when the entry was replaced. Equal clocks with different content (a misused replica id) are settled by the greater text, so that even then every replica ends the same. */
  const put = (key: string, t: number, c: number, r: string, j: string | undefined, from: string | null, out: SharedChange[]): boolean => {
    const cur = doc.get(key)
    if (cur) {
      const d = cmpClock(cur, { t, c, r })
      if (d > 0) return false
      if (d === 0 && (j ?? '') <= (cur.j ?? '')) return false      // a tombstone counts as the smallest text
    } else if (doc.size >= SHARED_LIMITS.keys) return false
    const next: Entry = { t, c, r, j }
    const previous = cur ? valueOf(cur) : undefined
    if (cur) { addHash(key, cur, -1); if (cur.j !== undefined) live-- }
    doc.set(key, next); addHash(key, next, 1)
    if (j !== undefined) live++
    if (cur?.j !== j) out.push({ key, value: valueOf(next), previous, from })
    return true
  }
  const wireOf = (key: string, e: Entry): Wire => (e.j === undefined ? [key, e.t, e.c, e.r] : [key, e.t, e.c, e.r, valueOf(e)])
  const digest = (): Digest => [doc.size, hashA, hashB]
  const sameDigest = (a: Digest, b: Digest) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
  const readDigest = (g: unknown): Digest | undefined =>
    Array.isArray(g) && g.length === 3 && g.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 0xffffffff * 2) ? [g[0], g[1], g[2]] : undefined

  /** What arrived as `[key, t, c, r, value?]`: checked, authorised by the sender's role, merged. */
  const readWire = (w: unknown): { key: string; t: number; c: number; r: string; j: string | undefined } | undefined => {
    if (!Array.isArray(w) || (w.length !== 4 && w.length !== 5)) return undefined
    const [key, t, c, r] = w
    if (!validKey(key) || !validT(t) || !validC(c) || !validR(r)) return undefined
    if (w.length === 4) return { key, t, c, r, j: undefined }
    if (w[4] === undefined) return undefined
    const j = toJson(w[4])
    return j === undefined ? undefined : { key, t, c, r, j }
  }
  /** Returns true when something changed. Never throws. */
  const receive = (list: unknown, from: string, role: Role): boolean => {
    if (!Array.isArray(list) || list.length > SHARED_LIMITS.entries) return false
    const out: SharedChange[] = []
    const refused = { role: { n: 0, key: '' }, drift: { n: 0, key: '' } }
    const limit = now() + maxDrift
    let changed = false
    for (const w of list) {
      const e = readWire(w)
      if (!e) continue
      if (!canW(role, e.key)) { if (refused.role.n++ === 0) refused.role.key = e.key; continue }
      if (e.t > limit) { if (refused.drift.n++ === 0) refused.drift.key = e.key; continue }
      observe(e.t, e.c)
      if (put(e.key, e.t, e.c, e.r, e.j, from, out)) changed = true
    }
    for (const reason of ['role', 'drift'] as const) if (refused[reason].n > 0) emit('refused', { from, reason, key: refused[reason].key, count: refused[reason].n })
    if (out.length) emit('change', { changes: out, local: false })
    return changed
  }

  // ---- sending ----
  const sendMsg = (m: string, body: Record<string, unknown>, to?: string): boolean => !destroyed && ext.send({ d: name, m, ...body }, to)
  /** Wire entries in messages that respect the entry count and the size target. */
  const chunk = (list: Wire[]): Wire[][] => {
    const out: Wire[][] = []
    let cur: Wire[] = [], size = 0
    for (const w of list) {
      const n = bytes(w[0]) + (w.length === 5 ? bytes(JSON.stringify(w[4])) : 0) + 48
      if (cur.length > 0 && (cur.length >= SHARED_LIMITS.entries || size + n > chunkBytes)) { out.push(cur); cur = []; size = 0 }
      cur.push(w); size += n
    }
    if (cur.length > 0 || out.length === 0) out.push(cur)
    return out
  }
  /** My state as the receivers will accept it from me: only the keys my role may write. */
  const stateFor = (): Wire[] => {
    const role = myRole()
    const list: Wire[] = []
    for (const key of [...doc.keys()].sort()) if (canW(role, key)) list.push(wireOf(key, doc.get(key) as Entry))
    return list
  }
  const serve = (to: string, kind: 'q' | 'p', id?: string): boolean => {
    const last = lastServed.get(to)
    if (last !== undefined && now() - last < serveGap) return false
    if (lastServed.size >= SHARED_LIMITS.members * 2) lastServed.delete(lastServed.keys().next().value as string)
    lastServed.set(to, now())
    const list = stateFor()
    if (kind === 'p' && list.length === 0) return false           // nothing I may offer (an observer): no empty message
    const parts = chunk(list)
    parts.forEach((e, i) => { if (kind === 'q') sendMsg('t', { id, i, n: parts.length, e }, to); else sendMsg('p', { e }, to) })
    return true
  }
  const status = () => (synced ? 1 : (ask || gatherTimer !== undefined || joinTimer !== undefined || totalTries < maxTries) ? 0 : 2)
  const sendDigest = (to?: string, flags: { re?: boolean; a?: boolean } = {}) =>
    sendMsg('h', { g: digest(), s: status(), ...(flags.re ? { re: true } : {}), ...(flags.a ? { a: true } : {}) }, to)

  // ---- repair: digests, a bounded number per burst of activity ----
  const arm = () => {
    if (destroyed) return
    rounds = 2
    extra = 0
    if (repairTimer === undefined) repairTimer = setTimer(fireRepair, repairMs)
  }
  const fireRepair = () => {
    repairTimer = undefined
    if (destroyed) return
    sendDigest(undefined, { re: true })
    if (--rounds > 0) { repairTimer = setTimer(fireRepair, repairMs * 3); return }    // a second look, later: the first answer may have been lost too
    // Both looks may have been lost as well (a bad network for a while). As long as someone here still seems to differ,
    // keep looking, less and less often, a bounded number of times: then silence until the next activity or arrival.
    if (extra < EXTRA_LOOKS && others().length > 0 && unlikeMembers()) {
      extra++
      repairTimer = setTimer(fireRepair, Math.min(repairMs * 3 * 2 ** extra, EXTRA_LOOK_MAX))
    }
  }
  const flushOut = () => {
    const list = outbox; outbox = []
    if (list.length === 0) return
    for (const e of chunk(list)) sendMsg('w', { e })
    arm()
  }

  /** Does anybody known to hold the document last say something other than what I hold now? Then a digest is worth sending. */
  const unlikeMembers = (): boolean => { const mine = digest(); return [...members.values()].some((m) => !m.g || !sameDigest(m.g, mine)) }

  // ---- joining ----
  const clearTimers = () => {
    for (const h of [askTimer, gatherTimer, joinTimer]) if (h !== undefined) clearTimer(h)
    askTimer = gatherTimer = joinTimer = undefined
  }
  const markSynced = (from: string | null) => {
    if (synced || destroyed) return
    synced = true; resyncing = false; ask = undefined
    clearTimers()
    sendDigest(undefined, { re: true })                          // the others learn that I can be a source
    arm()
    emit('synced', { from })
  }
  const rank = (id: string) => {
    const m = members.get(id)
    const role = presence.get(id)?.role
    return [m?.s === 1 ? 0 : 1, role === 'full' ? 0 : role === 'comment' ? 1 : 2, attempts.get(id) ?? 0, id] as const
  }
  /** Asks one participant for the state: a synced one if there is one, else the one with the most power to write. */
  const askNext = () => {
    if (synced || destroyed || ask) return
    if (gatherTimer !== undefined) { clearTimer(gatherTimer); gatherTimer = undefined }
    const here = new Set(others())
    const cands = [...members.keys()].filter((id) => here.has(id))
    if (cands.length === 0) { checkAlone(); return }
    if (totalTries >= maxTries) { arm(); return }                  // gave up asking: the digests repair, and the others push (status 2)
    cands.sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || cmp(x[3], y[3]) })
    const src = cands[0]
    attempts.set(src, (attempts.get(src) ?? 0) + 1); totalTries++
    ask = { src, id: `${replica}:${++askSeq}`, got: new Set(), n: -1 }
    sendMsg('q', { id: ask.id }, src)
    const mine = ask
    askTimer = setTimer(() => { askTimer = undefined; if (ask === mine) { ask = undefined; askNext() } }, syncTimeout)
  }
  /** After the first sign of someone else: ask at once when a synced one answered, else wait a moment for a better source. */
  const consider = () => {
    if (synced || ask || destroyed) return
    const here = new Set(others())
    const ready = [...members].some(([id, m]) => m.s === 1 && here.has(id) && presence.get(id)?.role !== 'observer')   // an observer's state would be refused: wait for a writer
    if (ready) { askNext(); return }
    if (gatherTimer === undefined) gatherTimer = setTimer(() => { gatherTimer = undefined; askNext() }, gatherMs)
  }
  const checkAlone = () => {
    if (synced || ask || destroyed || members.size > 0) return
    if (others().length === 0 && !resyncing) { markSynced(null); return }
    if (joinTimer === undefined) joinTimer = setTimer(() => { joinTimer = undefined; if (!synced && !ask && members.size === 0) markSynced(null) }, syncTimeout)
  }
  const dropMember = (id: string) => {
    members.delete(id); lastServed.delete(id); attempts.delete(id)
    if (ask?.src === id) { ask = undefined; if (askTimer !== undefined) { clearTimer(askTimer); askTimer = undefined }; askNext() }
    else if (!synced) { if (members.size === 0) checkAlone() }
  }

  // ---- messages ----
  const onMessage = (m: ExtensionMessage) => {
    if (destroyed || m.body.d !== name) return
    const { from, role, body } = m
    switch (body.m) {
      case 'w': receive(body.e, from, role); break      // the writer's own digest checks that it arrived: no echo from every receiver
      case 'h': {
        const g = readDigest(body.g)
        if (!g) return
        const s = body.s === 1 ? 1 : body.s === 2 ? 2 : 0
        const had = members.get(from)
        if (!had && members.size >= SHARED_LIMITS.members) return
        members.set(from, { s, g })
        if (!had && body.re !== true) sendDigest(from, { re: true })
        if (!synced) { if (!sameDigest(g, digest()) || s !== 1) consider(); else markSynced(from); break }
        if (sameDigest(g, digest())) break
        // Both sides may have something the other lacks. I offer mine (if I may offer anything) and answer with my digest,
        // so that it offers its own: the answer is never answered, which ends the exchange.
        if (s !== 0) serve(from, 'p')
        if (body.a !== true) sendDigest(from, { re: true, a: true })
        break
      }
      case 'q': {
        if (typeof body.id !== 'string' || body.id.length > 200) return
        if (!members.has(from) && members.size < SHARED_LIMITS.members) members.set(from, { s: 0 })
        serve(from, 'q', body.id)
        break
      }
      case 't': {
        if (receive(body.e, from, role)) arm()
        const a = ask
        if (a && a.src === from && body.id === a.id && Number.isInteger(body.i) && Number.isInteger(body.n) && (body.n as number) > 0 && (body.n as number) <= 100_000 && (body.i as number) >= 0 && (body.i as number) < (body.n as number)) {
          a.got.add(body.i as number); a.n = body.n as number
          if (a.got.size === a.n) markSynced(from)
        }
        break
      }
      case 'p': if (receive(body.e, from, role)) arm(); break
      default: break
    }
  }
  const onParticipants = () => {
    if (destroyed) return
    const id = presence.self.id
    const here = new Set(others())
    if (id !== lastSelf) {                                       // a new identity (a reconnection that was not a resume): everybody is new, and so am I
      lastSelf = id
      clearTimers(); ask = undefined; members.clear(); known.clear(); lastServed.clear(); attempts.clear(); totalTries = 0
      synced = false; resyncing = true
    }
    for (const m of [...members.keys()]) if (!here.has(m)) dropMember(m)
    for (const k of [...known]) if (!here.has(k)) known.delete(k)
    for (const k of here) if (!known.has(k)) { known.add(k); if (!members.has(k)) sendDigest(k) }
    if (!synced) checkAlone()
  }

  // ---- local writes ----
  const writeEntry = (key: unknown, j: string | undefined): boolean => {
    if (destroyed || !validKey(key)) return false
    if (!canW(myRole(), key)) return false
    const cur = doc.get(key)
    if (!cur && doc.size >= SHARED_LIMITS.keys) return false
    const { t, c } = tick()
    put(key, t, c, replica, j, null, pending)
    outbox.push(wireOf(key, doc.get(key) as Entry))
    return true
  }
  const finish = () => {
    if (depth > 0) return
    const changes = pending; pending = []
    flushOut()
    if (changes.length) emit('change', { changes, local: true })
  }

  const api: Shared = {
    name, replica,
    set(key, value) {
      const j = toJson(value)
      if (j === undefined) return false
      depth++
      try { return writeEntry(key, j) } finally { depth--; finish() }
    },
    delete(key) {
      if (destroyed || !validKey(key)) return false
      const cur = doc.get(key)
      if (!cur || cur.j === undefined) return true
      depth++
      try { return writeEntry(key, undefined) } finally { depth--; finish() }
    },
    get: (key) => { const e = doc.get(key); return e ? valueOf(e) : undefined },
    has: (key) => doc.get(key)?.j !== undefined,
    keys(prefix = '') { const out: string[] = []; for (const [k, e] of doc) if (e.j !== undefined && k.startsWith(prefix)) out.push(k); return out.sort() },
    entries(prefix = '') { return api.keys(prefix).map((k) => [k, valueOf(doc.get(k) as Entry)] as [string, unknown]) },
    get size() { return live },
    batch(fn) { depth++; try { return fn() } finally { depth--; finish() } },
    seed(input, t) {
      if (destroyed || !validT(t) || t > now() + maxDrift) return 0
      const list: [unknown, unknown][] = input instanceof Map ? [...input] : isRecord(input) ? Object.entries(input) : Array.isArray(input) || (input && typeof (input as Iterable<unknown>)[Symbol.iterator] === 'function') ? ([...(input as Iterable<unknown>)].filter((x) => Array.isArray(x) && x.length === 2) as [unknown, unknown][]) : []
      const out: SharedChange[] = []
      let n = 0
      for (const [k, v] of list) {
        const j = toJson(v)
        if (!validKey(k) || j === undefined) continue
        if (put(k, t, 0, SEED_REPLICA, j, null, out)) n++
      }
      if (n > 0) { observe(t, 0); if (out.length) emit('change', { changes: out, local: true }); if (unlikeMembers()) arm() }
      return n
    },
    snapshot() {
      return { v: 1, entries: [...doc.keys()].sort().map((k) => wireOf(k, doc.get(k) as Entry)) }
    },
    load(snapshot) {
      if (destroyed || !isRecord(snapshot) || snapshot.v !== 1 || !Array.isArray(snapshot.entries)) return false
      const out: SharedChange[] = []
      const limit = now() + maxDrift
      let n = 0
      for (const w of snapshot.entries.slice(0, SHARED_LIMITS.keys)) {
        const e = readWire(w)
        if (!e || e.t > limit) continue
        observe(e.t, e.c)
        if (put(e.key, e.t, e.c, e.r, e.j, null, out)) n++
      }
      if (out.length) emit('change', { changes: out, local: true })
      if (n > 0 && unlikeMembers()) arm()
      return true
    },
    compact(before) {
      if (typeof before !== 'number' || !Number.isFinite(before)) return 0
      let n = 0
      for (const [k, e] of [...doc]) if (e.j === undefined && e.t < before) { addHash(k, e, -1); doc.delete(k); n++ }
      return n
    },
    get synced() { return synced },
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() { teardown() },
  }

  let offParticipants: (() => void) | undefined
  const teardown = () => {
    if (destroyed) return
    destroyed = true
    clearTimers()
    if (repairTimer !== undefined) clearTimer(repairTimer)
    repairTimer = undefined
    offParticipants?.(); ext?.off()
    listeners.clear(); members.clear(); known.clear(); lastServed.clear()
  }

  ext = presence.extend(TYPE, onMessage, teardown)
  offParticipants = presence.on('participants', onParticipants)
  // Start: greet whoever is already there. Alone: nothing to wait for. Else wait for an answer, for a limited time.
  for (const id of others()) { known.add(id); sendDigest(id) }
  if (others().length === 0) synced = true
  else checkAlone()
  return api
}
