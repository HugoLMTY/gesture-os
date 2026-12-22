// The core of the application notion: contract, registry, lifecycle, embeds, claims. No DOM access (the element is given by
// the host through `attach`), no framework, no timer: the clock is injectable and nothing happens at import time.
// Nothing here throws: a failure of an application is an `error` event, a request that cannot be done is a `refused` event.
import { APP_ID, resolveProfile, type ScreenProfile } from './profile.ts'

export type AppState = 'starting' | 'active' | 'paused' | 'suspended'
/** Open set: only `'front'` is reserved (the one application that fills the screen). `'page'` and `'backdrop'` are the usual ones. */
export type AppRole = 'front' | 'page' | 'backdrop' | (string & {})
export interface AppBox { width: number; height: number; landscape: boolean }

export interface AppDefinition<S = unknown, X = unknown> {
  /** `[a-z0-9][a-z0-9-]{0,31}` */
  id: string
  name: string
  icon?: string
  color?: string
  /**
   * Draws the application into `el`. Without it the host draws the application itself and hands its instance over with
   * `apps.bind(run, instance)` (see `apps.context(run)`).
   */
  mount?(el: HTMLElement, ctx: AppContext<S, X>): AppInstance<S> | Promise<AppInstance<S>>
  /** Triggers (as written in the bindings) the application takes for itself while it is in front (or an active `page` embed). */
  claims?: readonly string[]
  /** Default true. `false`: suspended (state kept, unmounted) as soon as it leaves the front. */
  keepAlive?: boolean
  /** The sizes of this application as a window of a free page (px). Read by `gesture-os/space`; ignored elsewhere, not validated by `register`, not patchable. */
  sizes?: AppSizes
  /** The application draws with WebGL: its windows count against the ceiling of live contexts of a free page. Read by `gesture-os/space`. */
  gl?: boolean
}

/** The sizes of an application as a window, in px: `min` <= `initial` <= `max` (the reader of these sizes makes them consistent). */
export interface AppSizes { min: { width: number; height: number }; initial: { width: number; height: number }; max?: { width: number; height: number } }

export interface AppInstance<S = unknown> {
  pause?(): void
  resume?(): void
  /** The box of the element changed (only called when it did). */
  resize?(box: AppBox): void
  /** What to keep when the application is suspended; comes back as `ctx.state`. Must be JSON-friendly to survive `apps.snapshot()`. */
  snapshot?(): S
  /** A `data:image/…` URL of at most 64 KB, asked when the application is paused. */
  thumbnail?(): string | null | Promise<string | null>
  unmount(): void
}

/** The channel of a canvas, structurally (`PlaceChannel` of `gesture-os/presence` fits): this module imports nothing of the presence. */
export interface PlaceChannelLike<S extends Record<string, unknown> = Record<string, unknown>> {
  state(): Readonly<Partial<S>>
  set(patch: Partial<S>): boolean
  send(type: string, body?: unknown): boolean
  on(type: 'state', fn: (e: { state: Readonly<Partial<S>>; from: string }) => void): () => void
  on(type: 'cmd', fn: (e: { from: string; type: string; body: unknown; role: string }) => void): () => void
  off(): void
}
/** The canvas of an application, structurally (`PlaceCanvas` of `gesture-os/presence` fits). */
export interface PlaceCanvasLike {
  readonly space: string
  here(): readonly { id: string; name: string; color: string; self: boolean }[]
  cursor(c: { x: number; y: number; z?: number; down?: boolean } | null, o?: { sub?: string }): void
  channel<S extends Record<string, unknown>>(name: string, o?: { hz?: number }): PlaceChannelLike<S>
}
/** The canvas of the application, the same shape as any canvas but with no `show` and no `destroy`: the stage keeps those. */
export interface AppLive {
  /** `app:<id>`: the space of its cursors. */
  readonly space: string
  /** Who shows this application (me first). The same array until something changes. */
  here(): readonly { id: string; name: string; color: string; self: boolean }[]
  /** My pointer on it, in 0..1 of the application's box; `null` when it leaves. `sub` names the object aimed at (`app:<id>/<sub>`). */
  cursor(c: { x: number; y: number; z?: number; down?: boolean } | null, o?: { sub?: string }): void
  /** True for `space` and any `space + '/…'`: what a cursor of this application can carry. */
  owns(space: string): boolean
  /** An ephemeral state shared by those who show this application. Closed when the application is unmounted. */
  channel<S extends Record<string, unknown> = Record<string, unknown>>(name: string, o?: { hz?: number }): PlaceChannelLike<S>
}

export interface AppContext<S = unknown, X = unknown> {
  readonly app: AppDefinition<S, X>
  readonly run: string
  readonly role: AppRole
  /** The state kept when this application was last suspended (or given to `open`, or restored); `undefined` for a fresh start. */
  readonly state: S | undefined
  readonly profile: ScreenProfile
  readonly services: X
  /** The box of THIS application's element, never the window's. Applications do not read `window.innerWidth`. */
  box(): AppBox
  /** Registers on the commands layer a handler that answers `false` unless this run is `active`; removed when it is unmounted. */
  command(name: string, handler: (e: any) => boolean | void, opts?: object): () => void
  home(): void
  close(): void
  /** The application's shared canvas (who is here, cursors, channels); `null` when the host gave no `places`. */
  readonly live: AppLive | null
  /** A zone of the application's layout, as the host places it (see `AppPlace`). The same object for the same name while the run lives. */
  place(zone: string): AppPlace
}

