// The Teardown "view" recognizer: the hands of one camera frame (21 landmarks each) -> the gesture in progress and what
// it asks of a 3D view. DOM-free, all time comes from the `t` given to `step`. Ported from Teardown's hands-gestures.ts;
// every threshold now lives in `HandsConfig.view`.
//
// Nothing moves without a grab: a pinch (thumb tip on index tip, the "OK" sign, the other three fingers out), a clenched
// fist, or two open hands.
//   one hand pinches and moves ........ rotate (orbit)
//   one fist and moves ................ pan
//   two hands grab .................... take the model like a card between two fingers: what they hold stays under
//                                       them (spread: zoom toward them; move: pan; turn like a wheel: turn the model)
//   two open hands spread ............. explode (back together: gather)
//   two open hands still for `holdMs` . recenter
//   L (thumb and index out) ........... aim: the hand turns, the finder follows; the index lowered is a click
//   L with two fingers ................ aim, and the click deselects ("two")
//   C hand (thumb out, curved fingers)  turning around the thumb is an explode lever
//   three fingers up .................. zoom with one hand (up: closer)
//   one open hand + the other counts .. open that project (1 to 4 fingers, held)
//
// Each gesture reports the path made since it began, each step multiplied by the hand's speed (slow: x0.9, fast: x2.5).
// A lost hand keeps its gesture for `grace` ms (`graceHeld` during a gesture). Release without the view leaving: the
// tracked point is the palm centre and the gesture disengages when the pinch loosens.
// Coordinates: image coordinates (0..1), x scaled by `aspect`, mirrored when the camera faces the person.
import type { ViewConfig } from './config.ts'
import { DEFAULT_VIEW } from './config.ts'
import type { Handedness, Role } from './types.ts'

export interface ViewReaderOptions {
  aspect?: number
  mirror?: boolean
  config?: Partial<ViewConfig> | (() => ViewConfig)
  /** Only these modes may start (default: all). The viewfinder is a reader with `['aim']`. */
  modes?: Exclude<GestureMode, 'idle'>[]
}
/** What the caller knows of a hand beyond its points: carried through to the commands, never read here. */
export interface ViewHandMeta { handedness?: Handedness | null; role?: 'hand' | 'offhand' }
/** Who performs a gesture: the hand's side and its role (`hands` for two). */
export interface ViewActor { hand: Handedness | null; role: Role }


export type Pt = { x: number; y: number; z?: number }

type V3 = { x: number; y: number; z: number }
export type GestureMode = 'idle' | 'rotate' | 'pan' | 'zoom' | 'dolly' | 'explode' | 'reset' | 'aim' | 'project' | 'dial'

export type GestureCmd =
  | { kind: 'start'; mode: Exclude<GestureMode, 'idle'>; actors: ViewActor[] }
  | { kind: 'end'; mode: Exclude<GestureMode, 'idle'>; actors: ViewActor[] }
  | { kind: 'rotate'; dx: number; dy: number }
  | { kind: 'pan'; dx: number; dy: number }

  | { kind: 'dial'; at: number }

  | { kind: 'zoom'; ratio: number; dx: number; dy: number }

  | { kind: 'grab'; grip: number; from: Pt; to: Pt; scale: number; turn: number }

  | { kind: 'explode'; ds: number }
  | { kind: 'reset' }

  | { kind: 'aim'; x: number; y: number; two: boolean }
  | { kind: 'click'; x: number; y: number; two: boolean }

  | { kind: 'project'; n: number }
export type HandView = { pinch: boolean; fist: boolean; open: boolean; anchor: Pt }
export type GestureStatus = {
  mode: GestureMode
  hands: HandView[]

  hold: number

  pick: number
}

const WRIST = 0
const THUMB_TIP = 4
const INDEX_MCP = 5
const INDEX_TIP = 8
const MIDDLE_MCP = 9
const RING_MCP = 13
const PINKY_MCP = 17

const RAYS: [number, number][] = [[5, 8], [9, 12], [13, 16], [17, 20]]

export type AimPose = 'one' | 'two' | 'down' | null

const FINGERS: [number, number][] = [[8, 6], [12, 10], [16, 14], [20, 18]]


const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const dist3 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0))

