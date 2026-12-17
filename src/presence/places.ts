// Places: who shows which surface. A surface is a canvas: a page, an application, or a view the app declares itself (an app
// with a 3D view and a bench has two). Everything is written once, for a canvas: who is there, whose cursor to draw, the
// follow that brings the place, and small ephemeral channels shared by those who show it. No DOM, no import of `pages` or
// `apps` (structural types only), no clock of its own: it rides on `presence.extend`, whose injected clocks it uses.
//
// Wire (two families of presence message types, both `x:`):
//   x:place       `{ page, app, canvases, at, hi?, re? }`   what this screen shows now (sent on change, in full, and to a newcomer)
//                 `hi` greets (the receiver answers once with `re`), `at` is the declared canvas this screen is on
//   x:ch:<name>   `{ sp, st, full? }`  a delta (or, with `full`, the whole state) of the channel on surface `sp`
//                 `{ sp, c, b }`        a command, delivered and never kept
//                 `{ sp, ask: 1 }`      "I opened this channel: send me the state"
// The sender checks its own role, every receiver checks the sender's (and that the sender shows `sp`): a modified client
// gains nothing. Nothing that arrives from the network throws.
import { canOp, PRESENCE_LIMITS } from './core.ts'
import type { Participant, Presence, PresenceExtension, Role } from './core.ts'

/** Where a screen is: the page shown, the application in front, and the canvases of the app it shows. */
export interface Place {
  page: string | null
  app: string | null
  canvases: readonly string[]
  /** The declared canvas this screen is on: the last one shown or pointed at; absent for a place that does not say. */
  at?: string | null
}
/** What `places` reads of a `Pages`. */
export interface PlacePages { readonly current: string | null; go(id: string): boolean; on(type: 'change', fn: (e: any) => void): () => void }
/** What `places` reads of an `Apps`. */
export interface PlaceApps { front(): string | null; open(id: string): Promise<boolean>; home(): boolean; on(type: 'front', fn: (e: any) => void): () => void }

export interface PlacesOptions {
  presence: Presence
  /** Both optional: an app with neither declares its own canvases. */
  pages?: PlacePages
  apps?: PlaceApps
  /** Default true: following someone brings this screen to their page and application. */
  follow?: boolean
  /** State sends per second and per channel. Default 10; 0 or less: not throttled. */
  hz?: number
}

export interface PlaceChannel<S extends Record<string, unknown> = Record<string, unknown>> {
  /** The merged state (per key, the last write wins). The same object until it changes. */
  state(): Readonly<Partial<S>>
  /** False when my role forbids it, the channel is not active, the patch is not valid or too big, or it changes nothing. */
  set(patch: Partial<S>): boolean
  /** A command, delivered to those who share the surface and never kept. False when nothing was sent. */
  send(type: string, body?: unknown): boolean
  on(type: 'state', fn: (e: { state: Readonly<Partial<S>>; from: string }) => void): () => void
  on(type: 'cmd', fn: (e: { from: string; type: string; body: unknown; role: Role }) => void): () => void
  off(): void
}

/** A shared surface: a page, an application, or a canvas the app declares. The same shape for the three. */
export interface PlaceCanvas {
  readonly id: string
  /** The space of its cursors: `canvas:<id>`, `page:<id>`, `app:<id>`. */
  readonly space: string
  /** Does this screen show it. */
  readonly shown: boolean
  /** Shows it (default true) or not. No effect on a page or an application: `pages` and `apps` say. */
  show(on?: boolean): void
  /**
   * My pointer on it: `presence.cursor` with its space. With `{ sub }` (a short string with no space, `p:42`) the cursor is
   * published in `${space}/${sub}`: the object aimed at, still on this canvas (`owns`). An invalid `sub` is ignored (the
   * cursor goes to the canvas alone, with a warning outside production), never thrown. `null` clears my cursor only when it
   * is on this canvas or one of its sub-spaces.
   */
  cursor(c: { x: number; y: number; z?: number; down?: boolean } | null, o?: { sub?: string }): void
  /** True for `space` and for any `space + '/…'`: what a cursor published by this canvas can carry. */
  owns(space: string): boolean
  /** Who shows it, me first when I do. The same array until something changes. */
  here(): readonly Participant[]
  channel<S extends Record<string, unknown> = Record<string, unknown>>(name: string, o?: { hz?: number }): PlaceChannel<S>
  on(type: 'here', fn: (list: readonly Participant[]) => void): () => void
  on(type: 'shown', fn: (e: { shown: boolean }) => void): () => void
  /** The one I follow is here and I do not show it: the app shows it as it likes. */
  on(type: 'bring', fn: (e: { from: string }) => void): () => void
  destroy(): void
}

