// Spatial handoff: the person places their screens on a plan once; dragging the view towards an edge that has a
// neighbour lights it, the neighbour shows the card coming in at the right height, and a release (or a throw) sends the
// view there. This file is the model and the protocol: it draws nothing and has no DOM. The card's drag is fed by any
// input (`start` / `move` / `end`), the progress comes out as `aim` (source) and `incoming` (target).
import { CHANNEL_HANDOFF } from '../transport/types.ts'
import type { Envelope, Peer, Transport } from '../transport/types.ts'
import { approxSizeMm, neighbours as neighboursOf, opposite, place as placeIn, readArrangement, unplace as unplaceIn, emptyArrangement } from './arrangement.ts'
import type { Arrangement, Edge, Neighbour, NeighbourOptions, PlacedScreen } from './arrangement.ts'
import type { Handoff, HandoffMode, HandoffView, TransferResult } from './core.ts'
import { pairPlacement, validMm } from './pairing.ts'

export interface Aim {
  at: { x: number; y: number }
  edge: Edge | null
  /** 0..1 along that edge. */
  pos: number
  /** 0 outside the edge zone .. 1 at the edge. */
  progress: number
  target: { device: string; peer: string; name: string } | null
  mode: HandoffMode
  /** px/ms, smoothed. */
  velocity: { x: number; y: number }
}
export interface Incoming {
  id: string
  from: { peer: string; name: string }
  /** MY edge it comes through. */
  edge: Edge
  pos: number
  progress: number
  mode: HandoffMode
  kind: string
  /** A `data:image/` URL of at most 64 KB, or null. */
  image: string | null
}
export interface ScreenInfo {
  device: string; peer: string | null; name: string; placed: PlacedScreen | null; self: boolean
  /** The `desktop` key the screen announced (screens of one computer share it), or null. */
  desktop: string | null
}
/** One side of a pairing: the screen's device id, its peer id (this screen's own, for me) and its name. */
export interface PairParty { device: string; peer: string; name: string }
/** What a pairing gesture would change. `from` is the screen the drag left, `to` the one it entered. */
export interface PairingProposal {
  id: string
  from: PairParty
  to: PairParty
  /** The source's edge it left through. */
  edge: Edge
  /** The edge of `to` it came in through; not `opposite(edge)` when that screen is turned. */
  entryEdge: Edge
  /** Both screens as they would be placed (mm). */
  rects: Record<string, PlacedScreen>
  /** The device that was already placed and would move, or null. */
  moves: string | null
}
export type PairingEvent =
  | { phase: 'exit'; id: string; edge: Edge; pos: number }
  | (PairingProposal & { phase: 'proposed' | 'accepted' | 'declined' | 'expired' })
type CommandHost = { command(name: string, handler: (e: any) => boolean | void, opts?: object): () => void }
export type SpatialNeighbour = Neighbour & { peer: string | null; name: string }
export interface DropEvent { result: TransferResult | null; aim: Aim | null; velocity: { x: number; y: number } }
export interface ArrangementStore {
  load(): Arrangement | null | Promise<Arrangement | null>
  save(a: Arrangement): void | Promise<void>
}