function dead(c: ViewConfig, dx: number, dy: number): { dx: number; dy: number } {
  const d = Math.hypot(dx, dy)
  if (d <= c.dead) return { dx: 0, dy: 0 }
  const k = (d - c.dead) / d
  return { dx: dx * k, dy: dy * k }
}
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
function unit(v: V3): V3 {
  const n = Math.max(1e-9, Math.hypot(v.x, v.y, v.z))
  return { x: v.x / n, y: v.y / n, z: v.z / n }
}

function angle(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const u = { x: b.x - a.x, y: b.y - a.y, z: (b.z ?? 0) - (a.z ?? 0) }
  const v = { x: d.x - c.x, y: d.y - c.y, z: (d.z ?? 0) - (c.z ?? 0) }
  const k = (u.x * v.x + u.y * v.y + u.z * v.z) / Math.max(1e-9, Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z))
  return (Math.acos(Math.max(-1, Math.min(1, k))) * 180) / Math.PI
}

const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))

function across(d: V3): { h: V3; w: V3 } {
  if (Math.abs(d.x) < 0.9) {
    const h = unit({ x: 1 - d.x * d.x, y: -d.x * d.y, z: -d.x * d.z })
    return { h, w: cross(h, d) }
  }
  const w = unit({ x: -d.y * d.x, y: 1 - d.y * d.y, z: -d.y * d.z })
  return { h: cross(d, w), w }
}

export function boost(v: number, c: ViewConfig): number {
  const { accelSlow: slow, accelFast: fast, accelLo: lo, accelHi: hi } = c
  const k = Math.min(1, Math.max(0, (v - slow) / (fast - slow)))
  return lo + (hi - lo) * k * k * (3 - 2 * k)
}

function lever(c: ViewConfig, a: { dir: V3; bent: number }): number {
  const fromUp = Math.abs(wrap(Math.atan2(a.dir.y, a.dir.x) + a.bent + Math.PI / 2))
  const e = c.leverEnds
  return Math.min(1, Math.max(0, (fromUp - e) / (Math.PI - 2 * e)))
}

export function oneEuro(minCutoff = 1, beta = 1.5, dCutoff = 1) {
  let last: number | null = null
  let dLast = 0
  let tLast = 0
  const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))
  return {
    next(v: number, t: number): number {
      if (last == null) {
        last = v
        tLast = t
        return v
      }
      const dt = Math.max(1e-3, (t - tLast) / 1000)
      tLast = t
      const d = (v - last) / dt
      dLast += alpha(dCutoff, dt) * (d - dLast)
      last += alpha(minCutoff + beta * Math.abs(dLast), dt) * (v - last)
      return last
    },
    reset() {
      last = null
      dLast = 0
    },
  }
}

