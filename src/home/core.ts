// The home screen as a controller: a document of pages of tiles, a Pages controller kept in step with it, and the
// application embeds that its pages need. Controlled: the application owns the document (`setDoc`), the module proposes
// changes (`propose`). No DOM, no timer of its own, nothing throws.
import type { AppEmbed, Apps } from '../apps/core.ts'
import { createPages, type PageDef, type Pages, type PagesOptions } from '../pages/core.ts'
import type { GridLimits } from '../grid/geometry.ts'
import { landscapeOf, sameHome, sanitizeHome, tilesInView, type HomeDoc, type HomePage, type HomeRules, type HomeTile } from './doc.ts'

export interface HomeOptions {
  /** The document (anything: it is cleaned). Absent: no page. */
  doc?: unknown
  rules: HomeRules
  /** The applications: tiles open them, `app` pages and backdrops are embeds of them. Can be given later (`setApps`). */
  apps?: Apps<any>
  /** Start on a landscape screen. Default false. */
  landscape?: boolean
  /** Options of the pages controller made here, or a `Pages` of yours: it is used as is, follows the document, and is not destroyed by `destroy()`. */
  pages?: PagesOptions | Pages
}

export interface HomeEvents {
  /** The document was replaced by `setDoc` (not sent when the cleaned document is the same). */
  doc: { doc: HomeDoc; previous: HomeDoc }
  /** The application is asked to apply this (cleaned) document, or to send it to its server. Nothing changed here. */
  commit: { doc: HomeDoc }
  /** A widget tile was activated. */
  tile: { page: string; tile: HomeTile }
  /** The current page or the orientation changed. */
  view: { current: string | null; landscape: boolean }
  /** An embed was made or stopped, or the registry was replaced (`setApps`): read `embedOf()` and `apps` again. Sent once per change, after it is whole. */
  embeds: { apps: Apps<any> | null }
}
export type HomeEventType = keyof HomeEvents