/** Client px, as `getBoundingClientRect` and `PointerEvent.clientX / clientY`. */
export interface AppPlaceGrabOptions {
  at: { x: number; y: number }
  /** The box of the zone as the application draws it now. */
  rect: { x: number; y: number; width: number; height: number }
  /** A name for the pointer (one grab per pointer). Default 'mouse'. */
  pointer?: string
  /** A DOM pointer id: a host that listens to pointers captures it and carries the zone itself until it is released. */
  pointerId?: number
  /** Where the zone goes once out. Default 'page'. */
  layer?: 'page' | 'view'
}
export interface AppPlaceGrab { move(point: { x: number; y: number }): void; drop(): boolean; cancel(): void }

/** What the host answers about the zones of a run (see `AppEmbed.setPlacer`). */
export interface AppPlacer {
  can(zone: string): boolean
  grab(zone: string, o: AppPlaceGrabOptions): AppPlaceGrab | null
  home(zone: string): boolean
}

/** A zone of the application's layout, as the host places it. */
export interface AppPlace {
  readonly zone: string
  /** The element of the host to draw the zone in while it is out; null while it is in the application's own element. */
  readonly el: HTMLElement | null
  /** `el !== null`. */
  readonly out: boolean
  /** The host would take this zone out now. False without a host that places zones. */
  can(): boolean
  /** Hands a drag of the zone to the host. Null: refused (no host, not allowed, already out). */
  grab(o: AppPlaceGrabOptions): AppPlaceGrab | null
  /** Asks the host to put the zone back in. False when it is not out or refused. */
  home(): boolean
  /** Called when `el` or the answer of `can()` may have changed. Returns the function that stops. */
  on(fn: () => void): () => void
}

export interface AppRun { run: string; app: string; role: AppRole; state: AppState; frontAt: number; thumbnail: string | null }
export interface AppEmbed {
  readonly run: string
  /** An embed is `paused` until it is active; several can be active together. */
  setActive(on: boolean): void
  attach(el: HTMLElement | null): void
  stop(): void
  /** What the run would keep now: `instance.snapshot()` while it is mounted, else the state kept when it was suspended (or given at creation). `undefined` when there is none or the embed is stopped. Never throws. */
  snapshot(): unknown
  /** The last thumbnail kept for this run (`AppRun.thumbnail`), `null` when none or stopped. */
  thumbnail(): string | null
  /**
   * Asks the mounted instance for a thumbnail now (same rules as the one kept when a run is paused or suspended) and resolves with it,
   * else with the one already kept (no `thumbnail()`, not mounted, failed, too long, or no answer within `CAPTURE_TIMEOUT` ms; a
   * later answer is still kept). `null` for a stopped or dead embed. Never rejects, and a silent instance blocks nothing.
   */
  capture(): Promise<string | null>
  /** Unmounts the run and keeps its state and its thumbnail (state `suspended`), as `apps.suspend(run)`; a thumbnail is asked of the instance first. Nothing for a run that is not mounted. */
  suspend(): void
  /** A suspended run mounts again: paused unless it is active. Nothing for a run that is not suspended. */
  wake(): void
  /** The host gives (or takes back with null) the element where this run draws a zone out of its own element. */
  place(zone: string, el: HTMLElement | null): void
  /** The host that answers the run's requests about its zones (null: none). Tells the run even when given the same object again. */
  setPlacer(placer: AppPlacer | null): void
}

export interface AppsOptions<X = unknown> {
  profile?: ScreenProfile
  services?: X
  commands?: { command(name: string, handler: (e: any) => boolean | void, opts?: object): () => void }
  /** The box of the element of this run (null when none is attached), never the window's. */
  box?: (run: string, el: HTMLElement | null) => AppBox
  now?: () => number
  /** `createPlaces()` of `gesture-os/presence` (structurally): gives every application its `ctx.live`, the canvas `places.app(id)`. */
  places?: { app(id: string): PlaceCanvasLike }
}

export interface AppsSnapshot { v: 1; front: string | null; runs: { app: string; state?: unknown }[] }

export type AppsEventType = 'list' | 'runs' | 'front' | 'state' | 'switcher' | 'profile' | 'error' | 'refused' | 'update' | 'claims'
/** What each event carries. */
export interface AppsEvents {
  /** The registered applications, after one was registered or removed. */
  list: AppDefinition<any, any>[]
  runs: AppRun[]
  front: { front: string | null; previous: string | null }
  state: { run: string; app: string; state: AppState; previous: AppState }
  switcher: boolean
  profile: ScreenProfile
  error: { run: string | null; app: string | null; phase: string; error: unknown }
  refused: { what: string; id: string; reason: AppRefusal }
  /** `update(id, patch)` changed a registered application: `changed` lists the fields that really did. */
  update: { id: string; app: AppDefinition<any, any>; changed: (keyof AppPatch)[] }
  /** The set of triggers claimed by the application in front (and the active `page` embeds) changed. Sorted, no duplicates. */
  claims: { claims: readonly string[] }
}
/** What `apps.update` may change: display fields and `claims`. `null` removes `icon`, `color` or `claims`. Never `id` or `mount`. */
export interface AppPatch {
  name?: string
  icon?: string | null
  color?: string | null
  claims?: readonly string[] | null
}
/** Why a request was not done. */
export type AppRefusal = 'unknown' | 'invalid' | 'kiosk' | 'switcher' | 'role' | 'state' | 'front' | 'mount' | 'version' | 'destroyed'

