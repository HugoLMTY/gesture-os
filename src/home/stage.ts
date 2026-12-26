// The default renderer of a home screen: the current page, its tiles placed on the grid, its applications attached. It
// writes what is needed to place things and `data-gos-*` attributes: the look is the page's CSS. Nothing happens at import
// time, and nothing throws.
import type { AppEmbed } from '../apps/core.ts'
import { DEFAULT_GRID } from '../grid/config.ts'
import { gridMetrics, tileBox } from '../grid/geometry.ts'
import { canonical } from './canonical.ts'
import type { Home } from './core.ts'
import type { HomePage, HomeTile } from './doc.ts'

export interface HomeStageOptions {
  /** Called once when a tile's element is made (again, with a new element, when its `type`, `ref` or `options` change): fill it. What it returns is called when the tile leaves. Default: the element's text is the tile's `ref`. */
  tile?: (el: HTMLElement, tile: HomeTile, page: string) => void | (() => void)
  /**
   * Called for a page whose kind the stage does not draw itself (anything but `grid` and `app`): fill its element. Called
   * again when the page's `data` changes, on the same element, after the cleanup and once the element is emptied.
   */
  page?: (el: HTMLElement, page: HomePage) => void | (() => void)
  /** Gap between tiles in px. Default 8, as the grid's. */
  gap?: number
  /** Default true: the stage tells the home its orientation from the host's box (`home.setLandscape(width >= height)`). */
  orientation?: boolean
  /** The window whose `ResizeObserver` and document are used. Default: the host's own. */
  window?: Window
}

export interface HomeStage {
  /** Undo: removes every element the stage made, detaches the applications, removes the listeners. */
  (): void
  pageEl(page: string): HTMLElement | undefined
  tileEl(page: string, tile: string): HTMLElement | undefined
}

type Observer = { observe(el: Element): void; unobserve(el: Element): void; disconnect(): void }
type ObserverClass = new (cb: (entries: { target: Element }[]) => void) => Observer

interface Tile_ { el: HTMLElement; made: string; cleanup: (() => void) | null; click: (e: Event) => void }
interface Embed_ { embed: AppEmbed; el: HTMLElement }
interface Page_ { el: HTMLElement; kind: string; data: string; cleanup: (() => void) | null; tiles: Map<string, Tile_>; embeds: Map<'page' | 'backdrop', Embed_> }

/** A click here is the control's own, not a click on the tile. */
const CONTROLS = 'button, a, input, select, textarea, label, [data-gos-no-drag]'

const fill = (el: HTMLElement) => {
  const s = el.style
  s.position = 'absolute'
  s.left = '0'
  s.top = '0'
  s.width = '100%'
  s.height = '100%'
}
const run = (fn: (() => void) | null) => { try { fn?.() } catch (err) { console.error(err) } }

/**
 * Draws `home` in `host`: one `section` per shown page, marked `data-gos-home-page="<id>"` and `data-gos-kind`, filling the
 * host; the current one has `data-gos-current`, the others are `hidden` and `inert`. The sections follow the order of the
 * pages: when the document moves one, its element is moved, not made again.
 *
 * On a `grid` page each tile is a `div[data-gos-home-tile="<id>"]` with `data-gos-type`, `data-gos-ref` and, when it is
 * the opened tile, `data-gos-opened`. A click on it calls `home.activate`, unless it is on a button, a link or a field
 * inside it. An element is filled once: it is made again when the tile's `type`, `ref` or `options` change.
 * A page `app` and a backdrop (`div[data-gos-home-backdrop]`, first child of its page) get the element their embed is
 * attached to: an application with a `mount` draws itself there, one without is yours to draw.
 *
 * The host is not styled: give it a size and a position (`position: relative`). No swipe (`attachPager` of
 * `gesture-os/pages`) and no editing: move and resize tiles with `createGrid` and `home.propose`, or use Mastok's `MHome`.
 * The home stays yours: the undo does not destroy it.
 */
