// The list of pages with a current one: framework-free, no DOM, no timers of its own (injectable).
import { resolvePagesConfig, type PagesConfig } from './config.ts'

export interface PageDef {
  id: string
  name?: string
  icon?: string
  kind?: string
  /** `false` hides the page from `list` (and from next / prev / go). Default shown. */
  on?: boolean
}

export type PageWhy = 'api' | 'drag' | 'idle' | 'list' | 'restore'

/** What the pages read of an `Apps` (structural: this module imports nothing of `apps`). */
export interface PagesApps { front(): string | null; on(type: 'front', fn: (e: any) => void): () => void }

export interface PagesOptions {
  pages?: readonly PageDef[]
  /** The page to start on; ignored when it is not shown. Default: the first page shown. */
  current?: string
  config?: Partial<PagesConfig>
  /** Lets the idle return know whether an application is in front (see `PagesConfig.idleInApp`). */
  apps?: PagesApps | null
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

export interface PagesEvents {
  change: { current: string | null; previous: string | null; why: PageWhy }
  list: { list: readonly PageDef[]; all: readonly PageDef[] }
  drag: { active: boolean; offset: number }
  idle: { page: string; idleFor: number }
  /** `configure` changed the configuration: `changed` lists the keys that really changed. */
  config: { config: PagesConfig; changed: (keyof PagesConfig)[] }
}
export type PagesEventType = keyof PagesEvents

export interface PagesDrag { readonly active: boolean; /** In pages; positive towards the next page. */ readonly offset: number }

export interface Pages {
  /** Every page given, shown or not. */
  readonly all: readonly PageDef[]
  /** The pages shown (`on !== false`), in order. The same array until the list changes. */
  readonly list: readonly PageDef[]
  readonly current: string | null
  /** Rank of the current page in `list`; -1 without a page. */
  readonly index: number
  readonly drag: PagesDrag
  /** The configuration in use: the same frozen object until `configure` changes it. */
  readonly config: PagesConfig
  /**
   * Changes the configuration at once (`loop`, `idleMs`, `idlePage`, `idleInApp`, the drag tunables); a value that is not
   * valid is ignored, unknown keys too. The idle timer restarts. `true` when something changed (then `config` is emitted).
   */
  configure(patch: Partial<PagesConfig>): boolean
  /** Plugs the applications in (or out with `null`): while one is in front the idle return waits, unless `idleInApp`. */
  setApps(apps: PagesApps | null): void
  setPages(pages: readonly PageDef[]): void
  /** Goes to a shown page. `false` (and nothing emitted) for the current page or an unknown one. */
  go(id: string, why?: PageWhy): boolean
  next(): boolean
  prev(): boolean
  /** Something happened: restarts the idle timer. */
  touch(): void
  beginDrag(): void
  dragTo(offset: number): void
  endDrag(o?: { velocity?: number; cancel?: boolean }): void
  snapshot(): { v: 1; current: string | null }
  restore(snapshot: unknown): void
  on<T extends PagesEventType>(type: T, fn: (e: PagesEvents[T]) => void): () => void
  destroy(): void
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Keeps the entries with a usable id (first one wins on a duplicate); never throws. */
function cleanPages(input: unknown): PageDef[] {
  const out: PageDef[] = []
  if (!Array.isArray(input)) return out
  const seen = new Set<string>()
  for (const p of input) {
    if (!isRecord(p) || typeof p.id !== 'string' || p.id === '' || seen.has(p.id)) continue
    seen.add(p.id)
    out.push({ ...(p as unknown as PageDef) })
  }
  return out
}

const sameDef = (a: PageDef, b: PageDef): boolean =>
  a.id === b.id && a.name === b.name && a.icon === b.icon && a.kind === b.kind && (a.on !== false) === (b.on !== false)
const sameDefs = (a: readonly PageDef[], b: readonly PageDef[]): boolean => a.length === b.length && a.every((p, i) => sameDef(p, b[i]!))

export function createPages(o: PagesOptions = {}): Pages {
  let config: PagesConfig = Object.freeze(resolvePagesConfig({ pages: o.config }))
  const now = o.now ?? (() => Date.now())
  const setT = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearT = o.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))

  let all: PageDef[] = cleanPages(o.pages)
  const shown = (pages: readonly PageDef[]) => pages.filter((p) => p.on !== false)
  let list: PageDef[] = shown(all)
  let current: string | null = o.current !== undefined && list.some((p) => p.id === o.current) ? o.current : (list[0]?.id ?? null)
  let drag: PagesDrag = Object.freeze({ active: false, offset: 0 })
  let timer: unknown = null
  let touched = now()
  let destroyed = false
  const listeners: { [T in PagesEventType]: Set<(e: never) => void> } = { change: new Set(), list: new Set(), drag: new Set(), idle: new Set(), config: new Set() }

  const emit = <T extends PagesEventType>(type: T, e: PagesEvents[T]) => {
    for (const fn of [...listeners[type]]) (fn as (e: PagesEvents[T]) => void)(e)
  }
  const indexOf = () => (current === null ? -1 : list.findIndex((p) => p.id === current))
  const setDrag = (active: boolean, offset: number) => {
    if (drag.active === active && drag.offset === offset) return
    drag = Object.freeze({ active, offset })
    emit('drag', { active, offset })
  }

