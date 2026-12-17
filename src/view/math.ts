// gesture-os/view, the geometry: pure functions on triplets (no three.js, no DOM). Every pose is a camera position `pos`
// and the point it looks at `target`; the world's up is +y unless an `up` is given.

export type V3 = [number, number, number]
export interface ViewPose { pos: V3; target: V3 }
export type PlaneKind = 'flat' | 'facing'
export interface Plane { p0: V3; n: V3; kind: PlaneKind }

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const length = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const normalize = (a: V3): V3 => { const l = length(a); return l > 1e-12 ? scale(a, 1 / l) : [0, 0, 0] }
const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const finite = (...vs: V3[]) => vs.every((v) => v.every(Number.isFinite))

/** `v` turned by `angle` (radians, right-handed) about the unit `axis` (Rodrigues). */
export function rotateAbout(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const k = dot(axis, v) * (1 - c)
  const x = cross(axis, v)
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k]
}

/** The polar angle of a pose: 0 when the camera looks straight down along −up, π straight up. */
export function polarOf(p: ViewPose, up: V3 = [0, 1, 0]): number {
  const v = normalize(sub(p.pos, p.target))
  return Math.acos(Math.max(-1, Math.min(1, dot(v, up))))
}

/** Orbit: the camera and its target turn together about `pivot`, first by `yaw` about the up axis, then by `pitch` about
 *  the camera's horizontal axis (positive pitch: the camera goes down, the polar angle grows). The polar angle stays within
 *  [minPolar, maxPolar] (radians): a pitch that would cross a bound stops at it. The pivot stays where it is on screen. */
export function orbit(p: ViewPose, pivot: V3, yaw: number, pitch: number, o: { up?: V3; minPolar?: number; maxPolar?: number } = {}): ViewPose {
  const up = o.up ?? [0, 1, 0]
  const lo = o.minPolar ?? 0.01
  const hi = o.maxPolar ?? Math.PI - 0.01
  let pos = add(pivot, rotateAbout(sub(p.pos, pivot), up, yaw))
  let target = add(pivot, rotateAbout(sub(p.target, pivot), up, yaw))
  const polar = polarOf({ pos, target }, up)
  const next = Math.min(hi, Math.max(lo, polar + pitch))
  const d = next - polar
  if (Math.abs(d) > 1e-12) {
    const axis = normalize(cross(up, sub(pos, target)))
    if (length(axis) > 0) {
      pos = add(pivot, rotateAbout(sub(pos, pivot), axis, d))
      target = add(pivot, rotateAbout(sub(target, pivot), axis, d))
    }
  }
  return { pos, target }
}

/** Where the ray (`pos`, unit `dir`) meets the plane (`p0`, normal `n`); null when parallel, behind, or beyond `max`. */
export function planeHit(pos: V3, dir: V3, p0: V3, n: V3, max = Infinity): V3 | null {
  const d = dot(dir, n)
  if (Math.abs(d) < 1e-9) return null
  const t = dot(sub(p0, pos), n) / d
  if (!(t > 0) || t > max) return null
  return [pos[0] + dir[0] * t, pos[1] + dir[1] * t, pos[2] + dir[2] * t]
}

/** The plane through `anchor` that faces the camera (normal = −forward). */
export function facingPlane(fwd: V3, anchor: V3): Plane {
  return { p0: anchor, n: [-fwd[0], -fwd[1], -fwd[2]], kind: 'facing' }
}

/** The plane of a two-finger gesture: horizontal through `anchor` (`flat`), unless the view is grazing (less than
 *  `grazingDeg` above the horizon): then facing the camera. */
export function pickPlane(fwd: V3, anchor: V3, grazingDeg = 13): Plane {
  const minSin = Math.sin((grazingDeg * Math.PI) / 180)
  return Math.abs(fwd[1]) < minSin ? facingPlane(fwd, anchor) : { p0: anchor, n: [0, 1, 0], kind: 'flat' }
}