export interface Home {
  /** The rules given at creation. */
  readonly rules: HomeRules
  /** The grid of the current orientation: `rules.limits` in portrait, `landscapeOf(rules)` in landscape (`rules.landscape`, else `rules.limits` seen sideways; the same object as long as the orientation does not change). */
  readonly limits: GridLimits
  readonly doc: HomeDoc
  /** Replaces the document (cleaned) and brings `home.pages` along. */
  setDoc(doc: unknown): void
  readonly pages: Pages
  readonly landscape: boolean
  setLandscape(v: boolean): void
  /** The tiles of a page (default the current one) in the current orientation; `[]` for an unknown page or a page `app`. */
  tiles(page?: string): HomeTile[]
  /** The embed made for a page: role `page` for a page `app`, role `backdrop` for a backdrop. `null` when there is none (no registry, application unknown, page hidden). */
  embedOf(page: string, role: string): AppEmbed | null
  readonly apps: Apps<any> | null
  /** Plugs the registry in (or out, `null`): the embeds are made or stopped. */
  setApps(apps: Apps<any> | null): void
  /** An `app` tile opens its application (`false`: no registry or an application it does not know); a `widget` tile emits `tile`. `false` for an unknown page or tile. */
  activate(page: string, tile: string): boolean
  /** Cleans the document and emits `commit`; nothing else changes. */
  propose(doc: HomeDoc): void
  snapshot(): { v: 1; doc: HomeDoc; current: string | null }
  restore(snapshot: unknown): void
  on<T extends HomeEventType>(type: T, fn: (e: HomeEvents[T]) => void): () => void
  destroy(): void
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isPages = (v: unknown): v is Pages => isRecord(v) && typeof v.go === 'function' && typeof v.setPages === 'function' && typeof v.on === 'function'

/** What `Pages` keeps of a page. */
const defOf = (p: HomePage): PageDef => ({ id: p.id, ...(p.name !== undefined ? { name: p.name } : {}), ...(p.icon !== undefined ? { icon: p.icon } : {}), kind: p.kind, ...(p.on === false ? { on: false } : {}) })

interface Held { app: string; role: string; embed: AppEmbed; page: string; active: boolean }

export function createHome(o: HomeOptions): Home {
  const rules = o.rules
  const sideways = landscapeOf(rules)
  let doc = sanitizeHome(o.doc, rules)
  let landscape = o.landscape === true
  let apps: Apps<any> | null = null
  let destroyed = false
  const listeners: { [T in HomeEventType]: Set<(e: never) => void> } = { doc: new Set(), commit: new Set(), tile: new Set(), view: new Set(), embeds: new Set() }
  const emit = <T extends HomeEventType>(type: T, e: HomeEvents[T]) => {
    for (const fn of [...listeners[type]]) { try { (fn as (e: HomeEvents[T]) => void)(e) } catch { /* a listener never breaks the home */ } }
  }

  const reused = isPages(o.pages)
  const pages: Pages = isPages(o.pages) ? o.pages : createPages({ ...(o.pages ?? {}), pages: doc.pages.map(defOf) })
  if (reused) pages.setPages(doc.pages.map(defOf))

  // ---- embeds
  const held = new Map<string, Held>()   // by embed key
  let appOffs: (() => void)[] = []
  let syncing = false
  let again = false
  let dirty = false   // an embed was made or stopped, or the registry changed, since the last `embeds` event

  const wanted = (): Map<string, { app: string; role: string; page: string }> => {
    const want = new Map<string, { app: string; role: string; page: string }>()
    const shown = new Set(pages.list.map((p) => p.id))
    for (const p of doc.pages) {
      if (!shown.has(p.id)) continue
      if (p.kind === 'app' && p.app) want.set(`page:${p.id}`, { app: p.app, role: 'page', page: p.id })
      else if (p.kind === 'grid' && p.backdrop) want.set(`backdrop:${p.id}`, { app: p.backdrop, role: 'backdrop', page: p.id })
    }
    return want
  }
  const stop = (key: string) => {
    const h = held.get(key)
    if (!h) return
    held.delete(key)
    dirty = true
    try { h.embed.stop() } catch { /* already gone */ }
  }
  const sync = () => {
    if (syncing) { again = true; return }
    syncing = true
    try {
      do {
        again = false
        const reg = apps
        if (!reg || destroyed) { for (const k of [...held.keys()]) stop(k); continue }
        const want = wanted()
        const running = new Set(reg.embeds().map((r) => r.run))
        for (const [key, h] of [...held]) {
          const w = want.get(key)
          // gone from the document, another application, or the run was dropped behind our back (the application was removed)
          if (!w || w.app !== h.app || w.role !== h.role || !running.has(h.embed.run)) stop(key)
        }
        const front = reg.front() !== null
        for (const [key, w] of want) {
          if (!held.has(key)) {
            if (!reg.get(w.app)) continue   // not registered yet: made when the list changes
            held.set(key, { app: w.app, role: w.role, page: w.page, embed: reg.embed(w.app, key, { role: w.role }), active: false })
            dirty = true
          }
          const h = held.get(key)!
          const on = !front && w.page === pages.current
          if (h.active !== on) { h.active = on; try { h.embed.setActive(on) } catch { /* ignored */ } }
        }
      } while (again)
    } finally { syncing = false }
    // told once, by the outermost call, when everything is in place
    if (dirty && !destroyed) { dirty = false; emit('embeds', { apps }) }
  }

  const plug = (reg: Apps<any> | null) => {
    for (const off of appOffs) off()
    appOffs = []
    for (const k of [...held.keys()]) stop(k)
    if (apps !== reg) dirty = true
    apps = reg
    if (!reused) pages.setApps(reg)   // the idle return of the pages we made waits while an application is in front; a `Pages` you give is yours to wire
    if (reg) appOffs = [reg.on('front', sync), reg.on('list', sync), reg.on('runs', sync)]
    sync()
  }

  // ---- the view
  let lastCurrent = pages.current
  const offs = [
    pages.on('change', () => {
      sync()
      if (pages.current !== lastCurrent) { lastCurrent = pages.current; emit('view', { current: pages.current, landscape }) }
    }),
  ]
  plug(o.apps ?? null)

  const pageNow = (id?: string): HomePage | undefined => {
    const want = id ?? pages.current
    return want === null || want === undefined ? undefined : doc.pages.find((p) => p.id === want)
  }

  const home: Home = {
    get rules() { return rules },
    get limits() { return landscape ? sideways : rules.limits },
    get doc() { return doc },
    setDoc(raw) {
      if (destroyed) return
      const next = sanitizeHome(raw, rules)
      if (sameHome(doc, next)) return
      const previous = doc
      doc = next
      pages.setPages(next.pages.map(defOf))
      sync()
      emit('doc', { doc, previous })
    },
    get pages() { return pages },
    get landscape() { return landscape },
    setLandscape(v) {
      if (destroyed || typeof v !== 'boolean' || v === landscape) return
      landscape = v
      emit('view', { current: pages.current, landscape })
    },
    tiles(page) {
      const p = pageNow(page)
      return p ? tilesInView(p, landscape, rules) : []
    },
    embedOf(page, role) {
      for (const h of held.values()) if (h.page === page && h.role === role) return h.embed
      return null
    },
    get apps() { return apps },
    setApps(reg) {
      if (destroyed) return
      plug(reg && typeof reg === 'object' ? reg : null)
    },
    activate(page, tile) {
      if (destroyed) return false
      const p = doc.pages.find((x) => x.id === page)
      const t = p ? tilesInView(p, landscape, rules).find((x) => x.id === tile) : undefined
      if (!p || !t) return false
      if (t.type === 'app') {
        if (!apps || !apps.get(t.ref)) return false
        void apps.open(t.ref).catch(() => undefined)
        return true
      }
      emit('tile', { page, tile: t })
      return true
    },
    propose(next) {
      if (destroyed) return
      emit('commit', { doc: sanitizeHome(next, rules) })
    },
    snapshot() { return { v: 1, doc, current: pages.current } },
    restore(s) {
      if (destroyed || !isRecord(s) || s.v !== 1) return
      if (isRecord(s.doc) || Array.isArray(s.doc)) home.setDoc(s.doc)
      if (typeof s.current === 'string') pages.go(s.current, 'restore')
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
      for (const off of appOffs) off()
      appOffs = []
      for (const k of [...held.keys()]) stop(k)
      for (const off of offs) off()
      if (!reused) pages.destroy()
      for (const set of Object.values(listeners)) set.clear()
      apps = null
    },
  }
  return home
}
