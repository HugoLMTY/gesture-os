// Several people on one view. Who is there, in what role, where their pointer is, whom they follow, the shared settings
// and the app's own operations, all on the channel `presence` of a `Transport`. No DOM, no network: a transport and
// injected clocks. Lenient about what arrives (nothing is assumed, nothing throws), strict about roles: the sender
// checks its own role and every receiver checks the sender's, so a modified client gains nothing.
import { CHANNEL_PRESENCE, MAX_RECIPIENTS } from '../transport/types.ts'
import type { Envelope, Peer, Transport } from '../transport/types.ts'
import type { Commands, SettingValue } from '../commands.ts'

export type Role = 'full' | 'comment' | 'observer'
/** x, y in the app's own unit (usually 0..1 of the view); `space` names what they are relative to. */
export interface Cursor {
  x: number
  y: number
  /** A third coordinate when the position is a point in space rather than on the view; `space` still names the frame. */
  z?: number
  down?: boolean
  space?: string
}
export interface Participant {
  /** The transport peer id. */
  id: string
  /** What the screen says about itself (its presence hello; default `transport.self.name`). Free text, not a proof of anything. */
  name: string
  /**
   * The display name of the account behind this screen, as the app's server vouches for it: the transport peer's `user`
   * (`transport.self.user` for self), never read from a presence message. Absent when the transport gives none. A hint to
   * show people (a bridged guest's account next to what its screen calls itself), not an identity to trust in the browser.
   */
  user?: string
  color: string
  /** The effective role, as this screen sees it. */
  role: Role
  owner: boolean
  self: boolean
  cursor: Cursor | null
  following: string | null
  kind: 'own' | 'bridge' | 'self'
  meta?: Record<string, unknown>
}