export function createHomeStage(host: HTMLElement, home: Home, options: HomeStageOptions = {}): HomeStage {
  const win = options.window ?? (host?.ownerDocument?.defaultView as Window | null | undefined) ?? (globalThis as { window?: Window }).window
  const doc = host?.ownerDocument ?? win?.document
  const pages = new Map<string, Page_>()
  const api = {
    pageEl: (page: string) => pages.get(page)?.el,
    tileEl: (page: string, tile: string) => pages.get(page)?.tiles.get(tile)?.el,
  }
  if (!host || !doc || typeof doc.createElement !== 'function') return Object.assign(() => {}, api)
  const gap = typeof options.gap === 'number' && options.gap >= 0 ? options.gap : DEFAULT_GRID.gap
  let dead = false

  const watched = new Map<Element, () => void>()
  const RO = (win as { ResizeObserver?: ObserverClass } | undefined)?.ResizeObserver ?? (globalThis as { ResizeObserver?: ObserverClass }).ResizeObserver
  let observer: Observer | null = null
  if (typeof RO === 'function') {
    try { observer = new RO((entries) => { if (!dead) for (const e of entries) run(watched.get(e.target) ?? null) }) } catch { observer = null }
  }
  const watch = (el: Element, fn: () => void) => { watched.set(el, fn); try { observer?.observe(el) } catch { /* not observable */ } }
  const unwatch = (el: Element) => { watched.delete(el); try { observer?.unobserve(el) } catch { /* already gone */ } }
  const remove = (el: HTMLElement, from: HTMLElement) => { try { (el.parentNode ?? from).removeChild(el) } catch { /* removed by the page */ } }

  // ---- tiles
  const dropTile = (p: Page_, id: string, t: Tile_) => {
    p.tiles.delete(id)
    run(t.cleanup)
    try { t.el.removeEventListener('click', t.click) } catch { /* gone */ }
    remove(t.el, p.el)
  }
  const makeTile = (p: Page_, page: string, tile: HomeTile, made: string): Tile_ => {
    const el = doc.createElement('div') as HTMLElement
    const click = (e: Event) => {
      const target = e.target as (Element & { closest?: (s: string) => Element | null }) | null
      const control = target?.closest?.(CONTROLS)
      if (e.defaultPrevented || (control && control !== el && el.contains(control))) return
      home.activate(page, tile.id)
    }
    const t: Tile_ = { el, made, cleanup: null, click }
    p.tiles.set(tile.id, t)
    el.setAttribute('data-gos-home-tile', tile.id)
    el.setAttribute('data-gos-type', tile.type)
    el.setAttribute('data-gos-ref', tile.ref)
    el.addEventListener('click', click)
    p.el.appendChild(el)
    try {
      if (options.tile) {
        const undo = options.tile(el, tile, page)
        if (typeof undo === 'function') t.cleanup = undo
      } else el.textContent = tile.ref
    } catch (err) { console.error(err) }
    return t
  }
  const drawTiles = (id: string, p: Page_) => {
    const tiles = p.kind === 'grid' ? home.tiles(id) : []
    const made = new Map(tiles.map((t) => [t.id, canonical([t.type, t.ref, t.options])]))
    for (const [tid, t] of [...p.tiles]) if (made.get(tid) !== t.made) dropTile(p, tid, t)
    // a hidden page has no size: its tiles are placed when it is shown
    const width = p.el.clientWidth
    const height = p.el.clientHeight
    const metrics = width > 0 && height > 0 ? gridMetrics(width, height, home.limits, gap) : null
    const opened = home.opened
    for (const tile of tiles) {
      const t = p.tiles.get(tile.id) ?? makeTile(p, id, tile, made.get(tile.id)!)
      if (opened?.page === id && opened.tile.id === tile.id) t.el.setAttribute('data-gos-opened', '')
      else t.el.removeAttribute('data-gos-opened')
      if (!metrics) continue
      const box = tileBox(tile, metrics)
      const s = t.el.style
      s.position = 'absolute'
      s.left = '0'
      s.top = '0'
      s.width = `${box.width}px`
      s.height = `${box.height}px`
      s.transform = `translate(${box.x}px, ${box.y}px)`
    }
  }

  // ---- applications
  const dropEmbed = (p: Page_, role: 'page' | 'backdrop') => {
    const e = p.embeds.get(role)
    if (!e) return
    p.embeds.delete(role)
    unwatch(e.el)
    try { e.embed.attach(null) } catch { /* gone */ }
    remove(e.el, p.el)
  }
  const drawEmbed = (id: string, p: Page_, role: 'page' | 'backdrop') => {
    const embed = home.embedOf(id, role)
    const had = p.embeds.get(role)
    if (had?.embed === embed) return
    dropEmbed(p, role)
    if (!embed) return
    const el = doc.createElement('div') as HTMLElement
    el.setAttribute('data-gos-app', embed.run)
    if (role === 'backdrop') el.setAttribute('data-gos-home-backdrop', '')
    fill(el)
    p.embeds.set(role, { embed, el })
    if (role === 'backdrop') p.el.insertBefore(el, p.el.firstChild)
    else p.el.appendChild(el)
    try { embed.attach(el) } catch (err) { console.error(err) }
    watch(el, () => home.apps?.resize(embed.run))
  }

  // ---- pages
  const dropPage = (id: string, p: Page_) => {
    pages.delete(id)
    unwatch(p.el)
    for (const [tid, t] of [...p.tiles]) dropTile(p, tid, t)
    for (const role of [...p.embeds.keys()]) dropEmbed(p, role)
    run(p.cleanup)
    remove(p.el, host)
  }
  const fillPage = (p: Page_, page: HomePage) => {
    if (page.kind === 'grid' || page.kind === 'app') return
    try {
      const undo = options.page?.(p.el, page)
      if (typeof undo === 'function') p.cleanup = undo
    } catch (err) { console.error(err) }
  }
  // The data of a page of a declared type changed: what `page` drew is taken away and drawn again, in the same element.
  const refillPage = (p: Page_, page: HomePage, data: string) => {
    p.data = data
    run(p.cleanup)
    p.cleanup = null
    const kept = new Set<Element>([...p.embeds.values()].map((e) => e.el))
    // child nodes: the text too
    for (const child of Array.from((p.el.childNodes ?? p.el.children) as unknown as ArrayLike<Element>)) if (!kept.has(child)) remove(child as HTMLElement, p.el)
    fillPage(p, page)
  }
  const makePage = (page: HomePage): Page_ => {
    const el = doc.createElement('section') as HTMLElement
    const p: Page_ = { el, kind: page.kind, data: canonical(page.data), cleanup: null, tiles: new Map(), embeds: new Map() }
    pages.set(page.id, p)
    el.setAttribute('data-gos-home-page', page.id)
    el.setAttribute('data-gos-kind', page.kind)
    fill(el)
    host.appendChild(el)
    fillPage(p, page)
    watch(el, sync)
    return p
  }

  const pass = () => {
    const byId = new Map(home.doc.pages.map((p) => [p.id, p]))
    const shown = home.pages.list.map((d) => byId.get(d.id)).filter((p): p is HomePage => !!p)
    const kinds = new Map(shown.map((p) => [p.id, p.kind]))
    for (const [id, p] of [...pages]) if (kinds.get(id) !== p.kind) dropPage(id, p)
    for (const page of shown) {
      const p = pages.get(page.id) ?? makePage(page)
      const data = canonical(page.data)
      if (data !== p.data) refillPage(p, page, data)
      // shown or hidden first: the tiles are placed from the size the page has now
      if (page.id === home.pages.current) {
        p.el.setAttribute('data-gos-current', '')
        p.el.removeAttribute('hidden')
        p.el.removeAttribute('inert')
      } else {
        p.el.removeAttribute('data-gos-current')
        p.el.setAttribute('hidden', '')
        p.el.setAttribute('inert', '')
      }
      drawEmbed(page.id, p, 'page')
      drawEmbed(page.id, p, 'backdrop')
      drawTiles(page.id, p)
    }
    order(shown)
  }
  // The sections in the order of the pages: only one that comes too early is moved.
  const order = (shown: HomePage[]) => {
    const at = (el: Element) => Array.prototype.indexOf.call(host.children, el) as number
    for (let i = 1; i < shown.length; i++) {
      const before = pages.get(shown[i - 1]!.id)?.el
      const el = pages.get(shown[i]!.id)?.el
      if (!before || !el || at(before) < 0 || at(el) < 0 || at(el) > at(before)) continue
      host.insertBefore(el, host.children[at(before) + 1] ?? null)
    }
  }

  // A pass can change the home (an application that mounts, `setLandscape`): run it once more, without recursion.
  let busy = false
  let again = false
  const sync = () => {
    if (dead) return
    if (busy) { again = true; return }
    busy = true
    try { do { again = false; pass() } while (again && !dead) } catch (err) { console.error(err) } finally { busy = false }
  }

  const orient = () => {
    if (options.orientation === false) return
    const width = host.clientWidth
    const height = host.clientHeight
    if (width > 0 && height > 0) home.setLandscape(width >= height)
  }

  const offs = [home.on('change', sync), home.pages.on('change', sync), home.pages.on('list', sync)]
  watch(host, orient)
  run(orient)
  sync()

  const undo = () => {
    if (dead) return
    dead = true
    for (const off of offs) off()
    for (const [id, p] of [...pages]) dropPage(id, p)
    unwatch(host)
    try { observer?.disconnect() } catch { /* nothing to release */ }
    observer = null
  }
  return Object.assign(undo, api)
}