export interface Places {
  /** A canvas of the app, by a stable id; the same id gives the same object. Not shown at first unless `shown`. */
  canvas(id: string, o?: { shown?: boolean }): PlaceCanvas
  /** The canvas of a page: shown while it is the current page and no application is in front. */
  page(id: string): PlaceCanvas
  /** The canvas of an application: shown while it is in front. */
  app(id: string): PlaceCanvas
  /** Mine. */
  place(): Place
  /** A participant's, null while unknown. */
  placeOf(id: string): Place | null
  /** Do we show at least one same surface. */
  together(id: string): boolean
  /** The participants that show a surface I show, me first. The same array until something changes. */
  here(): readonly Participant[]
  /** The main surface of a place (mine by default): `app:<id>`, else `page:<id>`, else `canvas:<id>`, else ''. */
  space(place?: Place): string
  /** `presence.cursor` with `space()`. */
  cursor(c: { x: number; y: number; z?: number; down?: boolean } | null): void
  /** `scope: 'place'` (default): the channel of my main surface, emptied when it changes. `'session'`: everyone. */
  channel<S extends Record<string, unknown> = Record<string, unknown>>(name: string, o?: { hz?: number; scope?: 'place' | 'session' }): PlaceChannel<S>
  on(type: 'place', fn: (e: { id: string; place: Place }) => void): () => void
  on(type: 'here', fn: (list: readonly Participant[]) => void): () => void
  destroy(): void
}

/** Limits of what is sent and accepted. */
export const PLACE_LIMITS = { canvases: 16, keys: 64, id: 64, key: 64 } as const

/** True when `space` is `root` or a sub-space of it (`root + '/…'`). A canvas id has no `/`, so `canvas:a` never owns `canvas:ab`. */
export function spaceWithin(space: string, root: string): boolean {
  return typeof space === 'string' && typeof root === 'string' && root !== '' && (space === root || (space.startsWith(root) && space.charCodeAt(root.length) === 47))
}
/** A `sub`: 1 to 32 characters, no space or control character. */
const SUB = /^[^\s\u0000-\u001f\u007f]{1,32}$/
const subOf = (space: string, sub: unknown): string | null => {
  if (sub === undefined) return space
  if (typeof sub === 'string' && SUB.test(sub) && space.length + 1 + sub.length <= PRESENCE_LIMITS.id) return `${space}/${sub}`
  if (typeof console !== 'undefined' && (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV !== 'production') {
    console.warn(`gesture-os/presence: a cursor sub is 1 to 32 characters with no space, got ${JSON.stringify(sub)}; the cursor goes to ${space} alone`)
  }
  return space
}

const ID = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,63}$/
const CHANNEL = /^[a-z0-9][a-z0-9:-]{0,63}$/
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const idOf = (v: unknown): v is string => typeof v === 'string' && ID.test(v)
const jsonSize = (v: unknown): number => { try { const s = JSON.stringify(v); return typeof s === 'string' ? s.length : -1 } catch { return -1 } }
const hzOf = (v: number | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? (v > 0 ? v : 0) : d)
const same = (a: unknown, b: unknown) => jsonSize(a) === jsonSize(b) && JSON.stringify(a) === JSON.stringify(b)

/** A place from the network, or null when it is not one. What exceeds the limits or has not the right shape is left out. */
function readPlace(b: unknown): Place | null {
  if (!isRecord(b)) return null
  const canvases: string[] = []
  if (Array.isArray(b.canvases)) {
    for (const c of b.canvases) {
      if (canvases.length >= PLACE_LIMITS.canvases) break
      if (idOf(c) && !canvases.includes(c)) canvases.push(c)
    }
  }
  const at = idOf(b.at) && canvases.includes(b.at) ? b.at : null
  return { page: idOf(b.page) ? b.page : null, app: idOf(b.app) ? b.app : null, canvases, at }
}

/** The surfaces a place shows, as spaces: an application in front hides the page behind it. */
function surfacesOf(p: Place): string[] {
  const out: string[] = []
  if (p.app) out.push(`app:${p.app}`)
  else if (p.page) out.push(`page:${p.page}`)
  for (const c of p.canvases) out.push(`canvas:${c}`)
  return out
}
const showsSpace = (p: Place, space: string) => surfacesOf(p).includes(space)