export interface SpatialOptions {
  handoff: Handoff
  transport: Transport
  /** This screen's stable id (the app's: kept across reloads). */
  device: string
  /** The view host in CSS px; `at` of the drag is in the same coordinates (relative to the host). */
  size: () => { width: number; height: number }
  store?: ArrangementStore
  /**
   * Which screens an edge leads to (`neighbours` of the plan): `{ reach: 'direction' }` reaches every screen lying in
   * that direction, touching or not, where the default (`touch`) only reaches the ones whose edge is within `gap` mm.
   * With `direction` only the screens that are online count (an offline one would hide the screens behind it).
   */
  neighbours?: NeighbourOptions
  /** px from an edge where aiming starts. Default 72. */
  edgeZone?: number
  /** px/ms towards an edge that counts as a throw. Default 1.2. */
  flingSpeed?: number
  /** Default 30. */
  previewHz?: number
  /** This screen's size in mm, sent with a pairing. Default `approxSizeMm(size())`. */
  sizeMm?: () => { width: number; height: number }
  /** Same value for the windows of one computer (an id the app keeps, shared by one browser profile): see `trackWindowPlacement`. */
  desktop?: string
  /** A proposal is applied at once instead of asked. Default false. */
  autoAccept?: boolean
  /** ms after another screen's drag left through an edge during which an entry is its other half. Default 2500. */
  pairWindow?: number
  /** ms a proposal waits for an answer. Default 15000. */
  pairTtl?: number
  /** Where `handoff.throw` and `handoff.throwCopy` register; default `os` when it has `command` (as the handoff's own commands). */
  commands?: CommandHost
  os?: object
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

export interface SpatialEvents {
  arrangement: Arrangement
  screens: ScreenInfo[]
  aim: Aim | null
  incoming: Incoming | null
  drop: DropEvent
  pairing: PairingEvent
  destroy: null
}

export interface HandoffSpatial {
  arrangement(): Arrangement
  setArrangement(a: Arrangement): void
  place(rect: PlacedScreen, device?: string): void
  unplace(device?: string): void
  screens(): ScreenInfo[]
  neighbours(): SpatialNeighbour[]
  /**
   * `aim: false` (also on `move`): at this position the card is over something of the app's that takes the drop (a chip,
   * a bar that lists the screens), so no edge is aimed at there, however near: the `aim` has no edge, the neighbour stops
   * seeing the card come, and a release there sends nothing through an edge (no throw, no pairing exit). It holds for
   * that position only: the next `move` without it aims again.
   */
  start(at: { x: number; y: number }, opts?: { view?: object; mode?: HandoffMode; aim?: boolean }): boolean
  move(at: { x: number; y: number }, opts?: { mode?: HandoffMode; aim?: boolean }): void
  end(at?: { x: number; y: number }): Promise<TransferResult | null>
  cancel(): void
  readonly aim: Aim | null
  /** The `desktop` option, or null. */
  readonly desktop: string | null
  /** The proposal waiting for an answer, or null. */
  readonly pairing: PairingProposal | null
  /** The pointer came in through `edge` of this screen at `pos` (0..1): the other half of a pairing gesture. False when no screen's drag left recently (nothing is sent). */
  entered(e: { edge: Edge; pos: number }): boolean
  /** Applies the proposal (through the plan, so it is saved and synced) and tells the other screen. False when `id` is not the current one. */
  acceptPairing(id: string): boolean
  declinePairing(id: string): boolean
  /**
   * Sends the view to the online neighbour across `edge` as a drag release would. False when nothing was offered: no
   * neighbour there, a drag is on, or the send was refused at once. A later failure is reported by the `drop` event.
   */
  throwTo(edge: Edge, opts?: { pos?: number; mode?: HandoffMode; view?: object }): boolean
  on<K extends keyof SpatialEvents>(type: K, fn: (e: SpatialEvents[K]) => void): () => void
  destroy(): void
}

export const MAX_PREVIEW_IMAGE = 64 * 1024
const INCOMING_TTL = 2000
const SMOOTH_MS = 60                      // time constant of the velocity smoothing
const IMAGE_URL = /^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml)[;,]/i
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n)
const isEdge = (v: unknown): v is Edge => v === 'left' || v === 'right' || v === 'top' || v === 'bottom'
const isEmpty = (a: Arrangement) => Object.keys(a.screens).length === 0
const canonical = (a: Arrangement) => JSON.stringify([a.t, Object.keys(a.screens).sort().map((k) => [k, a.screens[k].x, a.screens[k].y, a.screens[k].width, a.screens[k].height])])
/** Last change wins; a tie goes to the larger text so every screen converges on the same plan (an empty plan always loses). */
const newer = (a: Arrangement, b: Arrangement): boolean => {
  if (a.t !== b.t) return a.t > b.t
  if (isEmpty(a) !== isEmpty(b)) return isEmpty(b)
  return canonical(a) > canonical(b)
}
const validSize = (v: unknown): v is { width: number; height: number } => {
  const s = v as { width?: unknown; height?: unknown } | null
  return typeof s === 'object' && s !== null && typeof s.width === 'number' && typeof s.height === 'number' && s.width > 0 && s.height > 0 && s.width <= 20000 && s.height <= 20000
}
const toward = (e: Edge, v: { x: number; y: number }) => (e === 'right' ? v.x : e === 'left' ? -v.x : e === 'bottom' ? v.y : -v.y)

interface Drag {
  id: string; key: object | undefined; kind: string; mode: HandoffMode
  last: { x: number; y: number }; lastT: number; v: { x: number; y: number }
  n: Neighbour | null; aim: Aim
  /** The last position was given with `aim: false`: no edge is aimed at there. */
  off: boolean
  image: string | null; imageSent: Set<string>
  previewPeer: string | null; lastSend: number; pending: { to: string; body: Record<string, unknown> } | null; timer: unknown
}

