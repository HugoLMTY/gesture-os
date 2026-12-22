// Sends a window of a free page to another screen, through `gesture-os/handoff`, with structural types only: nothing here
// imports `gesture-os/handoff` at run time, so a host registers `spaceWindowView(space)` where a `HandoffView` is expected and the
// two layers stay independent. `connectSpaceHandoff` turns the grabs of the page into the drag of the spatial controller.
// No DOM, no timer, no clock; what comes from the network is read again. EXPERIMENTAL: see src/space/index.ts.
import type { Space, SpaceGrabState } from './core.ts'
import { finite, isRecord, layoutOf } from './model.ts'
import type { SpaceElement, SpaceWindow } from './model.ts'

/** The kind of the view: a screen that registers it receives any window whose application it knows. */
export const SPACE_WINDOW_KIND = 'space:window'

/** What travels: a window of a page, minus its place. */
export interface SpaceWindowContent {
  v: 1
  app: string
  /** The state of the application (`space.snapshot().states[id]`), absent when it gives none. */
  state?: unknown
  /** The size of the window in its page (px of the page), when it has one. */
  size?: { width: number; height: number }
  options?: Record<string, unknown>
}

export interface SpaceWindowViewOptions {
  /** The window to send: an id, or a function read at each `serialize`. Default: the one `aim` names, else the window of a `move` grab in progress, else the window in front. */
  id?: string | (() => string | null)
  /** Where to open a window received (a point of the view). Default: the page chooses, as `open` without `at`. Receives the content and the context of `hydrate`. */
  at?: (content: SpaceWindowContent, ctx: unknown) => { x: number; y: number } | undefined
  /** Refuses a window received (false: `hydrate` rejects and the source keeps its window). Default: accept all. */
  accept?: (content: SpaceWindowContent, ctx: unknown) => boolean
}

/** What `gesture-os/handoff` asks of a view (its `HandoffView`), minus the contexts this view does not need, plus `aim`. */
export interface SpaceWindowViewLike {
  kind: typeof SPACE_WINDOW_KIND
  /** A `SpaceWindowContent`. Throws when there is no window to send (the transfer then fails with `failed`). */
  serialize(): SpaceWindowContent
  /** Opens the window here, with the state, size and options; rejects (a short message) when it cannot be opened. */
  hydrate(content: unknown, ctx?: unknown): Promise<void>
  /** A fresh thumbnail of the window that would be sent (`space.captureThumbnail`), `null` when there is no window. */
  preview(): Promise<string | null> | null
  /** Closes the window `serialize` chose last. Never throws. */
  close(): void
  /** Names the window to send until `aim(null)` or the end of the transfer: what `connectSpaceHandoff` does at each grab. It wins over the `id` option's default but not over an explicit one. */
  aim(id: string | null): void
}

/** The part of `HandoffSpatial` that `connectSpaceHandoff` uses. */
export interface SpatialLike {
  start(at: { x: number; y: number }, opts?: { view?: object; mode?: 'move' | 'copy'; aim?: boolean }): boolean
  move(at: { x: number; y: number }, opts?: { mode?: 'move' | 'copy'; aim?: boolean }): void
  end(at?: { x: number; y: number }): Promise<unknown>
  cancel(): void
}

export interface SpaceHandoffOptions {
  /** The key the view is registered under (`handoff.register(key, spaceWindowView(space))`), given to `spatial.start`. When it is itself the view (`handoff.register(view, view)`), or when `windows` is given, the window grabbed is named to the view with `aim`, so the right window is sent and closed once the grab is over. */
  view: object
  /** The view to `aim`, when the key is not the view itself. */
  windows?: Pick<SpaceWindowViewLike, 'aim'>
  /** A point of the page's view → the point `spatial` expects. Default: the same. */
  toSpatial?: (p: { x: number; y: number }) => { x: number; y: number }
}

const MAX_APP = 64