export function readHand(lm: Pt[], aspect: number, mirror: boolean, c: ViewConfig) {
  const p = (i: number): Pt => ({ x: (mirror ? 1 - lm[i].x : lm[i].x) * aspect, y: lm[i].y, z: (lm[i].z ?? 0) * aspect })
  const wrist = p(WRIST)
  const palm = Math.max(1e-4, dist3(wrist, p(MIDDLE_MCP)))

  const tucked = dist3(p(THUMB_TIP), p(INDEX_MCP)) / palm <= c.thumbOut
  const fist = tucked && FINGERS.every(([tip], f) => dist3(p(tip), wrist) < dist3(p(INDEX_MCP + 4 * f), wrist) * c.curl)

  const reach = !fist && dist3(p(INDEX_TIP), wrist) > dist3(p(INDEX_MCP), wrist) * 1.05
  const ratio = reach ? dist3(p(THUMB_TIP), p(INDEX_TIP)) / palm : Infinity
  const extended = FINGERS.every(([tip, pip]) => dist3(p(tip), wrist) > dist3(p(pip), wrist) * 1.1)

  const others = Math.min(...FINGERS.slice(1).map(([tip, pip]) => dist3(p(tip), wrist) / Math.max(1e-6, dist3(p(pip), wrist))))

  const m = c.frameMargin
  const framed = lm.every((q) => q.x > -m && q.x < 1 + m && q.y > -m && q.y < 1 + m)
  const centre = [WRIST, INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP].map(p).reduce((s, q) => ({ x: s.x + q.x / 5, y: s.y + q.y / 5 }), { x: 0, y: 0 })

  const bend = RAYS.map(([mcp, tip]) => angle(wrist, p(mcp), p(mcp), p(tip)))

  const curl = RAYS.reduce((s, [mcp]) => s + angle(p(mcp), p(mcp + 1), p(mcp + 2), p(mcp + 3)), 0) / 4

  const point = { x: mirror ? 1 - lm[INDEX_MCP].x : lm[INDEX_MCP].x, y: lm[INDEX_MCP].y }
  const ki = p(INDEX_MCP)
  const km = p(MIDDLE_MCP)
  const dir = unit({ x: (ki.x + km.x) / 2 - wrist.x, y: (ki.y + km.y) / 2 - wrist.y, z: ((ki.z ?? 0) + (km.z ?? 0)) / 2 - (wrist.z ?? 0) })
  const thumbOut = !tucked
  const rest = bend[2] > c.folded && bend[3] > c.folded
  const aim: AimPose = !thumbOut || !rest || fist ? null
    : bend[0] < c.up ? (bend[1] < c.up ? 'two' : 'one')
      : bend[0] > c.down ? 'down' : null

  const cup = thumbOut && !fist && !rest && ratio >= c.crookOpen && bend.every((b) => b <= c.crookFold)
  const crook = cup && curl >= c.crookMin
  const tips = RAYS.reduce((s, [mcp, tip]) => ({ x: s.x + p(tip).x - p(mcp).x, y: s.y + p(tip).y - p(mcp).y }), { x: 0, y: 0 })
  const bent = Math.atan2(dir.x * tips.y - dir.y * tips.x, dir.x * tips.x + dir.y * tips.y)

  const three = !crook && bend[0] < c.up && bend[1] < c.up && bend[2] < c.up && bend[3] > c.folded

  const thumbIn = dist3(p(THUMB_TIP), p(PINKY_MCP)) / palm < c.thumbIn
  const lifted = bend.filter((b) => b < c.up).length
  const clean = bend.every((b) => b < c.up || b > c.folded)
  const count = fist || !clean ? 0 : lifted === 4 ? (thumbIn ? 4 : 0) : lifted === 3 ? 3 : tucked ? lifted : 0
  return { ratio, others, fist, extended, framed, centre, aim, point, dir, three, thumbIn, count, cup, curl, crook, bent }
}

type Track = {
  meta: ViewHandMeta | undefined
  pinch: boolean

  fist: boolean
  fistNow: boolean
  fistRun: number

  firm: boolean

  openNow: boolean

  missing: boolean
  back: boolean
  gone: number

  since: number
  pinchRun: number
  openRun: number
  closedRun: number
  open: boolean

  latched: boolean

  ok: boolean
  sig: string
  sigSince: number
  speed: number
  seen: number
  centre: Pt
  fx: ReturnType<typeof oneEuro>
  fy: ReturnType<typeof oneEuro>

  anchor: Pt

  pose: AimPose
  aim: boolean
  aimRun: number

  count: number
  countNext: number
  countRun: number

  three: boolean
  threeNow: boolean
  threeRun: number
  aimOff: number
  ax: ReturnType<typeof oneEuro>
  ay: ReturnType<typeof oneEuro>
  aimAt: Pt
  nf: ReturnType<typeof oneEuro>[]
  dir: V3

  crook: boolean
  crookNow: boolean
  crookRun: number
  bent: number
  tilt0: number | null
  swung: boolean
}

export function pinches(h: { ratio: number; others: number }, held: boolean, c: ViewConfig): boolean {
  return held ? h.ratio < c.pinchOut && h.others >= c.pinchKeep : h.ratio < c.pinchIn && h.others >= c.pinchOpen
}

function ready(c: ViewConfig, tr: { ok: boolean; sigSince: number; speed: number }, m: GestureMode, t: number): boolean {
  if (!tr.ok) return false
  if (c.settle <= 0 || m === 'reset' || m === 'project' || m === 'explode') return true
  return t - tr.sigSince >= c.settle && (m === 'dial' || tr.speed <= c.settleSpeed)
}

const CLOSED_FRAMES = 3

const SECOND_HAND_MS = 150