  // ---- idle

  const idleTarget = (): string | null => {
    const want = config.idlePage
    if (want !== null && list.some((p) => p.id === want)) return want
    return list[0]?.id ?? null
  }
  let apps: PagesApps | null = null
  let offApps: (() => void) | null = null
  const inApp = () => !config.idleInApp && apps !== null && apps.front() !== null
  const plug = (a: PagesApps | null) => {
    offApps?.(); offApps = null
    apps = a
    if (a && typeof a.on === 'function') {
      // An application leaving the front starts the wait again from now; one arriving cancels the one in progress.
      const off = a.on('front', () => { if (!destroyed) arm() })
      offApps = typeof off === 'function' ? off : null
    }
  }
  const stopTimer = () => { if (timer !== null) { clearT(timer); timer = null } }
  const arm = () => {
    stopTimer()
    touched = now()
    if (destroyed || !config.idleMs || config.idleMs <= 0 || drag.active || inApp()) return
    timer = setT(() => {
      timer = null
      if (inApp()) return
      const page = idleTarget()
      if (destroyed || drag.active || page === null || page === current) return
      const idleFor = now() - touched
      if (change(page, 'idle')) emit('idle', { page, idleFor })
    }, config.idleMs)
  }

  /** Sets the current page; the timer is restarted by the caller's `why`. */
  const change = (id: string, why: PageWhy): boolean => {
    if (id === current || !list.some((p) => p.id === id)) return false
    const previous = current
    current = id
    if (drag.active) setDrag(false, 0)
    if (why !== 'idle') arm()
    emit('change', { current, previous, why })
    return true
  }

  const step = (by: number): boolean => {
    const n = list.length
    if (n < 2) return false
    const i = indexOf()
    let j = i + by
    if (j < 0 || j >= n) {
      if (!config.loop) return false
      j = (j + n) % n
    }
    return change(list[j]!.id, 'api')
  }

  plug(o.apps ?? null)
  arm()

  return {
    get all() { return all },
    get list() { return list },
    get current() { return current },
    get index() { return indexOf() },
    get drag() { return drag },
    get config() { return config },

    configure(patch) {
      if (destroyed) return false
      const next = Object.freeze(resolvePagesConfig({ pages: config }, { pages: patch }))
      const changed = (Object.keys(next) as (keyof PagesConfig)[]).filter((k) => next[k] !== config[k])
      if (changed.length === 0) return false
      config = next
      arm()
      emit('config', { config, changed })
      return true
    },
    setApps(a) {
      if (destroyed) return
      plug(a ?? null)
      arm()
    },

    setPages(pages) {
      if (destroyed) return
      const oldIndex = indexOf()
      const nextAll = cleanPages(pages)
      const nextList = shown(nextAll)
      const changed = !sameDefs(all, nextAll)
      all = nextAll
      if (!sameDefs(list, nextList)) list = nextList   // the same array until the shown pages really change
      if (drag.active) setDrag(false, 0)
      const previous = current
      if (current === null || !list.some((p) => p.id === current)) {
        current = list.length === 0 ? null : (list[Math.max(oldIndex, 0)] ?? list[list.length - 1])!.id
      }
      if (changed) emit('list', { list, all })
      if (current !== previous) {
        arm()
        emit('change', { current, previous, why: 'list' })
      }
    },

    go(id, why = 'api') { return !destroyed && change(id, why) },
    next() { return !destroyed && step(1) },
    prev() { return !destroyed && step(-1) },
    touch() { if (!destroyed) arm() },

    beginDrag() {
      if (destroyed) return
      stopTimer()
      setDrag(true, 0)
    },
    dragTo(offset) {
      if (destroyed || !drag.active || typeof offset !== 'number' || !Number.isFinite(offset)) return
      const i = Math.max(indexOf(), 0)
      const forward = Math.max(list.length - 1 - i, 0)
      const backward = i
      let eff = offset
      if (offset > forward) eff = forward + (offset - forward) * config.edgeResistance
      else if (offset < -backward) eff = -backward + (offset + backward) * config.edgeResistance
      setDrag(true, eff)
    },
    endDrag(end = {}) {
      if (destroyed || !drag.active) return
      const offset = drag.offset
      const velocity = typeof end.velocity === 'number' && Number.isFinite(end.velocity) ? end.velocity : 0
      let by = 0
      if (!end.cancel) {
        if (Math.abs(offset) > config.dragShare) by = Math.sign(offset)
        else if (Math.abs(velocity) > config.flickSpeed) by = Math.sign(velocity)
      }
      const target = by === 0 ? undefined : list[indexOf() + by]   // never loops
      setDrag(false, 0)
      if (target) change(target.id, 'drag')
      else arm()
    },

    snapshot() { return { v: 1, current } },
    restore(s) {
      if (destroyed || !isRecord(s) || s.v !== 1 || typeof s.current !== 'string') return
      change(s.current, 'restore')
    },

    on(type, fn) {
      const set = listeners[type] as Set<unknown> | undefined
      if (!set || typeof fn !== 'function' || destroyed) return () => undefined
      set.add(fn)
      return () => { set.delete(fn) }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      stopTimer()
      offApps?.(); offApps = null
      for (const set of Object.values(listeners)) set.clear()
    },
  }
}