function readContent(v: unknown): SpaceWindowContent | null {
  if (!isRecord(v) || v.v !== 1) return null
  if (typeof v.app !== 'string' || v.app.length < 1 || v.app.length > MAX_APP) return null
  const out: SpaceWindowContent = { v: 1, app: v.app }
  if (v.size !== undefined) {
    if (!isRecord(v.size) || !finite(v.size.width) || !finite(v.size.height) || v.size.width <= 0 || v.size.height <= 0) return null
    out.size = { width: v.size.width, height: v.size.height }
  }
  if (v.options !== undefined) {
    if (!isRecord(v.options)) return null
    out.options = v.options
  }
  if (v.state !== undefined) out.state = v.state
  return out
}

const windowOf = (space: Space, id: string): SpaceWindow | null => {
  const e: SpaceElement | undefined = layoutOf(space.page, space.profile.id).find((x) => x.id === id)
  return e && e.kind === 'window' ? e : null
}

/**
 * A handoff view for one window of a free page. Register it where a `HandoffView` is expected; a screen that registers it receives
 * the windows of the applications it knows (`space.open`), with their state, size and options (not their place: `at` says where).
 *
 * - `serialize` chooses the window (the `id` option; else the one `aim` names; else the one of a `move` grab in progress; else the one
 *   in front), keeps its id for `close`, and gives `{ v: 1, app, state?, size?, options? }`. No window: it throws.
 * - `hydrate` reads the content again, then `space.open`. When `open` answers `null` (unknown application, full page, a profile that
 *   does not edit, `accept` false) it rejects: the handoff then answers a failure and the source keeps its window.
 * - `close` closes the window `serialize` chose, even if another came in front since.
 */
export function spaceWindowView(space: Space, options: SpaceWindowViewOptions = {}): SpaceWindowViewLike {
  const o = isRecord(options) ? options : {}
  let aimed: string | null = null
  let kept: string | null = null

  const resolve = (): string | null => {
    let asked: string | null | undefined = typeof o.id === 'string' ? o.id : undefined
    if (typeof o.id === 'function') { try { asked = (o.id as () => string | null)() } catch { asked = null } }
    const candidates: (string | null | undefined)[] = [asked]
    if (asked === undefined) {
      candidates.length = 0
      candidates.push(aimed)
      for (const g of space.grabs()) if (g.kind === 'move') candidates.push(g.id)
      const front = [...layoutOf(space.page, space.profile.id)].reverse().find((e) => e.kind === 'window')
      candidates.push(front?.id)
    }
    for (const id of candidates) if (typeof id === 'string' && windowOf(space, id)) return id
    return null
  }

  return {
    kind: SPACE_WINDOW_KIND,
    serialize() {
      const id = resolve()
      const w = id === null ? null : windowOf(space, id)
      if (id === null || !w) throw new Error('no window to send')
      kept = id
      const content: SpaceWindowContent = { v: 1, app: w.app }
      const state = space.snapshot().states[id]
      if (state !== undefined) content.state = state
      if (finite(w.width) && finite(w.height) && w.width > 0 && w.height > 0) content.size = { width: w.width, height: w.height }
      if (w.options !== undefined) content.options = w.options
      return content
    },
    async hydrate(raw, ctx) {
      const content = readContent(raw)
      if (!content) throw new Error('not a window')
      let allowed = true
      if (typeof o.accept === 'function') { try { allowed = o.accept(content, ctx) === true } catch { allowed = false } }
      if (!allowed) throw new Error('window refused')
      let at: { x: number; y: number } | undefined
      if (typeof o.at === 'function') { try { at = o.at(content, ctx) } catch { at = undefined } }
      const opened = space.open(content.app, {
        ...(content.size ? { size: content.size } : {}),
        ...(content.options ? { options: content.options } : {}),
        ...(content.state !== undefined ? { state: content.state } : {}),
        ...(at && finite(at.x) && finite(at.y) ? { at: { x: at.x, y: at.y } } : {}),
      })
      if (opened === null) throw new Error('cannot open this window here')
    },
    preview() {
      const id = resolve()
      return id === null ? null : space.captureThumbnail(id)
    },
    close() {
      const id = kept
      kept = null
      if (id === null) return
      try { space.close(id) } catch { /* nothing to do */ }
    },
    aim(id) { aimed = typeof id === 'string' && id !== '' ? id : null },
  }
}