export function createViewReader(o: ViewReaderOptions = {}) {
  let aspect = o.aspect ?? 4 / 3
  const own: Partial<ViewConfig> = typeof o.config === 'function' ? {} : (o.config ?? {})
  let c: ViewConfig = { ...DEFAULT_VIEW, ...own }
  const on = (m: Exclude<GestureMode, 'idle'>): boolean => !o.modes || o.modes.includes(m)
  let mirror = o.mirror ?? true
  let tracks: Track[] = []
  let mode: GestureMode = 'idle'

  let hands: Track[] = []
  let start = { a: { x: 0, y: 0 }, s: 0, m: { x: 0, y: 0 }, t: 0 }

  let acc = { dx: 0, dy: 0, zoom: 0, ds: 0 }

  let apart: { s0: number; lo: { s: number; d: number }; hi: { s: number; d: number } } | null = null
  let shown = 0
  let base = 0

  function spreadTo(s: number, g: number): number {
    const { s0, lo, hi } = (apart ??= { s0: s, lo: { s, d: 0 }, hi: { s, d: 0 } })
    if (s > hi.s) {
      hi.d += (s - hi.s) * g
      hi.s = s
      return hi.d
    }
    if (s < lo.s) {
      lo.d += (s - lo.s) * g
      lo.s = s
      return lo.d
    }
    if (s >= s0) return hi.s > s0 ? (hi.d * (s - s0)) / (hi.s - s0) : 0
    return lo.s < s0 ? (lo.d * (s - s0)) / (lo.s - s0) : 0
  }

  let prev = { p: { x: 0, y: 0 }, s: 0, a: 0, t: 0 }

  let grip = { n: 0, on: false, m: { x: 0, y: 0 }, s: 1, turned: 0 }

  let moved = false

  let aimed: { t: number; x: number; y: number; two: boolean }[] = []
  let armed = false
  let downRun = 0

  let sight: { d: V3; h: V3; w: V3; p: Pt; c: Pt } | null = null

  let lastSight = { t: -Infinity, x: 0.5, y: 0.5 }

  function screen(a: Track, t: number) {
    if (!sight) {
      const recent = t - lastSight.t < c.aimKeep
      sight = { d: a.dir, ...across(a.dir), p: { ...a.aimAt }, c: recent ? { x: lastSight.x, y: lastSight.y } : { x: 0.5, y: 0.5 } }
    }
    const s = sight
    const n = a.dir
    const along = dot(n, s.d)
    const raw = {
      x: s.c.x + Math.atan2(dot(n, s.h), along) / c.aimTurnX + c.aimMove * (a.aimAt.x - s.p.x),
      y: s.c.y + Math.atan2(dot(n, s.w), along) / c.aimTurnY + c.aimMove * (a.aimAt.y - s.p.y),
    }
    const at = { x: Math.max(0, Math.min(1, raw.x)), y: Math.max(0, Math.min(1, raw.y)) }
    s.c = { x: s.c.x + at.x - raw.x, y: s.c.y + at.y - raw.y }
    lastSight = { t, ...at }
    return at
  }

  function travel(p: Pt, firm: boolean, dt: number) {
    const step = { x: p.x - prev.p.x, y: p.y - prev.p.y }
    const v = Math.hypot(step.x, step.y) / dt
    if (v > c.maxSpeed) firm = false
    const g = boost(v, c)
    if (firm && moved) {
      acc.dx += step.x * g
      acc.dy += step.y * g
    } else if (firm) {

      const d = dead(c, p.x - start.m.x, p.y - start.m.y)
      if (d.dx || d.dy) {
        moved = true
        acc.dx += d.dx * g
        acc.dy += d.dy * g
      }
    } else if (!moved) start.m = { ...p }
    prev.p = { ...p }
  }

  let twoSpread: number | null = null
  let resetDone = false

  let calm: { t: number; s: number; m: Pt } | null = null

  let pick = { n: 0, t: 0, done: false }

  function match(seen: ReturnType<typeof readHand>[], t: number, metas: (ViewHandMeta | undefined)[]) {
    const free = new Set(tracks)
    const kept: Track[] = []
    for (const [hi, h] of seen.entries()) {
      let best: Track | null = null
      for (const tr of free) if (!best || dist(tr.centre, h.centre) < dist(best.centre, h.centre)) best = tr
      if (best && dist(best.centre, h.centre) > (best.missing ? c.findFar : 0.5)) best = null
      if (best) free.delete(best)
      const tr: Track = best ?? { meta: undefined, pinch: false, fist: false, fistNow: false, fistRun: 0, firm: false, openNow: false, missing: false, back: false, gone: 0, since: t, pinchRun: 0, openRun: 0, closedRun: 0, open: false, latched: false, ok: false, sig: '', sigSince: t, speed: 0, seen: t, centre: h.centre, fx: oneEuro(), fy: oneEuro(), anchor: h.centre, pose: null, aim: false, aimRun: 0, aimOff: 0, three: false, threeNow: false, threeRun: 0, count: 0, countNext: 0, countRun: 0, ax: oneEuro(), ay: oneEuro(), aimAt: h.point, nf: [oneEuro(), oneEuro(), oneEuro()], dir: h.dir, crook: false, crookNow: false, crookRun: 0, bent: NaN, tilt0: null, swung: false }

      tr.meta = metas[hi]
      const want = pinches(h, tr.pinch, c)
      tr.pinchRun = want === tr.pinch ? 0 : tr.pinchRun + 1
      if (tr.pinchRun >= c.pinchFrames) {
        tr.pinch = want
        tr.pinchRun = 0
        if (want) tr.since = t
      }

      tr.fistNow = h.fist
      tr.fistRun = h.fist === tr.fist ? 0 : tr.fistRun + 1
      if (tr.fistRun >= c.pinchFrames) {
        tr.fist = h.fist
        tr.fistRun = 0
        if (h.fist) tr.since = t
      }
      if (!tr.pinch && !tr.fist) tr.latched = false
      tr.firm = (tr.pinch && h.ratio < c.firm) || (tr.fist && h.fist)

      const isOpen = h.extended && h.ratio > c.pinchOut && !h.thumbIn && !h.crook
      tr.openNow = isOpen
      tr.openRun = isOpen ? tr.openRun + 1 : 0
      tr.closedRun = isOpen ? 0 : tr.closedRun + 1
      if (tr.openRun >= c.openFrames) tr.open = true
      if (tr.closedRun >= CLOSED_FRAMES) tr.open = false
      if (tr.missing) {

        tr.fx.reset()
        tr.fy.reset()
        tr.ax.reset()
        tr.ay.reset()
        for (const f of tr.nf) f.reset()
      }
      const was = tr.anchor
      tr.anchor = { x: tr.fx.next(h.centre.x, t), y: tr.fy.next(h.centre.y, t) }

      const v = tr.missing || !best ? 0 : dist(tr.anchor, was) / Math.max(1e-3, (t - tr.seen) / 1000)
      tr.speed = tr.missing || !best ? 0 : tr.speed + 0.5 * (v - tr.speed)

      tr.threeNow = h.three
      tr.threeRun = h.three === tr.three ? 0 : tr.threeRun + 1
      if (tr.threeRun >= (h.three ? c.aimFrames : c.pinchFrames)) {
        tr.three = h.three
        tr.threeRun = 0
      }

      if (h.count === tr.count) tr.countRun = 0
      else {
        tr.countRun = h.count === tr.countNext ? tr.countRun + 1 : 1
        tr.countNext = h.count
        if (tr.countRun >= c.aimFrames) {
          tr.count = h.count
          tr.countRun = 0
        }
      }

      tr.pose = h.aim
      if (!tr.aim) {
        tr.aimRun = h.aim === 'one' || h.aim === 'two' ? tr.aimRun + 1 : 0
        if (tr.aimRun >= c.aimFrames) {
          tr.aim = true
          tr.aimOff = 0
        }
      } else {
        tr.aimOff = h.aim ? 0 : tr.aimOff + 1
        if (tr.aimOff >= c.aimLeave) {
          tr.aim = false
          tr.aimRun = 0
        }
      }
      tr.aimAt = { x: tr.ax.next(h.point.x, t), y: tr.ay.next(h.point.y, t) }
      tr.dir = unit({ x: tr.nf[0].next(h.dir.x, t), y: tr.nf[1].next(h.dir.y, t), z: tr.nf[2].next(h.dir.z, t) })

      const crook = h.cup && h.curl >= (tr.crook ? c.crookKeep : c.crookMin)
      tr.crookNow = crook
      tr.crookRun = crook === tr.crook ? 0 : tr.crookRun + 1
      if (tr.crookRun >= (crook ? c.aimFrames : c.pinchFrames)) {
        tr.crook = crook
        tr.crookRun = 0
      }
      if (!tr.crook) Object.assign(tr, { bent: NaN, tilt0: null, swung: false })
      else if (!tr.swung) {
        if (crook) tr.bent = Number.isNaN(tr.bent) ? h.bent : tr.bent + 0.3 * wrap(h.bent - tr.bent)
        if (Math.hypot(tr.dir.x, tr.dir.y) >= c.leverFlat) {
          const axis = Math.atan2(tr.dir.y, tr.dir.x)
          tr.tilt0 ??= axis
          if (Math.abs(wrap(axis - tr.tilt0)) >= c.leverStart) tr.swung = true
        }
      }

      tr.ok = h.framed
      const sig = `${+tr.pinch}${+tr.fist}${+tr.three}${+tr.crook}${+tr.aim}${+tr.open}${tr.count}`
      if (sig !== tr.sig) {
        tr.sig = sig
        tr.sigSince = t
      }
      tr.centre = h.centre
      tr.gone = tr.missing ? t - tr.seen : 0
      tr.seen = t
      tr.back = tr.missing
      tr.missing = false
      kept.push(tr)
    }

    for (const tr of free) {
      if (t - tr.seen >= (hands.includes(tr) ? c.graceHeld : c.grace)) continue
      tr.missing = true
      tr.back = false
      kept.push(tr)
    }

    tracks = kept.sort((p, q) => p.centre.x - q.centre.x)
  }

  function actorsOf(who: Track[]): ViewActor[] {
    return who.map((tr) => ({ hand: tr.meta?.handedness ?? null, role: who.length > 1 ? 'hands' : (tr.meta?.role ?? 'hand') }))
  }

  function begin(m: Exclude<GestureMode, 'idle'>, who: Track[], cmds: GestureCmd[], t: number) {
    mode = m
    hands = who
    cmds.push({ kind: 'start', mode: m, actors: actorsOf(who) })
    const [a, b] = who
    start = { a: { ...a.anchor }, s: b ? dist(a.anchor, b.anchor) : 0, m: b ? mid(a.anchor, b.anchor) : { ...a.anchor }, t }
    acc = { dx: 0, dy: 0, zoom: 0, ds: 0 }

    if (m === 'explode') base = shown = apart ? shown : spreadTo(start.s, 1)
    prev = { p: { ...start.m }, s: start.s, a: b ? Math.atan2(b.anchor.y - a.anchor.y, b.anchor.x - a.anchor.x) : 0, t }
    grip.on = false
    pick = { n: m === 'project' ? who[1].count : 0, t, done: false }
    moved = false
    aimed = []
    armed = false
    downRun = 0
    sight = null
  }
  function finish(cmds: GestureCmd[]) {
    if (mode !== 'idle') cmds.push({ kind: 'end', mode, actors: actorsOf(hands) })
    mode = 'idle'
    hands = []
  }

  return {

    step(seen: Pt[][], t: number, metas: (ViewHandMeta | undefined)[] = []): { status: GestureStatus; cmds: GestureCmd[] } {
      const cmds: GestureCmd[] = []
      if (typeof o.config === 'function') c = o.config()
      const pairs = seen.slice(0, 2).map((lm, i) => ({ lm, meta: metas[i] })).filter((p) => p.lm.length >= 21)
      match(pairs.map((p) => readHand(p.lm, aspect, mirror, c)), t, pairs.map((p) => p.meta))
      const n = tracks.length
      const grips = tracks.filter((tr) => (tr.pinch || tr.fist) && !tr.latched)
      let hold = 0

      const dt = Math.max(1, t - prev.t) / 1000

      const twoOpen = n === 2 && tracks.every((tr) => tr.open && !tr.pinch && !tr.fist && !tr.missing)
      if (!twoOpen) {
        twoSpread = null
        resetDone = false
        calm = null
        if (mode !== 'explode') apart = null
      }

      let want: Exclude<GestureMode, 'idle'> | null = null
      let who: Track[] = []
      if (n === 2 && grips.length === 2 && on('zoom')) {
        want = 'zoom'

        who = mode === 'zoom' && tracks.every((tr) => hands.includes(tr)) ? hands : [...tracks].sort((p, q) => p.anchor.x - q.anchor.x)
      } else if (grips.length === 1 && on(grips[0].pinch ? 'rotate' : 'pan')) {

        const g = grips[0]
        if (mode !== 'idle' || n === 1 || t - g.since >= SECOND_HAND_MS) {
          want = g.pinch ? 'rotate' : 'pan'
          who = [g]
        }
      } else if ((on('explode') || on('reset')) && (twoOpen || (n === 2 && mode === 'explode' && tracks.every((tr) => tr.open && !tr.pinch && !tr.fist)))) {

        who = [...tracks]
        const spread = dist(tracks[0].anchor, tracks[1].anchor)
        const m = mid(tracks[0].anchor, tracks[1].anchor)
        twoSpread ??= spread
        if (!calm || Math.abs(spread - calm.s) > c.calm || dist(m, calm.m) > c.calm) calm = { t, s: spread, m }
        const sameTwo = hands.length === 2 && tracks.every((tr) => hands.includes(tr))
        const settled = twoOpen && !resetDone && t - calm.t >= c.settleMs
        if (mode === 'explode' && sameTwo && !settled) want = 'explode'
        else if (mode === 'explode' && sameTwo) {
          want = 'reset'
          twoSpread = spread
        } else if (Math.abs(spread - twoSpread) > c.still) want = 'explode'
        else if (!resetDone) want = 'reset'
        // each of the two is its own mode: a reader asked for one alone never starts the other
        if (want && !on(want)) want = null
      } else if (on('project') && n === 2 && tracks.some((tr) => tr.open && !tr.pinch && !tr.fist) && tracks.some((tr) => tr.count > 0 && !tr.open)) {

        const shows = tracks.find((tr) => tr.count > 0 && !tr.open)!
        want = 'project'
        who = [tracks.find((tr) => tr !== shows)!, shows]
      } else if (on('dolly') && tracks.some((tr) => tr.three)) {

        want = 'dolly'
        who = [tracks.find((tr) => tr.three)!]
      } else if (on('dial') && tracks.some((tr) => tr.crook && tr.swung)) {

        want = 'dial'
        who = [tracks.find((tr) => tr.crook && tr.swung)!]
      } else if (on('aim') && tracks.some((tr) => tr.aim)) {

        want = 'aim'
        who = [tracks.find((tr) => tr.aim)!]
      }

      const fromIdle = mode === 'idle'
      const same = mode === want && who.length === hands.length && who.every((tr) => hands.includes(tr))
      if (mode !== 'idle' && !same) {
        const was = mode
        finish(cmds)
        if (was === 'explode' || was === 'reset') {

          for (const tr of tracks) if (tr.pinch || tr.fist) tr.latched = true
          if (who.some((tr) => tr.latched) || (was === 'explode' && want !== 'reset')) want = null
        }

        if (was === 'reset' && want === 'reset') want = null
      }

      if (mode === 'idle' && want && fromIdle && !who.every((tr) => ready(c, tr, want!, t))) want = null
      if (mode === 'idle' && want) begin(want, who, cmds, t)

      const holds = (tr: Track) => (tr.back ? tr.pinch || tr.fist : tr.firm)
      const span = (who: Track[]) => Math.max(dt, ...who.map((tr) => tr.gone / 1000))
      const waiting = hands.some((tr) => tr.missing)
      if (waiting && mode !== 'reset') {

      } else if (mode === 'rotate') {
        const a = hands[0]
        const firm = holds(a)
        travel(a.anchor, firm, span([a]))
        if (firm) cmds.push({ kind: mode, dx: acc.dx, dy: acc.dy })
      } else if (mode === 'pan') {
        const a = hands[0]
        const firm = holds(a)
        travel(a.anchor, firm, span([a]))
        if (firm) cmds.push({ kind: 'pan', dx: acc.dx, dy: acc.dy })
      } else if (mode === 'dial') {

        const a = hands[0]
        const firm = (a.back ? a.crook : a.crookNow) && Math.hypot(a.dir.x, a.dir.y) >= c.leverFlat
        if (firm) cmds.push({ kind: 'dial', at: lever(c, a) })
      } else if (mode === 'zoom') {

        const [a, b] = hands
        const m = mid(a.anchor, b.anchor)
        const s = Math.max(1e-3, dist(a.anchor, b.anchor))
        const ang = Math.atan2(b.anchor.y - a.anchor.y, b.anchor.x - a.anchor.x)
        const ds = span([a, b])

        const vs = Math.abs(s - prev.s) / 2 / ds
        const firm = holds(a) && holds(b) && vs <= c.maxSpeed && dist(m, prev.p) / ds <= c.maxSpeed
        if (firm && !grip.on) grip = { n: grip.n + 1, on: true, m, s, turned: 0 }
        if (!firm) grip.on = false
        if (firm) {

          const d = ang - prev.a
          grip.turned += d - 2 * Math.PI * Math.round(d / (2 * Math.PI))
          const over = Math.max(0, Math.abs(grip.turned) - c.twistDead)
          const centred = (p: Pt) => ({ x: p.x - aspect / 2, y: p.y - 0.5 })
          cmds.push({ kind: 'grab', grip: grip.n, from: centred(grip.m), to: centred(m), scale: grip.s / s, turn: Math.sign(grip.turned) * over })
        }
        prev.p = m
        prev.s = s
        prev.a = ang
      } else if (mode === 'explode') {
        const s = dist(hands[0].anchor, hands[1].anchor)

        const vs = Math.abs(s - prev.s) / 2 / span(hands)
        const firm = vs <= c.maxSpeed && hands.every((tr) => !tr.missing && (tr.back ? tr.open : tr.openNow))
        if (firm) {
          shown = spreadTo(s, boost(vs, c))
          acc.ds = shown - base
        }
        prev.s = s
        if (firm) cmds.push({ kind: 'explode', ds: acc.ds })
      } else if (mode === 'dolly') {

        const a = hands[0]
        const firm = a.back ? a.three : a.threeNow
        travel(a.anchor, firm, span([a]))
        if (firm) cmds.push({ kind: 'zoom', ratio: Math.exp(c.dolly * acc.dy), dx: 0, dy: 0 })
      } else if (mode === 'aim') {
        const a = hands[0]
        if (a.pose === 'one' || a.pose === 'two') {

          const at = { t, ...screen(a, t), two: a.pose === 'two' }
          aimed = [...aimed.filter((q) => t - q.t < 400), at]
          armed = true
          downRun = 0
          cmds.push({ kind: 'aim', x: at.x, y: at.y, two: at.two })
        } else if (a.pose === 'down' && armed && ++downRun >= c.clickFrames) {

          const last = aimed.at(-1)!
          const at = aimed.find((q) => q.t >= last.t - c.clickBack) ?? last
          cmds.push({ kind: 'click', x: at.x, y: at.y, two: last.two })
          armed = false
        }
      } else if (mode === 'project') {

        const shown = hands[1].count
        if (shown !== pick.n) pick = { n: shown, t, done: false }
        hold = pick.done ? 1 : Math.min(1, (t - pick.t) / c.pickMs)
        if (!pick.done && hold >= 1) {
          cmds.push({ kind: 'project', n: pick.n })
          pick.done = true
        }
      } else if (mode === 'reset') {

        if (waiting || dist(mid(hands[0].anchor, hands[1].anchor), start.m) > c.still) finish(cmds)
        else {
          hold = Math.min(1, (t - start.t) / c.holdMs)
          if (hold >= 1) {
            cmds.push({ kind: 'reset' })
            resetDone = true
            finish(cmds)
            hold = 0
          }
        }
      }
      prev.t = t

      return {
        status: { mode, hold, pick: mode === 'project' ? pick.n : 0, hands: tracks.map((tr) => ({ pinch: tr.pinch, fist: tr.fist, open: tr.open, anchor: tr.anchor })) },
        cmds,
      }
    },

    configure(next: { aspect?: number; mirror?: boolean }): GestureCmd[] {
      const cmds: GestureCmd[] = []
      finish(cmds)
      if (next.aspect) aspect = next.aspect
      if (next.mirror != null) mirror = next.mirror
      tracks = []
      return cmds
    },

    cancel(): GestureCmd[] {
      const cmds: GestureCmd[] = []
      finish(cmds)
      for (const tr of tracks) if (tr.pinch || tr.fist) tr.latched = true
      return cmds
    },
    get mode() {
      return mode
    },
  }
}