export function createHandoffSpatial(o: SpatialOptions): HandoffSpatial {
  const { handoff, transport: tr, device } = o
  const edgeZone = o.edgeZone !== undefined && o.edgeZone > 0 ? o.edgeZone : 72
  const flingSpeed = o.flingSpeed ?? 1.2
  const interval = 1000 / (o.previewHz !== undefined && o.previewHz > 0 ? o.previewHz : 30)
  const now = o.now ?? (() => Date.now())
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const listeners = new Map<keyof SpatialEvents, Set<(e: never) => void>>()
  const unsubs: (() => void)[] = []
  const devices = new Map<string, string>()               // online peer id -> its device id (own peers only)
  const announced = new Set<string>()                     // peers that got our device id
  const synced = new Set<string>()                        // own peers that got our plan
  const desktops = new Map<string, string>()              // own peer id -> the desktop key it announced
  const pairWindow = o.pairWindow !== undefined && o.pairWindow > 0 ? o.pairWindow : 2500
  const pairTtl = o.pairTtl !== undefined && o.pairTtl > 0 ? o.pairTtl : 15000
  const desktop = typeof o.desktop === 'string' && o.desktop !== '' && o.desktop.length <= 128 ? o.desktop : null
  interface Exit { id: string; edge: Edge; pos: number; size: { width: number; height: number }; mm: { width: number; height: number } | null; at: number; claimed: boolean }
  const exits = new Map<string, Exit>()                   // exits other screens told us, by peer (the latest of each); `at` = OUR clock
  const myExits = new Map<string, Exit>()                 // exits we sent, by id, until an entry claims one or the window passes
  let proposal: { value: PairingProposal; peer: string; timer: unknown } | null = null
  let arr: Arrangement = emptyArrangement()
  let drag: Drag | null = null
  let inc: { value: Incoming; timer: unknown } | null = null
  let lastScreens = ''
  let counter = 0
  let destroyed = false

  const emit = <K extends keyof SpatialEvents>(type: K, e: SpatialEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: SpatialEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }
  const peerOf = (id: string): Peer | undefined => tr.peers().find((p) => p.id === id)
  const own = () => tr.peers().filter((p) => p.kind === 'own')
  const send = (type: string, to: string, body: unknown) => { tr.send({ channel: CHANNEL_HANDOFF, type, to, body }) }
  const deviceBody = () => (desktop === null ? { device } : { device, desktop })
  const peerOfDevice = (d: string): Peer | undefined => tr.peers().find((p) => devices.get(p.id) === d)

  // ---- screens ----
  const screens = (): ScreenInfo[] => {
    const out: ScreenInfo[] = [{ device, peer: null, name: tr.self.name, placed: arr.screens[device] ?? null, self: true, desktop }]
    const seen = new Set([device])
    for (const p of tr.peers()) {
      const d = devices.get(p.id)
      if (d === undefined || seen.has(d)) continue
      seen.add(d)
      out.push({ device: d, peer: p.id, name: p.name, placed: arr.screens[d] ?? null, self: false, desktop: desktops.get(p.id) ?? null })
    }
    for (const d of Object.keys(arr.screens)) if (!seen.has(d)) out.push({ device: d, peer: null, name: d, placed: arr.screens[d], self: false, desktop: null })
    return out
  }
  // With `reach: 'direction'` a placed screen that is offline would hide the screens behind it: the plan is read
  // without the screens that are not there now (so `neighbours()` then never has `peer: null`).
  const planNow = (): Arrangement => {
    if (o.neighbours?.reach !== 'direction') return arr
    const here: Record<string, PlacedScreen> = {}
    for (const d of Object.keys(arr.screens)) if (d === device || peerOfDevice(d)) here[d] = arr.screens[d]
    return { v: 1, t: arr.t, screens: here }
  }
  const neighbours = (): SpatialNeighbour[] => neighboursOf(planNow(), device, o.neighbours).map((n) => {
    const p = peerOfDevice(n.device)
    return { ...n, peer: p ? p.id : null, name: p ? p.name : n.device }
  })
  const screensChanged = () => {
    const list = screens()
    const key = JSON.stringify(list)
    if (key === lastScreens) return
    lastScreens = key
    emit('screens', list)
  }

  // ---- the plan ----
  const broadcastPlan = () => { for (const p of own()) { synced.add(p.id); send('arrange', p.id, { arrangement: arr }) } }
  const adopt = (a: Arrangement, save: boolean, broadcast: boolean) => {
    arr = a
    if (save && o.store) { try { void Promise.resolve(o.store.save(a)).catch((err) => console.error(err)) } catch (err) { console.error(err) } }
    emit('arrangement', a)
    screensChanged()
    if (broadcast) broadcastPlan()
  }
  const setArrangement = (a: Arrangement) => {
    if (destroyed) return
    const clean = readArrangement(a)
    if (!clean) return
    if (!newer(clean, arr)) clean.t = Math.max(now(), arr.t + 1)       // a local change always wins locally
    adopt(clean, true, true)
  }

  // ---- aiming ----
  const newId = () => `${tr.self.id.slice(0, 8)}-${now().toString(36)}-d${(counter++).toString(36)}`
  const hostSize = () => {
    try { const s = o.size(); if (s && s.width > 0 && s.height > 0) return s } catch (err) { console.error(err) }
    return null
  }
  const compute = (at: { x: number; y: number }, mode: HandoffMode, v: { x: number; y: number }): { aim: Aim; n: Neighbour | null } => {
    const none: Aim = { at: { ...at }, edge: null, pos: 0, progress: 0, target: null, mode, velocity: { ...v } }
    const s = hostSize()
    if (!s) return { aim: none, n: null }
    const dist: Record<Edge, number> = { left: at.x, right: s.width - at.x, top: at.y, bottom: s.height - at.y }
    const online = neighbours().filter((n) => n.peer !== null)
    const order = (Object.keys(dist) as Edge[]).filter((e) => dist[e] <= edgeZone).sort((a, b) => dist[a] - dist[b])
    for (const edge of order) {
      const pos = clamp01(edge === 'left' || edge === 'right' ? at.y / s.height : at.x / s.width)
      const n = online.find((m) => m.edge === edge && pos >= m.from && pos <= m.to)
      if (!n) continue
      const progress = clamp01(1 - Math.max(dist[edge], 0) / edgeZone)
      return { aim: { ...none, edge, pos, progress, target: { device: n.device, peer: n.peer as string, name: n.name } }, n }
    }
    return { aim: none, n: null }
  }

  // ---- live preview, source side ----
  const flush = (d: Drag) => {
    if (d.timer !== undefined) { clearTimer(d.timer); d.timer = undefined }
    const p = d.pending
    if (!p) return
    d.pending = null
    d.lastSend = now()
    d.previewPeer = p.to
    const body = { ...p.body }
    if (d.image !== null && !d.imageSent.has(p.to)) { body.image = d.image; d.imageSent.add(p.to) }
    send('preview', p.to, body)
  }
  const endPreview = (d: Drag, reason: 'left' | 'cancel' | 'drop') => {
    if (d.timer !== undefined) { clearTimer(d.timer); d.timer = undefined }
    d.pending = null
    if (d.previewPeer === null) return
    send('preview-end', d.previewPeer, { id: d.id, reason })
    d.imageSent.delete(d.previewPeer)                 // its card is gone: coming back sends the image again
    d.previewPeer = null
    d.lastSend = -Infinity
  }
  const queuePreview = (d: Drag) => {
    const { aim, n } = d
    const peer = aim.target?.peer ?? null
    if (d.previewPeer !== null && d.previewPeer !== peer) endPreview(d, 'left')
    if (!peer || !n || aim.edge === null) { d.pending = null; if (d.timer !== undefined) { clearTimer(d.timer); d.timer = undefined } return }
    d.pending = { to: peer, body: { id: d.id, edge: opposite(aim.edge), pos: n.map(aim.pos), progress: aim.progress, mode: aim.mode, kind: d.kind } }
    const wait = d.lastSend + interval - now()
    if (wait <= 0) flush(d)
    else if (d.timer === undefined) d.timer = setTimer(() => { d.timer = undefined; flush(d) }, wait)
  }

  /** `aimOn`: false, no edge is aimed at for this position; true, edges are; undefined keeps what the last position said. */
  const track = (d: Drag, at: { x: number; y: number }, mode?: HandoffMode, aimOn?: boolean) => {
    const t = now()
    const dt = t - d.lastT
    if (dt > 0) {
      const a = 1 - Math.exp(-dt / SMOOTH_MS)
      d.v = { x: d.v.x + ((at.x - d.last.x) / dt - d.v.x) * a, y: d.v.y + ((at.y - d.last.y) / dt - d.v.y) * a }
      d.lastT = t
    }
    d.last = { x: at.x, y: at.y }
    if (mode === 'move' || mode === 'copy') d.mode = mode
    if (aimOn !== undefined) d.off = !aimOn
    const c = aimNow(d)
    d.aim = c.aim; d.n = c.n
  }
  const aimNow = (d: Drag): { aim: Aim; n: Neighbour | null } =>
    d.off ? { aim: { at: { ...d.last }, edge: null, pos: 0, progress: 0, target: null, mode: d.mode, velocity: { ...d.v } }, n: null } : compute(d.last, d.mode, d.v)

  const api: HandoffSpatial = {
    arrangement: () => arr,
    setArrangement,
    place: (rect, d = device) => setArrangement(placeIn(arr, d, rect, now())),
    unplace: (d = device) => setArrangement(unplaceIn(arr, d, now())),
    screens,
    neighbours,
    get aim() { return drag ? drag.aim : null },
    get desktop() { return desktop },
    get pairing() { return proposal ? proposal.value : null },
    entered, acceptPairing, declinePairing, throwTo,

    start(at, opts = {}) {
      if (destroyed || drag) return false
      const view: HandoffView | null = handoff.view(opts.view)
      if (!view || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return false
      const mode: HandoffMode = opts.mode === 'copy' ? 'copy' : 'move'
      const d: Drag = {
        id: newId(), key: opts.view, kind: view.kind, mode,
        last: { x: at.x, y: at.y }, lastT: now(), v: { x: 0, y: 0 }, n: null,
        aim: { at: { x: at.x, y: at.y }, edge: null, pos: 0, progress: 0, target: null, mode, velocity: { x: 0, y: 0 } },
        off: false,
        image: null, imageSent: new Set(), previewPeer: null, lastSend: -Infinity, pending: null, timer: undefined,
      }
      drag = d
      if (view.preview) {                                   // asked once; the drag never waits for it
        let r: unknown
        try { r = view.preview() } catch (err) { console.error(err) }
        void Promise.resolve(r).then((img) => {
          if (drag !== d || typeof img !== 'string' || img === '' || img.length > MAX_PREVIEW_IMAGE) return
          d.image = img
          // The target already has the card: send the image now, a resting pointer would never send another preview.
          if (d.previewPeer !== null) queuePreview(d)
        }, (err) => console.error(err))
      }
      track(d, at, undefined, opts.aim !== false)
      queuePreview(d)
      emit('aim', d.aim)
      return true
    },
    move(at, opts = {}) {
      const d = drag
      if (!d || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return
      track(d, at, opts.mode, opts.aim !== false)
      queuePreview(d)
      emit('aim', d.aim)
    },
    async end(at) {
      const d = drag
      if (!d) return null
      if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) track(d, at)
      const idle = now() - d.lastT                           // a pointer that rested before the release is not throwing
      if (idle > 0) { const k = Math.exp(-idle / SMOOTH_MS); d.v = { x: d.v.x * k, y: d.v.y * k } }
      let aim: Aim = { ...aimNow(d).aim }
      let pick: { aim: Aim; n: Neighbour } | null = null
      const cur = d.n && aim.edge ? { aim, n: d.n } : null
      if (cur && cur.aim.edge && (cur.aim.progress >= 0.5 || toward(cur.aim.edge, d.v) >= flingSpeed)) pick = cur
      if (!pick && !d.off) pick = thrown(d)                 // released over something that takes the drop: not a throw
      drag = null
      endPreview(d, 'drop')
      if (!pick && !d.off) { const x = exitOf(d); if (x && !neighboursOf(arr, device, o.neighbours).some((m) => m.edge === x.edge && x.pos >= m.from && x.pos <= m.to)) sendExit(x.edge, x.pos) }   // a placed neighbour, even offline, is not a stranger
      let result: TransferResult | null = null
      if (pick && pick.aim.edge && pick.aim.target) {
        aim = pick.aim
        const via = { edge: opposite(pick.aim.edge), pos: pick.n.map(pick.aim.pos) }
        result = await handoff.send(pick.aim.target.peer, d.key === undefined ? { mode: d.mode, via, id: d.id } : { mode: d.mode, view: d.key, via, id: d.id })
      }
      emit('aim', null)
      emit('drop', { result, aim, velocity: { ...d.v } })
      return result
    },
    cancel() {
      const d = drag
      if (!d) return
      drag = null
      endPreview(d, 'cancel')
      emit('aim', null)
    },
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      api.cancel()
      emit('destroy', null)
      destroyed = true
      if (proposal) { clearTimer(proposal.timer); proposal = null }
      exits.clear(); myExits.clear(); desktops.clear()
      if (inc) { clearTimer(inc.timer); inc = null }
      for (const u of unsubs) { try { u() } catch (err) { console.error(err) } }
      unsubs.length = 0
      listeners.clear(); devices.clear(); announced.clear(); synced.clear()
    },
  }

  /** Where a drag leaves the view: the edge it rests close to (past half the zone), else where a throw's line lands. */
  function exitOf(d: Drag): { edge: Edge; pos: number } | null {
    const s = hostSize()
    if (!s) return null
    const at = d.last
    const dist: Record<Edge, number> = { left: at.x, right: s.width - at.x, top: at.y, bottom: s.height - at.y }
    const near = (Object.keys(dist) as Edge[]).filter((e) => dist[e] <= edgeZone / 2).sort((p, q) => dist[p] - dist[q])[0]
    if (near) return { edge: near, pos: clamp01(near === 'left' || near === 'right' ? at.y / s.height : at.x / s.width) }
    return throwLine(d)
  }
  /** The line of a throw from outside the edge zone: the edge it points to and where it would land (0..1), or null when too slow or it misses. */
  function throwLine(d: Drag): { edge: Edge; pos: number } | null {
    const s = hostSize()
    if (!s) return null
    const { x: vx, y: vy } = d.v
    const edge: Edge = Math.abs(vx) >= Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'bottom' : 'top')
    const speed = toward(edge, d.v)
    if (speed < flingSpeed) return null
    const at = d.last
    const horizontal = edge === 'left' || edge === 'right'
    const dist = Math.max(0, edge === 'left' ? at.x : edge === 'right' ? s.width - at.x : edge === 'top' ? at.y : s.height - at.y)
    const t = dist / speed
    const along = horizontal ? (at.y + vy * t) / s.height : (at.x + vx * t) / s.width
    return along < 0 || along > 1 ? null : { edge, pos: along }
  }
  function thrown(d: Drag): { aim: Aim; n: Neighbour } | null {
    const line = throwLine(d)
    if (!line) return null
    const { edge, pos: along } = line
    const n = neighbours().find((m) => m.peer !== null && m.edge === edge && along >= m.from && along <= m.to)
    if (!n) return null
    const aim: Aim = { at: { ...d.last }, edge, pos: along, progress: 1, target: { device: n.device, peer: n.peer as string, name: n.name }, mode: d.mode, velocity: { ...d.v } }
    return { aim, n }
  }

  // ---- throwing without a drag (a command, a hand) ----
  function throwTo(edge: Edge, opts: { pos?: number; mode?: HandoffMode; view?: object } = {}): boolean {
    if (destroyed || drag || !isEdge(edge)) return false
    const key = typeof opts.view === 'object' && opts.view !== null ? opts.view : undefined
    if (!handoff.view(key)) return false
    const pos = typeof opts.pos === 'number' && Number.isFinite(opts.pos) ? clamp01(opts.pos) : 0.5
    const mode: HandoffMode = opts.mode === 'copy' ? 'copy' : 'move'
    const n = neighbours().find((m) => m.peer !== null && m.edge === edge && pos >= m.from && pos <= m.to)
    if (!n) return false
    const s = hostSize()
    const at = s ? { x: edge === 'left' ? 0 : edge === 'right' ? s.width : pos * s.width, y: edge === 'top' ? 0 : edge === 'bottom' ? s.height : pos * s.height } : { x: 0, y: 0 }
    const aim: Aim = { at, edge, pos, progress: 1, target: { device: n.device, peer: n.peer as string, name: n.name }, mode, velocity: { x: 0, y: 0 } }
    const via = { edge: opposite(edge), pos: n.map(pos) }
    // What can be refused at once (a kind the neighbour does not take, a view already on its way) is refused inside `send`,
    // before any `offering`: then nothing was thrown, so nothing is announced and the answer is false.
    const id = newId()
    let started = false
    const off = handoff.on('transfer', (e) => { if (e.id === id && e.phase === 'offering') { started = true; emit('aim', aim) } })
    const sent = handoff.send(aim.target!.peer, key === undefined ? { mode, via, id } : { mode, view: key, via, id })
    off()
    if (!started) return false
    void sent.then((result) => {
      if (destroyed) return
      emit('aim', null)
      emit('drop', { result, aim, velocity: { x: 0, y: 0 } })
    })
    return true
  }
  const cmds: CommandHost | undefined = o.commands ?? (o.os && typeof (o.os as { command?: unknown }).command === 'function' ? (o.os as CommandHost) : undefined)
  if (cmds) {
    const run = (e: { args?: Record<string, unknown> }, forced: HandoffMode | undefined, fixed?: Edge): boolean => {
      const a = e?.args ?? {}
      // `direction` is what a hand flick reports ('left' | 'right'), so a bare trigger binding needs no arguments
      const edge = fixed ?? (isEdge(a.edge) ? a.edge : isEdge(a.direction) ? a.direction : null)
      if (!edge) return false
      return throwTo(edge, { pos: typeof a.pos === 'number' ? a.pos : undefined, mode: forced ?? (a.mode === 'copy' ? 'copy' : 'move'), view: a.view as object | undefined })
    }
    unsubs.push(cmds.command('handoff.throw', (e) => run(e, undefined)))
    unsubs.push(cmds.command('handoff.throwCopy', (e) => run(e, 'copy')))
    for (const [edge, name] of [['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']] as const) {
      unsubs.push(cmds.command(`handoff.throw${name}`, (e) => run(e, undefined, edge)))
      unsubs.push(cmds.command(`handoff.throwCopy${name}`, (e) => run(e, 'copy', edge)))
    }
  }

  // ---- the target side of a preview ----
  const setIncoming = (v: Incoming | null) => {
    if (inc) { clearTimer(inc.timer); inc = null }
    if (v) {
      const value = v
      inc = { value, timer: setTimer(() => { inc = null; emit('incoming', null) }, INCOMING_TTL) }
    }
    emit('incoming', v ? { ...v } : null)
  }
  const onPreview = (from: Peer, body: Record<string, unknown>) => {
    const { id, edge, pos, progress, mode, kind, image } = body
    if (typeof id !== 'string' || id === '' || id.length > 128 || !isEdge(edge) || typeof pos !== 'number' || !Number.isFinite(pos)
      || typeof progress !== 'number' || !Number.isFinite(progress) || (mode !== 'move' && mode !== 'copy')
      || typeof kind !== 'string' || kind === '' || kind.length > 128) return
    // The image comes once per drag: later previews of the same card keep it.
    const sent = typeof image === 'string' && image.length <= MAX_PREVIEW_IMAGE && IMAGE_URL.test(image) ? image : null
    const img = sent ?? (inc && inc.value.id === id && inc.value.from.peer === from.id ? inc.value.image : null)
    setIncoming({ id, from: { peer: from.id, name: from.name }, edge, pos: clamp01(pos), progress: clamp01(progress), mode, kind, image: img })
  }
  const onPreviewEnd = (from: Peer, body: Record<string, unknown>) => {
    if (inc && typeof body.id === 'string' && inc.value.id === body.id && inc.value.from.peer === from.id) setIncoming(null)
  }

  // ---- pairing: a drag that left one screen and came in at another ----
  const sizeNow = (): { size: { width: number; height: number }; mm: { width: number; height: number } } | null => {
    const s = hostSize()
    if (!s) return null
    let mm: { width: number; height: number } | undefined
    try { const m = o.sizeMm ? o.sizeMm() : undefined; if (validMm(m)) mm = { width: m.width, height: m.height } } catch (err) { console.error(err) }
    return { size: { width: s.width, height: s.height }, mm: mm ?? approxSizeMm(s.width, s.height) }
  }
  const readPos = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : null)
  const readId = (v: unknown) => (typeof v === 'string' && v !== '' && v.length <= 128 ? v : null)
  /** The sizes of a message: CSS px (needed) and mm (optional, else derived). */
  const readSizes = (body: Record<string, unknown>) => {
    if (!validSize(body.size)) return null
    const size = { width: body.size.width, height: body.size.height }
    return { size, mm: validMm(body.mm) ? { width: body.mm.width, height: body.mm.height } : approxSizeMm(size.width, size.height) }
  }
  const pruneExits = () => {
    const t = now()
    for (const [k, e] of exits) if (t - e.at > pairWindow) exits.delete(k)
    for (const [k, e] of myExits) if (t - e.at > pairWindow + 1000) myExits.delete(k)
  }

  /** Source: the drag was released or thrown through an edge that has no neighbour here. */
  function sendExit(edge: Edge, pos: number) {
    const peers = own()
    const sz = sizeNow()
    if (!peers.length || !sz) return
    pruneExits()
    const e: Exit = { id: newId(), edge, pos, size: sz.size, mm: sz.mm, at: now(), claimed: false }
    myExits.set(e.id, e)
    while (myExits.size > 4) myExits.delete(myExits.keys().next().value as string)
    for (const p of peers) send('exit', p.id, { id: e.id, edge, pos, t: e.at, size: sz.size, mm: sz.mm })
    emit('pairing', { phase: 'exit', id: e.id, edge, pos })
  }
  const onExit = (from: Peer, body: Record<string, unknown>) => {
    const id = readId(body.id), pos = readPos(body.pos), sz = readSizes(body)
    if (from.kind !== 'own' || !id || pos === null || !isEdge(body.edge) || !sz) return
    exits.delete(from.id)
    if (exits.size >= 32) exits.delete(exits.keys().next().value as string)
    exits.set(from.id, { id, edge: body.edge, pos, size: sz.size, mm: sz.mm, at: now(), claimed: false })   // our clock: theirs may differ
  }
  /** Target: a pointer came in; the most recent unclaimed exit within the window is the other half. */
  function entered(e: { edge: Edge; pos: number }): boolean {
    if (destroyed || !e || !isEdge(e.edge) || drag) return false
    const pos = readPos(e.pos), sz = sizeNow()
    if (pos === null || !sz) return false
    pruneExits()
    let best: [string, Exit] | null = null
    for (const [peer, x] of exits) if (!x.claimed && peerOf(peer)?.kind === 'own' && (!best || x.at > best[1].at)) best = [peer, x]
    if (!best) return false
    best[1].claimed = true
    send('entry', best[0], { id: best[1].id, edge: e.edge, pos, size: sz.size, mm: sz.mm })
    return true
  }
  const partyOf = (peer: Peer, dev: string): PairParty => ({ device: dev, peer: peer.id, name: peer.name })
  const selfParty = (): PairParty => ({ device, peer: tr.self.id, name: tr.self.name })
  /** Source: the other half arrived; compute the proposal and show it on both screens. */
  const onEntry = (from: Peer, body: Record<string, unknown>) => {
    const id = readId(body.id), pos = readPos(body.pos), sz = readSizes(body)
    const x = id ? myExits.get(id) : undefined
    const other = devices.get(from.id)
    if (from.kind !== 'own' || !x || x.claimed || pos === null || !isEdge(body.edge) || !sz || other === undefined || other === device) return
    if (now() - x.at > pairWindow + 1000) { myExits.delete(x.id); return }
    const mine = sizeNow()
    const placed = pairPlacement(arr, {
      from: { device, edge: x.edge, pos: x.pos, mm: x.mm ?? (mine ? mine.mm : approxSizeMm(x.size.width, x.size.height)) },
      to: { device: other, edge: body.edge, pos, mm: sz.mm },
    })
    if (!placed.rects[device] || !placed.rects[other]) return
    x.claimed = true
    const value: PairingProposal = { id: x.id, from: selfParty(), to: partyOf(from, other), edge: x.edge, entryEdge: body.edge, rects: placed.rects, moves: placed.moves }
    propose(value, from.id, () => send('pair', from.id, { id: value.id, from: value.from, to: value.to, edge: value.edge, entryEdge: value.entryEdge, rects: value.rects, moves: value.moves }))
  }
  const onPair = (from: Peer, body: Record<string, unknown>) => {
    const id = readId(body.id)
    const f = isRecord(body.from) ? body.from : null, t = isRecord(body.to) ? body.to : null
    if (from.kind !== 'own' || !id || !f || !t || !isEdge(body.edge) || !isEdge(body.entryEdge)) return
    const fd = readId(f.device), td = readId(t.device)
    if (!fd || !td || fd === td || fd === '__proto__' || td === '__proto__' || f.peer !== from.id || t.peer !== tr.self.id || td !== device) return
    if (devices.has(from.id) && devices.get(from.id) !== fd) return
    const plan = readArrangement({ v: 1, t: 0, screens: body.rects })
    if (!plan || Object.keys(plan.screens).length !== 2 || !plan.screens[fd] || !plan.screens[td]) return
    const moves = body.moves === null || body.moves === undefined ? null : body.moves
    if (moves !== null && moves !== fd && moves !== td) return
    propose({ id, from: partyOf(from, fd), to: selfParty(), edge: body.edge, entryEdge: body.entryEdge, rects: plan.screens, moves }, from.id)
  }
  // A screen says its own event before it sends the message that raises the same one on the other: a link that delivers
  // at once then gives the same order as one that takes time. `tell` sends the proposal; an answer given while this
  // screen is still saying `proposed` (a listener, `autoAccept`) is sent after it.
  let heldAnswers: (() => void)[] | null = null
  const answer = (peer: string, id: string, value: 'accepted' | 'declined') => {
    const go = () => send('pair-answer', peer, { id, answer: value })
    if (heldAnswers) heldAnswers.push(go); else go()
  }
  const propose = (value: PairingProposal, peer: string, tell?: () => void) => {
    if (proposal) endProposal('expired')                   // a newer one replaces it
    proposal = { value, peer, timer: setTimer(() => { proposal = null; emit('pairing', { ...value, phase: 'expired' }) }, pairTtl) }
    heldAnswers = tell ? [] : null
    emit('pairing', { ...value, phase: 'proposed' })
    if (o.autoAccept) acceptPairing(value.id)
    const held: (() => void)[] = heldAnswers ?? []
    heldAnswers = null
    tell?.()
    for (const go of held) go()
  }
  const endProposal = (phase: 'accepted' | 'declined' | 'expired') => {
    const p = proposal
    if (!p) return
    proposal = null
    clearTimer(p.timer)
    emit('pairing', { ...p.value, phase })
  }
  function acceptPairing(id: string): boolean {
    const p = proposal
    if (destroyed || !p || p.value.id !== id) return false
    let next = arr
    for (const [d, r] of Object.entries(p.value.rects)) next = placeIn(next, d, r, now())
    setArrangement(next)                                   // saved and sent before the answer
    endProposal('accepted')
    answer(p.peer, id, 'accepted')
    return true
  }
  function declinePairing(id: string): boolean {
    const p = proposal
    if (destroyed || !p || p.value.id !== id) return false
    endProposal('declined')
    answer(p.peer, id, 'declined')
    return true
  }
  const onPairAnswer = (from: Peer, body: Record<string, unknown>) => {
    if (proposal && proposal.peer === from.id && proposal.value.id === body.id && (body.answer === 'accepted' || body.answer === 'declined')) endProposal(body.answer)
  }

  // ---- the channel ----
  unsubs.push(tr.on(CHANNEL_HANDOFF, (env: Envelope) => {
    if (destroyed || !isRecord(env.body)) return
    const from = peerOf(env.from)
    if (!from) return
    switch (env.type) {
      case 'device': {
        const d = env.body.device
        if (from.kind !== 'own' || typeof d !== 'string' || d === '' || d.length > 128 || d === '__proto__') return
        const first = !devices.has(from.id)
        devices.set(from.id, d)
        const k = env.body.desktop
        if (typeof k === 'string' && k !== '' && k.length <= 128) desktops.set(from.id, k); else desktops.delete(from.id)
        // `ask`: a controller that has just started and may have missed what we sent when its transport joined
        const ask = env.body.ask === true
        if (ask || (first && !announced.has(from.id))) { announced.add(from.id); send('device', from.id, deviceBody()) }
        if (ask && arr.t > 0) { synced.add(from.id); send('arrange', from.id, { arrangement: arr }) }
        screensChanged()
        break
      }
      case 'arrange': {
        if (from.kind !== 'own') return
        const a = readArrangement(env.body.arrangement)
        if (a && newer(a, arr)) adopt(a, true, false)
        break
      }
      case 'preview': onPreview(from, env.body); break
      case 'preview-end': onPreviewEnd(from, env.body); break
      case 'exit': onExit(from, env.body); break
      case 'entry': onEntry(from, env.body); break
      case 'pair': onPair(from, env.body); break
      case 'pair-answer': onPairAnswer(from, env.body); break
      default: break                                        // another version's message, or the core's: ignored
    }
  }))
  unsubs.push(handoff.on('received', (e) => { if (inc && inc.value.id === e.id) setIncoming(null) }))
  unsubs.push(tr.onPeers((peers) => {
    const ids = new Set(peers.map((p) => p.id))
    for (const k of [...devices.keys()]) if (!ids.has(k)) devices.delete(k)
    for (const k of [...announced]) if (!ids.has(k)) announced.delete(k)
    for (const k of [...synced]) if (!ids.has(k)) synced.delete(k)
    for (const k of [...desktops.keys()]) if (!ids.has(k)) desktops.delete(k)
    for (const k of [...exits.keys()]) if (!ids.has(k)) exits.delete(k)
    if (proposal && !ids.has(proposal.peer)) endProposal('expired')
    for (const p of peers) {
      if (p.kind !== 'own') continue
      if (!announced.has(p.id)) { announced.add(p.id); send('device', p.id, deviceBody()) }
      if (!synced.has(p.id) && arr.t > 0) { synced.add(p.id); send('arrange', p.id, { arrangement: arr }) }
    }
    if (inc && !ids.has(inc.value.from.peer)) setIncoming(null)
    if (drag && drag.aim.target && !ids.has(drag.aim.target.peer)) { drag.previewPeer = null; track(drag, drag.last); queuePreview(drag); emit('aim', drag.aim) }
    screensChanged()
  }))

  // announce ourselves to the peers already there, and ask them to do it again: they announced themselves and
  // sent their plan when this screen's transport joined, perhaps before this controller was there to hear it
  for (const p of own()) { announced.add(p.id); send('device', p.id, { ...deviceBody(), ask: true }) }
  lastScreens = JSON.stringify(screens())
  // then load the stored plan
  if (o.store) {
    const apply = (v: Arrangement | null) => {
      const a = readArrangement(v)
      if (a && !destroyed && newer(a, arr)) adopt(a, false, true)
    }
    try {
      const r = o.store.load()
      if (r && typeof (r as Promise<unknown>).then === 'function') void (r as Promise<Arrangement | null>).then(apply, (err) => console.error(err))
      else apply(r as Arrangement | null)
    } catch (err) { console.error(err) }
  }
  return api
}