export interface Apps<X = unknown> {
  register(def: AppDefinition<any, X>): () => void
  /**
   * Changes at once the name, icon, color or claims of a registered application (the definition object is changed in place,
   * so `get(id)` and `ctx.app` see it), then emits `update` and `list`. `false` for an unknown id, a patch with an invalid value
   * or a definition that cannot be written (refused, nothing changed); `true` when it was valid, even if nothing changed
   * (then nothing is emitted). `id`, `mount` and `keepAlive` are not patchable.
   */
  update(id: string, patch: AppPatch): boolean
  get(id: string): AppDefinition<any, X> | null
  list(): AppDefinition<any, X>[]
  /** The applications that fill the screen (role `front`), the most recent first. */
  runs(): AppRun[]
  /** Every other run (role other than `front`), in creation order. */
  embeds(): AppRun[]
  front(): string | null
  open(id: string, o?: { state?: unknown }): Promise<boolean>
  home(): boolean
  close(run?: string): Promise<boolean>
  suspend(run: string): Promise<boolean>
  /**
   * An application drawn in an element of the host, beside others. `o.state` is the `ctx.state` of a run made by this call (ignored when the run exists already).
   * Embeds do not count in `maxAlive`: whoever makes them bounds them (the free page has its own ceilings).
   */
  embed(id: string, key: string, o?: { role?: string; state?: unknown }): AppEmbed
  attach(run: string, el: HTMLElement | null): void
  bind(run: string, instance: AppInstance | null): void
  context(run: string): AppContext<unknown, X> | null
  resize(run?: string): void
  claimed(trigger: string): boolean
  /** The triggers claimed now, sorted: what `claimed` answers `true` for. The same array until the set changes. */
  claims(): readonly string[]
  readonly switcher: boolean
  setSwitcher(open: boolean): boolean
  readonly profile: ScreenProfile
  setProfile(p: ScreenProfile): void
  snapshot(): AppsSnapshot
  restore(s: unknown): void
  on<T extends AppsEventType>(type: T, fn: (e: AppsEvents[T]) => void): () => void
  destroy(): void
}

/** A thumbnail is kept when it is at most this long (64 KB). */
export const MAX_THUMBNAIL = 65536
/** How long `AppEmbed.capture()` waits for the instance before it answers with the thumbnail already kept (ms). */
export const CAPTURE_TIMEOUT = 400
const MAX_RESTORED = 64
const ZERO: AppBox = Object.freeze({ width: 0, height: 0, landscape: false })

interface Rec {
  run: string
  app: string
  role: AppRole
  state: AppState
  frontAt: number
  seq: number
  thumbnail: string | null
  /** Thumbnail requests made, and the number of the latest one whose answer was kept. */
  asked: number
  answered: number
  instance: AppInstance | null
  mounting: boolean
  token: number
  saved: unknown
  ctx: AppContext | null
  killCtx: (() => void) | null
  box: AppBox | null
  waiters: ((ok: boolean) => void)[]
  prev: string | null
  want: boolean
  /** The zones the host places, by name: they belong to the run, not to a mounting. */
  places: Map<string, PlaceRec>
  placer: AppPlacer | null
}

interface PlaceRec { zone: string; el: HTMLElement | null; fns: Set<() => void>; api: AppPlace | null }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const sameBox = (a: AppBox | null, b: AppBox) => !!a && a.width === b.width && a.height === b.height && a.landscape === b.landscape
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
/** What a channel asked of an application that is gone gives back: nothing and no effect. */
const deadChannel = <S extends Record<string, unknown>>(): PlaceChannelLike<S> =>
  ({ state: () => ({}), set: () => false, send: () => false, on: () => () => undefined, off: () => undefined }) as unknown as PlaceChannelLike<S>
const RUN_KEY = /^[A-Za-z0-9._:-]{1,64}$/
const isZoneName = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 64
/** What `ctx.place` gives for an invalid name, or once the run's context is over: nothing happens. */
const inertPlace = (zone: string): AppPlace => ({ zone, el: null, out: false, can: () => false, grab: () => null, home: () => false, on: () => () => undefined })

