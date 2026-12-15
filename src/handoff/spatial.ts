// Spatial handoff: the person places their screens on a plan once; dragging the view towards an edge that has a
// neighbour lights it, the neighbour shows the card coming in at the right height, and a release (or a throw) sends the
// view there. This file is the model and the protocol: it draws nothing and has no DOM. The card's drag is fed by any
// input (`start` / `move` / `end`), the progress comes out as `aim` (source) and `incoming` (target).
import { CHANNEL_HANDOFF } from '../transport/types.ts'
import type { Envelope, Peer, Transport } from '../transport/types.ts'
import { neighbours as neighboursOf, opposite, place as placeIn, readArrangement, unplace as unplaceIn, emptyArrangement } from './arrangement.ts'
import type { Arrangement, Edge, Neighbour, PlacedScreen } from './arrangement.ts'
import type { Handoff, HandoffMode, HandoffView, TransferResult } from './core.ts'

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
export interface ScreenInfo { device: string; peer: string | null; name: string; placed: PlacedScreen | null; self: boolean }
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
  /** px from an edge where aiming starts. Default 72. */
  edgeZone?: number
  /** px/ms towards an edge that counts as a throw. Default 1.2. */
  flingSpeed?: number
  /** Default 30. */
  previewHz?: number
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
}

export interface HandoffSpatial {
  arrangement(): Arrangement
  setArrangement(a: Arrangement): void
  place(rect: PlacedScreen, device?: string): void
  unplace(device?: string): void
  screens(): ScreenInfo[]
  neighbours(): SpatialNeighbour[]
  start(at: { x: number; y: number }, opts?: { view?: object; mode?: HandoffMode }): boolean
  move(at: { x: number; y: number }, opts?: { mode?: HandoffMode }): void
  end(at?: { x: number; y: number }): Promise<TransferResult | null>
  cancel(): void
  readonly aim: Aim | null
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
const toward = (e: Edge, v: { x: number; y: number }) => (e === 'right' ? v.x : e === 'left' ? -v.x : e === 'bottom' ? v.y : -v.y)

interface Drag {
  id: string; key: object | undefined; kind: string; mode: HandoffMode
  last: { x: number; y: number }; lastT: number; v: { x: number; y: number }
  n: Neighbour | null; aim: Aim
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
  const peerOfDevice = (d: string): Peer | undefined => tr.peers().find((p) => devices.get(p.id) === d)