export interface PresenceOptions {
  transport: Transport
  /** Only screens of the same session see each other. Default 'default'. */
  session?: string
  /** Default `transport.self.name`. */
  name?: string
  /** Default: picked from a small palette by hashing the peer id. */
  color?: string
  /** The role this screen claims (believed only where it is an owner). Default 'full'. */
  role?: Role
  /** Default true. */
  owner?: boolean
  /** Peers whose claims (role, owner, role assignments) are believed. Default: `peer.kind === 'own'`. */
  trust?: (peer: Peer) => boolean
  /**
   * Who is let into this session: presence messages (hello included), and those of everything built on it (`extend`,
   * `createShared`), are sent ONLY to these peers, each time addressed, never broadcast; and what comes from any other peer
   * is ignored as if it had not arrived. Default: `peer.kind === 'own'` (this account's screens). To let a bridged screen
   * in, say so: `audience: (p) => p.kind === 'own' || invited.has(p.id)`, and call `presence.refresh()` when the answer changes.
   * Evaluated when the transport's peers change and on `refresh()`, never per message; a throw counts as false. Not the same as
   * `trust`: the audience says who is in at all, `trust` whose claims of role and ownership are believed.
   */
  audience?: (peer: Peer) => boolean
  /** Role of a participant that is not an owner and that no owner gave a role to. Default 'observer'. */
  guestRole?: Role
  /** Shared settings: with `os`, changes made here are sent and changes received are applied. */
  os?: Commands
  /** Which settings are shared: true (all, the default when `os` is given), false, a list of names, or a predicate. */
  settings?: boolean | readonly string[] | ((name: string) => boolean)
  cursorHz?: number
  viewHz?: number
  settingsHz?: number
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

export interface PresenceEvents {
  /** Someone came, left, or changed (name, color, role, owner, following, meta); never for a cursor. */
  participants: readonly Participant[]
  cursor: { id: string; cursor: Cursor | null }
  /** Only from the participant I follow (also once, with their last view, when I start following). */
  view: { from: string; state: unknown }
  /** Whom I follow changed (also when the followed one leaves: null). */
  follow: { id: string | null }
  /** My own effective role changed. */
  role: { role: Role }
  op: { from: string; type: string; body: unknown; role: Role }
  /** A received setting was applied. */
  setting: { from: string; name: string; value: SettingValue }
  /** Dropped because the sender's role (as seen here) does not allow it. `type` is the op type, the setting name, or 'role'. */
  refused: { from: string; what: 'op' | 'setting' | 'role'; type: string }
}

/** A message of an extension type, as received: the sender's role is the one this screen sees now (the rule of `op`). */
export interface ExtensionMessage { from: string; role: Role; body: Record<string, unknown> }
/** What `Presence.extend` gives back: the way out for one message type, and the injected clocks of the presence. */
export interface PresenceExtension {
  /** To one participant, or to everyone in the audience (never a broadcast). False when nothing was sent (destroyed, too big, `to` not in the audience, empty audience). */
  send(body: Record<string, unknown>, to?: string): boolean
  /** Stops receiving this type. */
  off(): void
  now(): number
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(h: unknown): void
}

export interface Presence {
  readonly self: Participant
  readonly session: string
  /** Everyone in the session, self first, then by name then id. The same array until something other than a cursor changes. */
  participants(): readonly Participant[]
  get(id: string): Participant | undefined
  /** Where my pointer is; null when it leaves. Sent at most `cursorHz` times a second, the latest wins, a null is sent at once. */
  cursor(c: Cursor | null): void
  /** What my view shows (camera...): app-defined JSON. Throttled like the cursor; the last one is kept and given to newcomers. */
  view(state: unknown): void
  viewOf(id: string): unknown | undefined
  follow(id: string | null): boolean
  /** Owner only. False when not allowed or unknown id. */
  setRole(id: string, role: Role): boolean
  /** An operation of the app, to everyone in the session. False when my role does not allow it or nothing was sent. */
  op(type: string, body?: unknown): boolean
  update(patch: { name?: string; color?: string; meta?: Record<string, unknown> }): void
  /**
   * The audience may have changed (see `PresenceOptions.audience`): it is asked again for every peer. Peers that entered it get
   * this screen's hello and current state as a newcomer would; peers that left it are told this screen is gone from the session
   * (as `destroy` does, addressed to them alone) and are forgotten here. Nothing happens when nothing changed.
   */
  refresh(): void
  /** The peer ids in the audience now (the last answer of `PresenceOptions.audience`, cached), sorted. */
  audience(): readonly string[]
  /**
   * Low level, for modules built on a presence (`createShared`): a message type of this channel of your own, named
   * `x:<something>`. Only what comes from a participant that said hello in this session is delivered, with the sender's
   * role as seen here; the module enforces what the role may do, as `op` does. `onDestroy` runs when the presence is
   * destroyed. Throws for a type that is not `x:`-prefixed (a mistake of the caller, never of the network).
   */
  extend(type: string, fn: (m: ExtensionMessage) => void, onDestroy?: () => void): PresenceExtension
  on<K extends keyof PresenceEvents>(type: K, fn: (e: PresenceEvents[K]) => void): () => void
  destroy(): void
}

export const ROLES: readonly Role[] = ['full', 'comment', 'observer']
/** Limits of what is kept and accepted. */
export const PRESENCE_LIMITS = { name: 200, color: 64, session: 200, id: 200, type: 100, meta: 4096, view: 64 * 1024, body: 64 * 1024, value: 1000, peers: 256, roles: 256 } as const
const PALETTE = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#0aa5a5', '#c2185b', '#7a9a01'] as const

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isRole = (v: unknown): v is Role => v === 'full' || v === 'comment' || v === 'observer'
const jsonSize = (v: unknown): number => { try { const s = JSON.stringify(v); return typeof s === 'string' ? s.length : 0 } catch { return Infinity } }
const idOf = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= PRESENCE_LIMITS.id
/** True for a CSS colour worth writing in a style: short, and made of the characters of a colour only. */
export const isCssColor = (v: unknown): v is string => typeof v === 'string' && v.length <= PRESENCE_LIMITS.color && /^[#\w(),.%\s/-]+$/.test(v) && v.trim() !== ''
const cssColor = isCssColor
/** The colour a screen gets when it says none: the same for one peer id everywhere. */
export const peerColor = (id: string): string => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length] }
const hashColor = peerColor
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
/** Most recipients one transport message names (`MAX_RECIPIENTS`): a larger audience is sent in several messages. */
const CHUNK = MAX_RECIPIENTS
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9