function spaceOf(p: Place): string {
  if (p.app) return `app:${p.app}`
  if (p.page) return `page:${p.page}`
  const c = p.at ?? p.canvases[p.canvases.length - 1] ?? null
  return c !== null && p.canvases.includes(c) ? `canvas:${c}` : ''
}

type Kind = 'canvas' | 'page' | 'app'
interface Slot { src?: readonly Participant[]; ver: number; list: readonly Participant[] }
interface Cv {
  kind: Kind; id: string; space: string
  on: boolean                                             // `show`n (canvases of the app only)
  lastShown: boolean
  slot: Slot
  chans: Map<string, Ch>
  listeners: { here: Set<(e: never) => void>; shown: Set<(e: never) => void>; bring: Set<(e: never) => void> }
  dead: boolean
  api: PlaceCanvas
}
interface Ch {
  name: string
  key: string
  sp(): string | null                                     // the surface now, null while the channel is not active
  others(): string[]                                      // the other screens that share it
  hz: number
  cur: string | null                                      // the surface the state belongs to
  prev: Set<string>
  state: Readonly<Record<string, unknown>>
  pending: Record<string, unknown> | null
  timer: unknown
  last: number
  closed: boolean
  listeners: { state: Set<(e: never) => void>; cmd: Set<(e: never) => void> }
  api: PlaceChannel
  cv: Cv | null
}

