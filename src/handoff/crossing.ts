// Cursor crossing (experimental): my mouse cursor leaves this screen by an edge that leads to another one (the plan of
// `createHandoffSpatial`) and acts there, until it is pushed back or called back. This file is the model and the
// protocol: it draws nothing, has no DOM, and its clock and timers are injected. `crossing-dom.ts` feeds it the mouse
// and turns a guest into an air pointer.
import type { Button, Mods } from '../types.ts'
import type { Envelope, Peer, Transport } from '../transport/types.ts'
import { isCssColor, peerColor } from '../presence/core.ts'
import { opposite } from './arrangement.ts'
import type { Edge } from './arrangement.ts'
import type { SpatialNeighbour } from './spatial.ts'

export const CHANNEL_CURSOR = 'cursor'

export type CrossingState = 'idle' | 'near' | 'ready' | 'blocked' | 'asking' | 'away'

export interface CrossingOptions {
  transport: Transport
  /** Where the edges lead: usually the `HandoffSpatial`. With `aim`, crossing waits while a view is being dragged. */
  spatial: { neighbours(): readonly SpatialNeighbour[]; readonly aim?: unknown }
  /** This screen's viewport in CSS px; `hover` positions and the guests' positions are in it. */
  size: () => { width: number; height: number }
  /** Default true. `enable(false)` later turns everything off. */
  enabled?: boolean
  /** May my cursor leave for another screen. Default true. */
  send?: boolean
  /** Who may bring their cursor here. Default: `peer.kind === 'own'`. `false`: nobody. A throw counts as false. */
  accept?: boolean | ((peer: Peer) => boolean)
  /** Default `transport.self.name`. */
  name?: string
  /** Any CSS colour. Default `peerColor(transport.self.id)`. */
  color?: string
  /** px from an edge where it starts to show (`near`). Default 48. */
  edgeZone?: number
  /** px from the edge where the cursor counts as against it. Default 2. */
  trigger?: number
  /** ms the cursor stays against the edge before it may cross. Default 150. */
  dwell?: number
  /** px the cursor must come back from the edge before it can cross again after a return or a refusal. Default 12. */
  rearm?: number
  /** Moves sent per second at most. Default 50. */
  hz?: number
  /** px of the guest cursor per px of my mouse. Default 1. */
  speed?: number
  /** px a guest must push against the edge it came through to go back. Default 30. */
  push?: number
  /** px from the edge where a guest's cursor appears. Default 6. */
  inset?: number
  /** ms the target has to answer. Default 1500. */
  askTimeout?: number
  /** ms without any message from a guest's screen before its cursor is taken away. Default 6000. */
  guestTtl?: number
  /** Most guests at once. Default 8. */
  maxGuests?: number
  /** Extra reason to wait (a drag of the app is on…): while true, `hover` counts as null. */
  busy?: () => boolean
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

/** The edge my cursor is near, for whoever draws it. */
export interface CrossingEdge {
  edge: Edge
  /** 0..1 along that edge. */
  pos: number
  /** 0 at the start of the edge zone .. 1 against the edge. */
  progress: number
  /** The cursor is within `trigger` px of the edge. */
  against: boolean
  /** The dwell for this edge and target is running, or is over (`ready`, `blocked`). False with a button held or not re-armed. */
  dwelling: boolean
  target: { device: string; peer: string; name: string }
}
/** Where my cursor went (`edge`, `pos`: MY edge it left through). */
export interface CrossingAway { id: string; peer: string; name: string; device: string; edge: Edge; pos: number }
/** Someone else's cursor on this screen. A new object at each change; `x`, `y` in CSS px of this viewport. */
export interface CrossingGuest {
  id: string; peer: string; name: string; color: string
  /** MY edge it came through. */
  edge: Edge
  x: number; y: number
  down: boolean; button: Button | null
}
export type CrossingEnd = 'back' | 'returned' | 'refused' | 'timeout' | 'gone' | 'off'
export type GuestLeave = 'left' | 'returned' | 'dismissed' | 'gone' | 'timeout' | 'off'
export type GuestEvent =
  | { type: 'enter' | 'move' | 'up'; guest: CrossingGuest }
  | { type: 'down'; guest: CrossingGuest; button: Button; mods: Mods }
  | { type: 'wheel'; guest: CrossingGuest; dx: number; dy: number }
  | { type: 'leave'; guest: CrossingGuest; reason: GuestLeave }

export interface CrossingEvents {
  state: { state: CrossingState; was: CrossingState }
  /** Only when edge, target, `against`, `dwelling` or (rounded to 0.01) pos / progress changed. */
  edge: CrossingEdge | null
  /** The dwell is over: whoever holds the mouse should capture it (Pointer Lock) and call `start()`, or `block()`. */
  ready: CrossingEdge
  /** My cursor is on another screen (after its `ok`), or null when it is back. */
  away: CrossingAway | null
  /** An `asking` or `away` ended, and why. */
  end: { reason: CrossingEnd; away: CrossingAway }
  /** Someone came or left (never for a move). */
  guests: readonly CrossingGuest[]
  guest: GuestEvent
  destroy: null
}

export interface CursorCrossing {
  readonly state: CrossingState
  readonly enabled: boolean
  readonly edge: CrossingEdge | null
  readonly away: CrossingAway | null
  /** The `dwell` option, for whoever draws the edge filling. */
  readonly dwell: number
  enable(on: boolean): void
  /** Where my real mouse is (CSS px of the viewport), or null when it left the page. Ignored while asking / away. */
  hover(at: { x: number; y: number } | null, opts?: { pressed?: boolean }): void
  /** From `ready` or `blocked`: asks the target. False in any other state. */
  start(): boolean
  /** From `ready`: the mouse could not be captured (the browser wants a click first). */
  block(): boolean
  /** While asking or away. Deltas add up and leave at `hz`. */
  move(dx: number, dy: number): void
  down(opts?: { button?: Button; mods?: Partial<Mods> }): void
  up(): void
  wheel(dx: number, dy: number): void
  /** I bring my cursor home (Escape, the lock was lost). */
  back(): void
  guests(): readonly CrossingGuest[]
  /** Sends one guest (or every guest) back to its screen. */
  dismiss(id?: string): void
  on<K extends keyof CrossingEvents>(type: K, fn: (e: CrossingEvents[K]) => void): () => void
  destroy(): void
}

const EDGES: readonly Edge[] = ['left', 'right', 'top', 'bottom']
const PING_MS = 2000
const MAX_ID = 100
const MAX_NAME = 80
const MAX_DELTA = 10000

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isEdge = (v: unknown): v is Edge => v === 'left' || v === 'right' || v === 'top' || v === 'bottom'
const isButton = (v: unknown): v is Button => v === 'left' || v === 'middle' || v === 'right'
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (n: number, lo: number, hi: number) => (n < lo ? lo : n > hi ? hi : n)
const clamp01 = (n: number) => clamp(n, 0, 1)
const delta = (v: number) => clamp(v, -MAX_DELTA, MAX_DELTA)
const round = (n: number) => Math.round(n * 100)
const vertical = (e: Edge) => e === 'left' || e === 'right'

interface Outbound {
  info: CrossingAway
  away: boolean
  dx: number; dy: number
  lastMove: number
  moveTimer: unknown
  askTimer: unknown
  pingTimer: unknown
}
interface Visitor {
  guest: CrossingGuest
  /** px pushed against the entry edge so far. */
  over: number
  timer: unknown
}

export function createCursorCrossing(o: CrossingOptions): CursorCrossing {
  const tr = o.transport
  const now = o.now ?? (() => Date.now())
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const num = (v: number | undefined, d: number, min = 0) => (finite(v) && v >= min ? v : d)
  const positive = (v: number | undefined, d: number) => (finite(v) && v > 0 ? v : d)
  const edgeZone = positive(o.edgeZone, 48)
  const trigger = num(o.trigger, 2)
  const dwell = num(o.dwell, 150)
  const rearm = num(o.rearm, 12)
  const interval = 1000 / positive(o.hz, 50)
  const speed = positive(o.speed, 1)
  const push = num(o.push, 30)
  const inset = num(o.inset, 6)
  const askTimeout = positive(o.askTimeout, 1500)
  const guestTtl = positive(o.guestTtl, 6000)
  const maxGuests = num(o.maxGuests, 8)

  const listeners = new Map<keyof CrossingEvents, Set<(e: never) => void>>()
  const unsubs: (() => void)[] = []
  const visitors = new Map<string, Visitor>()            // by peer id: one cursor per screen
  let enabled = o.enabled !== false
  let state: CrossingState = 'idle'
  let edge: CrossingEdge | null = null
  let edgeKey = ''
  let armed = true
  let dwellTimer: unknown
  let dwellKey = ''                                       // edge and target the dwell is for
  let out: Outbound | null = null
  let counter = 0
  let destroyed = false

  const emit = <K extends keyof CrossingEvents>(type: K, e: CrossingEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: CrossingEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }
  const send = (type: string, to: string, body: unknown): boolean => tr.send({ channel: CHANNEL_CURSOR, type, to, body })
  const peerOf = (id: string): Peer | undefined => tr.peers().find((p) => p.id === id)
  const size = (): { width: number; height: number } | null => {
    try { const s = o.size(); if (s && s.width > 0 && s.height > 0) return s } catch (err) { console.error(err) }
    return null
  }
  const neighbours = (): readonly SpatialNeighbour[] => {
    try { return o.spatial.neighbours() } catch (err) { console.error(err); return [] }
  }
  const waiting = (): boolean => {
    try { return o.busy?.() === true || !!o.spatial.aim } catch (err) { console.error(err); return true }
  }

  // ---- state and edge ----
  /** Both are written before either is told, so a listener reads them together. */
  const publish = (next: CrossingState, value: CrossingEdge | null) => {
    const key = value ? JSON.stringify([value.edge, value.target.peer, value.target.name, value.against, value.dwelling, round(value.pos), round(value.progress)]) : ''
    const changed = key !== edgeKey
    const was = state
    edge = value; edgeKey = key; state = next
    if (changed) emit('edge', value)
    if (next !== was && state === next) emit('state', { state: next, was })
  }
  const stopDwell = () => {
    if (dwellTimer !== undefined) clearTimer(dwellTimer)
    dwellTimer = undefined
    dwellKey = ''
  }
  const calm = () => { stopDwell(); publish('idle', null) }

  const dwelled = () => {
    dwellTimer = undefined
    const e = edge
    if (!e || state !== 'near') return
    if (!enabled || waiting()) { calm(); return }
    publish('ready', e)
    if ((state as CrossingState) === 'ready') emit('ready', e)
  }

  const hover = (at: { x: number; y: number } | null, opts: { pressed?: boolean } = {}) => {
    if (destroyed) return
    if (!at || !finite(at.x) || !finite(at.y)) armed = true
    if (out) return
    const s = size()
    if (!at || !finite(at.x) || !finite(at.y) || !s || !enabled || o.send === false || waiting()) { calm(); return }
    const dist: Record<Edge, number> = { left: at.x, right: s.width - at.x, top: at.y, bottom: s.height - at.y }
    const online = neighbours().filter((n) => n.peer !== null)
    const reach = EDGES.map((e) => {
      const pos = clamp01(vertical(e) ? at.y / s.height : at.x / s.width)
      return { edge: e, pos, dist: dist[e], n: online.find((m) => m.edge === e && pos >= m.from && pos <= m.to) }
    }).filter((c) => c.n)
    if (reach.every((c) => c.dist > trigger + rearm)) armed = true
    const best = reach.filter((c) => c.dist <= edgeZone).sort((a, b) => a.dist - b.dist)[0]
    if (!best) { calm(); return }
    const n = best.n as SpatialNeighbour
    const against = best.dist <= trigger
    const progress = against ? 1 : edgeZone > trigger ? clamp01((edgeZone - best.dist) / (edgeZone - trigger)) : 0
    const may = against && opts.pressed !== true && armed
    const value: CrossingEdge = { edge: best.edge, pos: best.pos, progress, against, dwelling: may, target: { device: n.device, peer: n.peer as string, name: n.name } }
    const key = `${best.edge}|${value.target.peer}`
    if (!may || (dwellKey !== '' && dwellKey !== key)) stopDwell()
    const held = may && dwellKey === key
    const next = held && (state === 'ready' || state === 'blocked') ? state : 'near'
    // Started before the edge is told, so whoever reads it (or changes things from there) finds the dwell running.
    if (may && dwellKey === '') {
      dwellKey = key
      dwellTimer = setTimer(dwelled, dwell)
    }
    publish(next, value)
  }

  // ---- my cursor, away ----
  const finish = (reason: CrossingEnd, leave: boolean) => {
    const s = out
    if (!s) return
    out = null
    armed = false
    for (const h of [s.moveTimer, s.askTimer, s.pingTimer]) if (h !== undefined) clearTimer(h)
    if (leave) send('leave', s.info.peer, { id: s.info.id })
    publish('idle', null)
    if (s.away) emit('away', null)
    emit('end', { reason, away: s.info })
  }
  const flush = () => {
    const s = out
    if (!s || !s.away) return
    if (s.moveTimer !== undefined) clearTimer(s.moveTimer)
    s.moveTimer = undefined
    if (s.dx === 0 && s.dy === 0) return
    const { dx, dy } = s
    s.dx = 0; s.dy = 0
    s.lastMove = now()
    send('move', s.info.peer, { id: s.info.id, dx, dy })
  }
  const schedule = () => {
    const s = out
    if (!s || !s.away) return
    const wait = s.lastMove + interval - now()
    if (wait <= 0) flush()
    else if (s.moveTimer === undefined) s.moveTimer = setTimer(() => { s.moveTimer = undefined; if (out === s) flush() }, wait)
  }
  const ping = (s: Outbound) => {
    s.pingTimer = setTimer(() => {
      if (out !== s) return
      send('ping', s.info.peer, { id: s.info.id })
      if (out === s) ping(s)
    }, PING_MS)
  }
  const arrived = (s: Outbound) => {
    if (s.away) return
    s.away = true
    if (s.askTimer !== undefined) clearTimer(s.askTimer)
    s.askTimer = undefined
    ping(s)
    publish('away', null)
    if (out === s) emit('away', s.info)
    if (out === s) flush()
  }
  /** The message that changes the guest, after what was moved before it. */
  const act = (type: string, body: Record<string, unknown>) => {
    flush()
    const s = out
    if (s && s.away) send(type, s.info.peer, { id: s.info.id, ...body })
  }

  const start = (): boolean => {
    if (destroyed || out || (state !== 'ready' && state !== 'blocked') || !edge) return false
    const at = edge
    const n = neighbours().find((m) => m.peer === at.target.peer && m.edge === at.edge && at.pos >= m.from && at.pos <= m.to)
    if (!enabled || !n || waiting()) { calm(); return false }
    stopDwell()
    const id = `${tr.self.id.slice(0, 8)}-${now().toString(36)}-c${(counter++).toString(36)}`
    const s: Outbound = {
      info: { id, peer: at.target.peer, name: at.target.name, device: at.target.device, edge: at.edge, pos: at.pos },
      away: false, dx: 0, dy: 0, lastMove: -Infinity, moveTimer: undefined, askTimer: undefined, pingTimer: undefined,
    }
    // Everything is in place before the message leaves: a transport may bring the answer back inside `send`.
    out = s
    s.askTimer = setTimer(() => { s.askTimer = undefined; if (out === s) finish('timeout', true) }, askTimeout)
    publish('asking', null)
    if (out !== s) return true
    const sent = send('enter', s.info.peer, {
      id, edge: opposite(at.edge), pos: n.map(at.pos),
      name: (o.name ?? tr.self.name).slice(0, MAX_NAME),
      color: isCssColor(o.color) ? o.color : peerColor(tr.self.id),
    })
    if (!sent && out === s) finish('gone', false)
    return sent
  }

  // ---- the others' cursors, here ----
  const guests = (): readonly CrossingGuest[] => [...visitors.values()].map((v) => v.guest)
  const stillHere = (v: Visitor) => visitors.get(v.guest.peer) === v
  const alive = (v: Visitor) => {
    if (v.timer !== undefined) clearTimer(v.timer)
    v.timer = setTimer(() => { v.timer = undefined; if (stillHere(v)) remove(v, 'timeout') }, guestTtl)
  }
  /** Where the cursor goes home, on its screen's edge. */
  const homePos = (g: CrossingGuest): number => {
    const s = size()
    const mine = s ? clamp01(vertical(g.edge) ? g.y / s.height : g.x / s.width) : 0.5
    const list = neighbours().filter((n) => n.peer === g.peer && n.edge === g.edge)
    const n = list.find((m) => mine >= m.from && mine <= m.to) ?? list[0]
    return n ? n.map(mine) : mine
  }
  const remove = (v: Visitor, reason: GuestLeave) => {
    if (!stillHere(v)) return
    visitors.delete(v.guest.peer)
    if (v.timer !== undefined) clearTimer(v.timer)
    v.timer = undefined
    if (reason === 'returned' || reason === 'dismissed' || reason === 'off') send('back', v.guest.peer, { id: v.guest.id, pos: homePos(v.guest) })
    emit('guest', { type: 'leave', guest: v.guest, reason })
    emit('guests', guests())
  }

  const onEnter = (from: string, body: Record<string, unknown>) => {
    const { id, pos, name, color } = body
    const side = body.edge
    if (typeof id !== 'string' || id === '' || id.length > MAX_ID || !isEdge(side) || !finite(pos)) return
    const no = (reason: 'off' | 'refused' | 'busy') => { send('no', from, { id, reason }) }
    if (!enabled) return no('off')
    const peer = peerOf(from)
    let welcome = false
    if (peer) {
      try { welcome = typeof o.accept === 'function' ? o.accept(peer) === true : o.accept ?? peer.kind === 'own' } catch (err) { console.error(err) }
    }
    const s = size()
    if (!peer || !welcome || !s || [...visitors.values()].some((v) => v.guest.id === id && v.guest.peer !== from)) return no('refused')
    const before = visitors.get(from)
    if (!before && visitors.size >= maxGuests) return no('busy')
    if (before) remove(before, 'left')
    const at = clamp01(pos)
    const x = side === 'left' ? inset : side === 'right' ? s.width - 1 - inset : at * s.width
    const y = side === 'top' ? inset : side === 'bottom' ? s.height - 1 - inset : at * s.height
    const guest: CrossingGuest = {
      id, peer: from,
      name: (typeof name === 'string' && name !== '' ? name : peer.name).slice(0, MAX_NAME),
      color: isCssColor(color) ? color : peerColor(from),
      edge: side, x: clamp(x, 0, s.width - 1), y: clamp(y, 0, s.height - 1), down: false, button: null,
    }
    const v: Visitor = { guest, over: 0, timer: undefined }
    visitors.set(from, v)
    alive(v)
    // The guest is announced before `ok`: the moves it kept may arrive inside that send.
    emit('guests', guests())
    if (stillHere(v)) emit('guest', { type: 'enter', guest })
    if (stillHere(v)) send('ok', from, { id })
  }

  const onMove = (v: Visitor, dx: number, dy: number) => {
    const s = size()
    if (!s) return
    const g = v.guest
    const nx = g.x + dx, ny = g.y + dy
    const x = clamp(nx, 0, s.width - 1), y = clamp(ny, 0, s.height - 1)
    const lost = g.edge === 'left' ? x - nx : g.edge === 'right' ? nx - x : g.edge === 'top' ? y - ny : ny - y
    const away = g.edge === 'left' ? dx : g.edge === 'right' ? -dx : g.edge === 'top' ? dy : -dy
    // a drag that runs along or past the edge must not count: the release would send the cursor home at once
    v.over = g.down || away > 0 ? 0 : v.over + Math.max(0, lost)
    const moved = x !== g.x || y !== g.y
    if (moved) v.guest = { ...g, x, y }
    if (!g.down && v.over > 0 && v.over >= push) { remove(v, 'returned'); return }
    if (moved) emit('guest', { type: 'move', guest: v.guest })
  }

  const fromGuest = (v: Visitor, type: string, body: Record<string, unknown>) => {
    alive(v)
    const g = v.guest
    switch (type) {
      case 'move':
        if (finite(body.dx) && finite(body.dy)) onMove(v, delta(body.dx), delta(body.dy))
        break
      case 'down': {
        const { button, mods } = body
        if (g.down || !isButton(button)) return
        const m = Array.isArray(mods) ? mods : []
        v.guest = { ...g, down: true, button }
        v.over = 0
        emit('guest', { type: 'down', guest: v.guest, button, mods: { shift: m[0] === true, ctrl: m[1] === true, alt: m[2] === true, meta: m[3] === true } })
        break
      }
      case 'up':
        if (!g.down) return
        v.guest = { ...g, down: false, button: null }
        emit('guest', { type: 'up', guest: v.guest })
        break
      case 'wheel':
        if (finite(body.dx) && finite(body.dy)) emit('guest', { type: 'wheel', guest: g, dx: delta(body.dx), dy: delta(body.dy) })
        break
      case 'leave': remove(v, 'left'); break
    }
  }

  // ---- the channel ----
  unsubs.push(tr.on(CHANNEL_CURSOR, (env: Envelope) => {
    if (destroyed || !isRecord(env.body)) return
    const body = env.body
    if (env.type === 'enter') return onEnter(env.from, body)
    if (typeof body.id !== 'string') return
    if (env.type === 'ok' || env.type === 'no' || env.type === 'back') {          // answers about MY cursor
      const s = out
      if (!s || s.info.peer !== env.from || s.info.id !== body.id) return
      if (env.type === 'ok') arrived(s)
      else finish(env.type === 'no' ? 'refused' : 'returned', false)
      return
    }
    const v = visitors.get(env.from)                                             // and about theirs
    if (v && v.guest.id === body.id) fromGuest(v, env.type, body)
  }))
  unsubs.push(tr.onPeers((peers) => {
    const ids = new Set(peers.map((p) => p.id))
    if (out && !ids.has(out.info.peer)) finish('gone', false)
    else if (!out && edge && !ids.has(edge.target.peer)) calm()
    for (const v of [...visitors.values()]) if (!ids.has(v.guest.peer)) remove(v, 'gone')
  }))

  const off = () => {
    stopDwell()
    if (out) finish('off', true)
    else calm()
    for (const v of [...visitors.values()]) remove(v, 'off')
  }

  return {
    get state() { return state },
    get enabled() { return enabled },
    get edge() { return edge },
    get away() { return out && out.away ? out.info : null },
    get dwell() { return dwell },
    enable(on) {
      if (destroyed || on === enabled) return
      enabled = on
      if (!on) off()
    },
    hover,
    start,
    block() {
      if (destroyed || state !== 'ready') return false
      publish('blocked', edge)
      return true
    },
    move(dx, dy) {
      const s = out
      if (!s || !finite(dx) || !finite(dy)) return
      s.dx = delta(s.dx + dx * speed)
      s.dy = delta(s.dy + dy * speed)
      schedule()
    },
    down(opts = {}) {
      const button = opts.button ?? 'left'
      const m = opts.mods ?? {}
      if (isButton(button)) act('down', { button, mods: [m.shift === true, m.ctrl === true, m.alt === true, m.meta === true] })
    },
    up() { act('up', {}) },
    wheel(dx, dy) {
      if (finite(dx) && finite(dy)) act('wheel', { dx: delta(dx), dy: delta(dy) })
    },
    back() {
      flush()
      finish('back', true)
    },
    guests,
    dismiss(id) {
      for (const v of [...visitors.values()]) if (id === undefined || v.guest.id === id) remove(v, 'dismissed')
    },
    on(type, fn) {
      if (destroyed) return () => {}
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      enabled = false
      off()
      emit('destroy', null)
      destroyed = true
      for (const u of unsubs) { try { u() } catch (err) { console.error(err) } }
      unsubs.length = 0
      listeners.clear()
    },
  }
}