/** A cursor from the network, or null when it is not one (a cursor `null` is handled by the caller). */
function readCursor(v: unknown): Cursor | null {
  if (!isRecord(v) || !num(v.x) || !num(v.y)) return null
  const c: Cursor = { x: v.x, y: v.y }
  if (num(v.z)) c.z = v.z                                   // not a finite number: the coordinate is dropped, not the cursor
  if (typeof v.down === 'boolean') c.down = v.down
  if (typeof v.space === 'string' && v.space.length <= PRESENCE_LIMITS.id) c.space = v.space
  return c
}

/** What a role may do. Settings are `full` only; `comment` ops are the ones whose type starts with `comment:`. */
export const canOp = (role: Role, type: string): boolean => role === 'full' || (role === 'comment' && type.startsWith('comment:'))
export const canSetting = (role: Role): boolean => role === 'full'

interface Remote {
  name: string; color: string; claimedRole: Role; claimedOwner: boolean; following: string | null
  meta?: Record<string, unknown>; cursor: Cursor | null; view?: unknown
}

export function createPresence(o: PresenceOptions): Presence {
  const tr = o.transport
  const session = typeof o.session === 'string' && o.session !== '' ? o.session.slice(0, PRESENCE_LIMITS.session) : 'default'
  const now = o.now ?? (() => Date.now())
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const trust = o.trust ?? ((p: Peer) => p.kind === 'own')
  const inAudience = o.audience ?? ((p: Peer) => p.kind === 'own')
  const guestRole: Role = isRole(o.guestRole) ? o.guestRole : 'observer'
  const myClaim: Role = isRole(o.role) ? o.role : 'full'
  const myOwner = o.owner !== false
  const hz = (v: number | undefined, d: number) => (typeof v === 'number' && v > 0 ? v : v === undefined ? d : 0)   // 0 / negative: not throttled
  const cursorHz = hz(o.cursorHz, 20), viewHz = hz(o.viewHz, 15), settingsHz = hz(o.settingsHz, 20)

  const remotes = new Map<string, Remote>()
  const assigned = new Map<string, Role>()                 // id -> role an owner gave (insertion order: the oldest goes first)
  const listeners = new Map<keyof PresenceEvents, Set<(e: never) => void>>()
  const unsubs: (() => void)[] = []
  const extensions = new Map<string, Set<{ fn: (m: ExtensionMessage) => void; onDestroy?: () => void }>>()
  let myName = typeof o.name === 'string' ? o.name.slice(0, PRESENCE_LIMITS.name) : tr.self.name.slice(0, PRESENCE_LIMITS.name)
  let myColor = cssColor(o.color) ? o.color : hashColor(tr.self.id)
  let myMeta: Record<string, unknown> | undefined
  let myView: unknown
  let myFollowing: string | null = null
  let myCursor: Cursor | null = null
  let lastRole: Role
  let lastSig = ''
  let lastHello = ''
  let list: readonly Participant[] = []
  let byId = new Map<string, Participant>()
  const told = new Set<string>()                           // peers that got a hello of mine since they appeared
  let destroyed = false

  const emit = <K extends keyof PresenceEvents>(type: K, e: PresenceEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: PresenceEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }
  const selfId = () => tr.self.id
  const peerOf = (id: string): Peer | undefined => tr.peers().find((p) => p.id === id)
  const trusted = (id: string): boolean => { const p = peerOf(id); if (!p) return false; try { return !!trust(p) } catch (err) { console.error(err); return false } }

  // ---- the role rule: the same on every screen ----
  const isOwner = (id: string): boolean => {
    if (id === selfId()) return myOwner
    const r = remotes.get(id)
    return !!r && r.claimedOwner && trusted(id)
  }
  const roleOf = (id: string): Role => {
    const given = assigned.get(id)
    if (given) return given
    if (!isOwner(id)) return guestRole
    return id === selfId() ? myClaim : (remotes.get(id)?.claimedRole ?? guestRole)
  }
  const myRole = () => roleOf(selfId())

  // ---- throttle: leading when the gap has passed, else the latest value at the end of the gap ----
  const throttle = <T>(rate: number, send: (v: T) => void) => {
    const gap = rate > 0 ? 1000 / rate : 0
    let last = -Infinity, timer: unknown, has = false, pending: T
    const cancel = () => { if (timer !== undefined) { clearTimer(timer); timer = undefined } has = false }
    const fire = () => { timer = undefined; if (!has) return; has = false; last = now(); send(pending) }
    return {
      put(v: T) {
        pending = v; has = true
        if (timer !== undefined) return
        const wait = last + gap - now()
        if (wait <= 0) fire(); else timer = setTimer(fire, Math.ceil(wait))
      },
      /** Sends now and drops what waited. */
      now(v: T) { cancel(); last = now(); send(v) },
      cancel,
    }
  }
  // ---- the audience: the one way out of this channel ----
  // Asked of the app's function when the peers change and on `refresh()`, kept in between: a message never calls it.
  let members = new Set<string>()
  const computeAudience = (): Set<string> => {
    const out = new Set<string>()
    for (const p of tr.peers()) {
      let ok = false
      try { ok = inAudience(p) === true } catch (err) { console.error(err) }
      if (ok) out.add(p.id)
    }
    return out
  }
  /** Every message of the channel leaves here: addressed to one member, or to all of them (never a broadcast). */
  const send = (type: string, body: unknown, to?: string): boolean => {
    if (destroyed) return false
    if (to !== undefined) return members.has(to) && tr.send({ channel: CHANNEL_PRESENCE, type, to, body })
    const ids = [...members]
    let ok = false
    for (let i = 0; i < ids.length; i += CHUNK) ok = tr.send({ channel: CHANNEL_PRESENCE, type, to: ids.slice(i, i + CHUNK), body }) || ok
    return ok
  }

  // ---- the participants ----
  const entries = () => {
    const ids = [...remotes.keys()]
    const known = new Set([selfId(), ...ids])
    const valid = (f: string | null) => (f !== null && known.has(f) ? f : null)
    const out: Omit<Participant, 'cursor'>[] = []
    const mine: Omit<Participant, 'cursor'> = { id: selfId(), name: myName, color: myColor, role: myRole(), owner: myOwner, self: true, following: valid(myFollowing), kind: 'self' }
    if (tr.self.user !== undefined) mine.user = tr.self.user
    if (myMeta) mine.meta = myMeta
    out.push(mine)
    const others = ids.map((id) => {
      const r = remotes.get(id) as Remote
      const peer = peerOf(id)
      const e: Omit<Participant, 'cursor'> = { id, name: r.name, color: r.color, role: roleOf(id), owner: isOwner(id), self: false, following: valid(r.following), kind: peer?.kind ?? 'own' }
      if (peer?.user !== undefined) e.user = peer.user
      if (r.meta) e.meta = r.meta
      return e
    }).sort((a, b) => cmp(a.name, b.name) || cmp(a.id, b.id))
    return out.concat(others)
  }
  /** Rebuilds the list when something other than a cursor changed, and says so. */
  const rebuild = () => {
    if (destroyed) return
    const data = entries()
    const sig = JSON.stringify(data)
    const role = data[0].role
    const roleChanged = role !== lastRole
    lastRole = role
    if (sig === lastSig) return
    lastSig = sig
    list = data.map((e) => ({ ...e, cursor: e.self ? myCursor : (remotes.get(e.id)?.cursor ?? null) }))
    byId = new Map(list.map((p) => [p.id, p]))
    emit('participants', list)
    if (roleChanged) emit('role', { role })
  }
  const setCursorOf = (id: string, c: Cursor | null) => {
    const p = byId.get(id)
    if (p) p.cursor = c                                    // in place: the array stays the same
  }

  // ---- hello ----
  const helloBody = () => {
    const b: Record<string, unknown> = { session, name: myName, color: myColor, role: myClaim, owner: myOwner, following: entries()[0].following }
    if (myView !== undefined) b.view = myView
    if (myOwner && assigned.size > 0) b.roles = Object.fromEntries(assigned)
    if (myMeta) b.meta = myMeta
    return b
  }
  const announce = (to?: string, reply = false) => {
    const b = helloBody()
    if (reply) b.re = true                                  // an answer is not answered: no ping-pong
    if (to === undefined) { lastHello = JSON.stringify({ ...b, view: undefined, roles: undefined }); for (const id of members) told.add(id) }
    send('hello', b, to)
  }
  /** My announced fields changed: tell everybody (not for a view, which has its own message). */
  const announceIfChanged = () => {
    const b = helloBody()
    if (JSON.stringify({ ...b, view: undefined, roles: undefined }) !== lastHello) announce()
  }

  const followedView = (id: string) => { const r = remotes.get(id); if (r && r.view !== undefined && myFollowing === id) emit('view', { from: id, state: r.view }) }

  const onHello = (from: string, b: Record<string, unknown>) => {
    const peer = peerOf(from)
    if (!peer) return
    if (b.session !== session) { if (remotes.delete(from)) leftOne(from); return }   // another session (or it changed): not here
    const had = remotes.get(from)
    if (!had && remotes.size >= PRESENCE_LIMITS.peers) return
    const r: Remote = {
      name: typeof b.name === 'string' ? b.name.slice(0, PRESENCE_LIMITS.name) : peer.name.slice(0, PRESENCE_LIMITS.name),
      color: cssColor(b.color) ? b.color : hashColor(from),
      claimedRole: isRole(b.role) ? b.role : 'observer',
      claimedOwner: b.owner === true,
      following: idOf(b.following) ? b.following : null,
      cursor: had?.cursor ?? null,
    }
    if (isRecord(b.meta) && jsonSize(b.meta) <= PRESENCE_LIMITS.meta) r.meta = b.meta
    const hasView = 'view' in b && b.view !== undefined && jsonSize(b.view) <= PRESENCE_LIMITS.view
    const viewChanged = hasView && JSON.stringify(b.view) !== JSON.stringify(had?.view)
    if (hasView) r.view = b.view; else if (had && had.view !== undefined) r.view = had.view
    remotes.set(from, r)
    if (isRecord(b.roles) && isOwner(from)) {
      let n = 0
      for (const [id, role] of Object.entries(b.roles)) {
        if (++n > PRESENCE_LIMITS.roles) break
        if (idOf(id) && isRole(role)) giveRole(id, role)
      }
    }
    if (!had && b.re !== true) announce(from, true)                              // answered once: a new peer learns about me
    rebuild()
    if (viewChanged) followedView(from)
  }
  const giveRole = (id: string, role: Role) => {
    assigned.delete(id); assigned.set(id, role)
    while (assigned.size > PRESENCE_LIMITS.roles) assigned.delete(assigned.keys().next().value as string)
  }

  /** A participant is gone: drop what depends on it. */
  const leftOne = (id: string) => {
    assigned.delete(id)
    if (myFollowing === id) { myFollowing = null; emit('follow', { id: null }) }
    rebuild()
    announceIfChanged()
  }

  // ---- receiving ----
  const refuse = (from: string, what: 'op' | 'setting' | 'role', type: string) => emit('refused', { from, what, type })
  const onMessage = (env: Envelope) => {
    if (destroyed || !members.has(env.from) || !isRecord(env.body)) return      // outside the audience: as if it had not arrived
    const b = env.body, from = env.from
    if (env.type === 'hello') { onHello(from, b); return }
    const r = remotes.get(from)
    if (!r || !peerOf(from)) return                         // never said hello (or another session): nothing is read
    switch (env.type) {
      case 'bye': remotes.delete(from); leftOne(from); break
      case 'cursor': {
        const c = b.c === null ? null : readCursor(b.c)
        if (b.c !== null && !c) break
        r.cursor = c
        setCursorOf(from, c)
        emit('cursor', { id: from, cursor: c })
        break
      }
      case 'view':
        if (!('state' in b) || b.state === undefined || jsonSize(b.state) > PRESENCE_LIMITS.view) break
        r.view = b.state
        followedView(from)
        break
      case 'role': {
        if (!isOwner(from)) { refuse(from, 'role', 'role'); break }
        if (!idOf(b.id) || !isRole(b.role)) break
        giveRole(b.id, b.role)
        rebuild()
        break
      }
      case 'op': {
        if (typeof b.type !== 'string' || b.type === '' || b.type.length > PRESENCE_LIMITS.type) break
        const role = roleOf(from)
        if (!canOp(role, b.type)) { refuse(from, 'op', b.type); break }
        const body = b.body === undefined ? null : b.body
        if (jsonSize(body) > PRESENCE_LIMITS.body) break
        emit('op', { from, type: b.type, body, role })
        break
      }
      case 'setting': onSetting(from, b); break
      default: {                                            // an extension's message, else a newer version's: ignored
        for (const x of [...(extensions.get(env.type) ?? [])]) { try { x.fn({ from, role: roleOf(from), body: b }) } catch (err) { console.error(err) } }
        break
      }
    }
  }

  // ---- shared settings ----
  const shared: (name: string) => boolean = (() => {
    const s = o.settings === undefined ? !!o.os : o.settings
    if (typeof s === 'function') return (n: string) => { try { return !!s(n) } catch { return false } }
    if (Array.isArray(s)) { const set = new Set(s as readonly string[]); return (n: string) => set.has(n) }
    return () => s === true
  })()
  const onSetting = (from: string, b: Record<string, unknown>) => {
    const name = b.name, value = b.value
    if (typeof name !== 'string' || name === '' || name.length > PRESENCE_LIMITS.id) return
    if (!canSetting(roleOf(from))) { refuse(from, 'setting', name); return }
    if (!o.os || !shared(name)) return
    const kind = o.os.describe().find((d) => d.name === name)?.kind
    if (kind === 'value' && num(value)) o.os.restore({ values: { [name]: value } })
    else if (kind === 'toggle' && typeof value === 'boolean') o.os.restore({ toggles: { [name]: value } })
    else if (kind === 'choice' && typeof value === 'string' && value.length <= PRESENCE_LIMITS.value) o.os.restore({ choices: { [name]: value } })
    else return                                             // unknown name or wrong type
    emit('setting', { from, name, value: value as SettingValue })
  }
  const settingThrottles = new Map<string, ReturnType<typeof throttle<SettingValue>>>()
  if (o.os) {
    unsubs.push(o.os.watch<SettingValue>('*', (v, e) => {
      if (destroyed || e.source === 'restore' || !shared(e.value) || !canSetting(myRole())) return   // a restore is never sent: no echo
      let t = settingThrottles.get(e.value)
      if (!t) {
        const name = e.value
        settingThrottles.set(name, (t = throttle<SettingValue>(settingsHz, (val) => { if (canSetting(myRole())) send('setting', { name, value: val }) })))
      }
      t.put(v)
    }))
  }

  // ---- sending ----
  const cursorOut = throttle<Cursor>(cursorHz, (c) => send('cursor', { c }))
  const viewOut = throttle<unknown>(viewHz, (state) => send('view', { state }))

  // ---- the link ----
  unsubs.push(tr.on(CHANNEL_PRESENCE, (env) => { try { onMessage(env) } catch (err) { console.error(err) } }))
  /** The audience is asked again: forget who left it, greet who entered it. */
  let reachableBefore = new Set<string>()                 // the transport's peers at the last look: who is new on the link, and who was merely not let in
  const audienceChanged = () => {
    members = computeAudience()
    const reachable = new Set(tr.peers().map((p) => p.id))
    const wasThere = reachableBefore
    reachableBefore = reachable
    const gone = [...remotes.keys()].filter((id) => !members.has(id))
    for (const id of [...told]) if (!members.has(id)) told.delete(id)
    // Reachable now (a bridge opened): say hello, as an answer (the peer says its own). Let in while already on the link: its hello
    // to this screen was dropped when it arrived, so this one is not an answer: it is answered, and each side learns the other.
    for (const id of members) if (!told.has(id) && !remotes.has(id)) { told.add(id); announce(id, !wasThere.has(id)) }
    for (const id of gone) {
      // Still on the link but out of the audience: it is told, addressed to it alone (the one send that is not to a member).
      if (reachable.has(id) && !destroyed) tr.send({ channel: CHANNEL_PRESENCE, type: 'bye', to: id, body: {} })
      remotes.delete(id); assigned.delete(id)
      if (myFollowing === id) { myFollowing = null; emit('follow', { id: null }) }
    }
    rebuild()                                               // a trust or kind may have changed with the peer list
    if (gone.length) announceIfChanged()
  }
  unsubs.push(tr.onPeers(() => audienceChanged()))
  // A new connection may give a new id: say hello again, from it. A resumed one keeps its id and its peers (`connecting`
  // with the peers still listed), and so the others' view of this screen: a second hello would be harmless but pointless.
  let announcedAs = selfId()
  let paused = false
  unsubs.push(tr.onStatus((s) => {
    if (s === 'connecting') paused = tr.peers().length > 0
    else if (s === 'open') {
      const same = paused && selfId() === announcedAs
      paused = false
      if (!same) { announcedAs = selfId(); announce() }
      rebuild()
    }
  }))

  members = computeAudience()
  reachableBefore = new Set(tr.peers().map((p) => p.id))
  lastRole = myRole()
  rebuild()
  announce()

  const api: Presence = {
    get self() { return list[0] },
    session,
    participants: () => list,
    get: (id) => byId.get(id),
    cursor(c) {
      if (destroyed) return
      if (c === null) {
        const had = myCursor !== null
        myCursor = null; setCursorOf(selfId(), null)
        cursorOut.cancel()
        if (had) send('cursor', { c: null })                // a null is sent at once
        return
      }
      const clean = readCursor(c)
      if (!clean) return
      myCursor = clean; setCursorOf(selfId(), clean)
      cursorOut.put(clean)
    },
    view(state) {
      if (destroyed || state === undefined || jsonSize(state) > PRESENCE_LIMITS.view) return
      myView = state
      viewOut.put(state)
    },
    viewOf: (id) => (id === selfId() ? myView : remotes.get(id)?.view),
    follow(id) {
      if (destroyed) return false
      if (id !== null && (id === selfId() || !remotes.has(id))) return false
      if (id === myFollowing) return true
      myFollowing = id
      rebuild()
      announceIfChanged()
      emit('follow', { id })
      if (id !== null) followedView(id)
      return true
    },
    setRole(id, role) {
      if (destroyed || !isOwner(selfId()) || !isRole(role) || (id !== selfId() && !remotes.has(id))) return false
      giveRole(id, role)
      send('role', { id, role })
      rebuild()
      return true
    },
    op(type, body) {
      if (destroyed || typeof type !== 'string' || type === '' || type.length > PRESENCE_LIMITS.type) return false
      if (!canOp(myRole(), type)) return false
      const b = body === undefined ? null : body
      if (jsonSize(b) > PRESENCE_LIMITS.body) return false
      return send('op', { type, body: b })
    },
    refresh() { if (!destroyed) audienceChanged() },
    audience: () => [...members].sort(cmp),
    update(patch) {
      if (destroyed || !patch) return
      if (typeof patch.name === 'string') myName = patch.name.slice(0, PRESENCE_LIMITS.name)
      if (cssColor(patch.color)) myColor = patch.color
      if (patch.meta !== undefined && isRecord(patch.meta) && jsonSize(patch.meta) <= PRESENCE_LIMITS.meta) myMeta = patch.meta
      rebuild()
      announceIfChanged()
    },
    extend(type, fn, onDestroy) {
      if (typeof type !== 'string' || !/^x:.+/.test(type) || type.length > PRESENCE_LIMITS.type) throw new RangeError('presence.extend: the type must start with "x:"')
      let set = extensions.get(type)
      if (!set) extensions.set(type, (set = new Set()))
      const x = { fn, onDestroy }
      if (!destroyed) set.add(x)
      return { send: (body, to) => send(type, body, to), off: () => { set?.delete(x) }, now, setTimer, clearTimer }
    },
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      send('bye', {})
      destroyed = true
      cursorOut.cancel(); viewOut.cancel()
      for (const t of settingThrottles.values()) t.cancel()
      settingThrottles.clear()
      for (const u of unsubs) { try { u() } catch (err) { console.error(err) } }
      unsubs.length = 0
      for (const set of extensions.values()) for (const x of [...set]) { try { x.onDestroy?.() } catch (err) { console.error(err) } }
      extensions.clear()
      listeners.clear(); remotes.clear(); assigned.clear()
    },
  }
  return api
}