export function createPlaces(o: PlacesOptions): Places {
  const presence = o.presence
  const pages = o.pages ?? null
  const apps = o.apps ?? null
  const followOn = o.follow !== false
  const defaultHz = hzOf(o.hz, 10)
  const selfId = () => presence.self.id
  const myRole = (): Role => presence.self.role

  let destroyed = false
  let version = 0                                         // moves with every change of a place: the key of the cached lists
  const remotes = new Map<string, Place>()                // the places of the others, by participant id
  const cvs = new Map<string, Cv>()                       // by space
  const order: string[] = []                              // the canvases of the app shown, in the order they were shown
  let at: string | null = null
  let mine: Place = Object.freeze({ page: null, app: null, canvases: Object.freeze([]) as readonly string[], at: null })
  let mineSig = ''
  const unsubs: (() => void)[] = []
  const listeners = { place: new Set<(e: never) => void>(), here: new Set<(e: never) => void>() }
  const emitTo = <T>(set: Set<(e: never) => void>, e: T) => {
    for (const fn of [...set]) { try { (fn as (e: T) => void)(e) } catch (err) { console.error(err) } }
  }

  // ---- the extension of the place: its clocks are the only clocks used here ----
  let x!: PresenceExtension
  let turn: unknown
  let sendDirty = false
  let wentTo = false                                      // I showed a canvas this turn: the follow may have to stop
  let leftOne = false                                     // I hid one this turn
  const queue = () => { if (turn === undefined && !destroyed) turn = x.setTimer(runTurn, 0) }
  function runTurn() {
    turn = undefined
    if (destroyed) return
    flushPlace()
    if (wentTo || leftOne) { const went = wentTo; wentTo = leftOne = false; checkFollowStop(went) }
  }
  const placeBody = (extra?: Record<string, unknown>): Record<string, unknown> =>
    ({ page: mine.page, app: mine.app, canvases: [...mine.canvases], at: mine.at ?? null, ...extra })
  function flushPlace() {
    if (!sendDirty || destroyed) return
    sendDirty = false
    x.send(placeBody())
  }

  // ---- what I show ----
  const computeMine = (): Place => {
    const canvases = order.filter((id) => cvs.get(`canvas:${id}`)?.on)
    if (at !== null && !canvases.includes(at)) at = null
    if (at === null && canvases.length) at = canvases[canvases.length - 1]
    const page = pages ? pages.current : null
    const app = apps ? apps.front() : null
    return { page: idOf(page) ? page : null, app: idOf(app) ? app : null, canvases, at }
  }
  const shownOf = (c: Cv): boolean =>
    c.kind === 'canvas' ? mine.canvases.includes(c.id) : c.kind === 'app' ? mine.app === c.id : mine.app === null && mine.page === c.id

  const listFor = (slot: Slot, keep: (p: Participant) => boolean): readonly Participant[] => {
    const src = presence.participants()
    if (slot.src === src && slot.ver === version) return slot.list
    slot.src = src; slot.ver = version
    const next = src.filter(keep)
    if (next.length === slot.list.length && next.every((p, i) => p === slot.list[i])) return slot.list
    slot.list = next
    return next
  }
  const sharesWithMe = (p: Participant): boolean => {
    if (p.self) return true
    const r = remotes.get(p.id)
    if (!r) return false
    const mineSurfaces = surfacesOf(mine)
    return surfacesOf(r).some((s) => mineSurfaces.includes(s))
  }
  const placesSlot: Slot = { ver: -1, list: [] }
  const cvKeep = (c: Cv) => (p: Participant) => (p.self ? shownOf(c) : !!remotes.get(p.id) && showsSpace(remotes.get(p.id) as Place, c.space))
  const othersOf = (space: string): string[] => [...remotes].filter(([, p]) => showsSpace(p, space)).map(([id]) => id)

  // ---- syncing: the one place where everything that depends on a place is brought up to date ----
  let syncing = false
  let again = false
  function syncAll() {
    if (destroyed) return
    if (syncing) { again = true; return }
    syncing = true
    try {
      let n = 0
      do { again = false; syncOnce() } while (again && ++n < 8)
    } finally { syncing = false }
  }
  function syncOnce() {
    const next = computeMine()
    const sig = JSON.stringify([next.page, next.app, next.canvases, next.at])
    const selfChanged = sig !== mineSig
    if (selfChanged) {
      mineSig = sig
      mine = Object.freeze({ ...next, canvases: Object.freeze([...next.canvases]) })
      version++
      sendDirty = true
      queue()
    }
    for (const c of [...cvs.values()]) {
      const s = shownOf(c)
      if (s !== c.lastShown) { c.lastShown = s; emitTo(c.listeners.shown, { shown: s }) }
    }
    for (const c of [...cvs.values()]) {
      const before = c.slot.list
      const after = listFor(c.slot, cvKeep(c))
      if (after !== before) emitTo(c.listeners.here, after)
    }
    const before = placesSlot.list
    const after = listFor(placesSlot, sharesWithMe)
    if (after !== before) emitTo(listeners.here, after)
    syncChannels()
    if (selfChanged) emitTo(listeners.place, { id: selfId(), place: mine })
  }

  // ---- the participants: a newcomer gets my place, a leaver is forgotten ----
  let known = new Set(presence.participants().map((p) => p.id))
  unsubs.push(presence.on('participants', (list) => {
    if (destroyed) return
    const ids = new Set(list.map((p) => p.id))
    let left = false
    for (const id of [...remotes.keys()]) if (!ids.has(id)) { remotes.delete(id); left = true }
    if (left) version++
    for (const id of ids) if (!known.has(id) && id !== selfId()) { flushPlace(); x.send(placeBody({ hi: 1 }), id) }
    known = ids
    syncAll()
  }))

  // ---- receiving a place ----
  x = presence.extend('x:place', (m) => {
    if (destroyed || m.from === selfId()) return
    const p = readPlace(m.body)
    if (!p) return
    const had = remotes.get(m.from)
    const changed = !had || !same([had.page, had.app, had.canvases, had.at], [p.page, p.app, p.canvases, p.at])
    if (changed) { remotes.set(m.from, Object.freeze({ ...p, canvases: Object.freeze([...p.canvases]) })); version++ }
    const b = m.body as Record<string, unknown>
    if (b.hi === 1 && b.re !== 1) { flushPlace(); x.send(placeBody({ re: 1 }), m.from) }   // a greeting is answered once
    if (!changed) return
    syncAll()
    emitTo(listeners.place, { id: m.from, place: remotes.get(m.from) as Place })
    if (followId() === m.from) applyFollow()
  }, () => stop(false))

  // ---- following: the place of the one I follow comes here; going elsewhere myself stops it ----
  const followId = (): string | null => (followOn ? presence.self.following : null)
  let guard = 0                                           // > 0 while the follow itself moves a page or an application
  let expectApp: string | null | undefined                // the application the follow asked for, until `front` says it
  let lastBring: string | null | undefined                // the canvas the followed one was last on (undefined: not looked yet)
  let brought: string | null = null                       // the canvas a `bring` asked for and that I do not show yet
  const stopFollow = () => { if (presence.self.following !== null) presence.follow(null) }
  function applyFollow() {
    const fid = followId()
    if (fid === null || destroyed) return
    const there = remotes.get(fid)
    if (!there) return
    guard++
    try {
      if (pages && there.page !== null && pages.current !== there.page) pages.go(there.page)
      if (apps) {
        if (there.app !== null) {
          if (apps.front() !== there.app) {
            const want = there.app
            expectApp = want
            Promise.resolve(apps.open(want)).then((ok) => { if (!ok && expectApp === want) expectApp = undefined }, () => { if (expectApp === want) expectApp = undefined })
          }
        } else if (apps.front() !== null) {
          expectApp = null
          if (!apps.home()) expectApp = undefined
        }
      }
    } catch (err) { console.error(err) } finally { guard-- }
    const to = there.at ?? null
    if (to !== lastBring) {
      lastBring = to
      const c = to === null ? undefined : cvs.get(`canvas:${to}`)
      brought = null
      if (c && !c.dead && !shownOf(c)) { brought = to; emitTo(c.listeners.bring, { from: fid }) }
    }
  }
  unsubs.push(presence.on('follow', () => { lastBring = undefined; brought = null; applyFollow() }))
  /**
   * At the end of a turn in which I showed or hid a canvas: if I do not show the canvas the one I follow is on, I went
   * elsewhere myself and the follow stops. One exception: while a `bring` is being honoured (the app was asked for that
   * canvas and has not shown it yet), hiding the old view is part of honouring it, whenever the new one comes; only
   * showing some other canvas is then a going elsewhere.
   */
  function checkFollowStop(went: boolean) {
    const fid = followId()
    if (fid === null) return
    const to = remotes.get(fid)?.at ?? null
    if (to === null || !cvs.has(`canvas:${to}`)) return
    if (mine.canvases.includes(to)) { if (brought === to) brought = null; return }
    if (brought === to && !went) return
    stopFollow()
  }
  if (pages) {
    unsubs.push(pages.on('change', (e) => {
      // The person's own doing: an api call or a drag. The idle return, a list change and a restore are not hers.
      const why = isRecord(e) ? e.why : undefined
      if (guard === 0 && (why === 'api' || why === 'drag') && followId() !== null) stopFollow()
      syncAll()
    }))
  }
  if (apps) {
    unsubs.push(apps.on('front', (e) => {
      const front = isRecord(e) ? e.front : undefined
      const expected = expectApp !== undefined && front === expectApp
      expectApp = undefined
      if (!expected && guard === 0 && followId() !== null) stopFollow()
      syncAll()
    }))
  }

  // ---- channels: one extension per name, shared by every channel of that name ----
  const exts = new Map<string, { x: PresenceExtension; chans: Set<Ch> }>()
  const allChannels = (): Ch[] => [...exts.values()].flatMap((e) => [...e.chans])
  const stateKeys = (s: object) => Object.keys(s)

  /** A patch, cleaned: valid keys and JSON values only. Null when nothing is left or there are too many keys. */
  function cleanPatch(p: unknown): Record<string, unknown> | null {
    if (!isRecord(p)) return null
    const out: Record<string, unknown> = {}
    let n = 0
    for (const k of Object.keys(p)) {
      const v = p[k]
      if (k === '__proto__' || k === '' || k.length > PLACE_LIMITS.key || v === undefined || typeof v === 'function' || typeof v === 'symbol') continue
      if (jsonSize(v) < 0) continue
      if (++n > PLACE_LIMITS.keys) return null
      out[k] = v
    }
    return n === 0 ? null : out
  }
  /** Merges a patch into a channel's state; the keys beyond the limit are left out. True when something changed. */
  function merge(ch: Ch, patch: Record<string, unknown>): boolean {
    const next: Record<string, unknown> = { ...ch.state }
    let changed = false
    let count = stateKeys(next).length
    for (const k of Object.keys(patch)) {
      const had = Object.prototype.hasOwnProperty.call(next, k)
      if (!had && count >= PLACE_LIMITS.keys) continue
      if (had && same(next[k], patch[k])) continue
      if (!had) count++
      next[k] = patch[k]; changed = true
    }
    if (changed) ch.state = Object.freeze(next)
    return changed
  }
  const emitState = (ch: Ch, from: string) => emitTo(ch.listeners.state, { state: ch.state, from })

  function sendTo(ch: Ch, body: Record<string, unknown>, ids: string[]): boolean {
    const ext = exts.get(ch.name)
    if (!ext || destroyed) return false
    let ok = false
    for (const id of ids) ok = ext.x.send(body, id) || ok
    return ok
  }
  function flushChannel(ch: Ch) {
    if (ch.timer !== undefined) { x.clearTimer(ch.timer); ch.timer = undefined }
    const patch = ch.pending
    ch.pending = null
    if (!patch || ch.closed || destroyed) return
    const sp = ch.sp()
    if (sp === null || sp !== ch.cur) return
    flushPlace()                                          // receivers must know what I show before they read what I say
    ch.last = x.now()
    sendTo(ch, { sp, st: patch }, ch.others())
  }
  function sendFull(ch: Ch, id: string) {
    const sp = ch.cur
    if (sp === null || stateKeys(ch.state).length === 0) return
    if (jsonSize(ch.state) > PRESENCE_LIMITS.body) return
    flushPlace()
    sendTo(ch, { sp, st: ch.state, full: 1 }, [id])
  }
  function clearChannel(ch: Ch) {
    if (ch.timer !== undefined) { x.clearTimer(ch.timer); ch.timer = undefined }
    ch.pending = null
    if (stateKeys(ch.state).length === 0) return
    ch.state = Object.freeze({})
    emitState(ch, selfId())
  }
  /** Brings every channel up to date with where I am and who is there: its state is emptied when its surface goes, and
   *  whoever arrives on a surface gets the whole state from the present with the smallest id. */
  function syncChannels() {
    for (const ch of allChannels()) {
      if (ch.closed) continue
      const sp = ch.sp()
      const was = ch.cur
      if (sp !== was) { clearChannel(ch); ch.cur = sp; ch.prev = new Set() }
      if (sp === null) continue
      const others = new Set(ch.others())
      if (sp === was) {
        const present = [...ch.prev].filter((id) => others.has(id)).concat(selfId()).sort()
        if (present[0] === selfId()) for (const id of others) if (!ch.prev.has(id)) sendFull(ch, id)
      }
      ch.prev = others
    }
  }

  function onChannelMessage(name: string, m: { from: string; role: Role; body: Record<string, unknown> }) {
    if (destroyed) return
    const b = m.body
    if (!isRecord(b) || typeof b.sp !== 'string') return
    for (const ch of [...(exts.get(name)?.chans ?? [])]) {
      if (ch.closed || ch.cur === null || ch.cur !== b.sp || ch.sp() !== b.sp) continue
      const others = ch.others()
      if (!others.includes(m.from)) continue                 // from a screen that does not show this surface: ignored
      if (b.ask === 1) {
        const present = others.filter((id) => id !== m.from).concat(selfId()).sort()
        if (present[0] === selfId()) sendFull(ch, m.from)
      } else if (isRecord(b.st)) {
        if (!canOp(m.role, 'state') || jsonSize(b.st) > PRESENCE_LIMITS.body) continue
        const patch: Record<string, unknown> = {}
        let n = 0
        for (const k of Object.keys(b.st)) {
          if (++n > PLACE_LIMITS.keys * 4) break
          if (k === '__proto__' || k === '' || k.length > PLACE_LIMITS.key) continue
          patch[k] = (b.st as Record<string, unknown>)[k]
        }
        if (merge(ch, patch)) emitState(ch, m.from)
      } else if (typeof b.c === 'string' && b.c !== '' && b.c.length <= PRESENCE_LIMITS.type) {
        if (!canOp(m.role, b.c)) continue
        const body = b.b === undefined ? null : b.b
        if (jsonSize(body) > PRESENCE_LIMITS.body) continue
        emitTo(ch.listeners.cmd, { from: m.from, type: b.c, body, role: m.role })
      }
    }
  }

  function makeChannel(name: string, key: string, cv: Cv | null, sp: () => string | null, others: () => string[], hz: number): Ch {
    let ext = exts.get(name)
    if (!ext) {
      const created = { x: null as unknown as PresenceExtension, chans: new Set<Ch>() }
      created.x = presence.extend(`x:ch:${name}`, (m) => onChannelMessage(name, m))
      exts.set(name, (ext = created))
    }
    const ch: Ch = {
      name, key, sp, others, hz, cur: null, prev: new Set(), state: Object.freeze({}), pending: null, timer: undefined, last: -Infinity, closed: false,
      listeners: { state: new Set(), cmd: new Set() }, api: null as unknown as PlaceChannel, cv,
    }
    const live = () => !ch.closed && !destroyed
    ch.api = {
      state: () => ch.state,
      set(patch) {
        if (!live() || ch.cur === null || ch.sp() !== ch.cur || !canOp(myRole(), 'state')) return false
        const clean = cleanPatch(patch)
        if (!clean || jsonSize(clean) > PRESENCE_LIMITS.body) return false
        const keys = new Set([...stateKeys(ch.state), ...Object.keys(clean)])
        if (keys.size > PLACE_LIMITS.keys) return false
        const delta: Record<string, unknown> = {}
        for (const k of Object.keys(clean)) if (!(k in ch.state) || !same(ch.state[k], clean[k])) delta[k] = clean[k]
        if (stateKeys(delta).length === 0) return false
        merge(ch, delta)
        ch.pending = { ...(ch.pending ?? {}), ...delta }
        emitState(ch, selfId())
        if (ch.timer === undefined) {
          const gap = ch.hz > 0 ? 1000 / ch.hz : 0
          const wait = ch.last + gap - x.now()
          if (wait <= 0) flushChannel(ch)
          else ch.timer = x.setTimer(() => { ch.timer = undefined; flushChannel(ch) }, Math.ceil(wait))
        }
        return true
      },
      send(type, body) {
        if (!live() || ch.cur === null || ch.sp() !== ch.cur) return false
        if (typeof type !== 'string' || type === '' || type.length > PRESENCE_LIMITS.type || !canOp(myRole(), type)) return false
        const b = body === undefined ? null : body
        if (jsonSize(b) < 0 || jsonSize(b) > PRESENCE_LIMITS.body) return false
        flushPlace()
        if (ch.pending) flushChannel(ch)                  // a command never overtakes the state written before it
        return sendTo(ch, { sp: ch.cur, c: type, b }, ch.others())
      },
      on(type: string, fn: (e: never) => void) {
        const set = type === 'state' ? ch.listeners.state : type === 'cmd' ? ch.listeners.cmd : null
        if (!set || typeof fn !== 'function') return () => undefined
        set.add(fn)
        return () => { set.delete(fn) }
      },
      off() { closeChannel(ch) },
    } as PlaceChannel
    ext.chans.add(ch)
    // Already on the surface: ask the present for its state (what they sent while this channel did not exist is lost).
    const s = sp()
    ch.cur = s
    if (s !== null) {
      const o = others()
      ch.prev = new Set(o)
      if (o.length) { flushPlace(); sendTo(ch, { sp: s, ask: 1 }, o) }
    }
    return ch
  }
  function closeChannel(ch: Ch) {
    if (ch.closed) return
    ch.closed = true
    if (ch.timer !== undefined) x.clearTimer(ch.timer)
    ch.timer = undefined; ch.pending = null
    ch.listeners.state.clear(); ch.listeners.cmd.clear()
    ch.cv?.chans.delete(ch.name)
    chanCache.delete(ch.key)
    const ext = exts.get(ch.name)
    if (ext) { ext.chans.delete(ch); if (ext.chans.size === 0) { ext.x.off(); exts.delete(ch.name) } }
  }
  const chanCache = new Map<string, Ch>()
  const channelName = (name: string): string => {
    if (typeof name !== 'string' || !CHANNEL.test(name)) throw new RangeError(`places: a channel name is [a-z0-9][a-z0-9:-]{0,63}, got ${JSON.stringify(name)}`)
    return name
  }
  const cached = (key: string, make: () => Ch): PlaceChannel => {
    const had = chanCache.get(key)
    if (had && !had.closed) return had.api
    const ch = make()
    chanCache.set(key, ch)
    return ch.api
  }

  // ---- canvases ----
  const canvasId = (id: unknown): string => {
    if (!idOf(id)) throw new RangeError(`places: an id is [A-Za-z0-9][A-Za-z0-9:._-]{0,63}, got ${JSON.stringify(id)}`)
    return id
  }
  function canvasOf(kind: Kind, idIn: string): Cv {
    const id = canvasId(idIn)
    const space = `${kind}:${id}`
    const had = cvs.get(space)
    if (had) return had
    const c: Cv = {
      kind, id, space, on: false, lastShown: false, slot: { ver: -1, list: [] }, chans: new Map(), dead: false, api: null as unknown as PlaceCanvas,
      listeners: { here: new Set(), shown: new Set(), bring: new Set() },
    }
    const ownsMine = () => { const sp = presence.self.cursor?.space; return sp !== undefined && spaceWithin(sp, space) }
    c.api = {
      id, space,
      get shown() { return !c.dead && shownOf(c) },
      show(on = true) {
        if (c.dead || destroyed || c.kind !== 'canvas' || c.on === (on !== false)) return
        if (on !== false) {
          if (order.length >= PLACE_LIMITS.canvases) return          // a screen shows at most 16
          c.on = true; order.push(id); at = id
          wentTo = true
        } else {
          c.on = false
          const i = order.indexOf(id); if (i >= 0) order.splice(i, 1)
          if (ownsMine()) presence.cursor(null)   // a hidden canvas has no pointer on it
          leftOne = true
        }
        queue()
        syncAll()
      },
      cursor(p, o2) {
        if (c.dead || destroyed) return
        if (p === null) { if (ownsMine()) presence.cursor(null); return }
        if (!isRecord(p) || !shownOf(c)) return
        if (c.kind === 'canvas' && at !== id) { at = id; syncAll() }
        presence.cursor({ ...p, space: subOf(space, o2?.sub) ?? space })
      },
      owns: (sp) => spaceWithin(sp, space),
      here() { return c.dead ? [] : listFor(c.slot, cvKeep(c)) },
      channel(name, o2) {
        const n = channelName(name)
        if (c.dead) throw new RangeError('places: the canvas is destroyed')
        return cached(`c:${space}\n${n}`, () => {
          const ch = makeChannel(n, `c:${space}\n${n}`, c, () => (!c.dead && shownOf(c) ? space : null), () => othersOf(space), hzOf(o2?.hz, defaultHz))
          c.chans.set(n, ch)
          return ch
        })
      },
      on(type: string, fn: (e: never) => void) {
        const set = (c.listeners as Record<string, Set<(e: never) => void>>)[type]
        if (!set || typeof fn !== 'function') return () => undefined
        set.add(fn)
        return () => { set.delete(fn) }
      },
      destroy() {
        if (c.dead) return
        for (const ch of [...c.chans.values()]) closeChannel(ch)
        const wasShown = c.on
        c.on = false
        const i = order.indexOf(id); if (i >= 0) order.splice(i, 1)
        if (ownsMine()) presence.cursor(null)
        c.dead = true
        cvs.delete(space)
        c.listeners.here.clear(); c.listeners.shown.clear(); c.listeners.bring.clear()
        if (wasShown) syncAll()
      },
    } as PlaceCanvas
    c.lastShown = shownOf(c)
    cvs.set(space, c)
    return c
  }

  const api: Places = {
    canvas(id, opt) {
      const c = canvasOf('canvas', id)
      if (opt?.shown === true && !c.on) c.api.show(true)
      return c.api
    },
    page: (id) => canvasOf('page', id).api,
    app: (id) => canvasOf('app', id).api,
    place: () => mine,
    placeOf(id) {
      if (id === selfId()) return mine
      return remotes.get(id) ?? null
    },
    together(id) {
      const r = id === selfId() ? undefined : remotes.get(id)
      if (!r) return false
      const m = surfacesOf(mine)
      return surfacesOf(r).some((s) => m.includes(s))
    },
    here: () => listFor(placesSlot, sharesWithMe),
    space: (p) => spaceOf(p ?? mine),
    cursor(c) {
      if (destroyed) return
      if (c === null) { presence.cursor(null); return }
      if (!isRecord(c)) return
      const sp = spaceOf(mine)
      presence.cursor(sp === '' ? { ...c } : { ...c, space: sp })
    },
    channel(name, opt) {
      const n = channelName(name)
      const scope = opt?.scope === 'session' ? 'session' : 'place'
      return cached(`${scope}\n${n}`, () => scope === 'session'
        ? makeChannel(n, `${scope}\n${n}`, null, () => 'session', () => presence.participants().filter((p) => !p.self).map((p) => p.id), hzOf(opt?.hz, defaultHz))
        : makeChannel(n, `${scope}\n${n}`, null, () => spaceOf(mine) || null, () => { const sp = spaceOf(mine); return sp === '' ? [] : [...remotes].filter(([, p]) => spaceOf(p) === sp).map(([id]) => id) }, hzOf(opt?.hz, defaultHz)))
    },
    on(type: string, fn: (e: never) => void) {
      const set = (listeners as Record<string, Set<(e: never) => void>>)[type]
      if (!set || typeof fn !== 'function') return () => undefined
      set.add(fn)
      return () => { set.delete(fn) }
    },
    destroy() { stop(true) },
  } as Places

  /** Ends everything. `bye`: tell the others I show nothing now (not when the presence itself is going away). */
  function stop(bye: boolean) {
    if (destroyed) return
    if (bye) { mine = Object.freeze({ page: null, app: null, canvases: Object.freeze([]) as readonly string[], at: null }); x.send(placeBody()) }
    destroyed = true
    if (turn !== undefined) x.clearTimer(turn)
    turn = undefined
    for (const ch of allChannels()) closeChannel(ch)
    for (const c of [...cvs.values()]) { c.dead = true; c.listeners.here.clear(); c.listeners.shown.clear(); c.listeners.bring.clear() }
    cvs.clear(); remotes.clear(); order.length = 0
    for (const u of unsubs.splice(0)) { try { u() } catch (err) { console.error(err) } }
    x.off()
    listeners.place.clear(); listeners.here.clear()
  }

  // ---- start: say what I show, to everyone present (they answer once with theirs) ----
  syncOnce()
  sendDirty = false
  x.send(placeBody({ hi: 1 }))
  return api
}