/** The translation that keeps `anchor` under the pointer: `pos` the camera, `dir` the unit ray under the pointer now, `n`
 *  the normal of the plane through `anchor` (usually facing). Applied to the camera AND its target, `anchor` comes back
 *  exactly under the pointer. Zero when the ray misses the plane. */
export function panToKeep(pos: V3, dir: V3, anchor: V3, n: V3): V3 {
  const h = planeHit(pos, dir, anchor, n)
  return h ? sub(anchor, h) : [0, 0, 0]
}

/** The target on the line of sight (`fwd`, unit) at the depth of `p`: the camera can aim at it without the image moving,
 *  and the following zoom or pan is measured at that depth. `min`: never closer to the eye than that. */
export function axisTarget(pos: V3, fwd: V3, p: V3, min = 0.5): V3 {
  const d = Math.max(min, dot(sub(p, pos), fwd))
  return add(pos, scale(fwd, d))
}

/** The point of the ray `dir` (unit) at the depth `depth` along `fwd` (nothing under the pointer: the last depth aimed at). */
export function rayAtDepth(pos: V3, fwd: V3, dir: V3, depth: number): V3 {
  const t = depth / Math.max(0.1, dot(dir, fwd))
  return add(pos, scale(dir, t))
}

/** A wheel step `dy` (> 0: away) about the point `at`: the camera and its target come closer to it (or go away) by the same
 *  ratio, so `at` stays where it is on screen. Within `min` of it, the camera keeps moving by a fixed step and pushes the
 *  point ahead (you go through). Returns the camera, the target and the point. `step`: the dy of one ×0.95 step (25). */
export function zoomAbout(pos: V3, tgt: V3, at: V3, dy: number, min = 2, step = 25): [V3, V3, V3] {
  const k = Math.pow(0.95, -Math.max(-10, Math.min(10, dy / step)))
  const d = length(sub(at, pos))
  const lerp = (p: V3, s: number): V3 => [at[0] + (p[0] - at[0]) * s, at[1] + (p[1] - at[1]) * s, at[2] + (p[2] - at[2]) * s]
  if (k >= 1 || d * k >= min) return [lerp(pos, k), lerp(tgt, k), at]
  const stepLen = Math.max(d * (1 - k), min * (1 - k))
  const u: V3 = d > 1e-9 ? scale(sub(at, pos), 1 / d) : [0, 0, -1]
  const mv = (p: V3): V3 => add(p, scale(u, stepLen))
  const nat: V3 = d * k < min ? add(pos, scale(u, min + stepLen)) : at
  return [mv(pos), mv(tgt), nat]
}

/** `p` turned by `angle` (radians) about the vertical through `pivot` (x' = c·x − s·z, z' = s·x + c·z). */
export function yawAbout(p: V3, pivot: V3, angle: number): V3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const x = p[0] - pivot[0]
  const z = p[2] - pivot[2]
  return [pivot[0] + c * x - s * z, p[1], pivot[2] + s * x + c * z]
}

/** A sphere around what is shown. */
export interface Bubble { c: V3; r: number }
export interface BoxLike { min: ArrayLike<number>; max: ArrayLike<number> }
const okBox = (b: BoxLike) => [0, 1, 2].every((k) => Number.isFinite(b.min[k]) && Number.isFinite(b.max[k]) && b.min[k] <= b.max[k])

/** The sphere that wraps `boxes` (empty ones ignored), grown by `grow` and a fixed `pad`; null when nothing is shown. */
export function bubbleOf(boxes: BoxLike[], opts: { grow?: number; pad?: number } = {}): Bubble | null {
  const { grow = 1.25, pad = 25 } = opts
  const list = boxes.filter(okBox)
  if (!list.length) return null
  const lo = [0, 1, 2].map((k) => Math.min(...list.map((b) => b.min[k])))
  const hi = [0, 1, 2].map((k) => Math.max(...list.map((b) => b.max[k])))
  const c: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  return { c, r: (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2) * grow + pad }
}