/**
 * Plugs the grabs of a page into the drag of a spatial controller, so that dragging a window to the edge of the screen sends it to the
 * neighbour. One `move` grab of a window is followed at a time (the first): `spatial.start` when it begins, `spatial.move` at each
 * point, `spatial.end` when it is dropped, `spatial.cancel` when it is cancelled. `resize`, `detach`, zones and controls do nothing.
 * Returns what undoes it (a drag in progress is cancelled).
 *
 * The page proposes its own `move` first (the window rests near the edge); if the transfer succeeds the view closes the window
 * (`close`), if it fails or no edge was aimed at the window stays where it was dropped. The window sent is the one grabbed, named to
 * the view with `aim` for the time of the transfer (see `SpaceHandoffOptions.windows`).
 *
 * A drop that changes nothing (a window already against the edge, dragged further) ends the grab with `dropped: false, cancelled: false`:
 * it is a drop, so the window is sent all the same; only a grab that ended without a drop (`cancelled`) cancels the transfer.
 */
export function connectSpaceHandoff(space: Space, spatial: SpatialLike, options: SpaceHandoffOptions): () => void {
  const noop = () => {}
  if (!space || !spatial || !isRecord(options) || typeof options.view !== 'object' || options.view === null) return noop
  const key = options.view
  const toSpatial = typeof options.toSpatial === 'function' ? options.toSpatial : (p: { x: number; y: number }) => p
  const target: { aim?: unknown } | null = isRecord(options.windows) ? options.windows : isRecord(key) ? key : null
  const aim = (id: string | null): void => { try { if (typeof target?.aim === 'function') (target.aim as (x: string | null) => void)(id) } catch { /* ignored */ } }
  const point = (p: { x: number; y: number }) => { try { const q = toSpatial({ x: p.x, y: p.y }); return finite(q?.x) && finite(q?.y) ? { x: q.x, y: q.y } : null } catch { return null } }

  let dead = false
  /** The grab followed, and the last point it gave. */
  let mine: { pointer: string; id: string; last: { x: number; y: number } } | null = null
  /** The pointers whose grab was refused by `spatial.start`: ignored until they end. */
  const ignored = new Set<string>()

  const isWindowMove = (g: SpaceGrabState): boolean => g.kind === 'move' && windowOf(space, g.id) !== null

  const onGrab = (e: { grabs: readonly SpaceGrabState[]; ended: readonly { id: string; pointer: string; kind: string; dropped: boolean; cancelled?: boolean }[] }): void => {
    if (dead) return
    for (const x of e.ended ?? []) {
      ignored.delete(x.pointer)
      if (!mine || mine.pointer !== x.pointer || mine.id !== x.id) continue
      const m = mine
      mine = null
      if (x.cancelled !== true) {
        let done: Promise<unknown>
        try { done = Promise.resolve(spatial.end(m.last)) } catch { done = Promise.resolve() }
        void done.catch(() => {}).then(() => aim(null))
      } else {
        try { spatial.cancel() } catch { /* ignored */ }
        aim(null)
      }
    }
    for (const g of e.grabs ?? []) {
      if (!isWindowMove(g) || ignored.has(g.pointer)) continue
      const p = point(g.point)
      if (!p) continue
      if (!mine) {
        aim(g.id)
        let ok = false
        try { ok = spatial.start(p, { view: key }) === true } catch { ok = false }
        if (ok) mine = { pointer: g.pointer, id: g.id, last: p }
        else { ignored.add(g.pointer); aim(null) }
      } else if (mine.pointer === g.pointer && mine.id === g.id) {
        // The event carries every grab: only a new point of the grab followed is a move.
        if (p.x === mine.last.x && p.y === mine.last.y) continue
        mine.last = p
        try { spatial.move(p) } catch { /* ignored */ }
      }
    }
  }

  const off = space.on('grab', onGrab)
  return () => {
    if (dead) return
    dead = true
    try { off() } catch { /* ignored */ }
    if (mine) { try { spatial.cancel() } catch { /* ignored */ } mine = null; aim(null) }
    ignored.clear()
  }
}