  // ---- screens ----
  const screens = (): ScreenInfo[] => {
    const out: ScreenInfo[] = [{ device, peer: null, name: tr.self.name, placed: arr.screens[device] ?? null, self: true }]
    const seen = new Set([device])
    for (const p of tr.peers()) {
      const d = devices.get(p.id)
      if (d === undefined || seen.has(d)) continue
      seen.add(d)
      out.push({ device: d, peer: p.id, name: p.name, placed: arr.screens[d] ?? null, self: false })
    }
    for (const d of Object.keys(arr.screens)) if (!seen.has(d)) out.push({ device: d, peer: null, name: d, placed: arr.screens[d], self: false })
    return out
  }
  const neighbours = (): SpatialNeighbour[] => neighboursOf(arr, device).map((n) => {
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

  const track = (d: Drag, at: { x: number; y: number }, mode?: HandoffMode) => {
    const t = now()
    const dt = t - d.lastT
    if (dt > 0) {
      const a = 1 - Math.exp(-dt / SMOOTH_MS)
      d.v = { x: d.v.x + ((at.x - d.last.x) / dt - d.v.x) * a, y: d.v.y + ((at.y - d.last.y) / dt - d.v.y) * a }
      d.lastT = t
    }
    d.last = { x: at.x, y: at.y }
    if (mode === 'move' || mode === 'copy') d.mode = mode
    const c = compute(d.last, d.mode, d.v)
    d.aim = c.aim; d.n = c.n
  }

  const api: HandoffSpatial = {
    arrangement: () => arr,
    setArrangement,
    place: (rect, d = device) => setArrangement(placeIn(arr, d, rect, now())),
    unplace: (d = device) => setArrangement(unplaceIn(arr, d, now())),
    screens,
    neighbours,
    get aim() { return drag ? drag.aim : null },

    start(at, opts = {}) {
      if (destroyed || drag) return false
      const view: HandoffView | null = handoff.view(opts.view)
      if (!view || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return false
      const mode: HandoffMode = opts.mode === 'copy' ? 'copy' : 'move'
      const d: Drag = {
        id: `${tr.self.id.slice(0, 8)}-${now().toString(36)}-d${(counter++).toString(36)}`, key: opts.view, kind: view.kind, mode,
        last: { x: at.x, y: at.y }, lastT: now(), v: { x: 0, y: 0 }, n: null,
        aim: { at: { x: at.x, y: at.y }, edge: null, pos: 0, progress: 0, target: null, mode, velocity: { x: 0, y: 0 } },
        image: null, imageSent: new Set(), previewPeer: null, lastSend: -Infinity, pending: null, timer: undefined,
      }
      drag = d
      if (view.preview) {                                   // asked once; the drag never waits for it
        let r: unknown
        try { r = view.preview() } catch (err) { console.error(err) }
        void Promise.resolve(r).then((img) => {
          if (drag === d && typeof img === 'string' && img !== '' && img.length <= MAX_PREVIEW_IMAGE) d.image = img
        }, (err) => console.error(err))
      }
      track(d, at)
      queuePreview(d)
      emit('aim', d.aim)
      return true
    },
    move(at, opts = {}) {
      const d = drag
      if (!d || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return
      track(d, at, opts.mode)
      queuePreview(d)
      emit('aim', d.aim)
    },
    async end(at) {
      const d = drag
      if (!d) return null
      if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) track(d, at)
      const idle = now() - d.lastT                           // a pointer that rested before the release is not throwing
      if (idle > 0) { const k = Math.exp(-idle / SMOOTH_MS); d.v = { x: d.v.x * k, y: d.v.y * k } }
      let aim: Aim = { ...compute(d.last, d.mode, d.v).aim }
      let pick: { aim: Aim; n: Neighbour } | null = null
      const cur = d.n && aim.edge ? { aim, n: d.n } : null
      if (cur && cur.aim.edge && (cur.aim.progress >= 0.5 || toward(cur.aim.edge, d.v) >= flingSpeed)) pick = cur
      if (!pick) pick = thrown(d)
      drag = null
      endPreview(d, 'drop')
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
      destroyed = true
      if (inc) { clearTimer(inc.timer); inc = null }
      for (const u of unsubs) { try { u() } catch (err) { console.error(err) } }
      unsubs.length = 0
      listeners.clear(); devices.clear(); announced.clear(); synced.clear()
    },
  }

  /** A throw from outside the edge zone: the velocity points to an edge with an online neighbour where the line would land. */
  function thrown(d: Drag): { aim: Aim; n: Neighbour } | null {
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
    if (along < 0 || along > 1) return null
    const n = neighbours().find((m) => m.peer !== null && m.edge === edge && along >= m.from && along <= m.to)
    if (!n) return null
    const aim: Aim = { at: { ...at }, edge, pos: along, progress: 1, target: { device: n.device, peer: n.peer as string, name: n.name }, mode: d.mode, velocity: { ...d.v } }
    return { aim, n }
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
        if (first && !announced.has(from.id)) { announced.add(from.id); send('device', from.id, { device }) }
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
      default: break                                        // another version's message, or the core's: ignored
    }
  }))
  unsubs.push(handoff.on('received', (e) => { if (inc && inc.value.id === e.id) setIncoming(null) }))
  unsubs.push(tr.onPeers((peers) => {
    const ids = new Set(peers.map((p) => p.id))
    for (const k of [...devices.keys()]) if (!ids.has(k)) devices.delete(k)
    for (const k of [...announced]) if (!ids.has(k)) announced.delete(k)
    for (const k of [...synced]) if (!ids.has(k)) synced.delete(k)
    for (const p of peers) {
      if (p.kind !== 'own') continue
      if (!announced.has(p.id)) { announced.add(p.id); send('device', p.id, { device }) }
      if (!synced.has(p.id) && arr.t > 0) { synced.add(p.id); send('arrange', p.id, { arrangement: arr }) }
    }
    if (inc && !ids.has(inc.value.from.peer)) setIncoming(null)
    if (drag && drag.aim.target && !ids.has(drag.aim.target.peer)) { drag.previewPeer = null; track(drag, drag.last); queuePreview(drag); emit('aim', drag.aim) }
    screensChanged()
  }))

  // announce ourselves to the peers already there, then load the stored plan
  for (const p of own()) { announced.add(p.id); send('device', p.id, { device }) }
  lastScreens = JSON.stringify(screens())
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