/** Nothing under the pointer: the point of the bubble closest to the ray (inside when the ray crosses it, on its surface
 *  otherwise). A gesture started in the void never pivots far from the content. */
export function pivotInBubble(origin: V3, dir: V3, b: Bubble): V3 {
  const t = Math.max(0, dot(sub(b.c, origin), dir))
  const q = add(origin, scale(dir, t))
  const v = sub(q, b.c)
  const d = length(v)
  if (d <= b.r) return q
  return add(b.c, scale(v, b.r / d))
}

// ---- two fingers that hold the scene ----

/** Tunables of the two-finger gesture. `kMin`, `kMax`: bounds of the scale applied at each move; `grazingDeg`: below it the
 *  plane faces the camera; `minSpan`: shorter segments are degenerate. */
export interface PinOptions { kMin: number; kMax: number; grazingDeg: number; minSpan: number }
export const DEFAULT_PIN: Readonly<PinOptions> = Object.freeze({ kMin: 0.3, kMax: 3, grazingDeg: 13, minSpan: 1e-6 })
/** The plane similarity: scale `k`, turn `turn` about the plane normal, `from` the middle of the points now, `to` the middle
 *  of the points held. */
export interface Similarity { k: number; turn: number; from: V3; to: V3 }

const isFlat = (n: V3) => Math.abs(n[1]) > 0.999999
function ang(v: V3, n: V3): number {
  if (isFlat(n)) return Math.atan2(v[2], v[0])
  const right = normalize(cross([0, 1, 0], n))
  return -Math.atan2(dot(v, cross(n, right)), dot(v, right))
}

/** The similarity of the plane that sends ha→a and hb→b; null when degenerate or not finite. */
export function similarity(a: V3, b: V3, ha: V3, hb: V3, o: Partial<PinOptions> & { n?: V3 } = {}): Similarity | null {
  const { kMin, kMax, minSpan } = { ...DEFAULT_PIN, ...o }
  const n = o.n ?? [0, 1, 0]
  if (!finite(a, b, ha, hb, n)) return null
  const la = length(sub(b, a))
  const lg = length(sub(hb, ha))
  if (!(la >= minSpan) || !(lg >= minSpan)) return null
  const k = Math.min(Math.max(la / lg, kMin), kMax)
  const t = ang(sub(b, a), n) - ang(sub(hb, ha), n)
  return { k, turn: Math.atan2(Math.sin(t), Math.cos(t)), from: mid(ha, hb), to: mid(a, b) }
}

function applyFlat(p: V3, s: Similarity, y0: number): V3 {
  const c = Math.cos(s.turn) * s.k
  const sn = Math.sin(s.turn) * s.k
  const x = p[0] - s.from[0]
  const z = p[2] - s.from[2]
  return [s.to[0] + c * x - sn * z, y0 + s.k * (p[1] - y0), s.to[2] + sn * x + c * z]
}
function applyFacing(p: V3, s: Similarity): V3 {
  const c = Math.cos(s.turn) * s.k
  const sn = Math.sin(s.turn) * s.k
  const x = p[0] - s.from[0]
  const z = p[2] - s.from[2]
  return [s.to[0] + c * x - sn * z, s.to[1] + s.k * (p[1] - s.from[1]), s.to[2] + sn * x + c * z]
}

/** The pose after the fingers moved: `held` the scene points taken when the gesture began, `now` the points of the same
 *  plane under the fingers now. Dragging moves, turning the fingers yaws, pinching zooms; the tilt never changes. Null when
 *  degenerate (do nothing). */
export function twoFingerPose(p: ViewPose, held: { a: V3; b: V3 }, now: { ha: V3; hb: V3 }, plane: Plane, o: Partial<PinOptions> = {}): ViewPose | null {
  const s = similarity(held.a, held.b, now.ha, now.hb, { ...o, n: plane.n })
  if (!s) return null
  const f = plane.kind === 'flat' ? (v: V3) => applyFlat(v, s, plane.p0[1]) : (v: V3) => applyFacing(v, s)
  return { pos: f(p.pos), target: f(p.target) }
}