export function createApps<X = unknown>(options: AppsOptions<X> = {}): Apps<X> {
  const now = options.now ?? (() => Date.now())
  const defs = new Map<string, AppDefinition<any, X>>()
  const recs = new Map<string, Rec>()
  const els = new Map<string, HTMLElement>()
  const listeners = new Map<string, Set<(e: any) => void>>()
  let profile: ScreenProfile = options.profile ? resolveProfile(options.profile) : resolveProfile('tablet')
  let frontId: string | null = null
  let switcher = false
  let seq = 0
  let destroyed = false

  function emit<T extends AppsEventType>(type: T, payload: AppsEvents[T]): void {
    const set = listeners.get(type)
    if (!set) return
    for (const fn of [...set]) { try { fn(payload) } catch { /* a listener never breaks the core */ } }
  }
  const fail = (r: Rec | null, phase: string, error: unknown) => emit('error', { run: r?.run ?? null, app: r?.app ?? null, phase, error })
  const refuse = (what: string, id: string, reason: AppRefusal) => emit('refused', { what, id, reason })
  function safe<T>(r: Rec | null, phase: string, fn: () => T): T | undefined {
    try { return fn() } catch (error) { fail(r, phase, error); return undefined }
  }


  // ---- the zones the host places
  const tellPlace = (pr: PlaceRec) => { for (const fn of [...pr.fns]) { try { fn() } catch { /* a listener never breaks the core */ } } }
  const placeRec = (r: Rec, zone: string): PlaceRec => {
    let pr = r.places.get(zone)
    if (!pr) { pr = { zone, el: null, fns: new Set(), api: null }; r.places.set(zone, pr) }
    return pr
  }
  const placeOf = (r: Rec, zone: string): AppPlace => {
    if (!isZoneName(zone)) return inertPlace(String(zone))
    const pr = placeRec(r, zone)
    if (pr.api) return pr.api
    const alive = () => recs.get(r.run) === r && r.places.get(zone) === pr
    const ask = <T>(fn: (placer: AppPlacer) => T, otherwise: T): T => {
      const placer = r.placer
      if (!alive() || r.role === 'front' || !placer) return otherwise
      try { return fn(placer) } catch { return otherwise }
    }
    pr.api = {
      zone,
      get el() { return alive() ? pr.el : null },
      get out() { return alive() && pr.el !== null },
      can: () => ask((pl) => pl.can(zone) === true, false),
      grab(o) {
        if (!alive() || pr.el !== null) return null
        return ask((pl) => { const g = pl.grab(zone, o); return g && typeof g === 'object' ? g : null }, null)
      },
      home: () => (alive() && pr.el !== null ? ask((pl) => pl.home(zone) === true, false) : false),
      on(fn) {
        if (typeof fn !== 'function' || !alive()) return () => undefined
        pr.fns.add(fn)
        return () => { pr.fns.delete(fn) }
      },
    }
    return pr.api
  }
  /** The run is over: its zones come back to nothing and are told once more. */
  const forgetPlaces = (r: Rec) => {
    const list = [...r.places.values()]
    r.places.clear()
    r.placer = null
    for (const pr of list) { pr.el = null; tellPlace(pr); pr.fns.clear() }
  }

  const toRun = (r: Rec): AppRun => ({ run: r.run, app: r.app, role: r.role, state: r.state, frontAt: r.frontAt, thumbnail: r.thumbnail })
  const byRecency = (a: Rec, b: Rec) => b.frontAt - a.frontAt || b.seq - a.seq
  const runsNow = () => [...recs.values()].filter((r) => r.role === 'front').sort(byRecency).map(toRun)
  const takesNow = (r: Rec | undefined) => !!r && r.state === 'active' && !!defs.get(r.app)?.claims?.length
  let claimsNow: readonly string[] = Object.freeze([])
  /** Tells `claims` when what the front application and the active page embeds take has changed. */
  function checkClaims(): void {
    if (destroyed) return
    const set = new Set<string>()
    const front = frontId ? recs.get(frontId) : undefined
    if (takesNow(front)) for (const t of defs.get(front!.app)!.claims!) if (typeof t === 'string') set.add(t)
    for (const r of recs.values()) if (r.role === 'page' && takesNow(r)) for (const t of defs.get(r.app)!.claims!) if (typeof t === 'string') set.add(t)
    const next = [...set].sort()
    if (next.length === claimsNow.length && next.every((t, i) => t === claimsNow[i])) return
    claimsNow = Object.freeze(next)
    emit('claims', { claims: claimsNow })
  }
  const changed = () => { emit('runs', runsNow()); checkClaims() }
  const kioskName = () => profile.kiosk
  const isBase = (r: Rec) => r.role === 'front' && kioskName() !== null && r.app === kioskName()
  const isOverlay = (r: Rec) => r.role === 'front' && kioskName() !== null && r.app !== kioskName()

  function setState(r: Rec, s: AppState): void {
    if (r.state === s) return
    const previous = r.state
    r.state = s
    emit('state', { run: r.run, app: r.app, state: s, previous })
    changed()
  }
  function setFront(id: string | null): void {
    if (frontId === id) return
    const previous = frontId
    frontId = id
    emit('front', { front: id, previous })
    checkClaims()
  }

  // ---- the element's box
  function boxOf(r: Rec): AppBox {
    const el = els.get(r.run) ?? null
    if (!options.box || !el) return { ...ZERO }
    const b = safe(r, 'box', () => options.box!(r.run, el))
    if (!b || typeof b !== 'object') return { ...ZERO }
    return { width: num(b.width), height: num(b.height), landscape: b.landscape === true }
  }

  // ---- the context an application gets
  function ctxOf(r: Rec): AppContext<unknown, X> {
    if (r.ctx) return r.ctx as AppContext<unknown, X>
    const def = defs.get(r.app)!
    let live = true
    const unsubs: (() => void)[] = []
    const channels = new Set<PlaceChannelLike>()
    let canvas: PlaceCanvasLike | null | undefined
    let liveApi: AppLive | null | undefined
    const canvasOf = (): PlaceCanvasLike | null => {
      if (canvas === undefined) canvas = options.places ? (safe(r, 'live', () => options.places!.app(def.id)) ?? null) : null
      return canvas
    }
    const liveOf = (): AppLive | null => {
      if (liveApi !== undefined) return liveApi
      const c = canvasOf()
      if (!c) return (liveApi = null)
      let from: readonly unknown[] | undefined
      let mapped: { id: string; name: string; color: string; self: boolean }[] = []
      liveApi = {
        space: c.space,
        here() {
          if (!live) return []
          const list = safe(r, 'live', () => c.here()) ?? []
          if (list !== from) { from = list; mapped = list.map((p) => ({ id: p.id, name: p.name, color: p.color, self: p.self })) }
          return mapped
        },
        cursor(p, o) { if (live) safe(r, 'live', () => c.cursor(p, o)) },
        owns: (sp) => typeof sp === 'string' && (sp === c.space || (sp.startsWith(c.space) && sp.charCodeAt(c.space.length) === 47)),
        channel(name, o) {
          if (!live) return deadChannel()
          const ch = safe(r, 'live', () => c.channel(name, o))
          if (!ch) return deadChannel()
          channels.add(ch as PlaceChannelLike)
          return ch as never
        },
      }
      return liveApi
    }
    const ctx: AppContext<unknown, X> = {
      app: def,
      run: r.run,
      role: r.role,
      get state() { return r.saved },
      get profile() { return profile },
      get services() { return options.services as X },
      box: () => boxOf(r),
      command(name, handler, opts) {
        if (!live || !options.commands) return () => {}
        const off = safe(r, 'command', () => options.commands!.command(name, (e) => (live && recs.get(r.run) === r && r.state === 'active' ? handler(e) : false), opts))
        if (!off) return () => {}
        let done = false
        const undo = () => { if (done) return; done = true; safe(r, 'command', off); const i = unsubs.indexOf(undo); if (i >= 0) unsubs.splice(i, 1) }
        unsubs.push(undo)
        return undo
      },
      home: () => { if (live) api.home() },
      close: () => { if (live) void api.close(r.run) },
      get live() { return live ? liveOf() : null },
      place: (zone) => (live ? placeOf(r, zone) : inertPlace(String(zone))),
    }
    r.ctx = ctx
    r.killCtx = () => {
      live = false
      for (const u of [...unsubs]) u()
      unsubs.length = 0
      for (const ch of [...channels]) safe(r, 'live', () => ch.off())     // its channels close with it
      channels.clear()
    }
    return ctx
  }

  /** Takes the instance away. `unmount: false` when the host already dropped it (bind(run, null)). */
  function teardown(r: Rec, o: { keep: boolean; unmount: boolean }): void {
    r.token++
    r.mounting = false
    r.killCtx?.()
    r.killCtx = null
    r.ctx = null
    const inst = r.instance
    r.instance = null
    r.box = null
    if (inst) {
      if (o.keep && o.unmount && typeof inst.snapshot === 'function') r.saved = safe(r, 'snapshot', () => inst.snapshot!())
      if (o.unmount) safe(r, 'unmount', () => inst.unmount())
    }
  }
  function drop(r: Rec): void {
    if (recs.get(r.run) !== r) return
    teardown(r, { keep: false, unmount: true })
    recs.delete(r.run)
    forgetPlaces(r)
    els.delete(r.run)             // a new run of the same name gets its element from the host again
    const w = r.waiters.splice(0)
    for (const fn of w) fn(false)
  }
  function suspendRun(r: Rec): void {
    if (!r.instance) return
    teardown(r, { keep: true, unmount: true })
    setState(r, 'suspended')
    changed()
  }

  // ---- mounting
  /** The thumbnail kept for a run that still exists. */
  const keptThumbnail = (r: Rec): string | null => (recs.get(r.run) === r ? r.thumbnail : null)

  /** Asks the instance for a thumbnail and keeps a valid answer (at once when it is not a promise). Resolves with the kept one, never rejects. */
  function requestThumbnail(r: Rec): Promise<string | null> {
    const inst = r.instance
    if (!inst || typeof inst.thumbnail !== 'function') return Promise.resolve(keptThumbnail(r))
    const asked = ++r.asked
    const keep = (s: unknown): string | null => {
      // An answer that comes after the one of a later request is older: it does not replace it.
      if (typeof s === 'string' && s.length > 0 && s.length <= MAX_THUMBNAIL && recs.get(r.run) === r && asked > r.answered) {
        r.answered = asked
        if (r.thumbnail !== s) { r.thumbnail = s; changed() }
      }
      return keptThumbnail(r)
    }
    const v = safe(r, 'thumbnail', () => inst.thumbnail!())
    if (!v || typeof (v as Promise<unknown>).then !== 'function') return Promise.resolve(keep(v))
    return Promise.resolve(v).then(keep, (error) => { fail(r, 'thumbnail', error); return keptThumbnail(r) })
  }

  /** `requestThumbnail`, but no longer than `CAPTURE_TIMEOUT`. */
  function capture(r: Rec): Promise<string | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(keptThumbnail(r)), CAPTURE_TIMEOUT)
      const done = (s: string | null) => { clearTimeout(timer); resolve(s) }
      requestThumbnail(r).then(done, () => done(keptThumbnail(r)))
    })
  }

  function enforce(): void {
    for (;;) {
      const mounted = [...recs.values()].filter((r) => r.role === 'front' && r.instance)
      if (mounted.length <= profile.maxAlive) return
      const victim = mounted.filter((r) => r.state === 'paused' && r.run !== frontId && !isBase(r)).sort((a, b) => a.frontAt - b.frontAt || a.seq - b.seq)[0]
      if (!victim) return
      suspendRun(victim)
    }
  }

  /** An instance is there (made by `mount` or bound by the host): decide active or paused, tell the instance, answer `open`. */
  function settle(r: Rec): void {
    const inst = r.instance
    if (!inst) return
    r.box = boxOf(r)
    const active = r.role === 'front' ? frontId === r.run : r.want
    if (!active) safe(r, 'pause', () => inst.pause?.())
    setState(r, active ? 'active' : 'paused')
    for (const fn of r.waiters.splice(0)) fn(true)
    enforce()
    changed()
  }

  function failed(r: Rec): void {
    const wasFront = frontId === r.run
    drop(r)
    if (r.role === 'front' && wasFront) {
      const back = (r.prev ? recs.get(r.prev) : null) ?? (kioskName() ? recs.get(kioskName()!) ?? null : null)
      setFront(back ? back.run : null)
      if (back && back.instance && back.state === 'paused') { safe(back, 'resume', () => back.instance!.resume?.()); setState(back, 'active') }
    }
    changed()
  }

  async function mountRun(r: Rec): Promise<void> {
    const def = defs.get(r.app)
    const el = els.get(r.run)
    if (!def || typeof def.mount !== 'function' || !el || r.mounting || r.instance || recs.get(r.run) !== r) return
    r.mounting = true
    const token = ++r.token
    let inst: AppInstance | undefined
    try {
      inst = await def.mount(el, ctxOf(r))
      if (!inst || typeof inst.unmount !== 'function') throw new Error(`mount of "${r.app}" returned no instance with an unmount()`)
    } catch (error) {
      fail(r, 'mount', error)
      if (r.token === token && recs.get(r.run) === r) failed(r)
      return
    }
    if (r.token !== token || recs.get(r.run) !== r) { safe(r, 'unmount', () => inst!.unmount()); return }
    r.mounting = false
    r.instance = inst
    settle(r)
  }
  const startMount = (r: Rec) => { void mountRun(r).catch((error) => fail(r, 'mount', error)) }

  // ---- leaving the front
  function leaveFront(r: Rec): void {
    if (r.state === 'starting' && !r.instance) {
      if (isBase(r)) return                       // the base is never cancelled: it settles paused when it is mounted
      drop(r)
      return
    }
    if (r.instance && r.state === 'active') {
      safe(r, 'pause', () => r.instance!.pause?.())
      setState(r, 'paused')
      if (!isOverlay(r)) void requestThumbnail(r)
    }
    if (isOverlay(r)) { drop(r); changed(); return }
    if (!isBase(r) && defs.get(r.app)?.keepAlive === false) suspendRun(r)
  }

  function resumeRun(r: Rec): void {
    if (r.instance && r.state === 'paused') { safe(r, 'resume', () => r.instance!.resume?.()); setState(r, 'active') }
  }

  function toBase(): boolean {
    const name = kioskName()
    if (!name) return false
    const b = recs.get(name)
    if (!b) { setFront(null); if (defs.has(name)) void api.open(name); return defs.has(name) }
    b.frontAt = now(); b.seq = ++seq
    setFront(b.run)
    if (b.instance) resumeRun(b)
    else if (b.state === 'suspended') void api.open(name)
    changed()
    return true
  }

  /** `quiet`: the caller sets the run up first and tells `runs` itself (a listener may attach an element at once, and mount). */
  function create(id: string, role: AppRole, key?: string, quiet = false): Rec {
    const r: Rec = {
      run: role === 'front' ? id : `${id}@${key}`, app: id, role, state: 'starting', frontAt: now(), seq: ++seq, thumbnail: null, asked: 0, answered: 0,
      instance: null, mounting: false, token: 0, saved: undefined, ctx: null, killCtx: null, box: null, waiters: [], prev: null, want: false, places: new Map(), placer: null,
    }
    recs.set(r.run, r)
    if (!quiet) changed()
    return r
  }

  function closeSwitcher(): void {
    if (switcher) { switcher = false; emit('switcher', false) }
  }

  // ---- the api
  const api: Apps<X> = {
    register(def) {
      if (destroyed) return () => {}
      if (!isRecord(def) || typeof def.id !== 'string' || !APP_ID.test(def.id) || typeof def.name !== 'string') {
        refuse('register', isRecord(def) && typeof def.id === 'string' ? def.id : '', 'invalid')
        return () => {}
      }
      if (defs.has(def.id)) console.warn(`gesture-os: application "${def.id}" is registered twice; the last registration replaces the previous one`)
      defs.set(def.id, def)
      emit('list', api.list())
      checkClaims()
      if (kioskName() === def.id && !recs.has(def.id)) void api.open(def.id)
      return () => {
        if (defs.get(def.id) !== def) return
        defs.delete(def.id)
        emit('list', api.list())
        for (const r of [...recs.values()]) if (r.app === def.id) drop(r)
        if (frontId && !recs.has(frontId)) setFront(null)
        changed()
      }
    },
    update(id, patch) {
      if (destroyed) return false
      const def = typeof id === 'string' ? defs.get(id) : undefined
      if (!def) { refuse('update', String(id), 'unknown'); return false }
      if (!isRecord(patch)) { refuse('update', id, 'invalid'); return false }
      const str = (v: unknown) => typeof v === 'string'
      const next: Partial<Record<keyof AppPatch, unknown>> = {}
      for (const k of ['name', 'icon', 'color', 'claims'] as const) {
        if (!Object.prototype.hasOwnProperty.call(patch, k) || patch[k] === undefined) continue
        const v = patch[k]
        const ok = k === 'name' ? str(v) && v !== ''
          : k === 'claims' ? v === null || (Array.isArray(v) && v.every(str))
          : v === null || str(v)
        if (!ok) { refuse('update', id, 'invalid'); return false }
        next[k] = k === 'claims' && Array.isArray(v) ? [...v] : v
      }
      const was = def as unknown as Record<string, unknown>
      const sameList = (a: unknown, b: unknown) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((t, i) => t === b[i])
      const diff = (Object.keys(next) as (keyof AppPatch)[]).filter((k) => {
        const v = next[k]
        if (k === 'claims') return v === null ? was.claims !== undefined : !sameList(was.claims, v)
        return v === null ? was[k] !== undefined : was[k] !== v
      })
      if (diff.length === 0) return true
      const old = diff.map((k) => [k, was[k]] as const)
      try {
        for (const k of diff) { if (next[k] === null) delete was[k]; else was[k] = next[k] }
      } catch {
        try { for (const [k, v] of old) { if (v === undefined) delete was[k]; else was[k] = v } } catch { /* a definition that cannot be written */ }
        refuse('update', id, 'invalid'); return false
      }
      emit('update', { id, app: def, changed: diff })
      emit('list', api.list())
      checkClaims()
      return true
    },
    get: (id) => defs.get(id) ?? null,
    list: () => [...defs.values()],
    runs: runsNow,
    embeds: () => [...recs.values()].filter((r) => r.role !== 'front').sort((a, b) => a.seq - b.seq).map(toRun),
    front: () => frontId,

    open(id, o) {
      if (destroyed) return Promise.resolve(false)
      const def = typeof id === 'string' ? defs.get(id) : undefined
      if (!def) { refuse('open', String(id), 'unknown'); return Promise.resolve(false) }
      closeSwitcher()
      let r = recs.get(id)
      if (kioskName() === id && r && frontId !== id && frontId !== null) return Promise.resolve(api.home())
      if (r && frontId === id) {
        if (r.state === 'active') return Promise.resolve(true)
        if (r.state === 'starting') return new Promise<boolean>((res) => r!.waiters.push(res))
        if (r.state === 'paused') { r.frontAt = now(); r.seq = ++seq; resumeRun(r); changed(); return Promise.resolve(true) }
      }
      const prevId = frontId
      const prev = prevId ? recs.get(prevId) : undefined
      if (prev && prev !== r) leaveFront(prev)
      r = recs.get(id) ?? create(id, 'front', undefined, true)
      if (o && 'state' in o && o.state !== undefined && !r.instance) r.saved = o.state
      r.prev = prevId
      r.frontAt = now(); r.seq = ++seq
      // The answer waits before anything is told: a listener of `front` or `runs` may attach the element, and a mount
      // that fails at once drops the run and answers `false` on the spot.
      const hadInstance = !!r.instance
      const answer = hadInstance ? null : new Promise<boolean>((res) => r!.waiters.push(res))
      setFront(id)
      if (hadInstance) { resumeRun(r); changed(); return Promise.resolve(true) }
      const was = r.state
      setState(r, 'starting')
      if (was === 'starting') changed()          // setState said nothing: a new run
      if (typeof def.mount === 'function') startMount(r)
      return answer!
    },

    home() {
      if (destroyed) return false
      closeSwitcher()
      if (kioskName()) {
        if (frontId === kioskName()) return false
        const over = frontId ? recs.get(frontId) : undefined
        if (over) leaveFront(over)
        return toBase()
      }
      if (!frontId) return false
      const r = recs.get(frontId)
      if (r) leaveFront(r)
      setFront(null)
      changed()
      return true
    },

    close(run) {
      if (destroyed) return Promise.resolve(false)
      const id = run ?? frontId
      if (!id) { refuse('close', '', 'unknown'); return Promise.resolve(false) }
      const r = recs.get(id)
      if (!r) { refuse('close', id, 'unknown'); return Promise.resolve(false) }
      if (isBase(r)) { refuse('close', id, 'kiosk'); return Promise.resolve(false) }
      const wasFront = frontId === id
      drop(r)
      if (r.role === 'front' && wasFront) { if (kioskName()) toBase(); else setFront(null) }
      changed()
      return Promise.resolve(true)
    },

    suspend(run) {
      if (destroyed) return Promise.resolve(false)
      const r = recs.get(run)
      if (!r) { refuse('suspend', String(run), 'unknown'); return Promise.resolve(false) }
      if (isBase(r)) { refuse('suspend', run, 'kiosk'); return Promise.resolve(false) }
      if (r.state === 'suspended') return Promise.resolve(true)
      if (!r.instance) { refuse('suspend', run, 'state'); return Promise.resolve(false) }
      if (r.role === 'front' && frontId === run && r.state === 'active') { refuse('suspend', run, 'front'); return Promise.resolve(false) }
      suspendRun(r)
      return Promise.resolve(true)
    },

    embed(id, key, o) {
      const run = `${id}@${key}`
      const dead: AppEmbed = { run, setActive() {}, attach() {}, stop() {}, snapshot: () => undefined, thumbnail: () => null, capture: () => Promise.resolve(null), suspend() {}, wake() {}, place() {}, setPlacer() {} }
      if (destroyed) return dead
      const role = o?.role ?? 'page'
      if (!defs.has(id)) { refuse('embed', run, 'unknown'); return dead }
      if (typeof role !== 'string' || role === 'front' || role.length === 0 || role.length > 32) { refuse('embed', run, 'role'); return dead }
      if (typeof key !== 'string' || !RUN_KEY.test(key)) { refuse('embed', run, 'invalid'); return dead }
      const existing = recs.get(run)
      if (existing && existing.role === 'front') { refuse('embed', run, 'role'); return dead }
      let r: Rec
      if (existing) r = existing
      else {
        // The state is set before anything is told: a listener of `runs` may attach an element and mount at once.
        r = create(id, role, key, true)
        if (o && 'state' in o && o.state !== undefined) r.saved = o.state
        changed()
      }
      return {
        run,
        setActive(on) {
          if (recs.get(run) !== r) return
          r.want = on === true
          if (r.instance) {
            if (r.want && r.state === 'paused') { resumeRun(r); changed() }
            else if (!r.want && r.state === 'active') { safe(r, 'pause', () => r.instance!.pause?.()); setState(r, 'paused') }
          } else if (r.want && r.state === 'suspended') {
            setState(r, 'starting')
            if (typeof defs.get(r.app)?.mount === 'function') startMount(r)
          }
        },
        attach(el) { if (recs.get(run) === r) api.attach(run, el) },
        snapshot() {
          if (recs.get(run) !== r) return undefined
          const inst = r.instance
          if (inst && typeof inst.snapshot === 'function') return safe(r, 'snapshot', () => inst.snapshot!())
          return r.saved
        },
        thumbnail() { return recs.get(run) === r ? r.thumbnail : null },
        capture() { return recs.get(run) === r ? capture(r) : Promise.resolve(null) },
        suspend() {
          if (recs.get(run) !== r || !r.instance) return
          void requestThumbnail(r)
          suspendRun(r)
        },
        wake() {
          if (recs.get(run) !== r || r.state !== 'suspended' || r.instance) return
          setState(r, 'starting')
          if (typeof defs.get(r.app)?.mount === 'function') startMount(r)
        },
        stop() {
          if (recs.get(run) !== r) return
          drop(r)
          els.delete(run)
          changed()
        },
        place(zone, el) {
          if (recs.get(run) !== r || !isZoneName(zone)) return
          const next = el !== null && typeof el === 'object' ? el : null
          const had = r.places.get(zone)
          if (!had && next === null) return
          const pr = placeRec(r, zone)
          if (pr.el === next) return
          pr.el = next
          tellPlace(pr)
        },
        setPlacer(placer) {
          if (recs.get(run) !== r) return
          r.placer = placer !== null && typeof placer === 'object' ? placer : null
          for (const pr of [...r.places.values()]) tellPlace(pr)
        },
      }
    },

    attach(run, el) {
      if (destroyed) return
      const r = recs.get(run)
      const old = els.get(run)
      const mountable = !!r && typeof defs.get(r.app)?.mount === 'function'
      if (!el) {
        els.delete(run)
        if (r && mountable && (r.instance || r.mounting)) {
          teardown(r, { keep: true, unmount: true })
          setState(r, frontId === r.run || (r.role !== 'front' && r.want) ? 'starting' : 'suspended')
        }
        return
      }
      els.set(run, el)
      if (!r || !mountable) return
      if (old !== el && (r.instance || r.mounting)) {
        teardown(r, { keep: true, unmount: true })
        setState(r, 'starting')
      }
      if (r.state === 'starting' && !r.instance && !r.mounting) startMount(r)
    },

    bind(run, instance) {
      if (destroyed) return
      const r = recs.get(run)
      if (!r) return
      if (typeof defs.get(r.app)?.mount === 'function') { refuse('bind', run, 'mount'); return }
      if (instance === null || instance === undefined) {
        if (!r.instance) return
        // The host drops the instance without unmounting it, but what it keeps is not lost: the next `ctx.state` has it.
        const inst = r.instance
        if (typeof inst.snapshot === 'function') { const s = safe(r, 'snapshot', () => inst.snapshot!()); if (s !== undefined) r.saved = s }
        teardown(r, { keep: false, unmount: false })
        setState(r, frontId === r.run || (r.role !== 'front' && r.want) ? 'starting' : 'suspended')
        return
      }
      if (typeof instance.unmount !== 'function') { fail(r, 'bind', new Error('an instance needs an unmount()')); return }
      if (r.state === 'suspended') { safe(r, 'unmount', () => instance.unmount()); refuse('bind', run, 'state'); return }
      if (r.instance && r.instance !== instance) { const old = r.instance; r.instance = null; safe(r, 'unmount', () => old.unmount()) }
      r.instance = instance
      settle(r)
    },

    context(run) {
      const r = recs.get(run)
      if (!r || destroyed || !defs.has(r.app)) return null
      return ctxOf(r)
    },

    resize(run) {
      if (destroyed) return
      const list = run === undefined ? [...recs.values()] : [recs.get(run)].filter((r): r is Rec => !!r)
      for (const r of list) {
        const inst = r.instance
        if (!inst) continue
        const b = boxOf(r)
        if (sameBox(r.box, b)) continue
        r.box = b
        safe(r, 'resize', () => inst.resize?.(b))
      }
    },

    claims: () => claimsNow,
    claimed(trigger) {
      const takes = (r: Rec | undefined) => !!r && r.state === 'active' && !!defs.get(r.app)?.claims?.includes(trigger)
      if (takes(frontId ? recs.get(frontId) : undefined)) return true
      for (const r of recs.values()) if (r.role === 'page' && takes(r)) return true
      return false
    },

    get switcher() { return switcher },
    setSwitcher(open) {
      if (destroyed) return false
      if (open && !profile.switcher) { refuse('switcher', '', 'switcher'); return false }
      if (switcher !== !!open) { switcher = !!open; emit('switcher', switcher) }
      return true
    },

    get profile() { return profile },
    setProfile(p) {
      if (destroyed) return
      profile = resolveProfile(p)
      emit('profile', profile)
      if (!profile.switcher) closeSwitcher()
      // A kiosk never shows nothing: its base opens when it has no run yet, and takes the front when nothing is there
      // (a base that was suspended under the previous profile comes back).
      const name = kioskName()
      if (name && defs.has(name)) {
        if (!recs.has(name)) void api.open(name)
        else if (frontId === null) toBase()
      }
      enforce()
    },

    snapshot() {
      const runs = [...recs.values()].filter((r) => r.role === 'front').sort(byRecency).map((r) => {
        const s = r.instance && typeof r.instance.snapshot === 'function' ? safe(r, 'snapshot', () => r.instance!.snapshot!()) : r.saved
        return s === undefined ? { app: r.app } : { app: r.app, state: s }
      })
      return { v: 1, front: frontId && recs.get(frontId)?.role === 'front' ? frontId : null, runs }
    },

    restore(s) {
      if (destroyed || !isRecord(s)) return
      if (s.v !== undefined && s.v !== 1) { refuse('restore', '', 'version'); return }
      const list = Array.isArray(s.runs) ? s.runs.slice(0, MAX_RESTORED) : []
      for (const r of [...recs.values()]) if (r.role === 'front') drop(r)
      setFront(null)
      const kept: string[] = []
      list.forEach((e, i) => {
        if (!isRecord(e) || typeof e.app !== 'string' || kept.includes(e.app)) return
        if (!defs.has(e.app)) { refuse('restore', e.app, 'unknown'); return }
        const r = create(e.app, 'front', undefined, true)
        r.state = 'suspended'
        r.frontAt = now() - (i + 1)
        r.saved = e.state === null ? undefined : e.state
        kept.push(e.app)
      })
      const base = kioskName()
      if (base && defs.has(base)) void api.open(base)
      const front = typeof s.front === 'string' && kept.includes(s.front) ? s.front : null
      if (front && front !== base) void api.open(front)
      changed()
    },

    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: any) => void)
      return () => { set!.delete(fn as (e: any) => void) }
    },

    destroy() {
      if (destroyed) return
      for (const r of [...recs.values()]) drop(r)
      destroyed = true
      frontId = null
      switcher = false
      defs.clear()
      els.clear()
      listeners.clear()
    },
  }
  return api
}

